-- Migration: 20261020040000_simplify_version_lifecycle.sql
-- Simplifies version lifecycle:
-- 1. Marks all existing versions as READY so review is never blocked.
-- 2. Sets default baseline_status to READY for all review versions.
-- 3. Makes initialize_review_version() create V1 as 'in-review' (published) immediately upon project creation.
-- 4. Removes crawler / baseline_status dependencies from change_review_version(publish).
-- 5. Simplifies guard_review_version_write() so feedback is allowed whenever the version is active (in-review), without baseline crawler or pageScope blocking.

UPDATE public.review_versions 
SET baseline_status = 'READY' 
WHERE baseline_status <> 'READY';

UPDATE public.review_versions 
SET state = 'in-review', is_current = true, published_at = coalesce(published_at, now())
WHERE ordinal = 1 AND state = 'draft';

ALTER TABLE public.review_versions 
  ALTER COLUMN baseline_status SET DEFAULT 'READY';

CREATE OR REPLACE FUNCTION public.initialize_review_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE version uuid; entry_path text;
BEGIN
  entry_path := coalesce(nullif(substring(NEW.website_url FROM '^https?://[^/?#]+(/[^?#]*)'),''),'/');
  INSERT INTO public.review_versions(project_id, ordinal, title, state, is_current, website_url, page_scope, created_by, connection_revision, baseline_status, published_at)
    VALUES (NEW.id, 1, 'Version 1', 'in-review', true, NEW.website_url, ARRAY[entry_path], NEW.owner_id, NEW.review_connection_revision, 'READY', now()) RETURNING id INTO version;
  INSERT INTO public.project_pages(project_id, pathname, title) VALUES (NEW.id, entry_path, 'Entry page') ON CONFLICT DO NOTHING;
  INSERT INTO public.version_events(project_id, version_id, actor_id, action) VALUES (NEW.id, version, auth.uid(), 'created');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.change_review_version(target_version uuid, expected_revision integer, action text,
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
    IF length(trim(title)) NOT BETWEEN 1 AND 120 OR title IS NULL OR length(coalesce(notes,'')) > 5000 THEN 
      RAISE EXCEPTION 'Invalid title or notes'; 
    END IF;
    UPDATE public.review_versions SET title = trim(change_review_version.title), notes = coalesce(change_review_version.notes,''),
      page_scope = coalesce(pages, v.page_scope), revision = revision + 1, updated_at = now() WHERE id = v.id;
  ELSIF action = 'publish' THEN
    SELECT id INTO current_id FROM public.review_versions WHERE project_id = p.id AND is_current;
    IF current_id IS DISTINCT FROM expected_current THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
    UPDATE public.review_versions SET is_current = false, state = 'closed', closed_at = coalesce(closed_at,now()),
      revision = revision + 1, updated_at = now() WHERE project_id = p.id AND is_current;
    UPDATE public.approval_invitations SET status = 'expired' WHERE project_id = p.id AND status = 'pending';
    UPDATE public.review_versions SET is_current = true, state = 'in-review', baseline_status = 'READY', published_at = now(), revision = revision + 1, updated_at = now() WHERE id = v.id;
  ELSIF action = 'close' THEN
    IF v.state <> 'in-review' THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
    UPDATE public.review_versions SET state = 'closed', closed_at = now(), revision = revision + 1, updated_at = now() WHERE id = v.id;
    UPDATE public.approval_invitations SET status = 'expired' WHERE version_id = v.id AND status = 'pending';
  ELSIF action = 'archive' THEN
    IF v.state NOT IN ('draft','closed') THEN RAISE EXCEPTION 'Close this version before archiving'; END IF;
    UPDATE public.review_versions SET state = 'archived', is_current = false, revision = revision + 1, updated_at = now() WHERE id = v.id;
  ELSE RAISE EXCEPTION 'Unknown version action'; END IF;
  INSERT INTO public.version_events(project_id, version_id, actor_id, action) VALUES (p.id, v.id, auth.uid(), action);
END;
$$;

-- Simplify write protection trigger so active review versions can receive comments directly
CREATE OR REPLACE FUNCTION public.guard_review_version_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE row_data jsonb; old_data jsonb; version uuid; project uuid; v public.review_versions;
BEGIN
  row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF TG_OP = 'UPDATE' THEN
    old_data := to_jsonb(OLD);
    IF (row_data ->> 'project_id') IS DISTINCT FROM (old_data ->> 'project_id')
      OR (row_data ->> 'version_id') IS DISTINCT FROM (old_data ->> 'version_id')
      OR (row_data ->> 'version_key') IS DISTINCT FROM (old_data ->> 'version_key')
      OR (row_data ->> 'issue_id') IS DISTINCT FROM (old_data ->> 'issue_id')
      OR (row_data ->> 'source_issue_id') IS DISTINCT FROM (old_data ->> 'source_issue_id')
    THEN RAISE EXCEPTION 'Version scope is immutable'; END IF;
  END IF;
  IF TG_TABLE_NAME IN ('comments','annotations') THEN
    SELECT i.project_id, i.version_id INTO project, version FROM public.issues i WHERE i.id = (row_data ->> 'issue_id')::uuid;
  ELSE
    project := (row_data ->> 'project_id')::uuid;
    version := CASE TG_TABLE_NAME WHEN 'review_markups' THEN split_part(row_data #>> '{payload,scope}', ':', 2)::uuid
      WHEN 'review_text_edits' THEN (row_data ->> 'version_key')::uuid ELSE (row_data ->> 'version_id')::uuid END;
  END IF;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.projects WHERE id = project) THEN RETURN OLD; END IF;
  SELECT * INTO v FROM public.review_versions WHERE id = version AND project_id = project;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERSION_CONFLICT' USING ERRCODE = 'P0002'; END IF;
  
  -- Version is read-only ONLY if it is closed or archived
  IF v.state IN ('closed', 'archived') THEN
    RAISE EXCEPTION 'VERSION_READ_ONLY: this version is closed' USING ERRCODE = 'P0002';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
