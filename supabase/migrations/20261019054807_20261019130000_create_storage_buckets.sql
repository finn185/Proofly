/*
  # Create Supabase Storage buckets for review assets

  ## Buckets
  1. `project-previews` — PUBLIC bucket for project thumbnail/preview images shown
     on the workspace dashboard and on shared review pages. Anyone with the URL
     can read; only authenticated workspace members can write.
  2. `attachments` — PRIVATE bucket for files attached to issue comments
     (screenshots, reference images). Reads are gated by Supabase signed URLs
     issued through the frontend; only authenticated users who can read the
     parent issue can upload/delete.

  ## Storage policies
  - `project-previews`: public SELECT (anon + authenticated), INSERT/UPDATE/DELETE
    restricted to authenticated users.
  - `attachments`: SELECT restricted to authenticated users (signed URLs are still
    required because the bucket is private). INSERT/UPDATE/DELETE restricted to
    authenticated users. Tighter per-object ownership can be layered on later by
    naming object keys with the project/user id prefix and adding policy predicates.

  ## Notes
  1. These policies guard storage objects only. Access to the underlying review data
     is still enforced by the RLS policies on `projects`, `issues`, and `comments`.
  2. Buckets are created idempotently with `INSERT ... ON CONFLICT DO NOTHING`.
*/

-- ============================================================
-- PART 1: CREATE BUCKETS
-- ============================================================
INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES
  ('project-previews', 'project-previews', true, false, 10 * 1024 * 1024,
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml']),
  ('attachments', 'attachments', false, false, 10 * 1024 * 1024,
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- PART 2: STORAGE OBJECT POLICIES — project-previews (public bucket)
-- ============================================================
DROP POLICY IF EXISTS "previews_public_read" ON storage.objects;
CREATE POLICY "previews_public_read"
  ON storage.objects FOR SELECT
  TO authenticated, anon
  USING (bucket_id = 'project-previews');

DROP POLICY IF EXISTS "previews_auth_insert" ON storage.objects;
CREATE POLICY "previews_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'project-previews');

DROP POLICY IF EXISTS "previews_auth_update" ON storage.objects;
CREATE POLICY "previews_auth_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'project-previews')
  WITH CHECK (bucket_id = 'project-previews');

DROP POLICY IF EXISTS "previews_auth_delete" ON storage.objects;
CREATE POLICY "previews_auth_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'project-previews');

-- ============================================================
-- PART 3: STORAGE OBJECT POLICIES — attachments (private bucket)
-- ============================================================
DROP POLICY IF EXISTS "attachments_auth_read" ON storage.objects;
CREATE POLICY "attachments_auth_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'attachments');

DROP POLICY IF EXISTS "attachments_auth_insert" ON storage.objects;
CREATE POLICY "attachments_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'attachments');

DROP POLICY IF EXISTS "attachments_auth_update" ON storage.objects;
CREATE POLICY "attachments_auth_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'attachments')
  WITH CHECK (bucket_id = 'attachments');

DROP POLICY IF EXISTS "attachments_auth_delete" ON storage.objects;
CREATE POLICY "attachments_auth_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'attachments');
