/*
  # Fix RLS infinite recursion in workspace/project policies

  ## Problem
  PostgreSQL error 42P17 ("infinite recursion detected in policy for relation workspaces")
  occurred because the `workspaces` SELECT policy checked `workspace_members`, while the
  `workspace_members` SELECT policy checked `workspaces` — creating an unbounded recursive
  loop at query time.

  ## Fix
  Introduces standalone SECURITY DEFINER helper functions that read the underlying tables
  with the function owner's privileges (bypassing the RLS policies on those tables), which
  breaks the recursion safely and improves performance by avoiding repeated policy
  evaluation.

  ## New functions
  1. `is_workspace_owner(ws_id)` — true if the current user owns the workspace.
  2. `is_workspace_member(ws_id)` — true if the current user is a member of the workspace.
  3. `is_workspace_accessible(ws_id)` — true if the current user owns OR is a member.
  4. `can_edit_project(p_id)` — true if the current user is a member of the project's
     workspace (and therefore allowed to edit the project and its sub-resources).

  ## Policy changes
  - Drops the old recursive policies on `workspaces`, `workspace_members`, `projects`,
    `project_members`, `review_versions`, `project_pages`, and `issues`.
  - Recreates them using the new helper functions, so the policies no longer reference
    each other's tables directly.

  ## Security
  - The helper functions are SECURITY DEFINER with `search_path = public`, so they run
    with the function owner's privileges and are not subject to RLS on the tables they
    read. They are read-only (STABLE) and only expose a boolean result.
  - Ownership and membership checks are preserved exactly as before; only the
    implementation changes.
*/

-- ============================================================
-- PART 1: SECURITY DEFINER HELPER FUNCTIONS (BREAK RECURSION)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_workspace_owner(ws_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces WHERE id = ws_id AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members WHERE workspace_id = ws_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_accessible(ws_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces WHERE id = ws_id AND owner_id = auth.uid()
    UNION
    SELECT 1 FROM public.workspace_members WHERE workspace_id = ws_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_project(p_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.projects p
    JOIN public.workspace_members wm ON wm.workspace_id = p.workspace_id
    WHERE p.id = p_id AND wm.user_id = auth.uid()
  );
$$;

-- ============================================================
-- PART 2: DROP OLD RECURSIVE POLICIES
-- ============================================================
DROP POLICY IF EXISTS "workspaces_select_member" ON public.workspaces;
DROP POLICY IF EXISTS "workspace_members_select" ON public.workspace_members;
DROP POLICY IF EXISTS "projects_select" ON public.projects;
DROP POLICY IF EXISTS "projects_insert" ON public.projects;
DROP POLICY IF EXISTS "projects_update" ON public.projects;
DROP POLICY IF EXISTS "projects_delete" ON public.projects;
DROP POLICY IF EXISTS "project_members_modify" ON public.project_members;
DROP POLICY IF EXISTS "review_versions_modify" ON public.review_versions;
DROP POLICY IF EXISTS "project_pages_modify" ON public.project_pages;
DROP POLICY IF EXISTS "issues_delete" ON public.issues;

-- ============================================================
-- PART 3: RECREATE NON-RECURSIVE POLICIES
-- ============================================================

-- 3.1 Workspaces Policy
CREATE POLICY "workspaces_select_member" ON public.workspaces FOR SELECT
  TO authenticated USING (
    owner_id = auth.uid() OR public.is_workspace_member(id)
  );

-- 3.2 Workspace Members Policy
CREATE POLICY "workspace_members_select" ON public.workspace_members FOR SELECT
  TO authenticated USING (
    user_id = auth.uid() OR public.is_workspace_owner(workspace_id)
  );

-- 3.3 Projects Policies
CREATE POLICY "projects_select" ON public.projects FOR SELECT
  TO authenticated, anon USING (
    token IS NOT NULL OR public.is_workspace_accessible(workspace_id)
  );

CREATE POLICY "projects_insert" ON public.projects FOR INSERT
  TO authenticated WITH CHECK (
    public.is_workspace_accessible(workspace_id)
  );

CREATE POLICY "projects_update" ON public.projects FOR UPDATE
  TO authenticated USING (
    public.is_workspace_accessible(workspace_id)
  );

CREATE POLICY "projects_delete" ON public.projects FOR DELETE
  TO authenticated USING (
    public.is_workspace_owner(workspace_id)
  );

-- 3.4 Project Sub-Tables Policies
CREATE POLICY "project_members_modify" ON public.project_members FOR ALL
  TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "review_versions_modify" ON public.review_versions FOR ALL
  TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "project_pages_modify" ON public.project_pages FOR ALL
  TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "issues_delete" ON public.issues FOR DELETE
  TO authenticated USING (public.can_edit_project(project_id));
