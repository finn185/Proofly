BEGIN;

-- Versions are project-owned milestones. Only the RPCs below may change their
-- lifecycle; a browser cannot publish a version by updating is_current directly.
CREATE FUNCTION public.owns_review_project(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.projects p JOIN public.workspaces w ON w.id = p.workspace_id
    WHERE p.id = target AND (p.owner_id = auth.uid() OR w.owner_id = auth.uid())
  );
$$;
ALTER TABLE public.projects ADD COLUMN review_connection_revision bigint NOT NULL DEFAULT 1;
CREATE FUNCTION public.revise_review_connection() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN NEW.review_connection_revision := 1;
  ELSE NEW.review_connection_revision := OLD.review_connection_revision + CASE WHEN NEW.website_url IS DISTINCT FROM OLD.website_url THEN 1 ELSE 0 END;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER revise_review_connection BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.revise_review_connection();
ALTER TABLE public.review_versions
  ADD COLUMN revision integer NOT NULL DEFAULT 1,
  ADD COLUMN baseline_status text NOT NULL DEFAULT 'PENDING'
    CHECK (baseline_status IN ('PENDING','CAPTURING','READY','FAILED')),
  ADD COLUMN baseline_error text,
  ADD COLUMN baseline_digest text,
  ADD COLUMN captured_at timestamptz,
  ADD COLUMN published_at timestamptz,
  ADD COLUMN closed_at timestamptz,
  ADD COLUMN website_url text,
  ADD COLUMN connection_revision bigint NOT NULL DEFAULT 1,
  ADD COLUMN page_scope text[] NOT NULL DEFAULT ARRAY['/'],
  ADD COLUMN request_id uuid,
  ADD UNIQUE (project_id, id),
  ADD UNIQUE (project_id, request_id);
UPDATE public.review_versions v SET website_url = p.website_url,
  published_at = CASE WHEN v.state <> 'draft' THEN v.created_at END
  FROM public.projects p WHERE p.id = v.project_id;
-- Repair legacy duplicate currents deterministically before adding the invariant.
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY ordinal DESC, id) n
  FROM public.review_versions WHERE is_current
) UPDATE public.review_versions SET is_current = false, state = 'closed', closed_at = now()
  WHERE id IN (SELECT id FROM ranked WHERE n > 1);
CREATE UNIQUE INDEX review_one_current ON public.review_versions(project_id) WHERE is_current;
ALTER TABLE public.review_versions ALTER COLUMN is_current SET DEFAULT false;
ALTER TABLE public.review_versions ALTER COLUMN state SET DEFAULT 'draft';

CREATE TABLE public.version_pages (
  version_id uuid NOT NULL REFERENCES public.review_versions(id) ON DELETE CASCADE,
  page_path text NOT NULL,
  observed_url text NOT NULL,
  fingerprint text NOT NULL,
  observed_at timestamptz NOT NULL,
  http_status integer NOT NULL,
  coverage text NOT NULL DEFAULT 'server-response',
  viewport jsonb,
  assets jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY(version_id, page_path)
);
CREATE TABLE public.version_capture_jobs (
  version_id uuid PRIMARY KEY REFERENCES public.review_versions(id) ON DELETE CASCADE,
  generation integer NOT NULL DEFAULT 1,
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  completed_at timestamptz
);
CREATE TABLE public.version_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_id uuid NOT NULL,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(project_id, version_id) REFERENCES public.review_versions(project_id, id)
);
ALTER TABLE public.version_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_capture_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_events ENABLE ROW LEVEL SECURITY;

-- Existing unversioned data belongs explicitly to the project's first milestone.
INSERT INTO public.review_versions(project_id, ordinal, title, state, is_current, website_url, created_by)
  SELECT p.id, 1, 'Initial review', 'draft', false, p.website_url, p.owner_id
  FROM public.projects p WHERE NOT EXISTS (SELECT 1 FROM public.review_versions v WHERE v.project_id = p.id);
UPDATE public.issues i SET version_id = v.id FROM public.review_versions v
  WHERE i.project_id = v.project_id AND v.ordinal = 1 AND i.version_id IS NULL;
UPDATE public.change_drafts d SET version_id = v.id FROM public.review_versions v
  WHERE d.project_id = v.project_id AND v.ordinal = 1 AND d.version_id IS NULL;
UPDATE public.review_text_edits e SET version_key = v.id::text FROM public.review_versions v
  WHERE e.project_id = v.project_id AND v.ordinal = 1 AND e.version_key = 'v1';
UPDATE public.review_markups m SET payload = jsonb_set(payload, '{scope}', to_jsonb(
    v.project_id::text || ':' || v.id::text || ':' || substring(payload ->> 'scope' FROM length(v.project_id::text || ':v1:') + 1)))
  FROM public.review_versions v WHERE m.project_id = v.project_id AND v.ordinal = 1
    AND starts_with(payload ->> 'scope', v.project_id::text || ':v1:');
-- Include legacy reviewed routes so migration does not strand existing feedback.
UPDATE public.review_versions v SET page_scope = coalesce((SELECT array_agg(DISTINCT path ORDER BY path) FROM (
  SELECT '/' AS path UNION SELECT i.page_path FROM public.issues i WHERE i.version_id = v.id
  UNION SELECT d.page_path FROM public.change_drafts d WHERE d.version_id = v.id
  UNION SELECT e.page_path FROM public.review_text_edits e WHERE e.version_key = v.id::text
) routes), ARRAY['/']);
INSERT INTO public.project_pages(project_id, pathname, title)
  SELECT DISTINCT v.project_id, path, path FROM public.review_versions v CROSS JOIN unnest(v.page_scope) path
  ON CONFLICT DO NOTHING;
ALTER TABLE public.issues ALTER COLUMN version_id SET NOT NULL;
ALTER TABLE public.issues ADD CONSTRAINT issues_project_version_fk FOREIGN KEY(project_id, version_id)
  REFERENCES public.review_versions(project_id, id);
ALTER TABLE public.issues ADD COLUMN source_issue_id uuid REFERENCES public.issues(id) ON DELETE NO ACTION;
CREATE UNIQUE INDEX review_carry_once ON public.issues(version_id, source_issue_id) WHERE source_issue_id IS NOT NULL;
ALTER TABLE public.change_drafts ALTER COLUMN version_id SET NOT NULL;
ALTER TABLE public.change_drafts ADD CONSTRAINT drafts_project_version_fk FOREIGN KEY(project_id, version_id)
  REFERENCES public.review_versions(project_id, id);
INSERT INTO public.version_capture_jobs(version_id)
  SELECT id FROM public.review_versions WHERE state IN ('draft','in-review');

CREATE FUNCTION public.can_read_review_version(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.review_versions v
    WHERE v.id = target AND public.can_read_review_project(v.project_id)
      AND (public.is_project_reviewer(v.project_id) OR (v.is_current AND v.state <> 'draft')));
$$;
CREATE OR REPLACE FUNCTION public.can_read_review_issue(issue_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND public.can_read_review_version(i.version_id));
$$;
CREATE POLICY version_visibility ON public.review_versions AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.can_read_review_version(id));
CREATE POLICY version_visibility ON public.issues AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.can_read_review_version(version_id)) WITH CHECK (public.can_read_review_version(version_id));
CREATE POLICY version_visibility ON public.change_drafts AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.can_read_review_version(version_id)) WITH CHECK (public.can_read_review_version(version_id));
CREATE POLICY version_visibility ON public.review_text_edits AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.can_read_review_version(version_key::uuid)) WITH CHECK (public.can_read_review_version(version_key::uuid));
CREATE POLICY version_visibility ON public.review_markups AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.can_read_review_version(split_part(payload ->> 'scope', ':', 2)::uuid))
  WITH CHECK (public.can_read_review_version(split_part(payload ->> 'scope', ':', 2)::uuid));
CREATE POLICY version_pages_read ON public.version_pages FOR SELECT TO anon, authenticated
  USING (public.can_read_review_version(version_id));
CREATE POLICY version_events_read ON public.version_events FOR SELECT TO anon, authenticated
  USING (public.can_read_review_version(version_id));
REVOKE INSERT, UPDATE, DELETE ON public.review_versions, public.version_pages, public.version_events,
  public.version_capture_jobs FROM anon, authenticated;
GRANT SELECT ON public.version_pages, public.version_events TO anon, authenticated;

CREATE FUNCTION public.initialize_review_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE version uuid; entry_path text;
BEGIN
  entry_path := coalesce(nullif(substring(NEW.website_url FROM '^https?://[^/?#]+(/[^?#]*)'),''),'/');
  INSERT INTO public.review_versions(project_id, ordinal, title, state, is_current, website_url, page_scope, created_by, connection_revision)
    VALUES (NEW.id, 1, 'Initial review', 'draft', false, NEW.website_url, ARRAY[entry_path], NEW.owner_id, NEW.review_connection_revision) RETURNING id INTO version;
  INSERT INTO public.project_pages(project_id, pathname, title) VALUES (NEW.id, entry_path, 'Entry page') ON CONFLICT DO NOTHING;
  INSERT INTO public.version_capture_jobs(version_id) VALUES (version);
  INSERT INTO public.version_events(project_id, version_id, actor_id, action) VALUES (NEW.id, version, auth.uid(), 'created');
  RETURN NEW;
END;
$$;
CREATE TRIGGER initialize_review_version AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.initialize_review_version();

CREATE FUNCTION public.create_review_version(target_project uuid, title text, notes text, pages text[], request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result uuid; ordinal integer; website text; connection bigint;
BEGIN
  IF NOT public.owns_review_project(target_project) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT website_url, review_connection_revision INTO website, connection FROM public.projects WHERE id = target_project AND NOT archived FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project unavailable'; END IF;
  SELECT id INTO result FROM public.review_versions v WHERE v.project_id = target_project AND v.request_id = create_review_version.request_id;
  IF result IS NOT NULL THEN RETURN result; END IF;
  IF title IS NULL OR request_id IS NULL OR length(trim(title)) NOT BETWEEN 1 AND 120 OR length(coalesce(notes,'')) > 5000
    OR coalesce(cardinality(pages),0) NOT BETWEEN 1 AND 20
    OR cardinality(pages) <> (SELECT count(DISTINCT path) FROM unnest(pages) path) OR EXISTS (
      SELECT 1 FROM unnest(pages) path WHERE path IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.project_pages p WHERE p.project_id = target_project AND p.pathname = path)
    ) THEN RAISE EXCEPTION 'Invalid title, notes or page scope'; END IF;
  SELECT coalesce(max(v.ordinal),0) + 1 INTO ordinal FROM public.review_versions v WHERE project_id = target_project;
  INSERT INTO public.review_versions(project_id, ordinal, title, notes, page_scope, website_url, request_id, created_by, connection_revision)
    VALUES (target_project, ordinal, trim(title), coalesce(notes,''), pages, website, request_id, auth.uid(), connection) RETURNING id INTO result;
  INSERT INTO public.version_capture_jobs(version_id) VALUES (result);
  INSERT INTO public.version_events(project_id, version_id, actor_id, action) VALUES (target_project, result, auth.uid(), 'created');
  RETURN result;
END;
$$;

CREATE FUNCTION public.change_review_version(target_version uuid, expected_revision integer, action text,
  expected_current uuid DEFAULT NULL, title text DEFAULT NULL, notes text DEFAULT NULL, pages text[] DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.review_versions; p public.projects; current_id uuid;
BEGIN
  SELECT * INTO v FROM public.review_versions WHERE id = target_version;
  IF NOT FOUND OR NOT public.owns_review_project(v.project_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT * INTO p FROM public.projects WHERE id = v.project_id FOR UPDATE;
  SELECT * INTO v FROM public.review_versions WHERE id = target_version FOR UPDATE;
  IF p.archived OR v.revision <> expected_revision THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
  IF action = 'edit' THEN
    IF v.state <> 'draft' THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
    IF length(trim(title)) NOT BETWEEN 1 AND 120 OR title IS NULL OR length(coalesce(notes,'')) > 5000
      OR coalesce(cardinality(pages),0) NOT BETWEEN 1 AND 20
      OR cardinality(pages) <> (SELECT count(DISTINCT path) FROM unnest(pages) path) OR EXISTS (
        SELECT 1 FROM unnest(pages) path WHERE path IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.project_pages pp WHERE pp.project_id = p.id AND pp.pathname = path)
      ) THEN RAISE EXCEPTION 'Invalid title, notes or page scope'; END IF;
    IF EXISTS (SELECT 1 FROM public.issues WHERE version_id = v.id AND NOT (page_path = ANY(pages))) THEN
      RAISE EXCEPTION 'Keep pages containing carried feedback in this draft scope';
    END IF;
    UPDATE public.review_versions SET title = trim(change_review_version.title), notes = coalesce(change_review_version.notes,''),
      page_scope = pages, revision = revision + 1, updated_at = now() WHERE id = v.id;
    IF pages IS DISTINCT FROM v.page_scope THEN
      UPDATE public.review_versions SET baseline_status = 'PENDING', baseline_digest = NULL, captured_at = NULL WHERE id = v.id;
      DELETE FROM public.version_pages WHERE version_id = v.id;
      INSERT INTO public.version_capture_jobs(version_id) VALUES (v.id) ON CONFLICT (version_id) DO UPDATE
        SET generation = version_capture_jobs.generation + 1, attempts = 0, available_at = now(), lease_token = NULL, lease_until = NULL, completed_at = NULL;
    END IF;
  ELSIF action = 'retry' THEN
    IF v.state <> 'draft' AND NOT (v.is_current AND v.baseline_digest IS NULL) THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
    UPDATE public.review_versions SET website_url = p.website_url, connection_revision = p.review_connection_revision, baseline_status = 'PENDING', baseline_error = NULL,
      revision = revision + 1, updated_at = now() WHERE id = v.id;
    INSERT INTO public.version_capture_jobs(version_id) VALUES (v.id) ON CONFLICT (version_id) DO UPDATE
      SET generation = version_capture_jobs.generation + 1, attempts = 0, available_at = now(), lease_token = NULL, lease_until = NULL, completed_at = NULL;
  ELSIF action = 'publish' THEN
    SELECT id INTO current_id FROM public.review_versions WHERE project_id = p.id AND is_current;
    IF current_id IS DISTINCT FROM expected_current THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
    IF v.state <> 'draft' OR v.baseline_status <> 'READY' THEN RAISE EXCEPTION 'VERSION_BASELINE_NOT_READY'; END IF;
    IF v.connection_revision <> p.review_connection_revision OR v.website_url IS DISTINCT FROM p.website_url THEN RAISE EXCEPTION 'VERSION_BASELINE_CHANGED'; END IF;
    UPDATE public.review_versions SET is_current = false, state = 'closed', closed_at = coalesce(closed_at,now()),
      revision = revision + 1, updated_at = now() WHERE project_id = p.id AND is_current;
    UPDATE public.approval_invitations SET status = 'expired' WHERE project_id = p.id AND status = 'pending';
    UPDATE public.review_versions SET is_current = true, state = 'in-review', published_at = now(), revision = revision + 1, updated_at = now() WHERE id = v.id;
  ELSIF action = 'close' THEN
    IF v.state <> 'in-review' THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
    UPDATE public.review_versions SET state = 'closed', closed_at = now(), revision = revision + 1, updated_at = now() WHERE id = v.id;
    UPDATE public.approval_invitations SET status = 'expired' WHERE version_id = v.id AND status = 'pending';
  ELSIF action = 'archive' THEN
    IF v.state NOT IN ('draft','closed') THEN RAISE EXCEPTION 'Close this version before archiving'; END IF;
    UPDATE public.review_versions SET state = 'archived', is_current = false, revision = revision + 1, updated_at = now() WHERE id = v.id;
    UPDATE public.version_capture_jobs SET completed_at = now(), lease_token = NULL WHERE version_id = v.id;
  ELSE RAISE EXCEPTION 'Unknown version action'; END IF;
  INSERT INTO public.version_events(project_id, version_id, actor_id, action) VALUES (p.id, v.id, auth.uid(), action);
END;
$$;

-- The durable outbox survives restarts. Only the server worker can claim/finish
-- jobs; clients never supply an authoritative fingerprint or READY status.
CREATE FUNCTION public.claim_version_capture() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE job public.version_capture_jobs; v public.review_versions; token uuid := gen_random_uuid();
BEGIN
  SELECT j.* INTO job FROM public.version_capture_jobs j JOIN public.review_versions rv ON rv.id = j.version_id
    JOIN public.projects p ON p.id = rv.project_id
    WHERE j.completed_at IS NULL AND j.available_at <= now() AND (j.lease_until IS NULL OR j.lease_until < now())
      AND rv.state IN ('draft','in-review') AND NOT p.archived
    ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE public.version_capture_jobs SET lease_token = token, lease_until = now() + interval '10 minutes', attempts = attempts + 1 WHERE version_id = job.version_id;
  UPDATE public.review_versions SET baseline_status = 'CAPTURING', baseline_error = NULL WHERE id = job.version_id RETURNING * INTO v;
  RETURN jsonb_build_object('versionId', v.id, 'websiteUrl', v.website_url, 'pages', v.page_scope, 'leaseToken', token);
END;
$$;
CREATE FUNCTION public.finish_version_capture(target_version uuid, lease_token uuid, observations jsonb, failure text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.review_versions; p public.projects; job public.version_capture_jobs; digest text;
BEGIN
  SELECT * INTO v FROM public.review_versions WHERE id = target_version;
  SELECT * INTO p FROM public.projects WHERE id = v.project_id FOR UPDATE;
  SELECT * INTO v FROM public.review_versions WHERE id = target_version FOR UPDATE;
  SELECT * INTO job FROM public.version_capture_jobs WHERE version_id = target_version FOR UPDATE;
  IF job.lease_token IS DISTINCT FROM lease_token OR job.completed_at IS NOT NULL OR v.state NOT IN ('draft','in-review') THEN RETURN; END IF;
  IF v.connection_revision <> p.review_connection_revision OR v.website_url IS DISTINCT FROM p.website_url THEN failure := 'Project URL changed. Retry capture for this draft or create a new version.'; END IF;
  IF failure IS NULL AND (jsonb_typeof(observations) IS DISTINCT FROM 'array' OR
    jsonb_array_length(observations) <> cardinality(v.page_scope) OR EXISTS (
      SELECT 1 FROM unnest(v.page_scope) path WHERE NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(observations) o WHERE o ->> 'path' = path
          AND o ->> 'fingerprint' ~ '^[a-f0-9]{64}$' AND (o ->> 'status')::integer BETWEEN 200 AND 299)
    )) THEN failure := 'Capture did not cover every selected page.'; END IF;
  IF failure IS NOT NULL THEN
    UPDATE public.review_versions SET baseline_status = 'FAILED', baseline_error = left(failure,500) WHERE id = v.id;
    UPDATE public.version_capture_jobs SET lease_token = NULL, lease_until = NULL,
      available_at = now() + interval '1 minute' * attempts,
      completed_at = CASE WHEN attempts >= 3 THEN now() END WHERE version_id = v.id;
    RETURN;
  END IF;
  DELETE FROM public.version_pages WHERE version_id = v.id;
  INSERT INTO public.version_pages(version_id, page_path, observed_url, fingerprint, observed_at, http_status, assets, coverage)
    SELECT v.id, o ->> 'path', o ->> 'url', o ->> 'fingerprint', (o ->> 'observedAt')::timestamptz, (o ->> 'status')::integer,
      coalesce(o -> 'assets','[]'), coalesce(o ->> 'coverage','server-response')
    FROM jsonb_array_elements(observations) o;
  SELECT encode(sha256(convert_to(string_agg(page_path || ':' || fingerprint, E'\n' ORDER BY page_path),'UTF8')),'hex') INTO digest FROM public.version_pages WHERE version_id = v.id;
  UPDATE public.review_versions SET baseline_status = 'READY', baseline_error = NULL, baseline_digest = digest,
    captured_at = now(), revision = revision + 1, updated_at = now() WHERE id = v.id;
  UPDATE public.version_capture_jobs SET completed_at = now(), lease_token = NULL, lease_until = NULL WHERE version_id = v.id;
  -- The worker also passed the gateway's safe HTML rewrite probe. A connection
  -- success is persisted independently of the version's capture lifecycle.
  UPDATE public.projects SET status = 'READY', checked_at = now() WHERE id = p.id;
  IF v.ordinal = 1 AND v.state = 'draft' AND NOT EXISTS (
    SELECT 1 FROM public.review_versions WHERE project_id = p.id AND (is_current OR published_at IS NOT NULL)
  ) THEN
    UPDATE public.review_versions SET state = 'in-review', is_current = true, published_at = now() WHERE id = v.id;
    INSERT INTO public.version_events(project_id, version_id, action) VALUES (p.id, v.id, 'auto-published');
  END IF;
  INSERT INTO public.version_events(project_id, version_id, action) VALUES (p.id, v.id, 'captured');
END;
$$;

-- Enforce lifecycle on every write path, including direct REST, reactions,
-- attachments in replies, undo/redo, and old browser sessions.
CREATE FUNCTION public.guard_review_version_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE row_data jsonb; old_data jsonb; version uuid; project uuid; v public.review_versions; website text; connection bigint;
BEGIN
  row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF TG_OP = 'UPDATE' THEN
    old_data := to_jsonb(OLD);
    IF (row_data ->> 'project_id') IS DISTINCT FROM (old_data ->> 'project_id')
      OR (row_data ->> 'version_id') IS DISTINCT FROM (old_data ->> 'version_id')
      OR (row_data ->> 'version_key') IS DISTINCT FROM (old_data ->> 'version_key')
      OR (row_data ->> 'issue_id') IS DISTINCT FROM (old_data ->> 'issue_id')
      OR (row_data ->> 'source_issue_id') IS DISTINCT FROM (old_data ->> 'source_issue_id')
      OR (TG_TABLE_NAME = 'review_markups' AND row_data #>> '{payload,scope}' IS DISTINCT FROM old_data #>> '{payload,scope}')
    THEN RAISE EXCEPTION 'Version scope is immutable'; END IF;
  END IF;
  IF TG_TABLE_NAME IN ('comments','annotations') THEN
    SELECT i.version_id, i.project_id INTO version, project FROM public.issues i WHERE id = (row_data ->> 'issue_id')::uuid;
    IF NOT FOUND AND TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  ELSE
    project := (row_data ->> 'project_id')::uuid;
    version := CASE TG_TABLE_NAME WHEN 'review_markups' THEN split_part(row_data #>> '{payload,scope}', ':', 2)::uuid
      WHEN 'review_text_edits' THEN (row_data ->> 'version_key')::uuid ELSE (row_data ->> 'version_id')::uuid END;
  END IF;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.projects WHERE id = project) THEN RETURN OLD; END IF;
  SELECT website_url, review_connection_revision INTO website, connection FROM public.projects WHERE id = project AND NOT archived FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v FROM public.review_versions WHERE id = version AND project_id = project;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
  IF TG_TABLE_NAME = 'issues' AND NOT (row_data ->> 'page_path' = ANY(v.page_scope)) THEN
    RAISE EXCEPTION 'Page is outside the version scope';
  END IF;
  IF TG_TABLE_NAME = 'issues' AND TG_OP = 'INSERT' AND row_data ->> 'source_issue_id' IS NOT NULL AND (
    NOT public.owns_review_project(project) OR NOT EXISTS (
      SELECT 1 FROM public.issues i WHERE i.id = (row_data ->> 'source_issue_id')::uuid
        AND i.project_id = project AND i.version_id <> version AND i.status <> 'done'
    )) THEN RAISE EXCEPTION 'Invalid carry-forward source'; END IF;
  -- A carry-forward insert is allowed into an owner's draft; anchors and replies
  -- are deliberately absent. All subsequent writes wait until publication.
  IF TG_TABLE_NAME = 'issues' AND TG_OP = 'INSERT' AND v.state = 'draft'
    AND row_data ->> 'source_issue_id' IS NOT NULL AND public.owns_review_project(project)
    AND EXISTS (SELECT 1 FROM public.issues i WHERE i.id = (row_data ->> 'source_issue_id')::uuid
      AND i.project_id = project AND i.version_id <> version AND i.status <> 'done') THEN
    NEW.anchor_data := NULL; NEW.area_data := NULL; NEW.status := 'new'; RETURN NEW;
  END IF;
  IF NOT v.is_current OR v.state <> 'in-review' OR v.baseline_status <> 'READY' THEN
    RAISE EXCEPTION 'VERSION_READ_ONLY: switch to the current review version' USING ERRCODE = 'P0002';
  END IF;
  IF v.connection_revision <> connection OR v.website_url IS DISTINCT FROM website THEN RAISE EXCEPTION 'VERSION_BASELINE_CHANGED: create a new version' USING ERRCODE = 'P0002'; END IF;
  IF TG_TABLE_NAME = 'change_drafts' AND row_data ->> 'issue_id' IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.issues WHERE id = (row_data ->> 'issue_id')::uuid AND version_id = version AND project_id = project
  ) THEN RAISE EXCEPTION 'Proposal issue is outside this version'; END IF;
  IF TG_TABLE_NAME IN ('issues','review_text_edits','change_drafts') AND NOT (row_data ->> 'page_path' = ANY(v.page_scope)) THEN
    RAISE EXCEPTION 'Page is outside the version scope';
  END IF;
  IF TG_TABLE_NAME = 'review_markups' AND NOT (substring(row_data #>> '{payload,scope}' FROM length(project::text || ':' || version::text || ':') + 1) = ANY(v.page_scope)) THEN
    RAISE EXCEPTION 'Page is outside the version scope';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
DO $$ DECLARE tab text; BEGIN
  FOREACH tab IN ARRAY ARRAY['issues','comments','annotations','change_drafts','review_markups','review_text_edits'] LOOP
    EXECUTE format('CREATE TRIGGER guard_review_version_write BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_review_version_write()', tab);
  END LOOP;
END $$;

CREATE FUNCTION public.carry_review_issues(target_version uuid, source_ids uuid[], expected_revision integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.review_versions; source public.issues; copied integer := 0; affected integer;
BEGIN
  SELECT * INTO v FROM public.review_versions WHERE id = target_version;
  IF NOT FOUND OR NOT public.owns_review_project(v.project_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.projects WHERE id = v.project_id FOR UPDATE;
  SELECT * INTO v FROM public.review_versions WHERE id = target_version FOR UPDATE;
  IF v.state <> 'draft' OR v.revision <> expected_revision THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
  IF coalesce(cardinality(source_ids),0) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Select 1 to 200 issues'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(source_ids) u(source_id) WHERE NOT EXISTS (
    SELECT 1 FROM public.issues i WHERE i.id = u.source_id AND i.project_id = v.project_id AND i.version_id <> v.id
      AND i.status <> 'done' AND i.page_path = ANY(v.page_scope)
  )) THEN RAISE EXCEPTION 'Source issues must be open and inside the target page scope'; END IF;
  FOR source IN SELECT * FROM public.issues WHERE id = ANY(source_ids) LOOP
    INSERT INTO public.issues(project_id, version_id, source_issue_id, code, title, description, page_path, status,
      priority, category, type, author_id, author, assignee_id, tags, dev_notes)
    VALUES (v.project_id, v.id, source.id, '#0', source.title, source.description, source.page_path, 'new',
      source.priority, source.category, source.type, auth.uid(), source.author, source.assignee_id, source.tags, source.dev_notes)
    ON CONFLICT (version_id, source_issue_id) WHERE source_issue_id IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS affected = ROW_COUNT; copied := copied + affected;
  END LOOP;
  INSERT INTO public.version_events(project_id, version_id, actor_id, action, detail)
    VALUES (v.project_id, v.id, auth.uid(), 'carried-forward', jsonb_build_object('sourceIds', source_ids, 'count', copied));
  RETURN copied;
END;
$$;

-- Approval records may not be reassigned by direct REST writes. Version-bound
-- approval RPCs are installed separately; preserve all historical decisions.
REVOKE INSERT, UPDATE, DELETE ON public.approval_invitations FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.owns_review_project(uuid), public.can_read_review_version(uuid),
  public.initialize_review_version(), public.revise_review_connection(), public.guard_review_version_write(),
  public.create_review_version(uuid,text,text,text[],uuid),
  public.change_review_version(uuid,integer,text,uuid,text,text,text[]),
  public.carry_review_issues(uuid,uuid[],integer), public.claim_version_capture(),
  public.finish_version_capture(uuid,uuid,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owns_review_project(uuid), public.can_read_review_version(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_review_version(uuid,text,text,text[],uuid),
  public.change_review_version(uuid,integer,text,uuid,text,text,text[]), public.carry_review_issues(uuid,uuid[],integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_version_capture(), public.finish_version_capture(uuid,uuid,jsonb,text) TO service_role;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'review_versions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.review_versions;
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
