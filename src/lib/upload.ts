/**
 * Unified file storage client for Proofly using Bolt Cloud File Storage (Supabase Storage).
 *
 * Buckets:
 * - `project-previews` (public): Project thumbnails, covers, and preview assets.
 * - `attachments` (private): Issue screenshots, images, and documents accessed via signed URLs.
 */
import { supabase } from "@/lib/supabase";

export interface UploadResult {
  id: string;
  url: string;
  storagePath: string;
  bucket: "project-previews" | "attachments";
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateImageFile(file: File | Blob): string | null {
  if (!file) return "Please choose an image file.";
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "Image size exceeds the 10 MB limit. Please select a smaller image.";
  }
  if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    return "Unsupported format. Allowed formats: PNG, JPG, WebP, GIF, SVG.";
  }
  return null;
}

export interface UploadOptions {
  name?: string;
  bucket?: "project-previews" | "attachments";
  projectId?: string;
  issueId?: string;
}

/**
 * Uploads an image to Bolt Cloud File Storage.
 * - `project-previews`: Generates a permanent public CDN URL.
 * - `attachments`: Generates a secure 7-day signed URL.
 */
export async function uploadImage(
  file: File | Blob,
  options?: UploadOptions
): Promise<UploadResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  // Ensure active session
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;
  if (!user) {
    throw new Error("Authentication required. Please sign in to upload files.");
  }

  const rawName = options?.name || (file instanceof File ? file.name : "upload.png");
  const cleanName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const mimeType = file.type || "image/png";
  const bucket = options?.bucket || "attachments";
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).slice(2, 8);

  const storagePath =
    bucket === "project-previews"
      ? `previews/${options?.projectId || "covers"}/${timestamp}_${randomSuffix}_${cleanName}`
      : `${options?.projectId || "general"}/${options?.issueId || "feedback"}/${timestamp}_${randomSuffix}_${cleanName}`;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: true,
    });

  if (error || !data) {
    throw new Error(error?.message || "Failed to upload file to cloud storage.");
  }

  let fileUrl = "";
  if (bucket === "project-previews") {
    const { data: pubData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
    fileUrl = pubData.publicUrl;
  } else {
    // Generate secure signed URL for private attachments (valid for 7 days)
    const { data: signedData, error: signErr } = await supabase.storage
      .from(bucket)
      .createSignedUrl(storagePath, 60 * 60 * 24 * 7);

    if (signErr || !signedData?.signedUrl) {
      throw new Error(signErr?.message || "Could not generate secure access URL for attachment.");
    }
    fileUrl = signedData.signedUrl;
  }

  return {
    id: `att_${timestamp}_${randomSuffix}`,
    url: fileUrl,
    storagePath,
    bucket,
    name: rawName,
    size: file.size,
    mimeType,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generate a fresh signed URL for reading a private attachment.
 */
export async function getAttachmentSignedUrl(
  storagePath: string,
  expiresInSeconds = 60 * 60 * 24
): Promise<string | null> {
  if (!storagePath) return null;
  try {
    const { data, error } = await supabase.storage
      .from("attachments")
      .createSignedUrl(storagePath, expiresInSeconds);
    if (error || !data) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/**
 * Generate a secure download URL for an attachment with forced download disposition.
 */
export async function getAttachmentDownloadUrl(
  storagePath: string,
  downloadName?: string
): Promise<string | null> {
  if (!storagePath) return null;
  try {
    const { data, error } = await supabase.storage
      .from("attachments")
      .createSignedUrl(storagePath, 3600, {
        download: downloadName || true,
      });
    if (error || !data) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/**
 * Delete a file from Bolt Cloud File Storage.
 */
export async function deleteUploadedImage(
  storagePathOrUrl: string,
  bucket: "project-previews" | "attachments" = "attachments"
): Promise<boolean> {
  if (!storagePathOrUrl) return false;

  let storagePath = storagePathOrUrl;
  // If a full signed or public URL was passed, extract the relative storage path
  if (storagePathOrUrl.includes(`/storage/v1/object/sign/${bucket}/`)) {
    const parts = storagePathOrUrl.split(`/storage/v1/object/sign/${bucket}/`);
    storagePath = parts[1]?.split("?")[0] || storagePathOrUrl;
  } else if (storagePathOrUrl.includes(`/storage/v1/object/public/${bucket}/`)) {
    const parts = storagePathOrUrl.split(`/storage/v1/object/public/${bucket}/`);
    storagePath = parts[1]?.split("?")[0] || storagePathOrUrl;
  }

  try {
    const { error } = await supabase.storage.from(bucket).remove([storagePath]);
    return !error;
  } catch {
    return false;
  }
}
