/*
  # Review link access — token-based public review + privacy controls

  ## Purpose
  Lets external reviewers open a shared review link (by token) and read a project's
  issues, comments, annotations, versions, pages, drafts, activity, and approval
  invitations — WITHOUT exposing private project data to anonymous callers.

  ## New SECURITY DEFINER helper functions
  1. `review_project_metadata(message text)` — safely parses a project's
     `check_message` JSON. Returns `{}` if the column is not valid JSON. Used to
     read privacy flags such as `isPrivate` and the `previousTokens` list.
  2. `is_project_reviewer(project_id uuid)` — true if the current user is the
     project owner, the workspace owner, a workspace member, or an active/invited
     project member (matched by user_id OR by email in the JWT).
  3. `can_read_review_project(project_id uuid)` — true if the caller is a reviewer
     OR the project has a non-null token, is not archived, and is not marked
     `isPrivate` in `check_message`.
  4. `can_read_review_issue(issue_id uuid)` — true if the issue's project is
     readable by the caller.
  5. `resolve_review_link(review_token text)` — resolves a review link token to a
     status + project row. Returns one of: `allowed`, `not_found`, `revoked`,
     `invalid_link`, `auth_required`, `forbidden`, `archived`.

  ## Grants / Revokes
  - All five functions are executable by `anon` and `authenticated` only. PUBLIC
    execute is revoked.

  ## Policy changes
  - Replaces `projects_select` with a policy that calls `can_read_review_project`.
  - Adds a RESTRICTIVE `review_access` policy on every review-related table
    (project_members, review_versions, project_pages, issues, annotations,
    comments, change_drafts, activity_events, approval_invitations). Because
    RESTRICTIVE policies are AND-ed with the existing permissive policies, they
    tighten access without removing the existing owner/member write paths.

  ## Notes
  1. Transaction control statements (BEGIN/COMMIT) from the source file are
     omitted — `apply_migration` does not permit them. The statements are
     otherwise identical.
  2. `NOTIFY pgrst, 'reload schema'` is kept so PostgREST picks up the new
     functions immediately.
*/

-- Resolve client review links without exposing private project data to the caller.
CREATE OR REPLACE FUNCTION public.review_project_metadata(message text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE metadata jsonb;
BEGIN
  metadata := message::jsonb;
  IF jsonb_typeof(metadata) = 'object' THEN RETURN metadata; END IF;
  RETURN '{}'::jsonb;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_project_reviewer(project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id = project_id AND (
      p.owner_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = p.workspace_id AND w.owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.workspace_members wm WHERE wm.workspace_id = p.workspace_id AND wm.user_id = auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.project_members pm WHERE pm.project_id = p.id
          AND pm.status IN ('active', 'invited')
          AND (pm.user_id = auth.uid() OR (
            pm.user_id IS NULL AND nullif(auth.jwt() ->> 'email', '') IS NOT NULL
            AND lower(pm.email) = lower(auth.jwt() ->> 'email')
          ))
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_review_project(project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_project_reviewer(project_id) OR EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id = project_id
      AND p.token IS NOT NULL AND NOT p.archived
      AND coalesce(public.review_project_metadata(p.check_message) ->> 'isPrivate', 'false') <> 'true'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_review_issue(issue_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.issues i WHERE i.id = issue_id AND public.can_read_review_project(i.project_id));
$$;

CREATE OR REPLACE FUNCTION public.resolve_review_link(review_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE project public.projects%ROWTYPE;
BEGIN
  IF review_token IS NULL OR review_token !~ '^[a-zA-Z0-9_-]{1,128}$' THEN
    RETURN jsonb_build_object('status', 'invalid_link');
  END IF;

  SELECT p.* INTO project FROM public.projects p WHERE p.token = review_token;
  IF NOT FOUND THEN
    IF EXISTS (
      SELECT 1 FROM public.projects p
      WHERE jsonb_typeof(public.review_project_metadata(p.check_message) -> 'previousTokens') = 'array'
        AND (public.review_project_metadata(p.check_message) -> 'previousTokens') ? review_token
    ) THEN
      RETURN jsonb_build_object('status', 'revoked');
    END IF;
    RETURN jsonb_build_object('status', 'not_found');
  END IF;

  IF coalesce(public.review_project_metadata(project.check_message) ->> 'isPrivate', 'false') = 'true' THEN
    IF auth.uid() IS NULL THEN RETURN jsonb_build_object('status', 'auth_required'); END IF;
    IF NOT public.is_project_reviewer(project.id) THEN RETURN jsonb_build_object('status', 'forbidden'); END IF;
  END IF;
  IF project.archived THEN RETURN jsonb_build_object('status', 'archived'); END IF;

  RETURN jsonb_build_object('status', 'allowed', 'project', to_jsonb(project));
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_review_link(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_project_metadata(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_project_reviewer(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_review_project(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_review_issue(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_review_link(text), public.review_project_metadata(text),
  public.is_project_reviewer(uuid), public.can_read_review_project(uuid), public.can_read_review_issue(uuid)
  TO anon, authenticated;

DROP POLICY IF EXISTS "projects_select" ON public.projects;
CREATE POLICY "projects_select" ON public.projects FOR SELECT TO authenticated, anon
  USING (public.can_read_review_project(id));

-- Restrictive policies also constrain existing permissive ALL policies; adding
-- another permissive SELECT policy alone would leave the old policies open.
CREATE POLICY "review_access" ON public.project_members AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.is_project_reviewer(project_id)) WITH CHECK (public.is_project_reviewer(project_id));
CREATE POLICY "review_access" ON public.review_versions AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
CREATE POLICY "review_access" ON public.project_pages AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
CREATE POLICY "review_access" ON public.issues AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
CREATE POLICY "review_access" ON public.annotations AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_issue(issue_id)) WITH CHECK (public.can_read_review_issue(issue_id));
CREATE POLICY "review_access" ON public.comments AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_issue(issue_id)) WITH CHECK (public.can_read_review_issue(issue_id));
CREATE POLICY "review_access" ON public.change_drafts AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
CREATE POLICY "review_access" ON public.activity_events AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.can_read_review_project(project_id)) WITH CHECK (public.can_read_review_project(project_id));
CREATE POLICY "review_access" ON public.approval_invitations AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (public.is_project_reviewer(project_id)) WITH CHECK (public.is_project_reviewer(project_id));

NOTIFY pgrst, 'reload schema';
