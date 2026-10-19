/** URLSearchParams already decodes values. Decode exactly once and stay on this origin. */
export function authRedirect(search: string, state?: unknown): string {
  const from = (state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const candidate = new URLSearchParams(search).get("redirectTo") ||
    (from?.pathname ? from.pathname + (from.search || "") + (from.hash || "") : "/projects");
  if (!candidate.startsWith("/") || candidate.startsWith("//") || /[\\\u0000-\u001f]/.test(candidate)) return "/projects";
  try {
    const url = new URL(candidate, window.location.origin);
    if (url.origin !== window.location.origin || /^\/(login|register)\/?$/.test(url.pathname)) return "/projects";
    return url.pathname + url.search + url.hash;
  } catch { return "/projects"; }
}
