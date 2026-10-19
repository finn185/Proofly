/*
# Create Proofly core tables (projects, issues, comments)

1. Plain-English explanation
This migration creates the first version of the Proofly database. The app currently
stores its data in the browser's local storage; these tables give it a real,
persistent backend with the same shape so data survives across browsers and devices.

2. New Tables
- `projects`: one row per website under review.
  - `id` (uuid, primary key)
  - `name` (text, not null) — display name, e.g. "Glo Landing Page"
  - `slug` (text, not null) — URL-friendly identifier, unique per database
  - `website_url` (text, not null) — the public HTTPS site being reviewed
  - `is_custom` (boolean, not null, default true) — false for built-in sample sites
  - `status` (text, not null, default 'PROBING') — PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED
  - `check_message` (text) — human-readable result of the latest connection check
  - `checked_at` (timestamptz) — when the connection check last ran
  - `token` (text, unique) — the review link token used in /r/:token URLs
  - `archived` (boolean, not null, default false)
  - `created_at`, `updated_at` (timestamptz)

- `issues`: one row per feedback item on a project.
  - `id` (uuid, primary key)
  - `project_id` (uuid, references projects, ON DELETE CASCADE)
  - `version_id` (text, not null, default 'v1') — review version the issue belongs to
  - `code` (text, not null) — display number, e.g. "#1"
  - `title` (text, not null)
  - `page_path` (text, not null, default '/') — route on the reviewed site
  - `status` (text, not null, default 'new') — new | in-progress | in-review | done
  - `priority` (text, not null, default 'medium') — low | medium | high
  - `category` (text, not null, default 'style') — text | style | content | layout
  - `author` (text, not null) — display name of the reviewer
  - `created_at`, `updated_at` (timestamptz)

- `comments`: one row per message in an issue conversation.
  - `id` (uuid, primary key)
  - `issue_id` (uuid, references issues, ON DELETE CASCADE)
  - `author` (text, not null) — display name
  - `author_role` (text, not null, default 'guest') — guest | owner
  - `body` (text, not null)
  - `created_at` (timestamptz)

3. Security
- RLS is ENABLED on all three tables.
- This app has no sign-in screen yet, so all policies are scoped
  `TO anon, authenticated` — the anon-key client can read and write its own data.
  The canonical schema document (docs/DATABASE_SCHEMA.md §4) requires
  project-membership checks once real authentication is added; those
  stricter policies should replace these when auth is wired up.

4. Notes
- Deleting a project cascades to its issues and, in turn, their comments.
- No destructive operations; all statements use IF NOT EXISTS / drop-first for policies.
*/

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  website_url text NOT NULL,
  is_custom boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'PROBING'
    CHECK (status IN ('PROBING', 'READY', 'TEMPORARY_ERROR', 'UNSUPPORTED')),
  check_message text,
  checked_at timestamptz,
  token text UNIQUE,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version_id text NOT NULL DEFAULT 'v1',
  code text NOT NULL,
  title text NOT NULL,
  page_path text NOT NULL DEFAULT '/',
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in-progress', 'in-review', 'done')),
  priority text NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high')),
  category text NOT NULL DEFAULT 'style'
    CHECK (category IN ('text', 'style', 'content', 'layout')),
  author text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  author text NOT NULL,
  author_role text NOT NULL DEFAULT 'guest' CHECK (author_role IN ('guest', 'owner')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_issues_project ON issues(project_id);
CREATE INDEX IF NOT EXISTS idx_issues_project_status ON issues(project_id, status);
CREATE INDEX IF NOT EXISTS idx_comments_issue ON comments(issue_id);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_projects" ON projects;
CREATE POLICY "anon_select_projects" ON projects FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_projects" ON projects;
CREATE POLICY "anon_insert_projects" ON projects FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_projects" ON projects;
CREATE POLICY "anon_update_projects" ON projects FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_projects" ON projects;
CREATE POLICY "anon_delete_projects" ON projects FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_issues" ON issues;
CREATE POLICY "anon_select_issues" ON issues FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_issues" ON issues;
CREATE POLICY "anon_insert_issues" ON issues FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_issues" ON issues;
CREATE POLICY "anon_update_issues" ON issues FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_issues" ON issues;
CREATE POLICY "anon_delete_issues" ON issues FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_comments" ON comments;
CREATE POLICY "anon_select_comments" ON comments FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_comments" ON comments;
CREATE POLICY "anon_insert_comments" ON comments FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_comments" ON comments;
CREATE POLICY "anon_update_comments" ON comments FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_comments" ON comments;
CREATE POLICY "anon_delete_comments" ON comments FOR DELETE
TO anon, authenticated USING (true);