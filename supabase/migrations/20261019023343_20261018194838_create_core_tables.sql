/*
  # PROOFLY — FULL DATABASE SCHEMA (BOLT CLOUD / SUPABASE)

  Recreates the complete 13-table schema for the Proofly review platform.
  This is a CLEAN RESET: drops all existing tables, functions, and triggers,
  then rebuilds them from scratch.

  ## Tables
  1. profiles — User accounts, linked to auth.users
  2. workspaces — Multi-tenant workspaces
  3. workspace_members — Workspace membership (owner/admin/member)
  4. projects — Website review projects with review-link tokens and probing status
  5. project_members — Project members (owner/admin/reviewer/client/approver)
  6. review_versions — Review rounds/versions (V1, V2, V3...)
  7. project_pages — Audited sub-pages/routes within a site
  8. issues — Feedback items, UI bugs, pinned/area locations
  9. annotations — Markup drawings (arrows, rectangles, pen, highlight)
  10. comments — Threaded discussion on issues with attachments
  11. change_drafts — Inspect Studio text/style proposals (before/after)
  12. activity_events — Project activity timeline
  13. approval_invitations — Standalone approval invitations with independent tokens

  ## Auth integration
  - `handle_new_user()` trigger on `auth.users` creates a profile + default
    workspace + workspace owner membership on sign-up.

  ## Security
  - RLS enabled on every table.
  - Public review-link tables (issues, comments, annotations, etc.) are readable
    by `anon, authenticated` because review links are token-based and shared.
  - Workspace-scoped admin operations are restricted to workspace members.

  ## Notes
  1. Destructive reset — all existing tables are dropped with CASCADE.
  2. The auth trigger is dropped and recreated to ensure a clean state.
  3. Indexes are created with IF NOT EXISTS for idempotency.
*/

-- ============================================================
-- PART 1: CLEAN RESET — DROP ALL EXISTING TABLES, FUNCTIONS, TRIGGERS
-- ============================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

DROP TABLE IF EXISTS public.approval_invitations CASCADE;
DROP TABLE IF EXISTS public.activity_events CASCADE;
DROP TABLE IF EXISTS public.change_drafts CASCADE;
DROP TABLE IF EXISTS public.comments CASCADE;
DROP TABLE IF EXISTS public.annotations CASCADE;
DROP TABLE IF EXISTS public.issues CASCADE;
DROP TABLE IF EXISTS public.project_pages CASCADE;
DROP TABLE IF EXISTS public.review_versions CASCADE;
DROP TABLE IF EXISTS public.project_members CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.workspace_members CASCADE;
DROP TABLE IF EXISTS public.workspaces CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- ============================================================
-- PART 2: PROFILES + AUTO-PROVISIONING ON SIGN-UP
-- ============================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE,
  name text,
  avatar_url text,
  auth_provider text DEFAULT 'email',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 3: WORKSPACES & WORKSPACE_MEMBERS (MULTI-TENANCY)
-- ============================================================
CREATE TABLE public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'My Workspace',
  slug text NOT NULL UNIQUE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);

-- Auto-create Profile + default Workspace + owner membership on email sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_name text;
  v_workspace_id uuid;
  v_base_slug text;
BEGIN
  v_name := COALESCE(
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, name, auth_provider, created_at, updated_at)
  VALUES (NEW.id, NEW.email, v_name, 'email', NOW(), NOW())
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email, name = COALESCE(EXCLUDED.name, profiles.name), updated_at = NOW();

  v_base_slug := LOWER(REGEXP_REPLACE(v_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || SUBSTRING(NEW.id::text, 1, 6);

  INSERT INTO public.workspaces (name, slug, owner_id)
  VALUES (v_name || '''s Workspace', v_base_slug, NEW.id)
  RETURNING id INTO v_workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace_id, NEW.id, 'owner');

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- PART 4: PROJECTS & PROJECT MEMBERS
-- ============================================================
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  website_url text NOT NULL,
  is_custom boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'PROBING'
    CHECK (status IN ('PROBING', 'READY', 'TEMPORARY_ERROR', 'UNSUPPORTED')),
  check_message text,
  checked_at timestamptz,
  token text UNIQUE,
  preview_image_url text,
  pinned boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  role text NOT NULL DEFAULT 'reviewer'
    CHECK (role IN ('owner', 'admin', 'reviewer', 'client', 'approver')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'invited')),
  avatar_color text DEFAULT '#087BFF',
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, email)
);

-- ============================================================
-- PART 5: REVIEW VERSIONS (V1, V2, V3...)
-- ============================================================
CREATE TABLE public.review_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  ordinal integer NOT NULL DEFAULT 1,
  title text NOT NULL DEFAULT 'Version 1',
  notes text,
  state text NOT NULL DEFAULT 'in-review'
    CHECK (state IN ('draft', 'in-review', 'closed', 'archived')),
  is_current boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, ordinal)
);

-- ============================================================
-- PART 6: PROJECT PAGES (AUDITED ROUTES)
-- ============================================================
CREATE TABLE public.project_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  pathname text NOT NULL DEFAULT '/',
  title text,
  canonical_url text,
  last_checked timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, pathname)
);

-- ============================================================
-- PART 7: ISSUES (FEEDBACK / UI PROBLEMS)
-- ============================================================
CREATE TABLE public.issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.review_versions(id) ON DELETE SET NULL,
  code text NOT NULL,
  title text NOT NULL,
  description text,
  page_path text NOT NULL DEFAULT '/',
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in-progress', 'in-review', 'done', 'reopened')),
  priority text NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  category text NOT NULL DEFAULT 'style'
    CHECK (category IN ('text', 'style', 'content', 'layout', 'bug', 'feature')),
  type text DEFAULT 'Bug'
    CHECK (type IN ('Incident', 'Problem', 'Question', 'Bug')),
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author text NOT NULL,
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  anchor_data jsonb,
  area_data jsonb,
  client_device_info jsonb,
  tags text[] DEFAULT '{}',
  dev_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 8: ANNOTATIONS (MARKUP DRAWINGS)
-- ============================================================
CREATE TABLE public.annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  kind text NOT NULL
    CHECK (kind IN ('arrow', 'rectangle', 'circle', 'pen', 'highlight')),
  color text DEFAULT '#087BFF',
  x double precision NOT NULL DEFAULT 0,
  y double precision NOT NULL DEFAULT 0,
  w double precision NOT NULL DEFAULT 0,
  h double precision NOT NULL DEFAULT 0,
  points jsonb DEFAULT '[]',
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 9: COMMENTS (ISSUE DISCUSSION + ATTACHMENTS)
-- ============================================================
CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author text NOT NULL,
  author_role text NOT NULL DEFAULT 'guest'
    CHECK (author_role IN ('guest', 'owner', 'reviewer', 'admin', 'client', 'approver')),
  body text NOT NULL,
  attachments jsonb DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);

-- ============================================================
-- PART 10: CHANGE DRAFTS (INSPECT STUDIO TEXT/STYLE PROPOSALS)
-- ============================================================
CREATE TABLE public.change_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.review_versions(id) ON DELETE SET NULL,
  issue_id uuid REFERENCES public.issues(id) ON DELETE SET NULL,
  page_path text NOT NULL DEFAULT '/',
  kind text NOT NULL CHECK (kind IN ('text', 'style')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  title text NOT NULL,
  property_name text,
  before_val text,
  after_val text,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 11: ACTIVITY EVENTS (PROJECT TIMELINE)
-- ============================================================
CREATE TABLE public.activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor text NOT NULL,
  kind text NOT NULL
    CHECK (kind IN ('issue-created', 'comment', 'status', 'proposal', 'version', 'approval', 'team', 'project')),
  summary text NOT NULL,
  detail text,
  href text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 12: APPROVAL INVITATIONS (STANDALONE APPROVER INVITES)
-- ============================================================
CREATE TABLE public.approval_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  issue_id uuid REFERENCES public.issues(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.review_versions(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  decision_reason text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- PART 13: PERFORMANCE INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_workspace ON public.projects(workspace_id);
CREATE INDEX IF NOT EXISTS idx_projects_token ON public.projects(token);
CREATE INDEX IF NOT EXISTS idx_project_members_project ON public.project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_review_versions_project ON public.review_versions(project_id);
CREATE INDEX IF NOT EXISTS idx_project_pages_project ON public.project_pages(project_id);
CREATE INDEX IF NOT EXISTS idx_issues_project ON public.issues(project_id);
CREATE INDEX IF NOT EXISTS idx_issues_version ON public.issues(version_id);
CREATE INDEX IF NOT EXISTS idx_issues_project_status ON public.issues(project_id, status);
CREATE INDEX IF NOT EXISTS idx_annotations_issue ON public.annotations(issue_id);
CREATE INDEX IF NOT EXISTS idx_comments_issue ON public.comments(issue_id);
CREATE INDEX IF NOT EXISTS idx_change_drafts_project ON public.change_drafts(project_id);
CREATE INDEX IF NOT EXISTS idx_activity_events_project ON public.activity_events(project_id);
CREATE INDEX IF NOT EXISTS idx_approval_invitations_token ON public.approval_invitations(token);

-- ============================================================
-- PART 14: ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_invitations ENABLE ROW LEVEL SECURITY;

-- 14.1 Profiles Policies
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- 14.2 Workspaces Policies
CREATE POLICY "workspaces_select_member" ON public.workspaces FOR SELECT
  TO authenticated USING (
    owner_id = auth.uid() OR id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid())
  );
CREATE POLICY "workspaces_insert_own" ON public.workspaces FOR INSERT
  TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "workspaces_update_owner" ON public.workspaces FOR UPDATE
  TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "workspaces_delete_owner" ON public.workspaces FOR DELETE
  TO authenticated USING (owner_id = auth.uid());

-- 14.3 Workspace Members Policies
CREATE POLICY "workspace_members_select" ON public.workspace_members FOR SELECT
  TO authenticated USING (
    user_id = auth.uid() OR workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
  );

-- 14.4 Projects Policies
CREATE POLICY "projects_select" ON public.projects FOR SELECT
  TO authenticated, anon USING (
    token IS NOT NULL OR workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid())
  );
CREATE POLICY "projects_insert" ON public.projects FOR INSERT
  TO authenticated WITH CHECK (
    workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid())
  );
CREATE POLICY "projects_update" ON public.projects FOR UPDATE
  TO authenticated USING (
    workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid())
  );
CREATE POLICY "projects_delete" ON public.projects FOR DELETE
  TO authenticated USING (
    workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
  );

-- 14.5 Project Members Policies
CREATE POLICY "project_members_select" ON public.project_members FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "project_members_modify" ON public.project_members FOR ALL
  TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  );

-- 14.6 Review Versions Policies
CREATE POLICY "review_versions_select" ON public.review_versions FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "review_versions_modify" ON public.review_versions FOR ALL
  TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  );

-- 14.7 Project Pages Policies
CREATE POLICY "project_pages_select" ON public.project_pages FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "project_pages_modify" ON public.project_pages FOR ALL
  TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  );

-- 14.8 Issues Policies
CREATE POLICY "issues_select" ON public.issues FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "issues_insert" ON public.issues FOR INSERT
  TO authenticated, anon WITH CHECK (true);
CREATE POLICY "issues_update" ON public.issues FOR UPDATE
  TO authenticated, anon USING (true);
CREATE POLICY "issues_delete" ON public.issues FOR DELETE
  TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE workspace_id IN (SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()))
  );

-- 14.9 Annotations Policies
CREATE POLICY "annotations_select" ON public.annotations FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "annotations_modify" ON public.annotations FOR ALL
  TO authenticated, anon USING (true);

-- 14.10 Comments Policies
CREATE POLICY "comments_select" ON public.comments FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "comments_insert" ON public.comments FOR INSERT
  TO authenticated, anon WITH CHECK (true);
CREATE POLICY "comments_delete" ON public.comments FOR DELETE
  TO authenticated USING (
    author_id = auth.uid() OR issue_id IN (
      SELECT i.id FROM public.issues i
      JOIN public.projects p ON p.id = i.project_id
      JOIN public.workspace_members wm ON wm.workspace_id = p.workspace_id
      WHERE wm.user_id = auth.uid()
    )
  );

-- 14.11 Change Drafts Policies
CREATE POLICY "change_drafts_select" ON public.change_drafts FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "change_drafts_modify" ON public.change_drafts FOR ALL
  TO authenticated, anon USING (true);

-- 14.12 Activity Events Policies
CREATE POLICY "activity_events_select" ON public.activity_events FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "activity_events_insert" ON public.activity_events FOR INSERT
  TO authenticated, anon WITH CHECK (true);

-- 14.13 Approval Invitations Policies
CREATE POLICY "approval_invitations_select" ON public.approval_invitations FOR SELECT
  TO authenticated, anon USING (true);
CREATE POLICY "approval_invitations_modify" ON public.approval_invitations FOR ALL
  TO authenticated, anon USING (true);
