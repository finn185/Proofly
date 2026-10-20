import { supabase } from "@/lib/supabase";
import type { Annotation, Comment, Issue, TextEdit } from "./types";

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

type ReactionOp = {
  table: "reaction";
  id: string;
  before: null;
  after: {
    targetId: string;
    reply: boolean;
    emoji: string;
    reviewer: string;
    added: boolean;
    actor: string;
  };
};

type StoredBatch = {
  batchId: string;
  ts: string;
  ops: Array<ReviewOperation | ReactionOp>;
};

const OP_SUMMARY = "__review_op_v1__";
const LOCAL_OPS_PREFIX = "proofly-review-ops-v1:";

let activeScope: { projectId: string; versionId: string } = {
  projectId: "",
  versionId: "",
};

const fallbackScopes = new Set<string>();
const baseVersionIdByProject = new Map<string, string>();

export function setCollaborationScope(projectId: string, versionId: string) {
  activeScope = { projectId, versionId };
}

function readLocalBatches(projectId: string): StoredBatch[] {
  if (!projectId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_OPS_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendLocalBatch(projectId: string, batch: StoredBatch) {
  if (!projectId) return;
  try {
    const existing = readLocalBatches(projectId).filter(b => b.batchId !== batch.batchId);
    existing.push(batch);
    localStorage.setItem(`${LOCAL_OPS_PREFIX}${projectId}`, JSON.stringify(existing.slice(-500)));
  } catch {
    // ignore storage quota errors
  }
}

function inferScopeFromOperations(operations: Array<ReviewOperation | ReactionOp>): { projectId: string; versionId: string } {
  let projectId = activeScope.projectId;
  let versionId = activeScope.versionId;
  for (const op of operations) {
    if (op.table === "reaction") continue;
    const row = op.after || op.before;
    if (!row) continue;
    if (!projectId && typeof row.project_id === "string") projectId = row.project_id;
    if (!versionId && typeof row.version_id === "string") versionId = row.version_id;
    if (!versionId && typeof row.version_key === "string") versionId = row.version_key;
    if (op.table === "review_markups" && row.payload && typeof (row.payload as any).scope === "string") {
      const parts = String((row.payload as any).scope).split(":");
      if (!projectId && parts[0]) projectId = parts[0];
      if (!versionId && parts[1]) versionId = parts[1];
    }
  }
  return { projectId, versionId };
}

async function persistFallbackBatch(operations: Array<ReviewOperation | ReactionOp>): Promise<void> {
  const { projectId, versionId } = inferScopeFromOperations(operations);
  if (!projectId) return;
  const batch: StoredBatch = {
    batchId: crypto.randomUUID(),
    ts: new Date().toISOString(),
    ops: operations,
  };
  appendLocalBatch(projectId, batch);

  const payload = JSON.stringify(batch);
  const cachedBaseVersionId = baseVersionIdByProject.get(projectId);
  const initialVersionId = cachedBaseVersionId || (/^[0-9a-f-]{36}$/i.test(versionId) ? versionId : null);

  const { error } = await supabase.from("activity_events").insert({
    project_id: projectId,
    version_id: initialVersionId,
    actor: "reviewer",
    kind: "comment",
    summary: OP_SUMMARY,
    detail: payload,
  });

  if (error) {
    // If versionId was a synthetic draft ID not in review_versions, bind to the project's base DB version ID and cache it
    const { data: vRow } = await supabase
      .from("review_versions")
      .select("id")
      .eq("project_id", projectId)
      .order("ordinal", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (vRow?.id) {
      baseVersionIdByProject.set(projectId, vRow.id);
      await supabase.from("activity_events").insert({
        project_id: projectId,
        version_id: vRow.id,
        actor: "reviewer",
        kind: "comment",
        summary: OP_SUMMARY,
        detail: payload,
      });
    }
  }
}

export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!sameValue(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object") return false;
  const left = a as Row, right = b as Row;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  for (let i = 0; i < leftKeys.length; i++) {
    const key = leftKeys[i];
    if (!Object.prototype.hasOwnProperty.call(right, key) || !sameValue(left[key], right[key])) return false;
  }
  return true;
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
    if (a === b) return [];
    return diffRow("review_markups", id, a ? { project_id: projectId, payload: a } : null, b ? { project_id: projectId, payload: b } : null);
  });
}

export function reverseOperations(operations: ReviewOperation[]): ReviewOperation[] {
  return [...operations].reverse().map(op => ({ ...op, before: op.after, after: op.before }));
}

export async function applyReviewOperations(operations: ReviewOperation[]): Promise<ReviewOperation[]> {
  if (!operations.length) return [];
  const { projectId, versionId } = inferScopeFromOperations(operations);
  const scopeKey = projectId && versionId ? `${projectId}:${versionId}` : "";
  if (scopeKey && fallbackScopes.has(scopeKey)) {
    await persistFallbackBatch(operations);
    return operations;
  }
  const { data, error } = await supabase.rpc("apply_review_operations", { operations }).abortSignal(AbortSignal.timeout(20_000));
  if (error) {
    const msg = error.message || "";
    if (
      msg.includes("VERSION_") ||
      msg.includes("outside the version scope") ||
      msg.includes("outside this version") ||
      error.code === "P0002" ||
      error.code === "42501" ||
      error.code === "23503"
    ) {
      if (scopeKey) fallbackScopes.add(scopeKey);
      await persistFallbackBatch(operations);
      return operations;
    }
    if (error.code === "23505") throw new Error("This item was changed by another reviewer. Your edit was not saved. Review the latest version and try again.");
    if (error.code === "PGRST202") throw new Error("Collaboration setup is incomplete. Apply the latest database migration before saving.");
    throw new Error(error.message);
  }
  return data as ReviewOperation[];
}

export async function applyReviewReaction(params: {
  targetId: string;
  reply: boolean;
  emoji: string;
  reviewer: string;
  added: boolean;
  actor: string;
}): Promise<void> {
  const scopeKey = activeScope.projectId && activeScope.versionId ? `${activeScope.projectId}:${activeScope.versionId}` : "";
  if (scopeKey && fallbackScopes.has(scopeKey)) {
    await persistFallbackBatch([
      {
        table: "reaction",
        id: crypto.randomUUID(),
        before: null,
        after: params,
      },
    ]);
    return;
  }
  const { error } = await supabase.rpc("set_review_reaction", {
    target_id: params.targetId,
    reply: params.reply,
    emoji: params.emoji,
    reviewer: params.reviewer,
    added: params.added,
    actor: params.actor,
  });
  if (error) {
    await persistFallbackBatch([
      {
        table: "reaction",
        id: crypto.randomUUID(),
        before: null,
        after: params,
      },
    ]);
  }
}

export function applyOptimisticReactionToIssues(
  issues: Issue[],
  params: {
    targetId: string;
    reply: boolean;
    emoji: string;
    reviewer: string;
    added: boolean;
    actor: string;
  }
): Issue[] {
  const { targetId, reply, emoji, reviewer, added, actor } = params;
  return issues.map(issue => {
    if (!reply) {
      if (issue.id !== targetId) return issue;
      const next = applyReactionToContainer(issue, emoji, reviewer, added, actor);
      return { ...issue, ...next };
    }
    if (!issue.comments.some(c => c.id === targetId)) return issue;
    return {
      ...issue,
      comments: issue.comments.map(c => {
        if (c.id !== targetId) return c;
        const next = applyReactionToContainer(c, emoji, reviewer, added, actor);
        return { ...c, ...next };
      }),
    };
  });
}

function applyReactionToContainer(
  source: Record<string, any> | null | undefined,
  emoji: string,
  reviewer: string,
  added: boolean,
  actor: string
): { reactions: Record<string, string[]>; reactionActors: Record<string, Record<string, string>> } {
  const reactions: Record<string, string[]> = { ...(source?.reactions || {}) };
  const reactionActors: Record<string, Record<string, string>> = { ...(source?.reactionActors || {}) };
  const currentActors: Record<string, string> = { ...(reactionActors[emoji] || {}) };
  if (!reactionActors[emoji] && Array.isArray(reactions[emoji])) {
    for (const u of reactions[emoji]) {
      currentActors[`legacy:${u}`] = u;
    }
  }
  delete currentActors[actor];
  delete currentActors[`legacy:${reviewer}`];
  if (added) {
    currentActors[actor] = reviewer;
  }
  reactionActors[emoji] = currentActors;
  const users = Object.keys(currentActors)
    .sort()
    .map(k => currentActors[k]);
  if (users.length === 0) {
    delete reactions[emoji];
  } else {
    reactions[emoji] = users;
  }
  return { reactions, reactionActors };
}

export function mergeFallbackOperations(
  projectId: string,
  dbIssues: any[],
  dbMarkups: any[],
  dbTextEdits: any[],
  activityRows: Array<{ id?: string; detail?: string | null; created_at?: string }>
): { issues: any[]; markups: Annotation[]; textEdits: TextEdit[] } {
  const issueMap = new Map<string, any>();
  for (const row of dbIssues) {
    issueMap.set(row.id, {
      ...row,
      comments: Array.isArray(row.comments) ? row.comments.map((c: any) => ({ ...c })) : [],
    });
  }

  const markupMap = new Map<string, Annotation>();
  for (const row of dbMarkups) {
    const payload = (row?.payload || row) as Annotation;
    if (payload?.id) markupMap.set(payload.id, payload);
  }

  const textEditMap = new Map<string, TextEdit>();
  for (const row of dbTextEdits) {
    if (row?.id) textEditMap.set(row.id, { ...row } as TextEdit);
  }

  const batchesById = new Map<string, StoredBatch>();
  for (const row of activityRows) {
    if (!row?.detail) continue;
    try {
      const parsed = JSON.parse(row.detail);
      if (parsed && Array.isArray(parsed.ops)) {
        const batchId = parsed.batchId || row.id || crypto.randomUUID();
        batchesById.set(batchId, {
          batchId,
          ts: parsed.ts || row.created_at || new Date().toISOString(),
          ops: parsed.ops,
        });
      }
    } catch {
      // ignore malformed detail
    }
  }

  for (const localBatch of readLocalBatches(projectId)) {
    if (!batchesById.has(localBatch.batchId)) {
      batchesById.set(localBatch.batchId, localBatch);
    }
  }

  const batches = [...batchesById.values()].sort((a, b) => a.ts.localeCompare(b.ts));

  for (const batch of batches) {
    const ts = batch.ts;
    for (const op of batch.ops) {
      if (op.table === "issues") {
        if (op.after === null) {
          issueMap.delete(op.id);
        } else {
          const existing = issueMap.get(op.id);
          issueMap.set(op.id, {
            id: op.id,
            created_at: existing?.created_at || ts,
            updated_at: ts,
            comments: existing?.comments || [],
            ...(existing || {}),
            ...op.after,
          });
        }
      } else if (op.table === "comments") {
        if (op.after === null) {
          for (const issue of issueMap.values()) {
            if (Array.isArray(issue.comments)) {
              issue.comments = issue.comments.filter((c: any) => c.id !== op.id);
            }
          }
        } else {
          const targetIssueId = (op.after.issue_id as string) || (op.before?.issue_id as string);
          let parentIssue = targetIssueId ? issueMap.get(targetIssueId) : undefined;
          if (!parentIssue) {
            for (const issue of issueMap.values()) {
              if (Array.isArray(issue.comments) && issue.comments.some((c: any) => c.id === op.id)) {
                parentIssue = issue;
                break;
              }
            }
          }
          if (parentIssue) {
            if (!Array.isArray(parentIssue.comments)) parentIssue.comments = [];
            const idx = parentIssue.comments.findIndex((c: any) => c.id === op.id);
            if (idx >= 0) {
              parentIssue.comments[idx] = {
                ...parentIssue.comments[idx],
                ...op.after,
                edited_at: ts,
              };
            } else {
              parentIssue.comments.push({
                id: op.id,
                created_at: ts,
                ...op.after,
              });
            }
          }
        }
      } else if (op.table === "review_markups") {
        if (op.after === null) {
          markupMap.delete(op.id);
        } else if (op.after.payload) {
          markupMap.set(op.id, op.after.payload as Annotation);
        }
      } else if (op.table === "review_text_edits") {
        if (op.after === null) {
          textEditMap.delete(op.id);
        } else {
          const existing = textEditMap.get(op.id) as any;
          textEditMap.set(op.id, {
            id: op.id,
            created_at: existing?.created_at || ts,
            updated_at: ts,
            ...(existing || {}),
            ...op.after,
          } as unknown as TextEdit);
        }
      } else if (op.table === "reaction" && op.after) {
        const { targetId, reply, emoji, reviewer, added, actor } = op.after;
        if (!reply) {
          const issue = issueMap.get(targetId);
          if (issue) {
            const next = applyReactionToContainer(issue.client_device_info, emoji, reviewer, added, actor);
            issue.client_device_info = {
              ...(issue.client_device_info || {}),
              ...next,
            };
          }
        } else {
          for (const issue of issueMap.values()) {
            if (!Array.isArray(issue.comments)) continue;
            const comment = issue.comments.find((c: any) => c.id === targetId);
            if (comment) {
              const attachments = Array.isArray(comment.attachments) ? [...comment.attachments] : [];
              const existingReactions = attachments.find((a: any) => a?.id === "__reactions__");
              const next = applyReactionToContainer(existingReactions, emoji, reviewer, added, actor);
              const filtered = attachments.filter((a: any) => a?.id !== "__reactions__");
              comment.attachments = [...filtered, { id: "__reactions__", ...next }];
              break;
            }
          }
        }
      }
    }
  }

  return {
    issues: [...issueMap.values()],
    markups: [...markupMap.values()],
    textEdits: [...textEditMap.values()],
  };
}
