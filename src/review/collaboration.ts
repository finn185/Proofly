import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { GATEWAY_URL } from "./previewSession";
import type { Annotation, Comment, Issue, IssueArea, Participant, TextEdit } from "./types";

const COLLAB_API = `${GATEWAY_URL}/api/collab`;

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
  fullAfter?: Row | null;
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

export type StoredBatch = {
  batchId: string;
  ts: string;
  ops: Array<ReviewOperation | ReactionOp>;
};

export type LiveDragState = {
  id: string;
  type: string;
  anchorX: number;
  anchorY: number;
  area?: IssueArea;
  versionId?: string;
  pagePath?: string;
};

export type CollabSnapshot = {
  issues: any[];
  markups: any[];
  textEdits: any[];
  versions: any[];
  pages: string[];
  captures: any[];
  events: any[];
  members: any[];
};

const OP_SUMMARY = "__review_op_v1__";
const LOCAL_OPS_PREFIX = "proofly-review-ops-v1:";
const CLIENT_SESSION_ID = crypto.randomUUID();

let activeScope: { projectId: string; versionId: string } = {
  projectId: "",
  versionId: "",
};

const fallbackScopes = new Set<string>();
const baseVersionIdByProject = new Map<string, string>();
const memoryBatchesByProject = new Map<string, Map<string, StoredBatch>>();
const memoryVersionOpsByProject = new Map<string, Map<string, any>>();
const collabSnapshotByProject = new Map<string, CollabSnapshot>();
let activeSupabaseChannel: RealtimeChannel | null = null;

type CollabHandlers = {
  onBatch?: (batch: StoredBatch) => void;
  onVersionOp?: (op: any) => void;
  onSnapshot?: (snapshot: CollabSnapshot) => void;
  onLiveDrag?: (drag: LiveDragState | null) => void;
  onPresence?: (participants: Participant[]) => void;
};

const projectSubscribers = new Map<string, Set<CollabHandlers>>();
const projectStreams = new Map<string, EventSource>();

let localBroadcast: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== "undefined") {
    localBroadcast = new BroadcastChannel("proofly-collab-v1");
    localBroadcast.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object" || msg.senderId === CLIENT_SESSION_ID || !msg.projectId) return;
      const projectId = String(msg.projectId);
      if (msg.type === "review_op" && msg.batch) {
        if (recordIncomingBatch(projectId, msg.batch)) {
          notifySubscribers(projectId, h => h.onBatch?.(msg.batch));
        }
      } else if (msg.type === "version_op" && msg.op) {
        if (recordIncomingVersionOp(projectId, msg.op)) {
          notifySubscribers(projectId, h => h.onVersionOp?.(msg.op));
        }
      } else if (msg.type === "live_drag") {
        emitIncomingLiveDrag(projectId, msg.drag ?? null);
      }
    };
  }
} catch {
  // BroadcastChannel unavailable
}

function notifySubscribers(projectId: string, fn: (handlers: CollabHandlers) => void) {
  const subs = projectSubscribers.get(projectId);
  if (!subs) return;
  for (const h of subs) {
    try { fn(h); } catch {}
  }
}

export function getCollabSessionId() {
  return CLIENT_SESSION_ID;
}

export function setCollaborationScope(projectId: string, versionId: string) {
  activeScope = { projectId, versionId };
}

export function setCollaborationChannel(channel: RealtimeChannel | null) {
  activeSupabaseChannel = channel;
}

function getProjectBatchMap(projectId: string): Map<string, StoredBatch> {
  let map = memoryBatchesByProject.get(projectId);
  if (!map) {
    map = new Map<string, StoredBatch>();
    for (const b of readLocalBatches(projectId)) {
      if (b && b.batchId) map.set(b.batchId, b);
    }
    memoryBatchesByProject.set(projectId, map);
  }
  return map;
}

export function getProjectVersionOpMap(projectId: string): Map<string, any> {
  let map = memoryVersionOpsByProject.get(projectId);
  if (!map) {
    map = new Map<string, any>();
    memoryVersionOpsByProject.set(projectId, map);
  }
  return map;
}

export function getCachedCollabSnapshot(projectId: string): CollabSnapshot | undefined {
  return collabSnapshotByProject.get(projectId);
}

export function recordIncomingBatch(projectId: string, batch: StoredBatch): boolean {
  if (!projectId || !batch || typeof batch.batchId !== "string" || !Array.isArray(batch.ops)) return false;
  const map = getProjectBatchMap(projectId);
  if (map.has(batch.batchId)) return false;
  map.set(batch.batchId, batch);
  appendLocalBatch(projectId, batch);
  return true;
}

export function recordIncomingVersionOp(projectId: string, op: any): boolean {
  if (!projectId || !op || typeof op.opId !== "string") return false;
  const map = getProjectVersionOpMap(projectId);
  if (map.has(op.opId)) return false;
  map.set(op.opId, op);
  try {
    const key = `proofly-version-ops-v1:${projectId}`;
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list) ? list.filter((item: any) => item.opId !== op.opId) : [];
    filtered.push(op);
    localStorage.setItem(key, JSON.stringify(filtered.slice(-200)));
  } catch {}
  return true;
}

function updateCachedSnapshot(projectId: string, incoming: Partial<CollabSnapshot>): { snap: CollabSnapshot; changed: boolean } {
  const current: CollabSnapshot = collabSnapshotByProject.get(projectId) || {
    issues: [],
    markups: [],
    textEdits: [],
    versions: [],
    pages: [],
    captures: [],
    events: [],
    members: [],
  };
  let changed = false;
  for (const key of ["issues", "markups", "textEdits", "versions", "pages", "captures", "events", "members"] as const) {
    const arr = incoming[key];
    if (Array.isArray(arr) && arr.length > 0 && !sameValue(current[key], arr)) {
      (current as any)[key] = arr;
      changed = true;
    }
  }
  collabSnapshotByProject.set(projectId, current);
  return { snap: current, changed };
}

function ensureProjectStream(projectId: string) {
  if (!projectId || projectStreams.has(projectId) || typeof EventSource === "undefined") return;
  try {
    const es = new EventSource(`${COLLAB_API}/${encodeURIComponent(projectId)}/stream?sessionId=${encodeURIComponent(CLIENT_SESSION_ID)}`);
    projectStreams.set(projectId, es);

    es.addEventListener("init", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        let addedBatch = false;
        if (Array.isArray(data?.batches)) {
          for (const b of data.batches) {
            if (recordIncomingBatch(projectId, b)) addedBatch = true;
          }
        }
        let addedVersionOp = false;
        if (Array.isArray(data?.versionOps)) {
          for (const op of data.versionOps) {
            if (recordIncomingVersionOp(projectId, op)) addedVersionOp = true;
          }
        }
        if (data?.snapshot) {
          const { snap, changed } = updateCachedSnapshot(projectId, data.snapshot);
          if (changed) notifySubscribers(projectId, h => h.onSnapshot?.(snap));
        }
        if (addedBatch) {
          const latest = data.batches[data.batches.length - 1];
          if (latest) notifySubscribers(projectId, h => h.onBatch?.(latest));
        }
        if (addedVersionOp) {
          const latestOp = data.versionOps[data.versionOps.length - 1];
          if (latestOp) notifySubscribers(projectId, h => h.onVersionOp?.(latestOp));
        }
        if (Array.isArray(data?.participants)) {
          notifySubscribers(projectId, h => h.onPresence?.(data.participants));
        }
      } catch {}
    });

    es.addEventListener("review_op", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data?.senderId === CLIENT_SESSION_ID || !data?.batch) return;
        if (recordIncomingBatch(projectId, data.batch)) {
          notifySubscribers(projectId, h => h.onBatch?.(data.batch));
        }
      } catch {}
    });

    es.addEventListener("version_op", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data?.senderId === CLIENT_SESSION_ID || !data?.op) return;
        if (recordIncomingVersionOp(projectId, data.op)) {
          notifySubscribers(projectId, h => h.onVersionOp?.(data.op));
        }
      } catch {}
    });

    es.addEventListener("live_drag", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data?.senderId === CLIENT_SESSION_ID) return;
        emitIncomingLiveDrag(projectId, data.drag ?? null);
      } catch {}
    });

    es.addEventListener("presence", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (Array.isArray(data?.participants)) {
          notifySubscribers(projectId, h => h.onPresence?.(data.participants));
        }
      } catch {}
    });

    es.addEventListener("snapshot", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data?.senderId === CLIENT_SESSION_ID) return;
        if (Array.isArray(data?.batches)) {
          for (const b of data.batches) recordIncomingBatch(projectId, b);
        }
        if (Array.isArray(data?.versionOps)) {
          for (const op of data.versionOps) recordIncomingVersionOp(projectId, op);
        }
        if (data?.snapshot) {
          const { snap, changed } = updateCachedSnapshot(projectId, data.snapshot);
          if (changed) notifySubscribers(projectId, h => h.onSnapshot?.(snap));
        }
      } catch {}
    });
  } catch {
    // EventSource failed
  }
}

export function subscribeCollabEvents(projectId: string, handlers: CollabHandlers): () => void {
  if (!projectId) return () => {};
  let subs = projectSubscribers.get(projectId);
  if (!subs) {
    subs = new Set();
    projectSubscribers.set(projectId, subs);
  }
  subs.add(handlers);
  ensureProjectStream(projectId);

  return () => {
    const current = projectSubscribers.get(projectId);
    if (!current) return;
    current.delete(handlers);
    if (current.size === 0) {
      projectSubscribers.delete(projectId);
      const es = projectStreams.get(projectId);
      if (es) {
        try { es.close(); } catch {}
        projectStreams.delete(projectId);
      }
    }
  };
}

type RoomStateResult = {
  batches: StoredBatch[];
  versionOps: any[];
  snapshot: CollabSnapshot;
  participants: Participant[];
};
const inFlightRoomState = new Map<string, Promise<RoomStateResult | null>>();
const recentRoomState = new Map<string, { at: number; value: RoomStateResult | null }>();

export async function fetchCollabRoomState(projectId: string): Promise<RoomStateResult | null> {
  if (!projectId) return null;
  const cached = recentRoomState.get(projectId);
  if (cached && Date.now() - cached.at < 1_500) {
    return cached.value;
  }
  const active = inFlightRoomState.get(projectId);
  if (active) return active;

  const request = (async (): Promise<RoomStateResult | null> => {
    try {
      const res = await fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data?.batches)) {
        for (const b of data.batches) recordIncomingBatch(projectId, b);
      }
      if (Array.isArray(data?.versionOps)) {
        for (const op of data.versionOps) recordIncomingVersionOp(projectId, op);
      }
      const { snap } = updateCachedSnapshot(projectId, data?.snapshot || {});
      const result: RoomStateResult = {
        batches: Array.isArray(data?.batches) ? data.batches : [],
        versionOps: Array.isArray(data?.versionOps) ? data.versionOps : [],
        snapshot: snap,
        participants: Array.isArray(data?.participants) ? data.participants : [],
      };
      recentRoomState.set(projectId, { at: Date.now(), value: result });
      return result;
    } catch {
      return null;
    } finally {
      inFlightRoomState.delete(projectId);
    }
  })();

  inFlightRoomState.set(projectId, request);
  return request;
}

export function publishCollabSnapshot(projectId: string, snapshot: Partial<CollabSnapshot>) {
  if (!projectId) return;
  const { changed } = updateCachedSnapshot(projectId, snapshot);
  if (!changed) return;
  const batches = [...getProjectBatchMap(projectId).values()];
  const versionOps = [...getProjectVersionOpMap(projectId).values()];
  void fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "snapshot",
      senderId: CLIENT_SESSION_ID,
      ...snapshot,
      batches,
      versionOps,
    }),
  }).catch(() => {});
}

export function publishPresence(projectId: string, participant: Participant) {
  if (!projectId) return;
  void fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "presence",
      senderId: CLIENT_SESSION_ID,
      participant,
    }),
  }).catch(() => {});
}

export function emitIncomingLiveDrag(projectId: string, drag: LiveDragState | null) {
  notifySubscribers(projectId, h => h.onLiveDrag?.(drag));
  if (typeof window !== "undefined" && (!activeScope.projectId || projectId === activeScope.projectId)) {
    window.dispatchEvent(new CustomEvent("proofly-live-drag", { detail: drag }));
  }
}

export function publishLiveDrag(projectId: string, drag: LiveDragState | null) {
  if (!projectId) return;
  try {
    localBroadcast?.postMessage({ type: "live_drag", projectId, senderId: CLIENT_SESSION_ID, drag });
  } catch {}
  try {
    void activeSupabaseChannel?.send({
      type: "broadcast",
      event: "live_drag",
      payload: { senderId: CLIENT_SESSION_ID, projectId, drag },
    });
  } catch {}
  void fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "live_drag",
      senderId: CLIENT_SESSION_ID,
      drag,
    }),
  }).catch(() => {});
}

export function publishActiveLiveDrag(drag: LiveDragState | null) {
  if (!activeScope.projectId) return;
  publishLiveDrag(activeScope.projectId, drag);
}

export function publishVersionOp(projectId: string, op: any) {
  if (!projectId || !op) return;
  recordIncomingVersionOp(projectId, op);
  try {
    localBroadcast?.postMessage({ type: "version_op", projectId, senderId: CLIENT_SESSION_ID, op });
  } catch {}
  try {
    void activeSupabaseChannel?.send({
      type: "broadcast",
      event: "version_op",
      payload: { senderId: CLIENT_SESSION_ID, projectId, op },
    });
  } catch {}
  void fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "version_op",
      senderId: CLIENT_SESSION_ID,
      op,
    }),
  }).catch(() => {});
}

function publishReviewBatch(projectId: string, batch: StoredBatch) {
  if (!projectId) return;
  const map = getProjectBatchMap(projectId);
  map.set(batch.batchId, batch);
  appendLocalBatch(projectId, batch);

  try {
    localBroadcast?.postMessage({ type: "review_op", projectId, senderId: CLIENT_SESSION_ID, batch });
  } catch {}
  try {
    void activeSupabaseChannel?.send({
      type: "broadcast",
      event: "review_op",
      payload: { senderId: CLIENT_SESSION_ID, projectId, batch },
    });
  } catch {}
  void fetch(`${COLLAB_API}/${encodeURIComponent(projectId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "review_op",
      senderId: CLIENT_SESSION_ID,
      batch,
    }),
  }).catch(() => {});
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
    const row = op.fullAfter || op.after || op.before;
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

async function persistFallbackBatchToSupabase(projectId: string, versionId: string, batch: StoredBatch): Promise<void> {
  if (!projectId) return;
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
  const clientDeviceInfo = (issue.clientDeviceInfo || issue.elementContext || issue.elementSelector)
    ? {
        ...(issue.clientDeviceInfo || {}),
        ...(issue.elementContext ? { elementContext: issue.elementContext } : {}),
        ...(issue.elementSelector || issue.elementContext?.selector ? { elementSelector: issue.elementSelector || issue.elementContext?.selector } : {}),
      }
    : null;
  return {
    project_id: issue.projectId, version_id: issue.versionId,
    code: issue.code, title: issue.title, description: issue.description || null,
    page_path: issue.pagePath, status: issue.status, priority: issue.priority, category: issue.category,
    type: issue.type || "Bug", author: issue.author, anchor_data: issue.anchor || null, area_data: issue.area || null,
    client_device_info: clientDeviceInfo, tags: issue.tags || [],
    dev_notes: issue.devNotes || null, assignee_id: issue.assignee?.id || null,
  };
}

export function commentRow(comment: Comment, issueId: string): Row {
  return { issue_id: issueId, author: comment.author, author_role: comment.authorRole,
    body: comment.body, attachments: comment.attachments || [] };
}

function diffRow(table: ReviewOperation["table"], id: string, before: Row | null, after: Row | null): ReviewOperation[] {
  if (!before || !after) return [{ table, id, before, after, fullAfter: after }];
  const keys = Object.keys(after).filter(key => !sameValue(before[key], after[key]));
  return keys.length ? [{ table, id,
    before: Object.fromEntries(keys.map(key => [key, before[key] ?? null])),
    after: Object.fromEntries(keys.map(key => [key, after[key] ?? null])),
    fullAfter: after,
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
  return [...operations].reverse().map(op => ({ ...op, before: op.after, after: op.before, fullAfter: op.before }));
}

export async function applyReviewOperations(operations: ReviewOperation[]): Promise<ReviewOperation[]> {
  if (!operations.length) return [];
  const { projectId, versionId } = inferScopeFromOperations(operations);
  const scopeKey = projectId && versionId ? `${projectId}:${versionId}` : "";
  const batch: StoredBatch = {
    batchId: crypto.randomUUID(),
    ts: new Date().toISOString(),
    ops: operations,
  };

  // Immediately broadcast across Gateway SSE, BroadcastChannel, and Supabase Realtime (<5ms)
  if (projectId) {
    publishReviewBatch(projectId, batch);
  }

  if (scopeKey && fallbackScopes.has(scopeKey)) {
    await persistFallbackBatchToSupabase(projectId, versionId, batch);
    return operations;
  }

  const rpcOperations = operations.map(({ table, id, before, after }) => ({ table, id, before, after }));
  const { data, error } = await supabase.rpc("apply_review_operations", { operations: rpcOperations }).abortSignal(AbortSignal.timeout(20_000));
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
      await persistFallbackBatchToSupabase(projectId, versionId, batch);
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
  const { projectId, versionId } = activeScope;
  const scopeKey = projectId && versionId ? `${projectId}:${versionId}` : "";
  const batch: StoredBatch = {
    batchId: crypto.randomUUID(),
    ts: new Date().toISOString(),
    ops: [
      {
        table: "reaction",
        id: crypto.randomUUID(),
        before: null,
        after: params,
      },
    ],
  };

  if (projectId) {
    publishReviewBatch(projectId, batch);
  }

  if (scopeKey && fallbackScopes.has(scopeKey)) {
    await persistFallbackBatchToSupabase(projectId, versionId, batch);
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
    await persistFallbackBatchToSupabase(projectId, versionId, batch);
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
  const cachedSnap = collabSnapshotByProject.get(projectId);
  const effectiveIssues = dbIssues.length > 0 ? dbIssues : (cachedSnap?.issues || []);
  const effectiveMarkups = dbMarkups.length > 0 ? dbMarkups : (cachedSnap?.markups || []);
  const effectiveTextEdits = dbTextEdits.length > 0 ? dbTextEdits : (cachedSnap?.textEdits || []);

  const issueMap = new Map<string, any>();
  for (const row of effectiveIssues) {
    if (!row?.id) continue;
    issueMap.set(row.id, {
      ...row,
      comments: Array.isArray(row.comments) ? row.comments.map((c: any) => ({ ...c })) : [],
    });
  }

  const markupMap = new Map<string, Annotation>();
  for (const row of effectiveMarkups) {
    const payload = (row?.payload || row) as Annotation;
    if (payload?.id) markupMap.set(payload.id, payload);
  }

  const textEditMap = new Map<string, TextEdit>();
  for (const row of effectiveTextEdits) {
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

  for (const [batchId, memBatch] of getProjectBatchMap(projectId).entries()) {
    if (!batchesById.has(batchId)) {
      batchesById.set(batchId, memBatch);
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
          const full = (op as ReviewOperation).fullAfter || {};
          if (!existing && !full.project_id && !op.after.project_id) continue;
          issueMap.set(op.id, {
            id: op.id,
            created_at: existing?.created_at || ts,
            updated_at: ts,
            comments: existing?.comments || [],
            ...full,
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
          const full = (op as ReviewOperation).fullAfter || {};
          const targetIssueId = (op.after.issue_id as string) || (full.issue_id as string) || (op.before?.issue_id as string);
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
                ...full,
                ...parentIssue.comments[idx],
                ...op.after,
                edited_at: ts,
              };
            } else {
              parentIssue.comments.push({
                id: op.id,
                created_at: ts,
                ...full,
                ...op.after,
              });
            }
          }
        }
      } else if (op.table === "review_markups") {
        const full = (op as ReviewOperation).fullAfter || {};
        if (op.after === null) {
          markupMap.delete(op.id);
        } else if (op.after.payload || full.payload) {
          markupMap.set(op.id, (op.after.payload || full.payload) as Annotation);
        }
      } else if (op.table === "review_text_edits") {
        const full = (op as ReviewOperation).fullAfter || {};
        if (op.after === null) {
          textEditMap.delete(op.id);
        } else {
          const existing = textEditMap.get(op.id) as any;
          textEditMap.set(op.id, {
            id: op.id,
            created_at: existing?.created_at || ts,
            updated_at: ts,
            ...full,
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
