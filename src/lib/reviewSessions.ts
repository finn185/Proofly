const storageKey = "proofly-version-sessions";
let sessions: Record<string, string> = {};
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || "{}");
  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    sessions = Object.fromEntries(Object.entries(saved).filter(([id, token]) => /^[0-9a-f-]{36}$/i.test(id) && typeof token === "string" && /^[0-9a-f]{64}$/i.test(token))) as Record<string, string>;
  }
} catch { /* Session remains in memory. */ }
export const reviewSession = (projectId: string) => sessions[projectId] || null;
export function setReviewSession(projectId: string, token: string | null) {
  if (token) sessions[projectId] = token;
  else delete sessions[projectId];
  // Bound the header. Each session is an opaque grant for one project's version.
  sessions = Object.fromEntries(Object.entries(sessions).slice(-12));
  try { sessionStorage.setItem(storageKey, JSON.stringify(sessions)); } catch { /* Session remains in memory. */ }
}
export function reviewSessionHeaders() { return JSON.stringify(sessions); }
