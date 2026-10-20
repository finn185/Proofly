import { useEffect, useState } from "react";
import type { CommentAttachment, Issue, IssueStatus } from "@/review/types";
import { normalizeReviewPath, PREVIEW_API, preparePreviewSession, prewarmPreviewSession, previewAncestors, readPreviewResponse, releasePreviewSession } from "@/review/previewSession";
import { supabase } from "@/lib/supabase";
import { liveRefresh } from "@/lib/liveRefresh";
import { openRealtimeChannel } from "@/lib/realtimeChannel";
import {
  applyOptimisticReactionToIssues,
  applyReviewOperations,
  applyReviewReaction,
  guestReviewerIdentity,
  issueOperations,
  setCollaborationScope,
} from "@/review/collaboration";
import {
  DEMO_PROJECT_ID,
  DEMO_SALEOR_PROJECT,
  DEMO_SEED_DB_ISSUES,
  DEMO_SEED_MEMBERS,
} from "@/review/demoSeed";

export const LIVE_STATES = ["PROBING", "READY", "TEMPORARY_ERROR", "UNSUPPORTED"] as const;
export type LiveState = typeof LIVE_STATES[number];
export const ISSUE_STATES = ["new", "in-progress", "in-review", "done"] as const;
export const issueLabel: Record<string, string> = {
  new: "NEW",
  "in-progress": "IN_PROGRESS",
  "in-review": "IN_REVIEW",
  done: "DONE",
  reopened: "NEW",
};

export interface Project {
  id: string;
  name: string;
  slug: string;
  websiteUrl: string;
  isCustom: boolean;
  status: LiveState;
  token: string | null;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  checkedAt?: number;
  checkMessage?: string;
  previewImageUrl?: string;
  pinned?: boolean;
  isPrivate?: boolean;
  previousTokens?: string[];
  ownerId?: string;
}

export type ProjectRole = "owner" | "admin" | "reviewer" | "client" | "approver";

export interface ProjectMember {
  id: string;
  projectId: string;
  userId?: string | null;
  name: string;
  email: string;
  role: ProjectRole;
  status: "active" | "invited";
  avatarColor: string;
  joinedAt: string;
}

const KEY = "proofly-projects-v2";
const FEEDBACK = "proofly-feedback-v2";
const MEMBERS_KEY = "proofly-members-v2";
const DEMO_STATE_KEY = "proofly-default-demo-state-v1";
const EVENT = "proofly-workspace-change";

// List of legacy demo IDs to automatically clean up from local caches
const LEGACY_SEED_IDS = new Set([
  "proj_demo",
  "proj_healthi",
  "proj_techstore",
  "proj_furni",
  "proj_novu",
  "proj_ecofood",
  "proj_apex",
  "proj_zenith",
]);

function readDemoOverrides(): Partial<Project> & { deleted?: boolean } {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(DEMO_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeDemoOverrides(patch: Partial<Project> & { deleted?: boolean }) {
  if (typeof window === "undefined") return;
  try {
    const current = readDemoOverrides();
    localStorage.setItem(DEMO_STATE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // ignore storage errors
  }
}

function getEffectiveDemoProject(): Project | null {
  const overrides = readDemoOverrides();
  if (overrides.deleted) return null;
  const { deleted: _, ...rest } = overrides;
  if (rest.previewImageUrl === "/assets/proofly/proofly-product-feedback-showcase.png") {
    delete rest.previewImageUrl;
  }
  return {
    ...DEMO_SALEOR_PROJECT,
    ...rest,
  };
}

function ensureDemoInProjects(list: Project[]): Project[] {
  const demo = getEffectiveDemoProject();
  const filtered = list.filter((p) => p && !LEGACY_SEED_IDS.has(p.id));
  if (!demo) {
    return filtered.filter((p) => p.id !== DEMO_PROJECT_ID);
  }
  const existing = filtered.find((p) => p.id === DEMO_PROJECT_ID);
  if (existing) {
    return filtered.map((p) =>
      p.id === DEMO_PROJECT_ID
        ? {
            ...demo,
            ...p,
            token: p.token ?? demo.token,
            previewImageUrl:
              !p.previewImageUrl ||
              p.previewImageUrl === "/assets/proofly/proofly-product-feedback-showcase.png"
                ? demo.previewImageUrl
                : p.previewImageUrl,
          }
        : p
    );
  }
  return [...filtered, demo];
}

function getSeedDemoIssues(): Issue[] {
  return DEMO_SEED_DB_ISSUES.map(mapDbIssue);
}

function ensureDemoInIssues(list: Issue[]): Issue[] {
  const demo = getEffectiveDemoProject();
  const filtered = list.filter((i) => i && (!i.projectId || !LEGACY_SEED_IDS.has(i.projectId)));
  if (!demo) {
    return filtered.filter((i) => i.projectId !== DEMO_PROJECT_ID);
  }
  if (filtered.some((i) => i.projectId === DEMO_PROJECT_ID)) {
    return filtered;
  }
  return [...filtered, ...getSeedDemoIssues()];
}

function ensureDemoInMembers(list: ProjectMember[]): ProjectMember[] {
  const demo = getEffectiveDemoProject();
  const filtered = list.filter((m) => m && (!m.projectId || !LEGACY_SEED_IDS.has(m.projectId)));
  if (!demo) {
    return filtered.filter((m) => m.projectId !== DEMO_PROJECT_ID);
  }
  if (filtered.some((m) => m.projectId === DEMO_PROJECT_ID)) {
    return filtered;
  }
  return [...filtered, ...DEMO_SEED_MEMBERS];
}

const seed: Project[] = [DEMO_SALEOR_PROJECT];
const seedMembers: ProjectMember[] = [...DEMO_SEED_MEMBERS];

/** Clear all cached project data when switching accounts or signing out. */
export function clearWorkspaceCache() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(FEEDBACK);
    localStorage.removeItem(MEMBERS_KEY);
    localStorage.removeItem(DEMO_STATE_KEY);
    localStorage.removeItem("proofly-current-project-v1");
    localStorage.removeItem("proofly-annotations-v1");
    localStorage.removeItem("proofly-headlines-v1");
    localStorage.removeItem("proofly-demo-feedback-v1");
    localStorage.removeItem("proofly-next-feedback-number-v1");
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore storage errors
  }
}

export function cleanCheckMessageString(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const obj = JSON.parse(trimmed);
      if (typeof obj === "object" && obj !== null && ("msg" in obj || "isPrivate" in obj || "previousTokens" in obj)) {
        return cleanCheckMessageString(obj.msg);
      }
    } catch {
      // not JSON
    }
  }
  return raw;
}

// Automatic cleanup of legacy demo caches and raw JSON envelopes on browser load
if (typeof window !== "undefined") {
  try {
    const pRaw = localStorage.getItem(KEY);
    if (pRaw) {
      const parsed = JSON.parse(pRaw);
      if (Array.isArray(parsed)) {
        let modified = false;
        const cleaned = parsed
          .filter((p: Project) => p && !LEGACY_SEED_IDS.has(p.id))
          .map((p: Project) => {
            const clean = cleanCheckMessageString(p.checkMessage);
            if (clean !== p.checkMessage) modified = true;
            return { ...p, checkMessage: clean };
          });
        if (cleaned.length !== parsed.length || modified) {
          localStorage.setItem(KEY, JSON.stringify(cleaned));
        }
      }
    }
    const fRaw = localStorage.getItem(FEEDBACK);
    if (fRaw) {
      const parsed = JSON.parse(fRaw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((i: Issue) => i && (!i.projectId || !LEGACY_SEED_IDS.has(i.projectId)));
        if (cleaned.length !== parsed.length) {
          localStorage.setItem(FEEDBACK, JSON.stringify(cleaned));
        }
      }
    }
    const cur = localStorage.getItem("proofly-current-project-v1");
    if (cur && cur.includes("proj_demo")) {
      localStorage.removeItem("proofly-current-project-v1");
    }
  } catch {
    // Ignore storage parse errors
  }
}

export function parseCheckEnvelope(raw: string | null | undefined): {
  checkMessage?: string;
  isPrivate?: boolean;
  previousTokens?: string[];
  isEnvelope?: boolean;
} {
  if (!raw) return { isEnvelope: false };
  try {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      const obj = JSON.parse(trimmed);
      if (typeof obj === "object" && obj !== null && ("msg" in obj || "isPrivate" in obj || "previousTokens" in obj)) {
        const cleanMsg = cleanCheckMessageString(obj.msg);
        return {
          checkMessage: cleanMsg || undefined,
          isPrivate: Boolean(obj.isPrivate),
          previousTokens: Array.isArray(obj.previousTokens) ? obj.previousTokens : [],
          isEnvelope: true,
        };
      }
    }
  } catch {
    // not JSON
  }
  const cleanMsg = cleanCheckMessageString(raw);
  return { checkMessage: cleanMsg || undefined, isEnvelope: false };
}

export function buildCheckEnvelope(p: {
  checkMessage?: string;
  isPrivate?: boolean;
  previousTokens?: string[];
}): string | null {
  const isPrivate = p.isPrivate;
  const previousTokens = p.previousTokens;
  const msg = cleanCheckMessageString(p.checkMessage);
  if (isPrivate !== undefined || (previousTokens && previousTokens.length > 0)) {
    return JSON.stringify({
      msg: msg || null,
      isPrivate: Boolean(isPrivate),
      previousTokens: previousTokens || [],
    });
  }
  return msg || null;
}

export function mapDbProject(db: any): Project {
  const env = parseCheckEnvelope(db.check_message);
  const cleanMessage = env.isEnvelope
    ? (env.checkMessage || "")
    : cleanCheckMessageString(db.check_message);
  return {
    id: db.id,
    name: db.name,
    slug: db.slug,
    websiteUrl: db.website_url,
    isCustom: db.is_custom ?? true,
    status: (db.status as LiveState) || "READY",
    token: db.token,
    archived: db.archived ?? false,
    pinned: db.pinned ?? false,
    checkMessage: cleanMessage,
    isPrivate: env.isPrivate ?? false,
    previousTokens: env.previousTokens ?? [],
    ownerId: db.owner_id || undefined,
    checkedAt: db.checked_at ? new Date(db.checked_at).getTime() : undefined,
    previewImageUrl: db.preview_image_url,
    createdAt: db.created_at ? new Date(db.created_at).getTime() : Date.now(),
    updatedAt: db.updated_at ? new Date(db.updated_at).getTime() : Date.now(),
  };
}

export function mapDbIssue(row: any): Issue {
  const issueReactions = row.client_device_info?.reactions || row.reactions || undefined;
  const elementContext = row.element_context || row.client_device_info?.elementContext || row.anchor_data?.elementContext || undefined;
  const elementSelector = row.element_selector || row.client_device_info?.elementSelector || elementContext?.selector || undefined;
  return {
    id: row.id,
    projectId: row.project_id,
    versionId: row.version_id,
    sourceIssueId: row.source_issue_id || undefined,
    code: row.code || "#1",
    title: row.title,
    description: row.description,
    pagePath: normalizeReviewPath(row.page_path),
    status: (row.status as IssueStatus) || "new",
    priority: row.priority || "medium",
    category: row.category || "content",
    type: row.type || "Bug",
    author: row.author || "Reviewer",
    createdAt: row.created_at ? dateLabel(new Date(row.created_at).getTime()) : "Just now",
    createdAtTimestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    anchor: row.anchor_data || undefined,
    area: row.area_data || undefined,
    elementSelector,
    elementContext,
    clientDeviceInfo: row.client_device_info || undefined,
    tags: row.tags || [],
    devNotes: row.dev_notes || undefined,
    assignee: row.assignee_id ? { id: row.assignee_id, name: row.assignee?.name || row.assignee_id } : undefined,
    editedAt: row.updated_at && row.updated_at !== row.created_at ? dateLabel(new Date(row.updated_at).getTime()) : undefined,
    anchorLabel: elementContext?.label || (row.area_data ? "Area" : "Pin"),
    reactions: issueReactions,
    reactionActors: row.client_device_info?.reactionActors,
    comments: Array.isArray(row.comments)
      ? row.comments.map((c: any) => {
          const reactionsAttachment = Array.isArray(c.attachments)
            ? c.attachments.find((a: any) => a?.id === "__reactions__")
            : null;
          const cleanAttachments = Array.isArray(c.attachments)
            ? c.attachments.filter((a: any) => a?.id !== "__reactions__")
            : [];
          return {
            id: c.id,
            author: c.author,
            authorRole: (c.author_role as any) || "guest",
            body: c.body,
            attachments: cleanAttachments,
            reactions: reactionsAttachment?.reactions || c.reactions || undefined,
            reactionActors: reactionsAttachment?.reactionActors,
            editedAt: c.edited_at ? dateLabel(new Date(c.edited_at).getTime()) : undefined,
            createdAt: c.created_at ? dateLabel(new Date(c.created_at).getTime()) : "Just now",
            createdAtTimestamp: c.created_at ? new Date(c.created_at).getTime() : Date.now(),
          };
        })
      : [],
  };
}

export function projects(): Project[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return ensureDemoInProjects(seed);
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      const cleaned = data
        .filter((p) => p && !LEGACY_SEED_IDS.has(p.id))
        .map((p) => ({
          ...p,
          checkMessage: cleanCheckMessageString(p.checkMessage),
        }));
      return ensureDemoInProjects(cleaned);
    }
    return ensureDemoInProjects(seed);
  } catch {
    return ensureDemoInProjects(seed);
  }
}

export function feedback(): Issue[] {
  try {
    const raw = localStorage.getItem(FEEDBACK);
    if (!raw) return ensureDemoInIssues([]);
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      return ensureDemoInIssues(data);
    }
    return ensureDemoInIssues([]);
  } catch {
    return ensureDemoInIssues([]);
  }
}

export function issues(): Issue[] {
  return feedback();
}

function save(items: Project[]) {
  localStorage.setItem(KEY, JSON.stringify(ensureDemoInProjects(items)));
  window.dispatchEvent(new Event(EVENT));
}

/** Update project in Supabase first; only update local state once server confirms. */
export async function updateProject(id: string, patch: Partial<Project>): Promise<void> {
  if (id === DEMO_PROJECT_ID) {
    writeDemoOverrides({ ...patch, updatedAt: Date.now() });
    await syncProjectPatchToSupabase(id, patch).catch(() => {});
    save(projects().map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)));
    return;
  }
  await syncProjectPatchToSupabase(id, patch);
  save(projects().map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)));
}

/** Link and privacy changes are only confirmed after the server persists them. */
export async function updateProjectAccess(
  id: string,
  patch: Pick<Partial<Project>, "token" | "previousTokens" | "isPrivate">
): Promise<void> {
  const current = projects().find((p) => p.id === id);
  if (!current) throw new Error("Project not found");
  if (id === DEMO_PROJECT_ID) {
    writeDemoOverrides({ ...patch, updatedAt: Date.now() });
    save(projects().map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)));
    return;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .from("projects")
      .update({
        ...(patch.token !== undefined ? { token: patch.token } : {}),
        check_message: buildCheckEnvelope({ ...current, ...patch }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .abortSignal(controller.signal)
      .single();

    if (error || !data) throw error || new Error("Project access settings could not be updated");
    save(projects().map((p) => (p.id === id ? mapDbProject(data) : p)));
  } finally {
    window.clearTimeout(timer);
  }
}

export async function toggleProjectPin(id: string): Promise<void> {
  const current = projects().find((p) => p.id === id);
  if (!current) return;
  const nextPinned = !current.pinned;
  if (id === DEMO_PROJECT_ID) {
    writeDemoOverrides({ pinned: nextPinned, updatedAt: Date.now() });
    await syncProjectPatchToSupabase(id, { pinned: nextPinned }).catch(() => {});
    save(projects().map((p) => (p.id === id ? { ...p, pinned: nextPinned } : p)));
    return;
  }
  await syncProjectPatchToSupabase(id, { pinned: nextPinned });
  save(projects().map((p) => (p.id === id ? { ...p, pinned: nextPinned } : p)));
}

export function slugify(value: string) {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "project"
  );
}

export function websiteUrl(value: string) {
  const url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !host.includes(".") ||
    /[\s]/.test(value) ||
    /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) ||
    /^[\d.]+$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error("Enter a public HTTPS website URL, without credentials or custom ports.");
  }
  url.hash = "";
  return url.href;
}

export async function syncProjectPatchToSupabase(id: string, patch: Partial<Project>): Promise<void> {
  const current = projects().find((p) => p.id === id);
  const updateObj: Record<string, any> = {};
  if (patch.name !== undefined) updateObj.name = patch.name;
  if (patch.status !== undefined) updateObj.status = patch.status;
  if (patch.websiteUrl !== undefined) updateObj.website_url = patch.websiteUrl;
  if (patch.pinned !== undefined) updateObj.pinned = patch.pinned;
  if (patch.archived !== undefined) updateObj.archived = patch.archived;
  if (patch.checkedAt !== undefined) updateObj.checked_at = new Date(patch.checkedAt).toISOString();
  if (patch.token !== undefined) updateObj.token = patch.token;
  if (patch.previewImageUrl !== undefined) updateObj.preview_image_url = patch.previewImageUrl;

  if (
    patch.checkMessage !== undefined ||
    patch.isPrivate !== undefined ||
    patch.previousTokens !== undefined
  ) {
    updateObj.check_message = buildCheckEnvelope({
      checkMessage: patch.checkMessage !== undefined ? patch.checkMessage : current?.checkMessage,
      isPrivate: patch.isPrivate !== undefined ? patch.isPrivate : current?.isPrivate,
      previousTokens: patch.previousTokens !== undefined ? patch.previousTokens : current?.previousTokens,
    });
  }
  updateObj.updated_at = new Date().toISOString();

  if (Object.keys(updateObj).length > 1) {
    const { error } = await supabase.from("projects").update(updateObj).eq("id", id);
    if (error) throw error;
  }
}

/** Create a new project; persists to Supabase first before updating local state. */
export async function createProject(input: {
  name: string;
  websiteUrl: string;
  slug?: string;
  isCustom: boolean;
}): Promise<Project> {
  const url = websiteUrl(input.websiteUrl);
  const all = projects();
  const base = slugify(input.slug || input.name);
  let slug = base;
  let n = 2;
  while (all.some((p) => p.slug === slug)) slug = `${base}-${n++}`;

  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;

  let workspaceId: string | null = null;
  if (user) {
    const { data: member } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (member) {
      workspaceId = member.workspace_id;
    } else {
      const { data: ws } = await supabase
        .from("workspaces")
        .select("id")
        .eq("owner_id", user.id)
        .limit(1)
        .maybeSingle();
      if (ws) workspaceId = ws.id;
    }
  }

  if (!workspaceId) {
    const { data: anyWs } = await supabase.from("workspaces").select("id").limit(1).maybeSingle();
    if (anyWs) workspaceId = anyWs.id;
  }

  if (!workspaceId) {
    throw new Error("No active workspace found. Please make sure you are signed in.");
  }

  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replace(/-/g, "");
  void prewarmPreviewSession(id, url);

  const envelope = buildCheckEnvelope({
    isPrivate: false,
    previousTokens: [],
  });

  const { error: pErr } = await supabase
    .from("projects")
    .insert({
      id,
      workspace_id: workspaceId,
      owner_id: user?.id || null,
      name: input.name,
      slug,
      website_url: url,
      is_custom: input.isCustom,
      status: "PROBING",
      token,
      pinned: false,
      archived: false,
      check_message: envelope,
    });

  if (pErr) {
    throw pErr;
  }

  const { data: createdRow, error: fetchErr } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !createdRow) {
    throw fetchErr || new Error("Failed to create project in database");
  }

  // The database creates V1, its entry page and capture outbox atomically with the project.

  if (user) {
    await supabase.from("project_members").upsert(
      {
        project_id: id,
        user_id: user.id,
        email: user.email || "",
        name: user.user_metadata?.name || user.email?.split("@")[0] || "Owner",
        role: "owner",
        status: "active",
      },
      { onConflict: "project_id, email" }
    );
  }

  const p = mapDbProject(createdRow);
  save([...all, p]);
  return p;
}

export async function fetchProjectsFromSupabase(): Promise<Project[]> {
  try {
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !data) return projects();
    const mapped = ensureDemoInProjects(data.map(mapDbProject));
    save(mapped);
    return mapped;
  } catch {
    return projects();
  }
}

export async function fetchProjectById(id: string): Promise<Project | null> {
  const cleanId = id.trim();
  if (cleanId === DEMO_PROJECT_ID || cleanId === "demo" || cleanId === "saleor") {
    const demo = getEffectiveDemoProject() || DEMO_SALEOR_PROJECT;
    const all = projects();
    if (!all.some((x) => x.id === demo.id)) {
      save([...all, demo]);
    }
    return demo;
  }

  try {
    let { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", cleanId)
      .maybeSingle();

    if (!data) {
      const tokenRes = await supabase
        .from("projects")
        .select("*")
        .eq("token", cleanId)
        .maybeSingle();
      data = tokenRes.data;
      error = tokenRes.error;
    }

    if (error || !data) return null;
    const p = mapDbProject(data);
    const all = projects();
    if (!all.some((x) => x.id === p.id)) {
      save([...all, p]);
    } else {
      save(all.map((x) => (x.id === p.id ? p : x)));
    }
    return p;
  } catch {
    return null;
  }
}

/** Delete project from Supabase first; only update local state once confirmed. */
export async function deleteProject(id: string): Promise<void> {
  if (id === DEMO_PROJECT_ID) {
    writeDemoOverrides({ deleted: true });
    try {
      await supabase.from("projects").delete().eq("id", id);
    } catch {
      // ignore if demo project is not in DB
    }
  } else {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) {
      throw error;
    }
  }

  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().filter((i) => (i.projectId ?? "") !== id))
  );
  const annotations = JSON.parse(localStorage.getItem("proofly-annotations-v1") ?? "[]");
  if (Array.isArray(annotations)) {
    localStorage.setItem(
      "proofly-annotations-v1",
      JSON.stringify(annotations.filter((a) => typeof a.scope !== "string" || !a.scope.startsWith(`${id}:`)))
    );
  }
  const headlines = JSON.parse(localStorage.getItem("proofly-headlines-v1") ?? "{}");
  localStorage.setItem(
    "proofly-headlines-v1",
    JSON.stringify(Object.fromEntries(Object.entries(headlines).filter(([key]) => !key.startsWith(`${id}:`))))
  );
  const current = JSON.parse(localStorage.getItem("proofly-current-project-v1") ?? "null");
  if (current?.id === id) localStorage.removeItem("proofly-current-project-v1");
  save(projects().filter((p) => p.id !== id));
}

export function cacheProjectIssues(projectId: string, items: Issue[]) {
  const effectiveItems =
    projectId === DEMO_PROJECT_ID && items.length === 0 ? getSeedDemoIssues() : items;
  const updated = [...feedback().filter((i) => i.projectId !== projectId), ...effectiveItems];
  try {
    const serialized = JSON.stringify(updated);
    if (localStorage.getItem(FEEDBACK) === serialized) return;
    localStorage.setItem(FEEDBACK, serialized);
    window.dispatchEvent(new Event(EVENT));
  } catch { /* A storage failure must not prevent live updates. */ }
}

export async function fetchIssuesForProject(projectId: string): Promise<Issue[]> {
  try {
    const { data, error } = await supabase
      .from("issues")
      .select("*, comments(*)")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (error || !data) return projectIssues(feedback(), projectId);
    const mapped =
      projectId === DEMO_PROJECT_ID && data.length === 0
        ? projectIssues(feedback(), projectId)
        : data.map(mapDbIssue);
    cacheProjectIssues(projectId, mapped);
    return mapped;
  } catch {
    return projectIssues(feedback(), projectId);
  }
}

export async function syncIssueToSupabase(issue: Issue): Promise<any> {
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;
  const { data, error } = await supabase
    .from("issues")
    .upsert({
      id: issue.id,
      project_id: issue.projectId,
      version_id: issue.versionId,
      code: issue.code,
      title: issue.title,
      description: issue.description || null,
      page_path: normalizeReviewPath(issue.pagePath),
      status: issue.status,
      priority: issue.priority,
      category: issue.category,
      type: issue.type || "Bug",
      author: issue.author,
      author_id: user?.id || null,
      anchor_data: issue.anchor || null,
      area_data: issue.area || null,
      client_device_info:
        issue.clientDeviceInfo || issue.elementContext || issue.elementSelector
          ? {
              ...(issue.clientDeviceInfo || {}),
              ...(issue.elementContext ? { elementContext: issue.elementContext } : {}),
              ...(issue.elementSelector || issue.elementContext?.selector
                ? { elementSelector: issue.elementSelector || issue.elementContext?.selector }
                : {}),
            }
          : null,
    })
    .select("*")
    .single();

  if (error) throw error;

  if (issue.comments && issue.comments.length > 0) {
    for (const comment of issue.comments) {
      await syncCommentToSupabase(issue.id, comment);
    }
  }
  return data;
}

export async function updateIssueInSupabase(id: string, updates: Partial<Issue>): Promise<void> {
  const current = feedback().find(issue => issue.id === id);
  if (!current) throw new Error("Reload the feedback before editing it.");
  const next = { ...current, ...updates };
  if (updates.reactions !== undefined) {
    next.clientDeviceInfo = { ...current.clientDeviceInfo, ...updates.clientDeviceInfo, reactions: updates.reactions };
  }
  await applyReviewOperations(issueOperations([current], [next]));
}

export async function syncIssueStatusToSupabase(id: string, status: IssueStatus): Promise<void> {
  await updateIssueInSupabase(id, { status });
}

export async function deleteIssueFromSupabase(id: string): Promise<void> {
  const current = feedback().find(issue => issue.id === id);
  if (!current) throw new Error("Reload the feedback before deleting it.");
  await applyReviewOperations(issueOperations([current], []));
}

export async function syncCommentToSupabase(issueId: string, comment: any): Promise<any> {
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;
  const commentId = comment.id && /^[0-9a-f-]{36}$/i.test(comment.id) ? comment.id : crypto.randomUUID();
  const attachments = Array.isArray(comment.attachments) ? [...comment.attachments] : [];
  if (comment.reactions) {
    attachments.push({ id: "__reactions__", name: "__reactions__", url: "", reactions: comment.reactions } as any);
  }
  const { data, error } = await supabase
    .from("comments")
    .insert({
      id: commentId,
      issue_id: issueId,
      author: comment.author,
      author_role: comment.authorRole || "guest",
      author_id: user?.id || null,
      body: comment.body,
      attachments,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateCommentInSupabase(
  commentId: string,
  patch: { body?: string; attachments?: CommentAttachment[]; reactions?: Record<string, string[]> }
): Promise<void> {
  const updateData: Record<string, any> = {
    edited_at: new Date().toISOString(),
  };
  if (patch.body !== undefined) {
    updateData.body = patch.body;
  }
  if (patch.attachments !== undefined || patch.reactions !== undefined) {
    const clean = Array.isArray(patch.attachments) ? patch.attachments.filter((a) => a.id !== "__reactions__") : [];
    if (patch.reactions) {
      clean.push({ id: "__reactions__", name: "__reactions__", url: "", reactions: patch.reactions } as any);
    }
    updateData.attachments = clean;
  }
  const { error } = await supabase.from("comments").update(updateData).eq("id", commentId);
  if (error) throw error;
}

export async function deleteCommentFromSupabase(commentId: string): Promise<void> {
  const { error } = await supabase.from("comments").delete().eq("id", commentId);
  if (error) throw error;
}

export async function setIssueStatus(id: string, status: IssueStatus): Promise<void> {
  await syncIssueStatusToSupabase(id, status);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().map((i) => (i.id === id ? { ...i, status } : i)))
  );
  window.dispatchEvent(new Event(EVENT));
}

export async function updateIssue(id: string, updates: Partial<Issue>): Promise<void> {
  await updateIssueInSupabase(id, updates);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().map((i) => (i.id === id ? { ...i, ...updates, editedAt: "Just now" } : i)))
  );
  window.dispatchEvent(new Event(EVENT));
}

export async function addIssueComment(
  issueId: string,
  comment: {
    author: string;
    authorRole: "owner" | "admin" | "reviewer" | "client" | "approver" | "guest";
    body: string;
    attachments?: CommentAttachment[];
  }
): Promise<any> {
  const commentId = crypto.randomUUID();
  const newComment = {
    id: commentId,
    author: comment.author,
    authorRole: comment.authorRole,
    body: comment.body,
    attachments: comment.attachments || [],
    createdAt: "Just now",
  };
  const targetIssue = feedback().find((i) => i.id === issueId);
  if (targetIssue?.projectId === DEMO_PROJECT_ID) {
    await syncCommentToSupabase(issueId, newComment).catch(() => {});
  } else {
    await syncCommentToSupabase(issueId, newComment);
  }
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(
      feedback().map((i) => {
        if (i.id !== issueId) return i;
        return {
          ...i,
          comments: [...(i.comments || []), newComment],
          editedAt: "Just now",
        };
      })
    )
  );
  window.dispatchEvent(new Event(EVENT));
  return newComment;
}

export async function editIssueComment(
  issueId: string,
  commentId: string,
  patch: { body?: string; attachments?: CommentAttachment[] }
): Promise<boolean> {
  const targetIssue = feedback().find((i) => i.id === issueId);
  const existingComment = targetIssue?.comments?.find((c) => c.id === commentId);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(
      feedback().map((i) => {
        if (i.id !== issueId) return i;
        return {
          ...i,
          editedAt: "Just now",
          comments: (i.comments || []).map((c) => {
            if (c.id !== commentId) return c;
            return {
              ...c,
              ...(patch.body !== undefined ? { body: patch.body } : {}),
              ...(patch.attachments !== undefined ? { attachments: patch.attachments } : {}),
              editedAt: "Just now",
            };
          }),
        };
      })
    )
  );
  window.dispatchEvent(new Event(EVENT));
  try {
    await updateCommentInSupabase(commentId, {
      body: patch.body,
      attachments: patch.attachments ?? existingComment?.attachments,
      reactions: existingComment?.reactions,
    });
  } catch (err) {
    if (targetIssue?.projectId !== DEMO_PROJECT_ID) {
      throw err;
    }
  }
  return true;
}

export async function deleteIssueComment(issueId: string, commentId: string): Promise<boolean> {
  const targetIssue = feedback().find((i) => i.id === issueId);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(
      feedback().map((i) => {
        if (i.id !== issueId) return i;
        return {
          ...i,
          editedAt: "Just now",
          comments: (i.comments || []).filter((c) => c.id !== commentId),
        };
      })
    )
  );
  window.dispatchEvent(new Event(EVENT));
  try {
    await deleteCommentFromSupabase(commentId);
  } catch (err) {
    if (targetIssue?.projectId !== DEMO_PROJECT_ID) {
      throw err;
    }
  }
  return true;
}

export async function toggleIssueReaction(
  issueId: string,
  replyId: string | undefined,
  emoji: string,
  reviewer: string,
  actorId?: string
): Promise<void> {
  const all = feedback();
  const targetIssue = all.find((i) => i.id === issueId);
  if (!targetIssue) return;
  const actor = actorId || guestReviewerIdentity();
  const targetContainer = replyId
    ? targetIssue.comments.find((c) => c.id === replyId)
    : targetIssue;
  if (!targetContainer) return;

  const hasReacted = targetContainer.reactionActors?.[emoji]
    ? Boolean(targetContainer.reactionActors[emoji][actor])
    : Boolean(targetContainer.reactions?.[emoji]?.includes(reviewer));
  const added = !hasReacted;

  const nextAll = applyOptimisticReactionToIssues(all, {
    targetId: replyId || issueId,
    reply: Boolean(replyId),
    emoji,
    reviewer,
    added,
    actor,
  });

  localStorage.setItem(FEEDBACK, JSON.stringify(nextAll));
  window.dispatchEvent(new Event(EVENT));

  if (targetIssue.projectId) {
    setCollaborationScope(targetIssue.projectId, targetIssue.versionId || "");
  }
  await applyReviewReaction({
    targetId: replyId || issueId,
    reply: Boolean(replyId),
    emoji,
    reviewer,
    added,
    actor,
  }).catch(() => {});
}

export async function deleteIssue(id: string): Promise<void> {
  await deleteIssueFromSupabase(id);
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().filter((i) => i.id !== id)));
  window.dispatchEvent(new Event(EVENT));
}

export async function batchSetIssueStatus(ids: string[], status: IssueStatus): Promise<void> {
  if (!ids.length) return;
  await Promise.all(ids.map((id) => syncIssueStatusToSupabase(id, status).catch(() => {})));
  const idSet = new Set(ids);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().map((i) => (idSet.has(i.id) ? { ...i, status } : i)))
  );
  window.dispatchEvent(new Event(EVENT));
}

export async function batchDeleteIssues(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await Promise.all(ids.map((id) => deleteIssueFromSupabase(id).catch(() => {})));
  const idSet = new Set(ids);
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().filter((i) => !idSet.has(i.id)))
  );
  window.dispatchEvent(new Event(EVENT));
}

export function members(): ProjectMember[] {
  try {
    const raw = localStorage.getItem(MEMBERS_KEY);
    if (!raw) return ensureDemoInMembers(seedMembers);
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      return ensureDemoInMembers(data);
    }
    return ensureDemoInMembers(seedMembers);
  } catch {
    return ensureDemoInMembers(seedMembers);
  }
}

export function saveMembers(items: ProjectMember[]) {
  localStorage.setItem(MEMBERS_KEY, JSON.stringify(ensureDemoInMembers(items)));
  window.dispatchEvent(new Event(EVENT));
}

export function projectMembers(projectId: string): ProjectMember[] {
  return members().filter((m) => m.projectId === projectId);
}

export function mapDbProjectMember(m: any): ProjectMember {
  return { id: m.id, projectId: m.project_id, userId: m.user_id,
    name: m.name || m.email?.split("@")[0] || "Member", email: m.email, role: m.role,
    status: m.status, avatarColor: m.avatar_color || "#087BFF",
    joinedAt: m.joined_at ? dateLabel(new Date(m.joined_at).getTime()) : "Recently" };
}

/** Fetch members directly from Supabase project_members table. */
export async function fetchProjectMembersFromSupabase(projectId: string): Promise<ProjectMember[]> {
  try {
    const { data, error } = await supabase
      .from("project_members")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (error || !data) return projectMembers(projectId);

    const mapped =
      projectId === DEMO_PROJECT_ID && data.length === 0
        ? DEMO_SEED_MEMBERS
        : data.map(mapDbProjectMember);

    const other = members().filter((m) => m.projectId !== projectId);
    saveMembers([...other, ...mapped]);
    return mapped;
  } catch {
    return projectMembers(projectId);
  }
}

export async function addProjectMember(
  member: Omit<ProjectMember, "id" | "joinedAt">
): Promise<ProjectMember> {
  if (member.projectId === DEMO_PROJECT_ID) {
    const localMember: ProjectMember = {
      id: `demo-member-${crypto.randomUUID()}`,
      projectId: member.projectId,
      userId: member.userId || null,
      name: member.name.trim(),
      email: member.email.toLowerCase().trim(),
      role: member.role,
      status: member.status || "invited",
      avatarColor: member.avatarColor || "#087BFF",
      joinedAt: "Just now",
    };
    const other = members().filter(
      (m) => !(m.projectId === localMember.projectId && m.email.toLowerCase() === localMember.email.toLowerCase())
    );
    saveMembers([...other, localMember]);
    return localMember;
  }
  // Check if profile exists for this email
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", member.email.trim())
    .maybeSingle();

  const { data, error } = await supabase
    .from("project_members")
    .upsert(
      {
        project_id: member.projectId,
        user_id: profile?.id || null,
        email: member.email.toLowerCase().trim(),
        name: member.name.trim(),
        role: member.role,
        status: member.status || "invited",
        avatar_color: member.avatarColor || "#087BFF",
      },
      { onConflict: "project_id, email" }
    )
    .select("*")
    .single();

  if (error || !data) throw error || new Error("Failed to save member in database");

  const newMember: ProjectMember = {
    id: data.id,
    projectId: data.project_id,
    userId: data.user_id,
    name: data.name,
    email: data.email,
    role: data.role as ProjectRole,
    status: data.status as ProjectMember["status"],
    avatarColor: data.avatar_color || "#087BFF",
    joinedAt: "Just now",
  };

  const other = members().filter(
    (m) => !(m.projectId === newMember.projectId && m.email.toLowerCase() === newMember.email.toLowerCase())
  );
  saveMembers([...other, newMember]);
  return newMember;
}

export async function removeProjectMember(memberId: string): Promise<void> {
  const target = members().find((m) => m.id === memberId);
  if (target && target.projectId !== DEMO_PROJECT_ID) {
    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("project_id", target.projectId)
      .ilike("email", target.email);
    if (error) throw error;
  }
  saveMembers(members().filter((m) => m.id !== memberId));
}

export async function updateProjectMemberRole(
  memberId: string,
  role: ProjectMember["role"]
): Promise<void> {
  const target = members().find((m) => m.id === memberId);
  if (target && target.projectId !== DEMO_PROJECT_ID) {
    const { error } = await supabase
      .from("project_members")
      .update({ role })
      .eq("project_id", target.projectId)
      .ilike("email", target.email);
    if (error) throw error;
  }
  saveMembers(members().map((m) => (m.id === memberId ? { ...m, role } : m)));
}

/** Determine accurate project role for the current user. */
export function getProjectRole(
  project: Project | null | undefined,
  membersList: ProjectMember[],
  userId: string | null | undefined,
  userEmail: string | null | undefined,
  workspaceRole?: string | null
): "owner" | "admin" | "reviewer" | "client" | "approver" | "guest" {
  if (!project) return "guest";
  if (!userId) return "guest";
  if (project.id === DEMO_PROJECT_ID) return "owner";
  if (project.ownerId && project.ownerId === userId) return "owner";
  if (workspaceRole === "owner") return "owner";
  if (workspaceRole === "admin") return "admin";

  const member = membersList.find(
    (m) =>
      m.projectId === project.id &&
      (m.email.toLowerCase() === (userEmail || "").toLowerCase() || m.userId === userId)
  );
  if (member) return member.role;

  return "reviewer";
}

export function canManageProject(role: string): boolean {
  return role === "owner" || role === "admin";
}

export function canManageMembers(role: string): boolean {
  return role === "owner" || role === "admin";
}

export function canDeleteProject(role: string): boolean {
  return role === "owner";
}

export function canChangeIssueStatus(role: string): boolean {
  return role === "owner" || role === "admin" || role === "reviewer" || role === "approver";
}

let workspaceSubscribers = 0;
let stopWorkspaceRealtime: (() => void) | undefined;

function subscribeWorkspaceRealtime() {
  workspaceSubscribers++;
  if (!stopWorkspaceRealtime) {
    const loop = liveRefresh(async signal => {
      const [projectResult, issueResult, memberResult] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }).abortSignal(signal),
        supabase.from("issues").select("*, comments(*)").order("created_at").abortSignal(signal),
        supabase.from("project_members").select("*").abortSignal(signal),
      ]);
      if (projectResult.error || issueResult.error || memberResult.error) throw projectResult.error || issueResult.error || memberResult.error;
      return () => {
        try {
          const nextProjects = ensureDemoInProjects((projectResult.data || []).map(mapDbProject));
          const dbIssues = (issueResult.data || []).map(mapDbIssue);
          const localDemoIssues = feedback().filter((i) => i.projectId === DEMO_PROJECT_ID);
          const mergedIssues = ensureDemoInIssues(
            dbIssues.some((i) => i.projectId === DEMO_PROJECT_ID)
              ? dbIssues
              : [...dbIssues.filter((i) => i.projectId !== DEMO_PROJECT_ID), ...localDemoIssues]
          );
          const dbMembers = (memberResult.data || []).map(mapDbProjectMember);
          const localDemoMembers = members().filter((m) => m.projectId === DEMO_PROJECT_ID);
          const mergedMembers = ensureDemoInMembers(
            dbMembers.some((m) => m.projectId === DEMO_PROJECT_ID)
              ? dbMembers
              : [...dbMembers.filter((m) => m.projectId !== DEMO_PROJECT_ID), ...localDemoMembers]
          );
          localStorage.setItem(KEY, JSON.stringify(nextProjects));
          localStorage.setItem(FEEDBACK, JSON.stringify(mergedIssues));
          localStorage.setItem(MEMBERS_KEY, JSON.stringify(mergedMembers));
          window.dispatchEvent(new Event(EVENT));
        } catch { /* Keep the previous cache when browser storage is unavailable. */ }
      };
    }, error => console.warn("Workspace refresh failed", error));
    const connection = openRealtimeChannel("proofly:workspace", { config: {} }, channel => {
      for (const table of ["projects", "issues", "comments", "project_members"]) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, () => { void loop.refresh(); });
      }
      channel.subscribe(status => { if (status === "SUBSCRIBED") void loop.refresh(); });
    });
    const auth = supabase.auth.onAuthStateChange(() => { void loop.refresh(); });
    void loop.refresh();
    stopWorkspaceRealtime = () => { loop.dispose(); auth.data.subscription.unsubscribe(); connection.dispose(); };
  }
  return () => {
    if (--workspaceSubscribers === 0) { stopWorkspaceRealtime?.(); stopWorkspaceRealtime = undefined; }
  };
}

export function useWorkspace() {
  const [value, setValue] = useState(() => ({
    projects: projects(),
    issues: feedback(),
    members: members(),
  }));

  useEffect(() => {
    const unsubscribe = subscribeWorkspaceRealtime();
    void prewarmPreviewSession(DEMO_PROJECT_ID, DEMO_SALEOR_PROJECT.websiteUrl);
    for (const p of projects().filter((x) => !x.archived).slice(0, 6)) {
      void prewarmPreviewSession(p.id, p.websiteUrl);
    }

    const refresh = () => {
      const currentProjects = projects();
      for (const p of currentProjects.filter((x) => !x.archived).slice(0, 6)) {
        void prewarmPreviewSession(p.id, p.websiteUrl);
      }
      setValue({
        projects: currentProjects,
        issues: feedback(),
        members: members(),
      });
    };
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return value;
}

export const projectIssues = (items: Issue[], id: string) =>
  items.filter((i) => (i.projectId ?? "") === id);

export const shareUrl = (p: Project) => (p.token ? `${window.location.origin}/r/${p.token}` : "");

export const dateLabel = (value: number) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);

const running = new Set<string>();

async function probe(p: Project) {
  const key = `${p.id}:${p.websiteUrl}`;
  if (running.has(key)) return;
  running.add(key);
  let session = "";
  let keepSession = false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  const complete = (status: LiveState, checkMessage: string) => {
    if (projects().some((x) => x.id === p.id && x.websiteUrl === p.websiteUrl && x.status === "PROBING")) {
      void updateProject(p.id, { status, checkMessage, checkedAt: Date.now() });
    }
  };
  try {
    const ancestorOrigins = previewAncestors();
    const created = await readPreviewResponse(
      await fetch(PREVIEW_API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: p.id,
          websiteUrl: p.websiteUrl,
          appOrigin: location.origin,
          ancestorOrigins,
        }),
        signal: controller.signal,
      })
    );
    if (!/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Invalid response from the preview gateway.");
    session = created.id;
    if (created.status === "PREVIEW_AVAILABLE" && created.previewUrl && created.nonce) {
      keepSession = true;
      const ready = await preparePreviewSession(created, created.id, ancestorOrigins, controller.signal, null);
      releasePreviewSession(p.id, p.websiteUrl, ready);
      void prewarmPreviewSession(p.id, p.websiteUrl);
      complete("READY", "Your website supports live review.");
      return;
    }
    while (!controller.signal.aborted) {
      const data = await readPreviewResponse(
        await fetch(`${PREVIEW_API}/${session}`, { signal: controller.signal, cache: "no-store" })
      );
      if (data.status === "PREVIEW_AVAILABLE") {
        keepSession = true;
        if (data.previewUrl && data.nonce) {
          const ready = await preparePreviewSession(data, session, ancestorOrigins, controller.signal, null);
          releasePreviewSession(p.id, p.websiteUrl, ready);
          void prewarmPreviewSession(p.id, p.websiteUrl);
        }
        complete("READY", "Your website supports live review.");
        return;
      }
      if (data.status !== "PROBING") {
        complete(
          /UNSUPPORTED|BLOCKED/.test(data.status) ? "UNSUPPORTED" : "TEMPORARY_ERROR",
          data.error?.message || "This website could not be checked. Please retry."
        );
        return;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 150));
    }
  } catch (error) {
    complete(
      "TEMPORARY_ERROR",
      controller.signal.aborted
        ? "The check timed out. Please retry."
        : error instanceof Error
        ? error.message
        : "Could not connect to the preview gateway."
    );
  } finally {
    clearTimeout(timeout);
    running.delete(key);
    if (session && !keepSession) void fetch(`${PREVIEW_API}/${session}`, { method: "DELETE" }).catch(() => {});
  }
}

export function useProjectProbes(items: Project[]) {
  useEffect(() => {
    items.filter((p) => p.status === "PROBING" && !p.archived).forEach((p) => void probe(p));
  }, [items]);
}
