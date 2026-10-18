import { useEffect, useState } from "react";
import type { Issue, IssueStatus } from "@/review/types";
import { PREVIEW_API, previewAncestors, readPreviewResponse } from "@/review/previewSession";

export const LIVE_STATES = ["PROBING", "READY", "TEMPORARY_ERROR", "UNSUPPORTED"] as const;
export type LiveState = typeof LIVE_STATES[number];
export const ISSUE_STATES = ["new", "in-progress", "in-review", "done"] as const;
export const issueLabel: Record<string, string> = { new: "NEW", "in-progress": "IN_PROGRESS", "in-review": "IN_REVIEW", done: "DONE", reopened: "NEW" };
export interface Project {
  id: string; name: string; slug: string; websiteUrl: string; isCustom: boolean;
  status: LiveState; token: string | null; archived: boolean; createdAt: number; updatedAt: number;
  checkedAt?: number; checkMessage?: string;
}
const KEY = "proofly-projects-v2";
const FEEDBACK = "proofly-feedback-v2";
const EVENT = "proofly-workspace-change";

const now = Date.now();
const seed: Project[] = [
  {
    id: "proj_demo",
    name: "Glo Landing Page",
    slug: "glo-landing-page",
    websiteUrl: "https://glo-demo.com",
    isCustom: false,
    status: "READY",
    token: "8f3K9nQ2",
    archived: false,
    createdAt: now - 86400000 * 2,
    updatedAt: now - 7200000,
    checkedAt: now - 7200000,
    checkMessage: "Your website is ready for live review.",
  },
  {
    id: "proj_healthi",
    name: "Healthi",
    slug: "healthi",
    websiteUrl: "https://healthi-demo.com",
    isCustom: true,
    status: "PROBING",
    token: "9f4L1aZ3",
    archived: false,
    createdAt: now - 86400000,
    updatedAt: now - 600000,
    checkedAt: now - 600000,
    checkMessage: "Checking if your website supports live review...",
  },
  {
    id: "proj_techstore",
    name: "TechStore",
    slug: "techstore",
    websiteUrl: "https://techstore-demo.com",
    isCustom: true,
    status: "TEMPORARY_ERROR",
    token: "4b7M2kX9",
    archived: false,
    createdAt: now - 86400000 * 3,
    updatedAt: now - 86400000,
    checkedAt: now - 86400000,
    checkMessage: "Connection timed out reaching upstream server. Please retry.",
  },
  {
    id: "proj_furni",
    name: "Furni",
    slug: "furni",
    websiteUrl: "https://furni-demo.com",
    isCustom: true,
    status: "UNSUPPORTED",
    token: "7c1N5pQ8",
    archived: false,
    createdAt: now - 86400000 * 4,
    updatedAt: now - 86400000 * 3,
    checkedAt: now - 86400000 * 3,
    checkMessage: "Upstream security policy restricts live frame injection.",
  },
];

const seedIssues: Issue[] = [
  // Glo Landing Page (12 issues: 5 New, 3 In Progress, 2 In Review, 2 Done)
  {
    id: "glo-1", projectId: "proj_demo", versionId: "v1", code: "#1", title: "Hero headline text needs improvement", pagePath: "/",
    status: "new", priority: "high", category: "text", author: "Sarah Chen", createdAt: "30m ago",
    createdAtTimestamp: now - 1800000,
    comments: [{ id: "c1", author: "Sarah Chen", authorRole: "guest", body: "Let's make this headline punchier and focus on benefits.", createdAt: "30m ago" }, { id: "c2", author: "Tuấn", authorRole: "owner", body: "Drafting 3 alternative copy variations now.", createdAt: "15m ago" }]
  },
  {
    id: "glo-2", projectId: "proj_demo", versionId: "v1", code: "#2", title: "Button should be primary style", pagePath: "/",
    status: "in-progress", priority: "medium", category: "style", author: "Alex Morgan", createdAt: "2h ago",
    createdAtTimestamp: now - 7200000,
    comments: [{ id: "c3", author: "Alex Morgan", authorRole: "guest", body: "The secondary button doesn't stand out enough next to the dark hero background.", createdAt: "2h ago" }]
  },
  {
    id: "glo-3", projectId: "proj_demo", versionId: "v1", code: "#3", title: "Spacing is not consistent on mobile", pagePath: "/features",
    status: "in-review", priority: "high", category: "style", author: "Sarah Chen", createdAt: "1d ago",
    createdAtTimestamp: now - 86400000,
    comments: [{ id: "c4", author: "Sarah Chen", authorRole: "guest", body: "Check the 375px viewport, grid margin collapses.", createdAt: "1d ago" }, { id: "c5", author: "Tuấn", authorRole: "owner", body: "Applied responsive px-4 tokens. Ready to review.", createdAt: "4h ago" }, { id: "c6", author: "Sarah Chen", authorRole: "guest", body: "Looks much better on iPhone 15.", createdAt: "2h ago" }, { id: "c7", author: "Tuấn", authorRole: "owner", body: "Closing loop.", createdAt: "1h ago" }]
  },
  {
    id: "glo-4", projectId: "proj_demo", versionId: "v1", code: "#4", title: "Update this image", pagePath: "/about",
    status: "done", priority: "low", category: "content", author: "Alex Morgan", createdAt: "2d ago",
    createdAtTimestamp: now - 86400000 * 2,
    comments: [{ id: "c8", author: "Alex Morgan", authorRole: "guest", body: "Need high-resolution team photo asset.", createdAt: "2d ago" }, { id: "c9", author: "Tuấn", authorRole: "owner", body: "Replaced asset with WebP 2x.", createdAt: "1d ago" }]
  },
  {
    id: "glo-5", projectId: "proj_demo", versionId: "v1", code: "#5", title: "Change color to match brand", pagePath: "/pricing",
    status: "new", priority: "medium", category: "style", author: "Sarah Chen", createdAt: "2d ago",
    createdAtTimestamp: now - 86400000 * 2,
    comments: [{ id: "c10", author: "Sarah Chen", authorRole: "guest", body: "Check brand guidelines page 14 for the exact cyan accent code.", createdAt: "2d ago" }]
  },
  {
    id: "glo-6", projectId: "proj_demo", versionId: "v1", code: "#6", title: "Add testimonial video modal", pagePath: "/",
    status: "new", priority: "medium", category: "layout", author: "Alex Morgan", createdAt: "3d ago",
    createdAtTimestamp: now - 86400000 * 3,
    comments: [{ id: "c11", author: "Alex Morgan", authorRole: "guest", body: "Client requested an embed for customer case study.", createdAt: "3d ago" }]
  },
  {
    id: "glo-7", projectId: "proj_demo", versionId: "v1", code: "#7", title: "Footer privacy policy link broken", pagePath: "/",
    status: "new", priority: "low", category: "content", author: "Sarah Chen", createdAt: "3d ago",
    createdAtTimestamp: now - 86400000 * 3,
    comments: [{ id: "c12", author: "Sarah Chen", authorRole: "guest", body: "Links to /privacy-terms which 404s.", createdAt: "3d ago" }]
  },
  {
    id: "glo-8", projectId: "proj_demo", versionId: "v1", code: "#8", title: "Fix typography scale on tablet", pagePath: "/features",
    status: "new", priority: "medium", category: "style", author: "Tuấn", createdAt: "4d ago",
    createdAtTimestamp: now - 86400000 * 4,
    comments: []
  },
  {
    id: "glo-9", projectId: "proj_demo", versionId: "v1", code: "#9", title: "Add currency selector dropdown", pagePath: "/pricing",
    status: "in-progress", priority: "high", category: "layout", author: "Sarah Chen", createdAt: "4d ago",
    createdAtTimestamp: now - 86400000 * 4,
    comments: [{ id: "c13", author: "Sarah Chen", authorRole: "guest", body: "Need USD and EUR toggle.", createdAt: "4d ago" }]
  },
  {
    id: "glo-10", projectId: "proj_demo", versionId: "v1", code: "#10", title: "Optimize hero LCP load time", pagePath: "/",
    status: "in-progress", priority: "high", category: "style", author: "Tuấn", createdAt: "5d ago",
    createdAtTimestamp: now - 86400000 * 5,
    comments: [{ id: "c14", author: "Tuấn", authorRole: "owner", body: "Preloaded hero font and compressed poster image.", createdAt: "5d ago" }]
  },
  {
    id: "glo-11", projectId: "proj_demo", versionId: "v1", code: "#11", title: "Contact form validation error state", pagePath: "/contact",
    status: "in-review", priority: "medium", category: "layout", author: "Alex Morgan", createdAt: "5d ago",
    createdAtTimestamp: now - 86400000 * 5,
    comments: [{ id: "c15", author: "Alex Morgan", authorRole: "guest", body: "Please check the red outline when email format is invalid.", createdAt: "5d ago" }]
  },
  {
    id: "glo-12", projectId: "proj_demo", versionId: "v1", code: "#12", title: "Favicon and meta tags updated", pagePath: "/",
    status: "done", priority: "low", category: "text", author: "Tuấn", createdAt: "6d ago",
    createdAtTimestamp: now - 86400000 * 6,
    comments: [{ id: "c16", author: "Tuấn", authorRole: "owner", body: "OG tags and favicon SVG verified.", createdAt: "6d ago" }]
  },

  // Healthi (5 issues: 2 New, 1 In Progress, 1 In Review, 1 Done)
  { id: "h-1", projectId: "proj_healthi", versionId: "v1", code: "#1", title: "Nutrition label contrast too low", pagePath: "/product", status: "new", priority: "medium", category: "style", author: "Dr. Lisa", createdAt: "10m ago", createdAtTimestamp: now - 600000, comments: [] },
  { id: "h-2", projectId: "proj_healthi", versionId: "v1", code: "#2", title: "Check ingredients list spacing", pagePath: "/product", status: "new", priority: "low", category: "style", author: "Dr. Lisa", createdAt: "20m ago", createdAtTimestamp: now - 1200000, comments: [] },
  { id: "h-3", projectId: "proj_healthi", versionId: "v1", code: "#3", title: "Add subscribe & save banner", pagePath: "/pricing", status: "in-progress", priority: "high", category: "layout", author: "Tuấn", createdAt: "1h ago", createdAtTimestamp: now - 3600000, comments: [] },
  { id: "h-4", projectId: "proj_healthi", versionId: "v1", code: "#4", title: "Doctor endorsement quotes review", pagePath: "/about", status: "in-review", priority: "medium", category: "text", author: "Dr. Lisa", createdAt: "3h ago", createdAtTimestamp: now - 10800000, comments: [] },
  { id: "h-5", projectId: "proj_healthi", versionId: "v1", code: "#5", title: "SSL certificate configured", pagePath: "/", status: "done", priority: "high", category: "content", author: "Tuấn", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },

  // TechStore (3 issues: 1 New, 1 In Progress, 0 In Review, 1 Done)
  { id: "ts-1", projectId: "proj_techstore", versionId: "v1", code: "#1", title: "Headphones specs table formatting", pagePath: "/headphones-pro", status: "new", priority: "medium", category: "style", author: "Kevin", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },
  { id: "ts-2", projectId: "proj_techstore", versionId: "v1", code: "#2", title: "Warranty FAQ accordion issue", pagePath: "/support", status: "in-progress", priority: "high", category: "layout", author: "Kevin", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },
  { id: "ts-3", projectId: "proj_techstore", versionId: "v1", code: "#3", title: "Return policy page updated", pagePath: "/returns", status: "done", priority: "low", category: "text", author: "Tuấn", createdAt: "2d ago", createdAtTimestamp: now - 86400000 * 2, comments: [] },

  // Furni (4 issues: 0 New, 1 In Progress, 2 In Review, 1 Done)
  { id: "fn-1", projectId: "proj_furni", versionId: "v1", code: "#1", title: "Fabric swatch picker hover animation", pagePath: "/living-room", status: "in-progress", priority: "medium", category: "style", author: "Emma", createdAt: "3d ago", createdAtTimestamp: now - 86400000 * 3, comments: [] },
  { id: "fn-2", projectId: "proj_furni", versionId: "v1", code: "#2", title: "Room planner 3D iframe review", pagePath: "/planner", status: "in-review", priority: "high", category: "layout", author: "Emma", createdAt: "3d ago", createdAtTimestamp: now - 86400000 * 3, comments: [] },
  { id: "fn-3", projectId: "proj_furni", versionId: "v1", code: "#3", title: "Delivery schedule calculator", pagePath: "/checkout", status: "in-review", priority: "high", category: "layout", author: "Tuấn", createdAt: "4d ago", createdAtTimestamp: now - 86400000 * 4, comments: [] },
  { id: "fn-4", projectId: "proj_furni", code: "#4", versionId: "v1", title: "High-res catalog download link", pagePath: "/catalog", status: "done", priority: "low", category: "content", author: "Emma", createdAt: "5d ago", createdAtTimestamp: now - 86400000 * 5, comments: [] },
];

export function projects(): Project[] {
  try { const data = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Array.isArray(data) && data.length > 0 ? data : seed; } catch { return seed; }
}
export function feedback(): Issue[] {
  try { const data = JSON.parse(localStorage.getItem(FEEDBACK) ?? "null"); return Array.isArray(data) && data.length > 0 ? data : seedIssues; } catch { return seedIssues; }
}
function save(items: Project[]) { localStorage.setItem(KEY, JSON.stringify(items)); window.dispatchEvent(new Event(EVENT)); }
export function updateProject(id: string, patch: Partial<Project>) {
  save(projects().map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
}
export function slugify(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "project"; }
export function websiteUrl(value: string) {
  const url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port || !host.includes(".") || /[\s]/.test(value) || /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) || /^[\d.]+$/.test(host) || host.includes(":")) throw new Error("Enter a public HTTPS website URL, without credentials or custom ports.");
  url.hash = "";
  return url.href;
}
export function createProject(input: { name: string; websiteUrl: string; slug?: string; isCustom: boolean }) {
  const url = websiteUrl(input.websiteUrl);
  const all = projects();
  const base = slugify(input.slug || input.name);
  let slug = base;
  let n = 2;
  while (all.some(p => p.slug === slug)) slug = `${base}-${n++}`;
  const p: Project = { ...input, websiteUrl: url, id: `proj_${crypto.randomUUID()}`, slug, token: crypto.randomUUID().replace(/-/g, ""), status: input.isCustom ? "PROBING" : "READY", archived: false, createdAt: Date.now(), updatedAt: Date.now() };
  save([...all, p]);
  return p;
}
export function deleteProject(id: string) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().filter(i => (i.projectId ?? "proj_demo") !== id)));
  const annotations = JSON.parse(localStorage.getItem("proofly-annotations-v1") ?? "[]");
  if (Array.isArray(annotations)) localStorage.setItem("proofly-annotations-v1", JSON.stringify(annotations.filter(a => typeof a.scope !== "string" || !a.scope.startsWith(`${id}:`))));
  const headlines = JSON.parse(localStorage.getItem("proofly-headlines-v1") ?? "{}");
  localStorage.setItem("proofly-headlines-v1", JSON.stringify(Object.fromEntries(Object.entries(headlines).filter(([key]) => !key.startsWith(`${id}:`)))));
  const current = JSON.parse(localStorage.getItem("proofly-current-project-v1") ?? "null");
  if (current?.id === id) localStorage.removeItem("proofly-current-project-v1");
  save(projects().filter(p => p.id !== id));
}
export function setIssueStatus(id: string, status: IssueStatus) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().map(i => i.id === id ? { ...i, status } : i)));
  window.dispatchEvent(new Event(EVENT));
}
export function useWorkspace() {
  const [value, setValue] = useState(() => ({ projects: projects(), issues: feedback() }));
  useEffect(() => {
    const refresh = () => setValue({ projects: projects(), issues: feedback() });
    window.addEventListener(EVENT, refresh); window.addEventListener("storage", refresh);
    return () => { window.removeEventListener(EVENT, refresh); window.removeEventListener("storage", refresh); };
  }, []);
  return value;
}
export const projectIssues = (items: Issue[], id: string) => items.filter(i => (i.projectId ?? "proj_demo") === id);
export const shareUrl = (p: Project) => p.token ? `${window.location.origin}/r/${p.token}` : "";
export const dateLabel = (value: number) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(value);

const running = new Set<string>();
async function probe(p: Project) {
  const key = `${p.id}:${p.websiteUrl}`;
  if (running.has(key)) return;
  running.add(key);
  let session = "";
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  const complete = (status: LiveState, checkMessage: string) => {
    if (projects().some(x => x.id === p.id && x.websiteUrl === p.websiteUrl && x.status === "PROBING")) updateProject(p.id, { status, checkMessage, checkedAt: Date.now() });
  };
  try {
    if (!p.isCustom) { complete("READY", "Sample website is ready for review."); return; }
    const created = await readPreviewResponse(await fetch(PREVIEW_API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: p.id, websiteUrl: p.websiteUrl, appOrigin: location.origin, ancestorOrigins: previewAncestors() }), signal: controller.signal }));
    if (!/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Invalid response from the preview gateway.");
    session = created.id;
    while (!controller.signal.aborted) {
      const data = await readPreviewResponse(await fetch(`${PREVIEW_API}/${session}`, { signal: controller.signal, cache: "no-store" }));
      if (data.status === "PREVIEW_AVAILABLE") { complete("READY", "Your website supports live review."); return; }
      if (data.status !== "PROBING") { complete(/UNSUPPORTED|BLOCKED/.test(data.status) ? "UNSUPPORTED" : "TEMPORARY_ERROR", data.error?.message || "This website could not be checked. Please retry."); return; }
      await new Promise(resolve => window.setTimeout(resolve, 1000));
    }
  } catch (error) { complete("TEMPORARY_ERROR", controller.signal.aborted ? "The check timed out. Please retry." : error instanceof Error ? error.message : "Could not connect to the preview gateway."); }
  finally { clearTimeout(timeout); running.delete(key); if (session) void fetch(`${PREVIEW_API}/${session}`, { method: "DELETE" }).catch(() => {}); }
}
export function useProjectProbes(items: Project[]) {
  useEffect(() => { items.filter(p => p.status === "PROBING" && !p.archived).forEach(p => void probe(p)); }, [items]);
}
