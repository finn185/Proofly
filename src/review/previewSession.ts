export interface PreviewSession {
  id: string;
  nonce: string;
  previewUrl: string;
  expiresAt: number;
  remote: boolean;
}

export const GATEWAY_URL = (import.meta.env.VITE_GATEWAY_URL || "").replace(/\/$/, "");
export const PREVIEW_API = `${GATEWAY_URL}/api/preview-sessions`;

export class PreviewError extends Error {
  constructor(message: string, public readonly code: string, public readonly status: number) {
    super(message);
    this.name = "PreviewError";
  }
}

export const isExpiredSession = (error: unknown) => error instanceof PreviewError
  && error.status === 410 && error.code === "PROXY_SESSION_EXPIRED";

export function previewAncestors(): string[] {
  // Chromium exposes the entire chain, including Bolt's intermediate frames.
  if (window.location.ancestorOrigins) return Array.from(window.location.ancestorOrigins).filter(origin => origin !== "null");
  if (window.parent !== window && document.referrer) {
    try { return [new URL(document.referrer).origin]; } catch { /* No usable referrer. */ }
  }
  return [];
}

export async function readPreviewResponse(response: Response) {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    if (import.meta.env.PROD) {
      throw new Error("Cannot connect to Gateway API: server returned HTML. Please check the VITE_GATEWAY_URL environment variable.");
    }
    throw new Error("Preview gateway is not running. Please run npm run dev or restart the development server.");
  }
  const data = await response.json();
  if (!response.ok) throw new PreviewError(typeof data.message === "string" ? data.message : "Could not connect to preview gateway.", data.error, response.status);
  return data;
}

export async function preparePreviewSession(data: PreviewSession, id: string, ancestors: string[], signal: AbortSignal, resumePath: string | null = null): Promise<PreviewSession> {
  const preview = new URL(data.previewUrl);
  const gatewayOrigin = GATEWAY_URL ? new URL(GATEWAY_URL).origin : window.location.origin;
  const remote = (preview.origin === window.location.origin || preview.origin === gatewayOrigin) && preview.pathname.startsWith(`/__proofly__/s/${id}/`);
  const local = preview.hostname === `${id}.localhost` && preview.protocol === "http:";
  if ((!local && !remote) || preview.username || preview.password || data.id !== id
    || !/^[a-f0-9]{40}$/.test(data.nonce) || !Number.isFinite(data.expiresAt)) {
    throw new Error("Gateway returned an invalid preview session.");
  }
  if (resumePath) {
    const route = new URL(resumePath, "https://preview.invalid");
    if (route.origin === "https://preview.invalid" && !route.pathname.startsWith("/__proofly__/")) {
      preview.pathname = (remote ? `/__proofly__/s/${id}` : "") + route.pathname;
      preview.search = route.search;
      preview.hash = route.hash;
    }
  }
  if (remote) {
    const probe = await fetch(preview.href, { cache: "no-store", headers: { "x-proofly-probe": "1" }, signal });
    if (probe.status === 410) throw new PreviewError("Preview session has expired.", "PROXY_SESSION_EXPIRED", 410);
    if (!probe.ok && probe.headers.get("content-type")?.includes("application/json")) await readPreviewResponse(probe);
    const html = await probe.text();
    const csp = probe.headers.get("content-security-policy") ?? "";
    const allowed = (/frame-ancestors\s+([^;]+)/i.exec(csp)?.[1] ?? "").trim().split(/\s+/);
    const missing = [window.location.origin, ...ancestors].filter(origin => !allowed.includes(origin));
    if (!probe.ok || !probe.headers.get("content-type")?.startsWith("text/html") || !html.includes("proofly-preview-v1")) {
      throw new Error(`Gateway did not return a valid preview page (HTTP ${probe.status}). Please restart the server and try again.`);
    }
    if (missing.length || probe.headers.has("x-frame-options")) {
      console.error("[proofly] framing policy rejected", { missing, csp, frameOptions: probe.headers.get("x-frame-options") });
      throw new Error("Host framing policy blocked the preview. Please restart the server with updated gateway configuration.");
    }
  }
  return { id, nonce: data.nonce, previewUrl: preview.href, expiresAt: data.expiresAt, remote };
}

const prewarmCache = new Map<string, { session?: PreviewSession; promise?: Promise<PreviewSession | null> }>();

export function prewarmPreviewSession(projectId: string, websiteUrl: string): Promise<PreviewSession | null> {
  if (typeof window === "undefined" || !projectId || !websiteUrl) return Promise.resolve(null);
  const key = `${projectId}:${websiteUrl}`;
  const existing = prewarmCache.get(key);
  if (existing?.session && existing.session.expiresAt > Date.now() + 60_000) {
    return Promise.resolve(existing.session);
  }
  if (existing?.promise) return existing.promise;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20_000);
  const promise = (async (): Promise<PreviewSession | null> => {
    try {
      const ancestorOrigins = previewAncestors();
      const created = await readPreviewResponse(
        await fetch(PREVIEW_API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            projectId,
            websiteUrl,
            appOrigin: window.location.origin,
            ancestorOrigins,
          }),
          signal: controller.signal,
        })
      );
      if (typeof created.id !== "string" || !/^[a-f0-9]{40}$/.test(created.id)) return null;
      while (!controller.signal.aborted) {
        const data = await readPreviewResponse(
          await fetch(`${PREVIEW_API}/${created.id}`, { signal: controller.signal, cache: "no-store" })
        );
        if (data.status === "PREVIEW_AVAILABLE") {
          const ready = await preparePreviewSession(data, created.id, ancestorOrigins, controller.signal, null);
          prewarmCache.set(key, { session: ready });
          return ready;
        }
        if (data.status !== "PROBING") return null;
        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
      return null;
    } catch {
      prewarmCache.delete(key);
      return null;
    } finally {
      window.clearTimeout(timeout);
    }
  })();

  prewarmCache.set(key, { promise });
  return promise;
}

export function consumePrewarmedPreviewSession(
  projectId: string,
  websiteUrl: string,
  resumePath: string | null = null
): PreviewSession | null {
  const key = `${projectId}:${websiteUrl}`;
  const entry = prewarmCache.get(key);
  if (!entry?.session) return null;
  prewarmCache.delete(key);
  if (entry.session.expiresAt <= Date.now() + 30_000) return null;
  if (!resumePath) return entry.session;
  try {
    const preview = new URL(entry.session.previewUrl);
    const route = new URL(resumePath, "https://preview.invalid");
    if (route.origin === "https://preview.invalid" && !route.pathname.startsWith("/__proofly__/")) {
      preview.pathname = (entry.session.remote ? `/__proofly__/s/${entry.session.id}` : "") + route.pathname;
      preview.search = route.search;
      preview.hash = route.hash;
    }
    return { ...entry.session, previewUrl: preview.href };
  } catch {
    return entry.session;
  }
}

