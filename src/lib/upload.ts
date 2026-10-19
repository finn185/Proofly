/**
 * Unified image upload client for Proofly
 * Handles uploading images to backend storage, format validation, size checks,
 * and fallback offline data URLs.
 */

export interface UploadResult {
  id: string;
  url: string;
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

export async function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadImage(
  file: File | Blob,
  options?: { name?: string },
): Promise<UploadResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const name = options?.name || (file instanceof File ? file.name : "image.png");
  const mimeType = file.type || "image/png";

  try {
    const dataUrl = await fileToDataUrl(file);
    const response = await fetch("/api/upload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        data: dataUrl,
        name,
        mimeType,
      }),
    });

    if (response.ok) {
      const result = await response.json();
      return {
        id: result.id || `att_${Date.now()}`,
        url: result.url,
        name: result.name || name,
        size: result.size || file.size,
        mimeType: result.mimeType || mimeType,
        createdAt: result.createdAt || new Date().toISOString(),
      };
    }
  } catch (err) {
    console.warn("Backend upload failed, using client data URL fallback:", err);
  }

  // Graceful fallback to client data URL if server is unreachable
  const fallbackDataUrl = await fileToDataUrl(file);
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url: fallbackDataUrl,
    name,
    size: file.size,
    mimeType,
    createdAt: new Date().toISOString(),
  };
}

export async function deleteUploadedImage(url: string): Promise<boolean> {
  if (!url || !url.startsWith("/api/uploads/")) return false;
  try {
    const response = await fetch(url, { method: "DELETE" });
    return response.ok;
  } catch {
    return false;
  }
}
