/*
  # PROOFLY — SỬA LỖI ĐỆ QUY RLS POLICIES (MIGRATION MỚI)
  
  Mục đích:
  - Khắc phục lỗi PostgreSQL 42P17 ("infinite recursion detected in policy for relation workspaces")
  - Khi workspaces SELECT kiểm tra workspace_members, và workspace_members SELECT kiểm tra workspaces, gây ra đệ quy vô tận.
  - Sử dụng các hàm SECURITY DEFINER độc lập để phá vỡ vòng lặp đệ quy một cách an toàn và tối ưu hiệu năng.
*/

-- 1. TẠO CÁC HÀM HELPER VỚI QUYỀN SECURITY DEFINER ĐỂ TRÁNH ĐỆ QUY RLS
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

-- 2. XÓA CÁC POLICY CŨ GÂY ĐỆ QUY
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

-- 3. TÁI TẠO CÁC POLICY KHÔNG ĐỆ QUY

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
