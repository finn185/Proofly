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

export const isExpiredSession = (error: unknown) =>
  error instanceof PreviewError && error.status === 410 && error.code === "PROXY_SESSION_EXPIRED";

export function previewAncestors(): string[] {
  if (window.location.ancestorOrigins) {
    return Array.from(window.location.ancestorOrigins).filter((origin) => origin !== "null");
  }
  if (window.parent !== window && document.referrer) {
    try {
      return [new URL(document.referrer).origin];
    } catch {
      /* No usable referrer. */
    }
  }
  return [];
}

export async function readPreviewResponse(response: Response) {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    if (import.meta.env.PROD) {
      throw new Error(
        "Cannot connect to Gateway API: server returned HTML. Please check the VITE_GATEWAY_URL environment variable."
      );
    }
    throw new Error("Preview gateway is not running. Please run npm run dev or restart the development server.");
  }
  const data = await response.json();
  if (!response.ok) {
    throw new PreviewError(
      typeof data.message === "string" ? data.message : "Could not connect to preview gateway.",
      data.error,
      response.status
    );
  }
  return data;
}

export async function preparePreviewSession(
  data: PreviewSession,
  id: string,
  _ancestors: string[],
  _signal: AbortSignal,
  resumePath: string | null = null
): Promise<PreviewSession> {
  const preview = new URL(data.previewUrl);
  const gatewayOrigin = GATEWAY_URL ? new URL(GATEWAY_URL).origin : window.location.origin;
  const remote =
    (preview.origin === window.location.origin || preview.origin === gatewayOrigin) &&
    preview.pathname.startsWith(`/__proofly__/s/${id}/`);
  const local = preview.hostname === `${id}.localhost` && preview.protocol === "http:";
  if (
    (!local && !remote) ||
    preview.username ||
    preview.password ||
    data.id !== id ||
    !/^[a-f0-9]{40}$/.test(data.nonce) ||
    !Number.isFinite(data.expiresAt)
  ) {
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
  return { id, nonce: data.nonce, previewUrl: preview.href, expiresAt: data.expiresAt, remote };
}

const sessionPool = new Map<string, PreviewSession[]>();
const inFlightPrewarm = new Map<string, Promise<PreviewSession | null>>();

function applyResumePath(session: PreviewSession, resumePath: string | null): PreviewSession {
  if (!resumePath) return session;
  try {
    const preview = new URL(session.previewUrl);
    const route = new URL(resumePath, "https://preview.invalid");
    if (route.origin === "https://preview.invalid" && !route.pathname.startsWith("/__proofly__/")) {
      preview.pathname = (session.remote ? `/__proofly__/s/${session.id}` : "") + route.pathname;
      preview.search = route.search;
      preview.hash = route.hash;
    }
    return { ...session, previewUrl: preview.href };
  } catch {
    return session;
  }
}

export function releasePreviewSession(projectId: string, websiteUrl: string, session: PreviewSession | null) {
  if (!projectId || !websiteUrl || !session) return;
  if (session.expiresAt <= Date.now() + 60_000) return;
  const key = `${projectId}:${websiteUrl}`;
  const list = sessionPool.get(key) ?? [];
  if (!list.some((s) => s.id === session.id) && list.length < 4) {
    list.push(session);
    sessionPool.set(key, list);
  }
}

export function prewarmPreviewSession(projectId: string, websiteUrl: string): Promise<PreviewSession | null> {
  if (typeof window === "undefined" || !projectId || !websiteUrl) return Promise.resolve(null);
  const key = `${projectId}:${websiteUrl}`;
  const list = (sessionPool.get(key) ?? []).filter((s) => s.expiresAt > Date.now() + 60_000);
  sessionPool.set(key, list);
  if (list.length >= 2) {
    return Promise.resolve(list[0]);
  }
  const activePromise = inFlightPrewarm.get(key);
  if (activePromise) return activePromise;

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
      if (created.status === "PREVIEW_AVAILABLE" && created.previewUrl && created.nonce) {
        const ready = await preparePreviewSession(created, created.id, ancestorOrigins, controller.signal, null);
        const current = sessionPool.get(key) ?? [];
        if (!current.some((s) => s.id === ready.id)) {
          sessionPool.set(key, [...current, ready]);
        }
        return ready;
      }
      while (!controller.signal.aborted) {
        const data = await readPreviewResponse(
          await fetch(`${PREVIEW_API}/${created.id}`, { signal: controller.signal, cache: "no-store" })
        );
        if (data.status === "PREVIEW_AVAILABLE") {
          const ready = await preparePreviewSession(data, created.id, ancestorOrigins, controller.signal, null);
          const current = sessionPool.get(key) ?? [];
          if (!current.some((s) => s.id === ready.id)) {
            sessionPool.set(key, [...current, ready]);
          }
          return ready;
        }
        if (data.status !== "PROBING") return null;
        await new Promise((resolve) => window.setTimeout(resolve, 80));
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightPrewarm.delete(key);
      window.clearTimeout(timeout);
    }
  })();

  inFlightPrewarm.set(key, promise);
  return promise;
}

export function consumePrewarmedPreviewSession(
  projectId: string,
  websiteUrl: string,
  resumePath: string | null = null
): PreviewSession | null {
  if (!projectId || !websiteUrl) return null;
  const key = `${projectId}:${websiteUrl}`;
  const list = (sessionPool.get(key) ?? []).filter((s) => s.expiresAt > Date.now() + 30_000);
  if (list.length === 0) {
    sessionPool.delete(key);
    return null;
  }
  const picked = list.shift()!;
  sessionPool.set(key, list);
  // Replenish pool in the background so Compare panes always have a ready session
  if (list.length < 2) {
    void prewarmPreviewSession(projectId, websiteUrl);
  }
  return applyResumePath(picked, resumePath);
}

export async function consumeOrAwaitPrewarmedSession(
  projectId: string,
  websiteUrl: string,
  resumePath: string | null = null
): Promise<PreviewSession | null> {
  const immediate = consumePrewarmedPreviewSession(projectId, websiteUrl, resumePath);
  if (immediate) return immediate;
  const key = `${projectId}:${websiteUrl}`;
  const active = inFlightPrewarm.get(key);
  if (!active) return null;
  await active;
  return consumePrewarmedPreviewSession(projectId, websiteUrl, resumePath);
}
