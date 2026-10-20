/*
  # Version review grants — history links & guest sessions

  Adds version_history_links and version_review_sessions tables, overrides
  can_read_review_version to accept guest sessions, installs the
  open_review_version / share_review_version / register_review_page RPCs,
  rescopes presence rooms to a specific milestone, and tightens visibility of
  project_pages and activity_events.

  Source file used BEGIN/COMMIT; omitted here because apply_migration does not
  permit transaction-control statements. Statements are otherwise identical.
*/

CREATE TABLE public.version_history_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.review_versions(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE TABLE public.version_review_sessions (
  token text PRIMARY KEY DEFAULT (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_id uuid NOT NULL,
  project_token text NOT NULL,
  history_link uuid REFERENCES public.version_history_links(id),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  FOREIGN KEY(project_id, version_id) REFERENCES public.review_versions(project_id, id)
);
ALTER TABLE public.version_history_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_review_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.version_history_links, public.version_review_sessions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_read_review_version(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.review_versions v JOIN public.projects p ON p.id = v.project_id
    WHERE v.id = target AND public.can_read_review_project(p.id) AND (
      public.is_project_reviewer(p.id) OR EXISTS (
        SELECT 1 FROM public.version_review_sessions s
        WHERE s.project_id = p.id AND s.version_id = v.id AND s.expires_at > now() AND s.project_token = p.token
          AND s.token = ((coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb ->> 'x-proofly-review-sessions')::jsonb ->> p.id::text)
          AND (s.history_link IS NULL OR EXISTS (SELECT 1 FROM public.version_history_links h WHERE h.id = s.history_link AND h.revoked_at IS NULL))
      )
    ));
$$;

CREATE FUNCTION public.open_review_version(target_project uuid, review_token text DEFAULT NULL,
  requested_version uuid DEFAULT NULL, previous_session text DEFAULT NULL, history_grant text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p public.projects; v public.review_versions; current_id uuid; session public.version_review_sessions; link uuid;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = target_project AND NOT archived;
  IF NOT FOUND OR NOT public.can_read_review_project(p.id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT id INTO current_id FROM public.review_versions WHERE project_id = p.id AND is_current;
  IF public.is_project_reviewer(p.id) THEN RETURN jsonb_build_object('member',true,'currentVersionId',current_id); END IF;
  IF review_token IS NULL OR review_token IS DISTINCT FROM p.token THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT * INTO session FROM public.version_review_sessions s WHERE s.token = previous_session AND s.project_id = p.id
    AND s.project_token = p.token AND s.expires_at > now()
    AND (requested_version IS NULL OR requested_version = s.version_id)
    AND (s.history_link IS NULL OR EXISTS (SELECT 1 FROM public.version_history_links h WHERE h.id = s.history_link AND h.revoked_at IS NULL));
  IF FOUND THEN RETURN jsonb_build_object('sessionToken',session.token,'versionId',session.version_id,'newVersionAvailable',current_id IS DISTINCT FROM session.version_id AND current_id IS NOT NULL); END IF;
  SELECT * INTO v FROM public.review_versions WHERE id = coalesce(requested_version,current_id) AND project_id = p.id;
  IF NOT FOUND AND requested_version IS NULL THEN RETURN jsonb_build_object('preparing',true); END IF;
  IF v.id IS NULL THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF v.id IS DISTINCT FROM current_id OR v.state = 'draft' THEN
    SELECT id INTO link FROM public.version_history_links WHERE token = history_grant AND version_id = v.id AND revoked_at IS NULL;
    IF link IS NULL OR v.state = 'draft' THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  END IF;
  INSERT INTO public.version_review_sessions(project_id,version_id,project_token,history_link)
    VALUES (p.id,v.id,p.token,link) RETURNING * INTO session;
  RETURN jsonb_build_object('sessionToken',session.token,'versionId',v.id,'newVersionAvailable',current_id IS DISTINCT FROM v.id AND current_id IS NOT NULL);
END;
$$;

CREATE FUNCTION public.share_review_version(target_version uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.review_versions; result text;
BEGIN
  SELECT * INTO v FROM public.review_versions WHERE id = target_version;
  IF NOT FOUND OR NOT public.owns_review_project(v.project_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF v.state = 'draft' THEN RAISE EXCEPTION 'Publish before sharing history'; END IF;
  INSERT INTO public.version_history_links(version_id,created_by) VALUES (v.id,auth.uid()) RETURNING token INTO result;
  INSERT INTO public.version_events(project_id,version_id,actor_id,action) VALUES (v.project_id,v.id,auth.uid(),'history-shared');
  RETURN result;
END;
$$;

CREATE FUNCTION public.register_review_page(target_project uuid, path text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.owns_review_project(target_project) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF path IS NULL OR length(path) NOT BETWEEN 1 AND 2000 OR path !~ '^/[^\\]*$' OR starts_with(path,'//')
    OR path ~ '[#?]' THEN RAISE EXCEPTION 'Invalid page path'; END IF;
  INSERT INTO public.project_pages(project_id,pathname,title) VALUES (target_project,path,path) ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.open_review_version(uuid,text,uuid,text,text), public.share_review_version(uuid), public.register_review_page(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_review_version(uuid,text,uuid,text,text) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.share_review_version(uuid), public.register_review_page(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.can_join_review_room(topic text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF topic !~ '^proofly:project:[0-9a-f-]{36}:version:[0-9a-f-]{36}$' THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.review_versions v WHERE v.id = split_part(topic,':',5)::uuid
    AND v.project_id = split_part(topic,':',3)::uuid AND (
      public.is_project_reviewer(v.project_id) OR (v.is_current AND v.state = 'in-review' AND public.can_read_review_project(v.project_id))));
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END;
$$;
CREATE POLICY version_page_visibility ON public.project_pages AS RESTRICTIVE FOR SELECT TO anon,authenticated
  USING (public.is_project_reviewer(project_id) OR EXISTS (
    SELECT 1 FROM public.review_versions v WHERE v.project_id = project_pages.project_id
      AND project_pages.pathname = ANY(v.page_scope) AND public.can_read_review_version(v.id)
  ));
ALTER TABLE public.activity_events ADD COLUMN version_id uuid REFERENCES public.review_versions(id);
UPDATE public.activity_events a SET version_id = v.id FROM public.review_versions v WHERE a.project_id = v.project_id AND v.ordinal = 1;
CREATE POLICY version_activity_visibility ON public.activity_events AS RESTRICTIVE FOR SELECT TO anon,authenticated
  USING (public.is_project_reviewer(project_id) OR public.can_read_review_version(version_id));
NOTIFY pgrst,'reload schema';
