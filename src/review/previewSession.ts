export interface PreviewSession {
  id: string;
  nonce: string;
  previewUrl: string;
  expiresAt: number;
  remote: boolean;
}

const DEFAULT_PROD_GATEWAY_URL = "https://proofly-production-8434.up.railway.app";

function resolveGatewayUrl(): string {
  const configured = (import.meta.env.VITE_GATEWAY_URL || "").trim().replace(/\/$/, "");
  if (
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    return "";
  }
  return configured || (import.meta.env.PROD ? DEFAULT_PROD_GATEWAY_URL : "");
}

export const GATEWAY_URL = resolveGatewayUrl();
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

export function normalizeReviewPath(path: string | null | undefined): string {
  if (!path || typeof path !== "string") return "/";
  let p = path.trim() || "/";
  while (/^\/__proofly__\/s\/[a-f0-9]{40}(?=\/|$|\?|#)/i.test(p)) {
    p = p.replace(/^\/__proofly__\/s\/[a-f0-9]{40}/i, "") || "/";
  }
  if (!p.startsWith("/")) p = "/" + p;
  return p;
}

function canonicalHomepagePath(path: string | null | undefined): string {
  const normalized = normalizeReviewPath(path).split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (normalized === "/" || normalized === "/en/default" || normalized === "/default-channel") {
    return "/";
  }
  return normalized;
}

export function isEquivalentReviewPath(
  pathA: string | null | undefined,
  pathB: string | null | undefined
): boolean {
  const normA = normalizeReviewPath(pathA);
  const normB = normalizeReviewPath(pathB);
  if (normA === normB) return true;
  return canonicalHomepagePath(normA) === canonicalHomepagePath(normB);
}

const SESSION_BRIDGE_REV = "v16";
const activeSessionCache = new Map<string, PreviewSession>();
const inFlightPrewarm = new Map<string, Promise<PreviewSession | null>>();
const prewarmFailures = new Map<string, Error>();
const cacheKey = (projectId: string, websiteUrl: string) => `${projectId}:${websiteUrl}:${SESSION_BRIDGE_REV}`;

export function applyResumePath(session: PreviewSession, resumePath: string | null): PreviewSession {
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
  const key = cacheKey(projectId, websiteUrl);
  const existing = activeSessionCache.get(key);
  if (!existing || existing.expiresAt < session.expiresAt) {
    activeSessionCache.set(key, session);
  }
}

export function invalidatePreviewSession(projectId: string, websiteUrl: string, sessionId?: string) {
  if (!projectId || !websiteUrl) return;
  const key = cacheKey(projectId, websiteUrl);
  const existing = activeSessionCache.get(key);
  if (!sessionId || existing?.id === sessionId) {
    activeSessionCache.delete(key);
  }
}

export function prewarmPreviewSession(projectId: string, websiteUrl: string): Promise<PreviewSession | null> {
  if (typeof window === "undefined" || !projectId || !websiteUrl) return Promise.resolve(null);
  const key = cacheKey(projectId, websiteUrl);
  const cached = activeSessionCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return Promise.resolve(cached);
  }
  activeSessionCache.delete(key);

  const activePromise = inFlightPrewarm.get(key);
  if (activePromise) return activePromise;
  prewarmFailures.delete(key);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 25_000);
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
      if (typeof created.id !== "string" || !/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Gateway returned an invalid session ID.");
      if (created.status !== "PROBING" && created.status !== "PREVIEW_AVAILABLE") {
        throw new Error(created.error?.message ?? "Could not load the website preview.");
      }
      if (created.status === "PREVIEW_AVAILABLE" && created.previewUrl && created.nonce) {
        const ready = await preparePreviewSession(created, created.id, ancestorOrigins, controller.signal, null);
        activeSessionCache.set(key, ready);
        return ready;
      }
      while (!controller.signal.aborted) {
        const data = await readPreviewResponse(
          await fetch(`${PREVIEW_API}/${created.id}`, { signal: controller.signal, cache: "no-store" })
        );
        if (data.status === "PREVIEW_AVAILABLE") {
          const ready = await preparePreviewSession(data, created.id, ancestorOrigins, controller.signal, null);
          activeSessionCache.set(key, ready);
          return ready;
        }
        if (data.status !== "PROBING") throw new Error(data.error?.message ?? "Could not load the website preview.");
        await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
      return null;
    } catch (error) {
      if (prewarmFailures.size >= 80) {
        const oldest = prewarmFailures.keys().next().value;
        if (oldest) prewarmFailures.delete(oldest);
      }
      prewarmFailures.set(key, controller.signal.aborted
        ? new Error("The website took too long to respond. Please try again.")
        : error instanceof Error ? error : new Error("Could not load the website preview."));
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
  const key = cacheKey(projectId, websiteUrl);
  const cached = activeSessionCache.get(key);
  if (!cached || cached.expiresAt <= Date.now() + 30_000) {
    activeSessionCache.delete(key);
    return null;
  }
  return applyResumePath(cached, resumePath);
}

export async function consumeOrAwaitPrewarmedSession(
  projectId: string,
  websiteUrl: string,
  resumePath: string | null = null
): Promise<PreviewSession | null> {
  const immediate = consumePrewarmedPreviewSession(projectId, websiteUrl, resumePath);
  if (immediate) return immediate;
  const ready = await prewarmPreviewSession(projectId, websiteUrl);
  if (!ready) throw prewarmFailures.get(cacheKey(projectId, websiteUrl))
    ?? new Error("The website took too long to respond. Please try again.");
  return applyResumePath(ready, resumePath);
}
