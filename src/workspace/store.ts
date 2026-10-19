import { useEffect, useState } from "react";
import type { CommentAttachment, Issue, IssueStatus } from "@/review/types";
import { PREVIEW_API, previewAncestors, readPreviewResponse } from "@/review/previewSession";
import { supabase } from "@/lib/supabase";

export const LIVE_STATES = ["PROBING", "READY", "TEMPORARY_ERROR", "UNSUPPORTED"] as const;
export type LiveState = typeof LIVE_STATES[number];
export const ISSUE_STATES = ["new", "in-progress", "in-review", "done"] as const;
export const issueLabel: Record<string, string> = { new: "NEW", "in-progress": "IN_PROGRESS", "in-review": "IN_REVIEW", done: "DONE", reopened: "NEW" };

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

export interface ProjectMember {
  id: string;
  projectId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "reviewer" | "client" | "approver";
  status: "active" | "invited";
  avatarColor: string;
  joinedAt: string;
}

const KEY = "proofly-projects-v2";
const FEEDBACK = "proofly-feedback-v2";
const MEMBERS_KEY = "proofly-members-v2";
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

const seed: Project[] = [];
const seedIssues: Issue[] = [];
const seedMembers: ProjectMember[] = [];

// Automatic cleanup of legacy demo caches on browser load
if (typeof window !== "undefined") {
  try {
    const pRaw = localStorage.getItem(KEY);
    if (pRaw) {
      const parsed = JSON.parse(pRaw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((p: Project) => p && !LEGACY_SEED_IDS.has(p.id));
        if (cleaned.length !== parsed.length) {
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
} {
  if (!raw) return {};
  try {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      const obj = JSON.parse(trimmed);
      if (typeof obj === "object" && obj !== null) {
        return {
          checkMessage: obj.msg ?? undefined,
          isPrivate: Boolean(obj.isPrivate),
          previousTokens: Array.isArray(obj.previousTokens) ? obj.previousTokens : [],
        };
      }
    }
  } catch {
    // not JSON
  }
  return { checkMessage: raw };
}

export function buildCheckEnvelope(p: {
  checkMessage?: string;
  isPrivate?: boolean;
  previousTokens?: string[];
}): string | null {
  const isPrivate = p.isPrivate;
  const previousTokens = p.previousTokens;
  const msg = p.checkMessage;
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
    checkMessage: env.checkMessage ?? db.check_message,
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
  return {
    id: row.id,
    projectId: row.project_id,
    versionId: row.version_id || "v1",
    code: row.code || "#1",
    title: row.title,
    description: row.description,
    pagePath: row.page_path || "/",
    status: (row.status as IssueStatus) || "new",
    priority: row.priority || "medium",
    category: row.category || "content",
    type: row.type || "Bug",
    author: row.author || "Reviewer",
    createdAt: "Just now",
    createdAtTimestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    anchor: row.anchor_data || undefined,
    area: row.area_data || undefined,
    clientDeviceInfo: row.client_device_info || undefined,
    anchorLabel: row.area_data ? "Area" : "Pin",
    comments: Array.isArray(row.comments)
      ? row.comments.map((c: any) => ({
          id: c.id,
          author: c.author,
          authorRole: c.author_role || "guest",
          body: c.body,
          attachments: c.attachments || [],
          createdAt: "Just now",
        }))
      : [],
  };
}

export function projects(): Project[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seed;
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      return data.filter((p) => p && !LEGACY_SEED_IDS.has(p.id));
    }
    return seed;
  } catch {
    return seed;
  }
}

export function feedback(): Issue[] {
  try {
    const raw = localStorage.getItem(FEEDBACK);
    if (!raw) return seedIssues;
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      return data.filter((i) => i && (!i.projectId || !LEGACY_SEED_IDS.has(i.projectId)));
    }
    return seedIssues;
  } catch {
    return seedIssues;
  }
}

export function issues(): Issue[] {
  return feedback();
}

function save(items: Project[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export function updateProject(id: string, patch: Partial<Project>) {
  save(projects().map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)));
  void syncProjectPatchToSupabase(id, patch);
}

/** Link and privacy changes are only confirmed after the server persists them. */
export async function updateProjectAccess(id: string, patch: Pick<Partial<Project>, "token" | "previousTokens" | "isPrivate">) {
  const current = projects().find((p) => p.id === id);
  if (!current) throw new Error("Project not found");
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase.from("projects").update({
      ...(patch.token !== undefined ? { token: patch.token } : {}),
      check_message: buildCheckEnvelope({ ...current, ...patch }),
      updated_at: new Date().toISOString(),
    }).eq("id", id).select("*").abortSignal(controller.signal).single();
    if (error || !data) throw error || new Error("Project could not be updated");
    save(projects().map((p) => p.id === id ? mapDbProject(data) : p));
  } finally {
    window.clearTimeout(timer);
  }
}

export function toggleProjectPin(id: string) {
  const current = projects().find((p) => p.id === id);
  const nextPinned = !current?.pinned;
  save(projects().map((p) => (p.id === id ? { ...p, pinned: nextPinned } : p)));
  void syncProjectPatchToSupabase(id, { pinned: nextPinned });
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

export async function syncProjectToSupabase(p: Project) {
  try {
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

    if (workspaceId) {
      const envelope = buildCheckEnvelope({
        checkMessage: p.checkMessage,
        isPrivate: p.isPrivate,
        previousTokens: p.previousTokens,
      });

      const { error: pErr } = await supabase.from("projects").upsert({
        id: p.id,
        workspace_id: workspaceId,
        owner_id: user?.id || null,
        name: p.name,
        slug: p.slug,
        website_url: p.websiteUrl,
        is_custom: p.isCustom,
        status: p.status,
        token: p.token,
        preview_image_url: p.previewImageUrl || null,
        pinned: p.pinned || false,
        archived: p.archived || false,
        check_message: envelope,
      });

      if (!pErr) {
        await supabase.from("review_versions").upsert(
          {
            project_id: p.id,
            ordinal: 1,
            title: "Version 1",
            state: "in-review",
            is_current: true,
            created_by: user?.id || null,
          },
          { onConflict: "project_id, ordinal" }
        );

        await supabase.from("project_pages").upsert(
          {
            project_id: p.id,
            pathname: "/",
            title: "Homepage",
          },
          { onConflict: "project_id, pathname" }
        );

        if (user) {
          await supabase.from("project_members").upsert(
            {
              project_id: p.id,
              user_id: user.id,
              email: user.email || "",
              name: user.user_metadata?.name || user.email?.split("@")[0] || "Owner",
              role: "owner",
              status: "active",
            },
            { onConflict: "project_id, email" }
          );
        }
      }
    }
  } catch (err) {
    console.warn("Could not sync project to Supabase:", err);
  }
}

export async function syncProjectPatchToSupabase(id: string, patch: Partial<Project>) {
  try {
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
      await supabase.from("projects").update(updateObj).eq("id", id);
    }
  } catch (err) {
    console.warn("Could not patch project in Supabase:", err);
  }
}

export function createProject(input: {
  name: string;
  websiteUrl: string;
  slug?: string;
  isCustom: boolean;
}) {
  const url = websiteUrl(input.websiteUrl);
  const all = projects();
  const base = slugify(input.slug || input.name);
  let slug = base;
  let n = 2;
  while (all.some((p) => p.slug === slug)) slug = `${base}-${n++}`;
  
  // Use standard UUID format so Supabase accepts it cleanly
  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replace(/-/g, "");

  const p: Project = {
    ...input,
    websiteUrl: url,
    id,
    slug,
    token,
    status: "PROBING",
    archived: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  save([...all, p]);
  void syncProjectToSupabase(p);
  return p;
}

export async function fetchProjectsFromSupabase(): Promise<Project[]> {
  try {
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !data || data.length === 0) return projects();
    const mapped = data.map(mapDbProject);
    const local = projects();
    const map = new Map<string, Project>();
    for (const p of local) map.set(p.id, p);
    for (const p of mapped) map.set(p.id, p);
    const merged = Array.from(map.values());
    localStorage.setItem(KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(EVENT));
    return merged;
  } catch {
    return projects();
  }
}

export async function fetchProjectById(id: string): Promise<Project | null> {
  const cleanId = id.trim();
  const local = projects().find(
    (p) => p.id === cleanId || p.token?.toLowerCase() === cleanId.toLowerCase()
  );
  if (local) return local;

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

export function deleteProject(id: string) {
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
  void supabase.from("projects").delete().eq("id", id);
}

export async function fetchIssuesForProject(projectId: string): Promise<Issue[]> {
  try {
    const { data, error } = await supabase
      .from("issues")
      .select("*, comments(*)")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (error || !data) return projectIssues(feedback(), projectId);
    const mapped = data.map(mapDbIssue);
    const all = feedback();
    const other = all.filter((i) => i.projectId !== projectId);
    const updated = [...other, ...mapped];
    localStorage.setItem(FEEDBACK, JSON.stringify(updated));
    window.dispatchEvent(new Event(EVENT));
    return mapped;
  } catch {
    return projectIssues(feedback(), projectId);
  }
}

export async function syncIssueToSupabase(issue: Issue) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    await supabase.from("issues").upsert({
      id: issue.id,
      project_id: issue.projectId,
      version_id: issue.versionId && /^[0-9a-f-]{36}$/i.test(issue.versionId) ? issue.versionId : null,
      code: issue.code,
      title: issue.title,
      description: issue.description || null,
      page_path: issue.pagePath || "/",
      status: issue.status,
      priority: issue.priority,
      category: issue.category,
      type: issue.type || "Bug",
      author: issue.author,
      author_id: user?.id || null,
      anchor_data: issue.anchor || null,
      area_data: issue.area || null,
      client_device_info: issue.clientDeviceInfo || null,
    });
    if (issue.comments && issue.comments.length > 0) {
      for (const comment of issue.comments) {
        await syncCommentToSupabase(issue.id, comment);
      }
    }
  } catch (err) {
    console.warn("Could not sync issue to Supabase:", err);
  }
}

export async function syncIssueStatusToSupabase(id: string, status: IssueStatus) {
  try {
    await supabase.from("issues").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  } catch (err) {
    console.warn("Could not update issue status in Supabase:", err);
  }
}

export async function deleteIssueFromSupabase(id: string) {
  try {
    await supabase.from("issues").delete().eq("id", id);
  } catch (err) {
    console.warn("Could not delete issue from Supabase:", err);
  }
}

export async function syncCommentToSupabase(issueId: string, comment: any) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    await supabase.from("comments").insert({
      id: comment.id && /^[0-9a-f-]{36}$/i.test(comment.id) ? comment.id : crypto.randomUUID(),
      issue_id: issueId,
      author: comment.author,
      author_role: comment.authorRole || "guest",
      author_id: user?.id || null,
      body: comment.body,
      attachments: comment.attachments || [],
    });
  } catch (err) {
    console.warn("Could not sync comment to Supabase:", err);
  }
}

export function setIssueStatus(id: string, status: IssueStatus) {
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().map((i) => (i.id === id ? { ...i, status } : i)))
  );
  window.dispatchEvent(new Event(EVENT));
  void syncIssueStatusToSupabase(id, status);
}

export function updateIssue(id: string, updates: Partial<Issue>) {
  localStorage.setItem(
    FEEDBACK,
    JSON.stringify(feedback().map((i) => (i.id === id ? { ...i, ...updates, editedAt: "Just now" } : i)))
  );
  window.dispatchEvent(new Event(EVENT));
  const patch: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.priority !== undefined) patch.priority = updates.priority;
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.anchor !== undefined) patch.anchor_data = updates.anchor;
  if (updates.area !== undefined) patch.area_data = updates.area;
  void supabase.from("issues").update(patch).eq("id", id);
}

export function addIssueComment(
  issueId: string,
  comment: {
    author: string;
    authorRole: "owner" | "guest" | "approver";
    body: string;
    attachments?: CommentAttachment[];
  }
) {
  const commentId = crypto.randomUUID();
  const newComment = {
    id: commentId,
    author: comment.author,
    authorRole: comment.authorRole,
    body: comment.body,
    attachments: comment.attachments || [],
    createdAt: "Just now",
  };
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
  void syncCommentToSupabase(issueId, newComment);
  return newComment;
}

export function deleteIssue(id: string) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().filter((i) => i.id !== id)));
  window.dispatchEvent(new Event(EVENT));
  void deleteIssueFromSupabase(id);
}

export function members(): ProjectMember[] {
  try {
    const raw = localStorage.getItem(MEMBERS_KEY);
    if (!raw) return seedMembers;
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      return data.filter((m) => m && (!m.projectId || !LEGACY_SEED_IDS.has(m.projectId)));
    }
    return seedMembers;
  } catch {
    return seedMembers;
  }
}

export function saveMembers(items: ProjectMember[]) {
  localStorage.setItem(MEMBERS_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export function projectMembers(projectId: string): ProjectMember[] {
  return members().filter((m) => m.projectId === projectId);
}

export async function syncMemberToSupabase(member: ProjectMember) {
  try {
    await supabase.from("project_members").upsert(
      {
        project_id: member.projectId,
        email: member.email.toLowerCase(),
        name: member.name,
        role: member.role,
        status: member.status,
      },
      { onConflict: "project_id, email" }
    );
  } catch (err) {
    console.warn("Could not sync member to Supabase:", err);
  }
}

export function addProjectMember(member: Omit<ProjectMember, "id" | "joinedAt">) {
  const all = members();
  const newMember: ProjectMember = {
    ...member,
    id: `mem_${Date.now()}`,
    joinedAt: "Just now",
  };
  saveMembers([...all, newMember]);
  void syncMemberToSupabase(newMember);
  return newMember;
}

export function removeProjectMember(memberId: string) {
  const target = members().find((m) => m.id === memberId);
  saveMembers(members().filter((m) => m.id !== memberId));
  if (target) {
    void (async () => {
      try {
        await supabase
          .from("project_members")
          .delete()
          .eq("project_id", target.projectId)
          .eq("email", target.email.toLowerCase());
      } catch {}
    })();
  }
}

export function updateProjectMemberRole(memberId: string, role: ProjectMember["role"]) {
  const target = members().find((m) => m.id === memberId);
  saveMembers(members().map((m) => (m.id === memberId ? { ...m, role } : m)));
  if (target) {
    void (async () => {
      try {
        await supabase
          .from("project_members")
          .update({ role, updated_at: new Date().toISOString() })
          .eq("project_id", target.projectId)
          .eq("email", target.email.toLowerCase());
      } catch {}
    })();
  }
}

export function useWorkspace() {
  const [value, setValue] = useState(() => ({
    projects: projects(),
    issues: feedback(),
    members: members(),
  }));

  useEffect(() => {
    // Initial fetch from Supabase to sync real projects
    void fetchProjectsFromSupabase();

    const refresh = () =>
      setValue({
        projects: projects(),
        issues: feedback(),
        members: members(),
      });
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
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
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  const complete = (status: LiveState, checkMessage: string) => {
    if (projects().some((x) => x.id === p.id && x.websiteUrl === p.websiteUrl && x.status === "PROBING")) {
      updateProject(p.id, { status, checkMessage, checkedAt: Date.now() });
    }
  };
  try {
    const created = await readPreviewResponse(
      await fetch(PREVIEW_API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: p.id,
          websiteUrl: p.websiteUrl,
          appOrigin: location.origin,
          ancestorOrigins: previewAncestors(),
        }),
        signal: controller.signal,
      })
    );
    if (!/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Invalid response from the preview gateway.");
    session = created.id;
    while (!controller.signal.aborted) {
      const data = await readPreviewResponse(
        await fetch(`${PREVIEW_API}/${session}`, { signal: controller.signal, cache: "no-store" })
      );
      if (data.status === "PREVIEW_AVAILABLE") {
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
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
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
    if (session) void fetch(`${PREVIEW_API}/${session}`, { method: "DELETE" }).catch(() => {});
  }
}

export function useProjectProbes(items: Project[]) {
  useEffect(() => {
    items.filter((p) => p.status === "PROBING" && !p.archived).forEach((p) => void probe(p));
  }, [items]);
}
