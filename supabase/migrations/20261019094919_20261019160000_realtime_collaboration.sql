/*
  # Realtime collaboration — markups, text edits, batch ops, reactions, presence

  ## Purpose
  Adds the database layer for live collaborative review editing: shared canvas
  markups, inline text-edit proposals, atomic batch operations, emoji reactions,
  sequential issue codes, and realtime presence scoped to authorized review rooms.

  ## New tables
  1. `review_markups` — standalone canvas markups (arrows, shapes, pen strokes)
     that don't belong to an issue yet. Payload is a JSON object whose `id` must
     match the row id and whose `scope` must start with `<project_id>:`.
  2. `review_text_edits` — proposed inline text edits keyed by project + version
     + page + selector. Stores before/after text (max 10k chars each).

  ## New functions
  1. `assign_review_issue_code()` — trigger function that assigns sequential
     `#N` codes to new issues, serialized per project via an advisory lock so
     concurrent inserts never collide.
  2. `apply_review_operations(operations jsonb)` — SECURITY INVOKER function
     that applies up to 500 create/update/delete operations on issues, comments,
     review_markups, and review_text_edits in one batch. Each op is optimistic:
     a stale `before` aborts the whole batch (P0002). Only allowlisted fields
     may be written.
  3. `set_review_reaction(target_id, reply, emoji, reviewer, added, actor)` —
     atomically adds/removes one person's emoji reaction on a comment or issue,
     preserving other reactions and file attachments via row-level locking.
  4. `can_join_review_room(topic)` — true if the topic is `proofly:project:<id>`
     and the caller can read that project. Used by realtime presence policies.

  ## Policy changes
  - Adds a `comments_update` UPDATE policy (the original schema omitted UPDATE).
  - Adds SELECT/INSERT policies on `realtime.messages` so presence is only
    readable/writable in rooms the caller is authorized to join.

  ## Realtime publication
  - Ensures `supabase_realtime` publication exists and includes projects,
    project_members, issues, comments, review_markups, and review_text_edits.

  ## Notes
  1. Transaction control statements (BEGIN/COMMIT) from the source file are
     omitted — `apply_migration` does not permit them. The statements are
     otherwise identical.
  2. Functions use `search_path = ''` for security. `apply_review_operations`
     and `set_review_reaction` are SECURITY INVOKER, so they run under the
     caller's RLS privileges — the row-level checks on the underlying tables
     still apply.
*/

-- Standalone canvas markups have no issue yet; keep the existing issue annotations intact.
CREATE TABLE public.review_markups (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (payload ->> 'id' = id::text),
  CHECK (starts_with(payload ->> 'scope', project_id::text || ':'))
);
CREATE INDEX review_markups_project ON public.review_markups(project_id);
ALTER TABLE public.review_markups ENABLE ROW LEVEL SECURITY;
CREATE POLICY review_markups_access ON public.review_markups FOR ALL TO anon, authenticated
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_markups TO anon, authenticated;

CREATE TABLE public.review_text_edits (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_key text NOT NULL,
  page_path text NOT NULL,
  selector text NOT NULL CHECK (length(selector) BETWEEN 1 AND 2000),
  before_text text NOT NULL CHECK (length(before_text) <= 10000),
  after_text text NOT NULL CHECK (length(after_text) <= 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, version_key, page_path, selector)
);
ALTER TABLE public.review_text_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY review_text_edits_access ON public.review_text_edits FOR ALL TO anon, authenticated
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_text_edits TO anon, authenticated;

-- The original schema allowed reply creation/deletion but omitted UPDATE entirely.
CREATE POLICY comments_update ON public.comments FOR UPDATE TO anon, authenticated
  USING (public.can_read_review_issue(issue_id)) WITH CHECK (public.can_read_review_issue(issue_id));

-- Serialize code allocation per project, including concurrent first comments.
CREATE FUNCTION public.assign_review_issue_code() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE next_code bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.project_id::text, 0));
  SELECT coalesce(max(substring(code FROM '^#([0-9]+)$')::bigint), 0) + 1
    INTO next_code FROM public.issues WHERE project_id = NEW.project_id;
  NEW.code := '#' || next_code::text;
  RETURN NEW;
END;
$$;
CREATE TRIGGER assign_review_issue_code BEFORE INSERT ON public.issues
  FOR EACH ROW EXECUTE FUNCTION public.assign_review_issue_code();

-- All operations run in one transaction under the caller's RLS permissions.
-- Only fields the user actually changed are compared and updated. A stale write
-- aborts the whole batch, including undo/redo and issue + attachment creation.
CREATE FUNCTION public.apply_review_operations(operations jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  op jsonb; previous jsonb; desired jsonb; current_row jsonb; comparable jsonb;
  result jsonb := '[]'; canonical jsonb; table_name text; row_id uuid;
  allowed text[]; field text; columns_sql text; values_sql text; assignments_sql text;
  count_changed integer; reaction_attachment jsonb;
BEGIN
  IF jsonb_typeof(operations) <> 'array' OR jsonb_array_length(operations) > 500 THEN
    RAISE EXCEPTION 'Invalid operation batch';
  END IF;
  FOR op IN SELECT value FROM jsonb_array_elements(operations) LOOP
    table_name := op ->> 'table'; row_id := (op ->> 'id')::uuid;
    previous := nullif(op -> 'before', 'null'::jsonb);
    desired := nullif(op -> 'after', 'null'::jsonb);
    CASE table_name
      WHEN 'issues' THEN allowed := ARRAY['project_id','version_id','code','title','description','page_path','status','priority','category','type','author','anchor_data','area_data','client_device_info','tags','dev_notes','assignee_id'];
      WHEN 'comments' THEN allowed := ARRAY['issue_id','author','author_role','body','attachments'];
      WHEN 'review_markups' THEN allowed := ARRAY['project_id','payload'];
      WHEN 'review_text_edits' THEN allowed := ARRAY['project_id','version_key','page_path','selector','before_text','after_text'];
      ELSE RAISE EXCEPTION 'Invalid review table';
    END CASE;
    IF (previous IS NULL AND desired IS NULL)
      OR (previous IS NOT NULL AND jsonb_typeof(previous) <> 'object')
      OR (desired IS NOT NULL AND jsonb_typeof(desired) <> 'object') THEN
      RAISE EXCEPTION 'Invalid review operation';
    END IF;
    FOR field IN SELECT jsonb_object_keys(coalesce(previous, '{}') || coalesce(desired, '{}')) LOOP
      IF NOT field = ANY(allowed) THEN RAISE EXCEPTION 'Invalid review field: %', field; END IF;
    END LOOP;
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id = $1 FOR UPDATE', table_name)
      INTO current_row USING row_id;
    comparable := current_row;
    reaction_attachment := NULL;
    IF table_name = 'comments' AND current_row IS NOT NULL THEN
      SELECT value INTO reaction_attachment FROM jsonb_array_elements(coalesce(current_row -> 'attachments', '[]'))
        WHERE value ->> 'id' = '__reactions__' LIMIT 1;
      comparable := jsonb_set(comparable, '{attachments}', coalesce((
        SELECT jsonb_agg(value) FROM jsonb_array_elements(coalesce(current_row -> 'attachments', '[]'))
          WHERE value ->> 'id' IS DISTINCT FROM '__reactions__'
      ), '[]'));
    END IF;
    IF previous IS NULL THEN
      IF current_row IS NOT NULL THEN RAISE EXCEPTION 'Review conflict' USING ERRCODE = 'P0002'; END IF;
    ELSE
      IF current_row IS NULL OR EXISTS (
        SELECT 1 FROM jsonb_each(previous) p WHERE comparable -> p.key IS DISTINCT FROM p.value
      ) THEN RAISE EXCEPTION 'Review conflict' USING ERRCODE = 'P0002'; END IF;
    END IF;
    IF desired IS NULL THEN
      IF table_name = 'issues' AND EXISTS (SELECT 1 FROM public.comments WHERE issue_id = row_id) THEN
        RAISE EXCEPTION 'A new reply was added' USING ERRCODE = 'P0002';
      END IF;
      EXECUTE format('DELETE FROM public.%I WHERE id = $1', table_name) USING row_id;
      GET DIAGNOSTICS count_changed = ROW_COUNT;
      IF count_changed <> 1 THEN RAISE EXCEPTION 'Review delete denied' USING ERRCODE = '42501'; END IF;
      canonical := 'null';
    ELSE
      IF table_name = 'comments' AND desired ? 'attachments' AND reaction_attachment IS NOT NULL THEN
        desired := jsonb_set(desired, '{attachments}', (desired -> 'attachments') || jsonb_build_array(reaction_attachment));
      END IF;
      columns_sql := ''; values_sql := ''; assignments_sql := '';
      FOR field IN SELECT jsonb_object_keys(desired) ORDER BY 1 LOOP
        columns_sql := concat_ws(', ', nullif(columns_sql, ''), format('%I', field));
        values_sql := concat_ws(', ', nullif(values_sql, ''), format('(jsonb_populate_record(NULL::public.%I, $1)).%I', table_name, field));
        assignments_sql := concat_ws(', ', nullif(assignments_sql, ''), format('%I = (jsonb_populate_record(NULL::public.%I, $1)).%I', field, table_name, field));
      END LOOP;
      IF previous IS NULL THEN
        IF table_name IN ('issues', 'comments') THEN
          columns_sql := columns_sql || ', author_id'; values_sql := values_sql || ', auth.uid()';
        END IF;
        EXECUTE format('INSERT INTO public.%I AS t (id, %s) VALUES ($2, %s) RETURNING to_jsonb(t)', table_name, columns_sql, values_sql)
          INTO current_row USING desired, row_id;
      ELSE
        assignments_sql := assignments_sql || CASE WHEN table_name = 'comments' THEN ', edited_at = now()' ELSE ', updated_at = now()' END;
        EXECUTE format('UPDATE public.%I AS t SET %s WHERE id = $2 RETURNING to_jsonb(t)', table_name, assignments_sql)
          INTO current_row USING desired, row_id;
        IF current_row IS NULL THEN RAISE EXCEPTION 'Review update denied' USING ERRCODE = '42501'; END IF;
      END IF;
      SELECT jsonb_object_agg(key, current_row -> key) INTO canonical FROM jsonb_object_keys(op -> 'after') key;
      IF table_name = 'comments' AND canonical ? 'attachments' THEN
        canonical := jsonb_set(canonical, '{attachments}', coalesce((
          SELECT jsonb_agg(value) FROM jsonb_array_elements(canonical -> 'attachments') WHERE value ->> 'id' IS DISTINCT FROM '__reactions__'
        ), '[]'));
      END IF;
    END IF;
    result := result || jsonb_build_array(jsonb_build_object('table', table_name, 'id', row_id, 'before', previous, 'after', canonical));
  END LOOP;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_review_operations(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_review_operations(jsonb) TO anon, authenticated;

-- Row locks make adding/removing one person's reaction atomic without replacing
-- another person's reactions, device metadata, or actual file attachments.
CREATE FUNCTION public.set_review_reaction(target_id uuid, reply boolean, emoji text, reviewer text, added boolean, actor text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE source jsonb; reactions jsonb; users jsonb; saved_attachments jsonb; result jsonb;
  actors jsonb; emoji_actors jsonb; actor_key text;
BEGIN
  IF length(emoji) NOT BETWEEN 1 AND 64 OR length(reviewer) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid reaction'; END IF;
  actor_key := coalesce(auth.uid()::text, actor);
  IF actor_key IS NULL OR actor_key !~ '^(guest-)?[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'Invalid reviewer'; END IF;
  IF reply THEN
    SELECT c.attachments INTO saved_attachments FROM public.comments c WHERE id = target_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reply unavailable' USING ERRCODE = 'P0002'; END IF;
    SELECT a INTO source FROM jsonb_array_elements(coalesce(saved_attachments, '[]')) a WHERE a ->> 'id' = '__reactions__';
  ELSE
    SELECT client_device_info INTO source FROM public.issues WHERE id = target_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Feedback unavailable' USING ERRCODE = 'P0002'; END IF;
  END IF;
  reactions := coalesce(source -> 'reactions', '{}');
  actors := coalesce(source -> 'reactionActors', '{}');
  emoji_actors := actors -> emoji;
  IF emoji_actors IS NULL THEN
    SELECT coalesce(jsonb_object_agg('legacy:' || u, u), '{}') INTO emoji_actors
      FROM jsonb_array_elements_text(coalesce(reactions -> emoji, '[]')) u;
  END IF;
  emoji_actors := emoji_actors - actor_key - ('legacy:' || reviewer);
  IF added THEN emoji_actors := emoji_actors || jsonb_build_object(actor_key, reviewer); END IF;
  actors := jsonb_set(actors, ARRAY[emoji], emoji_actors);
  SELECT coalesce(jsonb_agg(value ORDER BY key), '[]') INTO users FROM jsonb_each_text(emoji_actors);
  IF jsonb_array_length(users) = 0 THEN reactions := reactions - emoji;
  ELSE reactions := jsonb_set(reactions, ARRAY[emoji], users); END IF;
  IF reply THEN
    SELECT coalesce(jsonb_agg(a), '[]') INTO saved_attachments FROM jsonb_array_elements(coalesce(saved_attachments, '[]')) a WHERE a ->> 'id' IS DISTINCT FROM '__reactions__';
    UPDATE public.comments SET attachments = saved_attachments || jsonb_build_array(jsonb_build_object('id', '__reactions__', 'reactions', reactions, 'reactionActors', actors))
      WHERE id = target_id RETURNING to_jsonb(comments) INTO result;
  ELSE
    UPDATE public.issues SET client_device_info = coalesce(source, '{}') || jsonb_build_object('reactions', reactions, 'reactionActors', actors), updated_at = now()
      WHERE id = target_id RETURNING to_jsonb(issues) INTO result;
  END IF;
  IF result IS NULL THEN RAISE EXCEPTION 'Reaction update denied' USING ERRCODE = '42501'; END IF;
  RETURN reactions;
END;
$$;
REVOKE ALL ON FUNCTION public.set_review_reaction(uuid, boolean, text, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_review_reaction(uuid, boolean, text, text, boolean, text) TO anon, authenticated;

-- Presence is scoped to a room the caller is allowed to read, never a public room.
CREATE FUNCTION public.can_join_review_room(topic text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF topic !~ '^proofly:project:[0-9a-f-]{36}$' THEN RETURN false; END IF;
  RETURN public.can_read_review_project(split_part(topic, ':', 3)::uuid);
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END;
$$;
GRANT EXECUTE ON FUNCTION public.can_join_review_room(text) TO anon, authenticated;
CREATE POLICY review_presence_read ON realtime.messages FOR SELECT TO anon, authenticated
  USING (extension = 'presence' AND public.can_join_review_room(realtime.topic()));
CREATE POLICY review_presence_write ON realtime.messages FOR INSERT TO anon, authenticated
  WITH CHECK (extension = 'presence' AND public.can_join_review_room(realtime.topic()));

DO $$
DECLARE table_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  FOREACH table_name IN ARRAY ARRAY['projects','project_members','issues','comments','review_markups','review_text_edits'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = table_name) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END;
$$;
NOTIFY pgrst, 'reload schema';
