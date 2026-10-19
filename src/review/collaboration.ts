import { supabase } from "@/lib/supabase";
import type { Annotation, Comment, Issue } from "./types";

type Row = Record<string, unknown>;
export function guestReviewerIdentity() {
  const key = "proofly-guest-reviewer";
  const fallback = `guest-${crypto.randomUUID()}`;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved && /^guest-[0-9a-f-]{36}$/.test(saved)) return saved;
    sessionStorage.setItem(key, fallback);
  } catch { /* The in-memory identity remains usable without storage. */ }
  return fallback;
}
export type ReviewOperation = {
  table: "issues" | "comments" | "review_markups" | "review_text_edits";
  id: string;
  before: Row | null;
  after: Row | null;
};

export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  if (typeof a !== "object" || typeof b !== "object") return false;
  const left = a as Row, right = b as Row;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every(key => sameValue(left[key], right[key]));
};

export function issueRow(issue: Issue): Row {
  return {
    project_id: issue.projectId, version_id: issue.versionId,
    code: issue.code, title: issue.title, description: issue.description || null,
    page_path: issue.pagePath, status: issue.status, priority: issue.priority, category: issue.category,
    type: issue.type || "Bug", author: issue.author, anchor_data: issue.anchor || null, area_data: issue.area || null,
    client_device_info: issue.clientDeviceInfo || null, tags: issue.tags || [],
    dev_notes: issue.devNotes || null, assignee_id: issue.assignee?.id || null,
  };
}

export function commentRow(comment: Comment, issueId: string): Row {
  return { issue_id: issueId, author: comment.author, author_role: comment.authorRole,
    body: comment.body, attachments: comment.attachments || [] };
}

function diffRow(table: ReviewOperation["table"], id: string, before: Row | null, after: Row | null): ReviewOperation[] {
  if (!before || !after) return [{ table, id, before, after }];
  const keys = Object.keys(after).filter(key => !sameValue(before[key], after[key]));
  return keys.length ? [{ table, id,
    before: Object.fromEntries(keys.map(key => [key, before[key] ?? null])),
    after: Object.fromEntries(keys.map(key => [key, after[key] ?? null])),
  }] : [];
}

export function issueOperations(before: Issue[], after: Issue[]): ReviewOperation[] {
  const old = new Map(before.map(issue => [issue.id, issue]));
  const next = new Map(after.map(issue => [issue.id, issue]));
  const operations: ReviewOperation[] = [];
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const a = old.get(id), b = next.get(id);
    if (a === b) continue;
    if (b) operations.push(...diffRow("issues", id, a ? issueRow(a) : null, issueRow(b)));
    const oldComments = new Map((a?.comments || []).map(comment => [comment.id, comment]));
    const newComments = new Map((b?.comments || []).map(comment => [comment.id, comment]));
    for (const commentId of new Set([...oldComments.keys(), ...newComments.keys()])) {
      const previous = oldComments.get(commentId), current = newComments.get(commentId);
      operations.push(...diffRow("comments", commentId, previous ? commentRow(previous, id) : null, current ? commentRow(current, id) : null));
    }
    // Delete known replies first. The server rejects deletion if a new reply arrived.
    if (a && !b) operations.push(...diffRow("issues", id, issueRow(a), null));
  }
  return operations;
}

export function annotationOperations(projectId: string, before: Annotation[], after: Annotation[]): ReviewOperation[] {
  const old = new Map(before.filter(a => a.scope.startsWith(`${projectId}:`)).map(a => [a.id, a]));
  const next = new Map(after.filter(a => a.scope.startsWith(`${projectId}:`)).map(a => [a.id, a]));
  return [...new Set([...old.keys(), ...next.keys()])].flatMap(id => {
    const a = old.get(id), b = next.get(id);
    return diffRow("review_markups", id, a ? { project_id: projectId, payload: a } : null, b ? { project_id: projectId, payload: b } : null);
  });
}

export function reverseOperations(operations: ReviewOperation[]): ReviewOperation[] {
  return [...operations].reverse().map(op => ({ ...op, before: op.after, after: op.before }));
}

export async function applyReviewOperations(operations: ReviewOperation[]): Promise<ReviewOperation[]> {
  if (!operations.length) return [];
  const { data, error } = await supabase.rpc("apply_review_operations", { operations }).abortSignal(AbortSignal.timeout(20_000));
  if (error) {
    if (error.message.includes("VERSION_")) throw new Error("This version is no longer writable. Open Versions and switch to the current review; your unsent draft stays here.");
    if (error.code === "P0002" || error.code === "23505") throw new Error("This item was changed by another reviewer. Your edit was not saved. Review the latest version and try again.");
    if (error.code === "PGRST202") throw new Error("Collaboration setup is incomplete. Apply the latest database migration before saving.");
    throw new Error(error.message);
  }
  window.dispatchEvent(new Event("proofly-review-saved"));
  return data as ReviewOperation[];
}
