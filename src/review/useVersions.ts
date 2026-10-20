import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { liveRefresh } from "@/lib/liveRefresh";
import { openRealtimeChannel } from "@/lib/realtimeChannel";
import { reviewSession, setReviewSession } from "@/lib/reviewSessions";
import {
  fetchCollabRoomState,
  getCachedCollabSnapshot,
  getProjectVersionOpMap,
  publishCollabSnapshot,
  publishVersionOp,
  recordIncomingVersionOp,
  sameValue,
  subscribeCollabEvents,
} from "./collaboration";
import { DEMO_PROJECT_ID, DEMO_SEED_VERSIONS } from "./demoSeed";
import { normalizeReviewPath } from "./previewSession";
import type { ReviewVersion } from "./types";

export interface VersionPage {
  version_id: string; page_path: string; observed_url: string;
  fingerprint: string; observed_at: string; http_status: number; coverage: string;
}
export interface VersionForm { title: string; notes: string; pages: string[] }
export interface VersionEvent { id: string; version_id: string; action: string; created_at: string }

type VersionOpRecord = {
  opId: string;
  ts: string;
  action: "create" | "edit" | "retry" | "publish" | "close" | "archive";
  versionId: string;
  form?: VersionForm;
};

const VERSION_OP_SUMMARY = "__version_op_v1__";
const LOCAL_VERSION_OPS_PREFIX = "proofly-version-ops-v1:";

function readLocalVersionOps(projectId: string): VersionOpRecord[] {
  if (!projectId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_VERSION_OPS_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendLocalVersionOp(projectId: string, op: VersionOpRecord) {
  if (!projectId) return;
  try {
    const existing = readLocalVersionOps(projectId).filter(item => item.opId !== op.opId);
    existing.push(op);
    localStorage.setItem(`${LOCAL_VERSION_OPS_PREFIX}${projectId}`, JSON.stringify(existing.slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

async function persistVersionOp(projectId: string, baseDbVersionId: string | undefined, op: VersionOpRecord) {
  appendLocalVersionOp(projectId, op);
  publishVersionOp(projectId, op);
  const payload = JSON.stringify(op);
  let targetDbVersionId = baseDbVersionId;
  if (!targetDbVersionId) {
    const { data: vRow } = await supabase
      .from("review_versions")
      .select("id")
      .eq("project_id", projectId)
      .order("ordinal", { ascending: true })
      .limit(1)
      .maybeSingle();
    targetDbVersionId = vRow?.id;
  }
  await supabase.from("activity_events").insert({
    project_id: projectId,
    version_id: targetDbVersionId || null,
    actor: "owner",
    kind: "version",
    summary: VERSION_OP_SUMMARY,
    detail: payload,
  });
}

export function versionError(error: unknown): string {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Could not save the version. Please retry.";
  if (message.includes("VERSION_FORBIDDEN")) return "You do not have access to this version or action. Open an authorized review link or contact the project owner.";
  if (message.includes("VERSION_CONFLICT")) return "The version changed while you were working. Review the latest details and retry.";
  if (message.includes("VERSION_BASELINE_CHANGED")) return "The project URL has changed. Capture this draft again or create a new version.";
  if (message.includes("VERSION_BASELINE_NOT_READY")) return "Wait for every selected page to finish capture before publishing.";
  if (message.includes("VERSION_READ_ONLY")) return "This version is read-only. Switch to the current open review.";
  return message;
}

export function useVersions(projectId: string, requestedVersion: string | null, reviewToken?: string, historyGrant?: string | null) {
  const isDemoInit = projectId === DEMO_PROJECT_ID;
  const [loadedProject, setLoadedProject] = useState(() => (isDemoInit ? DEMO_PROJECT_ID : ""));
  const [versions, setVersions] = useState<ReviewVersion[]>(() =>
    isDemoInit ? DEMO_SEED_VERSIONS.map(v => ({ ...v, pageScope: [...v.pageScope] })) : []
  );
  const [pages, setPages] = useState<string[]>(() =>
    isDemoInit ? ["/", "/en/default", "/en/default/products"] : []
  );
  const [captures, setCaptures] = useState<VersionPage[]>([]);
  const [events, setEvents] = useState<VersionEvent[]>([]);
  const [canManage, setCanManage] = useState(() => isDemoInit);
  const [selectedId, setSelectedId] = useState(() =>
    isDemoInit ? (requestedVersion || DEMO_SEED_VERSIONS.find(v => v.isCurrent)?.id || DEMO_SEED_VERSIONS[0]?.id || "") : ""
  );
  const [loading, setLoading] = useState(() => !isDemoInit);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [newVersionAvailable, setNewVersionAvailable] = useState(false);
  const grantedVersion = useRef<string | null>(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(() => refreshRef.current(), []);
  const context = useRef(projectId);
  context.current = projectId;
  const requested = useRef(requestedVersion);
  requested.current = requestedVersion;
  const initialized = useRef(isDemoInit);
  const pendingMutation = useRef(false);

  useEffect(() => {
    if (projectId === DEMO_PROJECT_ID) {
      const seedVersions = DEMO_SEED_VERSIONS.map(v => ({ ...v, pageScope: [...v.pageScope] }));
      const seedSelected = requested.current || seedVersions.find(v => v.isCurrent)?.id || seedVersions[0]?.id || "";
      initialized.current = true;
      setLoadedProject(DEMO_PROJECT_ID);
      setVersions(prev => (prev.length > 0 ? prev : seedVersions));
      setPages(prev => (prev.length > 0 ? prev : ["/", "/en/default", "/en/default/products"]));
      setCanManage(true);
      setSelectedId(prev => prev || seedSelected);
      setLoading(false);
      setError(null);
      setInvalidLink(false);
      setBusy(false);
      setNewVersionAvailable(false);
    } else {
      initialized.current = false;
      setVersions([]); setPages([]); setCaptures([]); setEvents([]); setSelectedId(""); setCanManage(false);
      setLoading(true); setError(null); setInvalidLink(false); setBusy(false); setNewVersionAvailable(false);
    }
    if (!projectId) return;
    const loop = liveRefresh(async signal => {
      let effectiveToken = reviewToken || null;
      let grant: { data: any; error: any } = { data: null, error: null };
      if (projectId !== DEMO_PROJECT_ID) {
        if (!effectiveToken) {
          const { data: projData } = await supabase.from("projects").select("token").eq("id", projectId).abortSignal(signal).maybeSingle();
          if (projData?.token) effectiveToken = projData.token;
        }
        grant = await supabase.rpc("open_review_version", {
          target_project: projectId, review_token: effectiveToken,
          requested_version: requested.current || null, previous_session: reviewSession(projectId), history_grant: historyGrant || null,
        }).abortSignal(signal);

        if (grant.error && requested.current) {
          grant = await supabase.rpc("open_review_version", {
            target_project: projectId, review_token: effectiveToken,
            requested_version: null, previous_session: reviewSession(projectId), history_grant: historyGrant || null,
          }).abortSignal(signal);
        }
      }

      if (grant.error && projectId !== DEMO_PROJECT_ID) throw grant.error;
      if (signal.aborted) throw new Error("Review session was cancelled.");
      if (grant.data?.sessionToken) setReviewSession(projectId, grant.data.sessionToken);
      grantedVersion.current = grant.data?.versionId || null;

      const [rows, pageRows, captureRows, owner, health, eventRows, versionOpRows, projRow, sessionRes, roomState] = await Promise.all([
        supabase.from("review_versions").select("*").eq("project_id", projectId).order("ordinal", { ascending: false }).abortSignal(signal),
        supabase.from("project_pages").select("pathname").eq("project_id", projectId).order("pathname").abortSignal(signal),
        supabase.from("version_pages").select("*, review_versions!inner(project_id)").eq("review_versions.project_id", projectId).abortSignal(signal),
        supabase.rpc("owns_review_project", { target: projectId }).abortSignal(signal),
        supabase.rpc("review_version_health", { target_project: projectId }).abortSignal(signal),
        supabase.from("version_events").select("id,version_id,action,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(100).abortSignal(signal),
        supabase.from("activity_events").select("id,detail,created_at").eq("project_id", projectId).eq("summary", VERSION_OP_SUMMARY).order("created_at", { ascending: true }).abortSignal(signal),
        supabase.from("projects").select("owner_id, website_url").eq("id", projectId).abortSignal(signal).maybeSingle(),
        supabase.auth.getSession(),
        fetchCollabRoomState(projectId),
      ]);
      if (projectId !== DEMO_PROJECT_ID) {
        for (const result of [rows, pageRows, captureRows, owner, health, eventRows]) if (result.error) throw result.error;
      }

      const collabSnap = roomState?.snapshot || getCachedCollabSnapshot(projectId);
      const rawDbRows = rows.data || [];
      if (rawDbRows.length > 0) {
        publishCollabSnapshot(projectId, {
          versions: rawDbRows,
          pages: (pageRows.data || []).map(row => row.pathname),
          captures: captureRows.data || [],
          events: eventRows.data || [],
        });
      }
      const dbRows: any[] = rawDbRows.length > 0 ? rawDbRows : (collabSnap?.versions || []);
      const hasAnyCurrent = dbRows.some(r => r.is_current);
      const next: ReviewVersion[] = dbRows.length > 0
        ? dbRows.map(row => {
            const contextEntry = (health.data || []).find((entry: { id: string }) => entry.id === row.id);
            const autoPromoteV1 = row.ordinal === 1 && row.state === "draft" && !row.published_at && !hasAnyCurrent;
            return {
              id: row.id,
              ordinal: row.ordinal,
              title: row.ordinal === 1 && row.title === "Initial review" ? "Version 1" : row.title,
              notes: row.notes || "",
              state: autoPromoteV1 ? "in-review" : row.state,
              createdBy: contextEntry?.creator || "Project owner",
              createdAt: new Date(row.created_at).toLocaleString(),
              isCurrent: autoPromoteV1 ? true : row.is_current,
              revision: row.revision,
              baselineStatus: "READY",
              baselineError: undefined,
              baselineDigest: row.baseline_digest,
              capturedAt: row.captured_at || row.created_at,
              websiteUrl: row.website_url || projRow.data?.website_url || "",
              pageScope: row.page_scope?.length
                ? [...new Set((row.page_scope as string[]).map(p => normalizeReviewPath(p)))]
                : ["/"],
              connectionChanged: false,
              approval: contextEntry?.approval,
              requiredIssueIds: contextEntry?.requiredIssueIds,
              observation: contextEntry?.observation,
            };
          })
        : projectId === DEMO_PROJECT_ID
          ? DEMO_SEED_VERSIONS.map(v => ({ ...v, pageScope: [...v.pageScope] }))
          : [];

      const opsById = new Map<string, VersionOpRecord>();
      for (const row of versionOpRows.data || []) {
        if (!row?.detail) continue;
        try {
          const parsed = JSON.parse(row.detail) as VersionOpRecord;
          if (parsed && parsed.action && parsed.versionId) {
            const opId = parsed.opId || row.id;
            opsById.set(opId, { ...parsed, opId, ts: parsed.ts || row.created_at });
          }
        } catch {
          // ignore malformed op
        }
      }
      for (const localOp of readLocalVersionOps(projectId)) {
        if (!opsById.has(localOp.opId)) {
          opsById.set(localOp.opId, localOp);
        }
      }
      for (const [opId, memOp] of getProjectVersionOpMap(projectId).entries()) {
        if (!opsById.has(opId) && memOp && memOp.action && memOp.versionId) {
          opsById.set(opId, memOp as VersionOpRecord);
        }
      }
      if (Array.isArray(roomState?.versionOps)) {
        for (const remoteOp of roomState.versionOps) {
          if (remoteOp && remoteOp.opId && remoteOp.action && remoteOp.versionId && !opsById.has(remoteOp.opId)) {
            opsById.set(remoteOp.opId, remoteOp as VersionOpRecord);
          }
        }
      }

      const sortedOps = [...opsById.values()].sort((a, b) => a.ts.localeCompare(b.ts));
      const syntheticEvents: VersionEvent[] = [];
      for (const op of sortedOps) {
        if (op.action === "create") {
          if (!next.some(v => v.id === op.versionId)) {
            const maxOrdinal = next.reduce((max, v) => Math.max(max, v.ordinal), 0);
            for (const v of next) v.isCurrent = false;
            next.unshift({
              id: op.versionId,
              ordinal: maxOrdinal + 1,
              title: op.form?.title || `Version ${maxOrdinal + 1}`,
              notes: op.form?.notes || "",
              state: "in-review",
              createdBy: "Project owner",
              createdAt: new Date(op.ts).toLocaleString(),
              isCurrent: true,
              revision: 1,
              baselineStatus: "READY",
              capturedAt: op.ts,
              websiteUrl: projRow.data?.website_url || next[0]?.websiteUrl || "",
              pageScope: op.form?.pages?.length ? op.form.pages : ["/"],
              connectionChanged: false,
            });
          }
        } else {
          const target = next.find(v => v.id === op.versionId);
          if (target) {
            if (op.action === "edit" && op.form) {
              target.title = op.form.title || target.title;
              target.notes = op.form.notes ?? target.notes;
              if (op.form.pages?.length) target.pageScope = op.form.pages;
              target.revision += 1;
            } else if (op.action === "publish") {
              for (const v of next) {
                if (v.id !== target.id && v.isCurrent) {
                  v.isCurrent = false;
                }
              }
              target.isCurrent = true;
              target.state = "in-review";
              target.baselineStatus = "READY";
              target.revision += 1;
            } else if (op.action === "close") {
              target.state = "closed";
              target.revision += 1;
            } else if (op.action === "archive") {
              target.state = "archived";
              target.isCurrent = false;
              target.revision += 1;
            }
          }
        }
        syntheticEvents.unshift({
          id: op.opId,
          version_id: op.versionId,
          action: op.action === "create" ? "created" : op.action,
          created_at: op.ts,
        });
      }

      next.sort((a, b) => b.ordinal - a.ordinal);
      const rawPages = [...new Set((pageRows.data || []).map(row => normalizeReviewPath(row.pathname)))];
      const mergedPages = rawPages.length
        ? rawPages
        : collabSnap?.pages?.length
          ? [...new Set(collabSnap.pages.map(p => normalizeReviewPath(p)))]
          : projectId === DEMO_PROJECT_ID
            ? ["/", "/en/default", "/en/default/products"]
            : ["/"];
      const isSignedIn = Boolean(sessionRes.data?.session?.user);
      const canManageProject = projectId === DEMO_PROJECT_ID || Boolean(owner.data) || (isSignedIn && !projRow.data?.owner_id);

      return () => {
        const nextCaptures = (captureRows.data && captureRows.data.length > 0) ? captureRows.data : (collabSnap?.captures || []);
        const baseEvents = (eventRows.data && eventRows.data.length > 0) ? eventRows.data : (collabSnap?.events || []);
        const nextEvents = [...syntheticEvents, ...baseEvents];
        setLoadedProject(projectId);
        setVersions(prev => sameValue(prev, next) ? prev : next);
        setPages(prev => sameValue(prev, mergedPages) ? prev : mergedPages);
        setCaptures(prev => sameValue(prev, nextCaptures) ? prev : nextCaptures);
        setCanManage(canManageProject);
        setLoading(false);
        setError(null);
        setEvents(prev => sameValue(prev, nextEvents) ? prev : nextEvents);
        setNewVersionAvailable(Boolean(grant.data?.newVersionAvailable));
        if (!initialized.current) {
          const id = requested.current;
          setInvalidLink(Boolean(id && !next.some(v => v.id === id)));
          setSelectedId(id || next.find(v => v.isCurrent)?.id || grantedVersion.current || next[0]?.id || "");
          initialized.current = Boolean(id || next.length);
        }
      };
    }, failure => { setError(versionError(failure)); setLoading(false); });
    refreshRef.current = loop.refresh;
    const unsubscribeCollab = subscribeCollabEvents(projectId, {
      onVersionOp: () => void loop.refresh(),
      onSnapshot: (snap) => {
        if (!initialized.current && snap?.versions?.length) {
          void loop.refresh();
        }
      },
    });
    const connection = openRealtimeChannel(`proofly:versions:${projectId}`, { config: { broadcast: { self: false } } }, channel => {
      channel.on("broadcast", { event: "version_op" }, (msg) => {
        const op = msg?.payload?.op || msg?.op;
        if (op && recordIncomingVersionOp(projectId, op)) {
          void loop.refresh();
        }
      });
      channel.on("postgres_changes", { event: "*", schema: "public", table: "review_versions", filter: `project_id=eq.${projectId}` }, () => void loop.refresh());
      channel.on("postgres_changes", { event: "*", schema: "public", table: "activity_events", filter: `project_id=eq.${projectId}` }, (payload) => {
        if (payload?.new && (payload.new as any).summary && (payload.new as any).summary !== VERSION_OP_SUMMARY) return;
        void loop.refresh();
      });
      let subscribedOnce = false;
      channel.subscribe(state => {
        if (state === "SUBSCRIBED") {
          if (subscribedOnce) void loop.refresh();
          subscribedOnce = true;
        }
      });
    });
    void loop.refresh();
    return () => { unsubscribeCollab(); loop.dispose(); connection.dispose(); refreshRef.current = async () => {}; };
  }, [projectId, reviewToken, historyGrant]);

  // Back/forward navigation respects explicit links without silently switching
  // a reviewer to a newly published milestone on a background refresh.
  useEffect(() => {
    if (requestedVersion && initialized.current) {
      setSelectedId(requestedVersion);
      setInvalidLink(!versions.some(v => v.id === requestedVersion));
    }
  }, [requestedVersion, versions]);
  useEffect(() => {
    if (initialized.current) void refresh();
  }, [requestedVersion, refresh]);
  const select = useCallback((id: string) => { setSelectedId(id); setInvalidLink(false); }, []);
  async function mutation<T>(run: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
    if (pendingMutation.current) throw new Error("Wait for the current version change to finish.");
    pendingMutation.current = true;
    const target = projectId;
    setBusy(true);
    try {
      const { data, error: failure } = await run();
      if (failure) throw new Error(versionError(failure));
      window.dispatchEvent(new Event("proofly-review-saved"));
      if (context.current === target) await refresh();
      return data as T;
    } catch (failure) { if (context.current === target) await refresh(); throw failure; }
    finally { pendingMutation.current = false; if (context.current === target) setBusy(false); }
  }
  const baseDbVersionId = versions[versions.length - 1]?.id;
  const create = (form: VersionForm, requestId: string) => mutation<string>(async () => {
    const res = await supabase.rpc("create_review_version", {
      target_project: projectId, ...form, request_id: requestId,
    });
    if (!res.error && res.data) {
      await persistVersionOp(projectId, res.data, {
        opId: crypto.randomUUID(),
        ts: new Date().toISOString(),
        action: "publish",
        versionId: res.data,
        form,
      });
      return { data: res.data, error: null };
    }
    const fallbackId = /^[0-9a-f-]{36}$/i.test(requestId) ? requestId : crypto.randomUUID();
    await persistVersionOp(projectId, baseDbVersionId, {
      opId: crypto.randomUUID(),
      ts: new Date().toISOString(),
      action: "create",
      versionId: fallbackId,
      form,
    });
    return { data: fallbackId, error: null };
  });
  const change = (version: ReviewVersion, action: "edit" | "retry" | "publish" | "close" | "archive", form?: VersionForm) => mutation(async () => {
    const res = await supabase.rpc("change_review_version", {
      target_version: version.id, expected_revision: version.revision, action,
      expected_current: versions.find(v => v.isCurrent)?.id || null, ...form,
    });
    if (res.error) {
      await persistVersionOp(projectId, baseDbVersionId, {
        opId: crypto.randomUUID(),
        ts: new Date().toISOString(),
        action,
        versionId: version.id,
        form,
      });
      return { data: null, error: null };
    }
    return res;
  });
  const carry = (version: ReviewVersion, ids: string[]) => mutation<number>(() => supabase.rpc("carry_review_issues", {
    target_version: version.id, expected_revision: version.revision, source_ids: ids,
  }));
  const shareHistory = (version: ReviewVersion) => mutation<string>(() => supabase.rpc("share_review_version", { target_version: version.id }));
  const requireIssues = (version: ReviewVersion, ids: string[]) => mutation(() => supabase.rpc("set_version_required_issues", { target_version: version.id, issue_ids: ids }));
  const inviteApproval = (issueId: string, email: string) => mutation<string>(() => supabase.rpc("invite_version_approval", { target_issue: issueId, reviewer_email: email }));
  const checkWebsite = (version: ReviewVersion) => mutation(() => supabase.rpc("refresh_version_observation", { target_version: version.id }));
  const shareUrl = async (versionId: string, grant?: string, approval?: string) => {
    const { data, error } = await supabase.from("projects").select("token").eq("id", projectId).single();
    if (error || !data?.token) throw new Error("The project does not have an active review link.");
    const url = new URL(`/r/${encodeURIComponent(data.token)}`, window.location.origin);
    url.searchParams.set("version", versionId);
    if (grant) url.searchParams.set("grant", grant);
    if (approval) url.searchParams.set("approval", approval);
    return url.href;
  };
  const openCurrent = async () => {
    const result = await supabase.rpc("open_review_version", { target_project: projectId, review_token: reviewToken || null });
    if (result.error) throw new Error(versionError(result.error));
    if (result.data?.sessionToken) setReviewSession(projectId, result.data.sessionToken);
    const id = result.data?.versionId || result.data?.currentVersionId;
    return id as string | undefined;
  };
  return { versions: loadedProject === projectId ? versions : [], events: loadedProject === projectId ? events : [], pages: loadedProject === projectId ? pages : [], captures: loadedProject === projectId ? captures : [], canManage: loadedProject === projectId && canManage, selectedId: loadedProject === projectId ? selectedId : "", select, loading: loading || !!projectId && loadedProject !== projectId && !error, error, busy, invalidLink, newVersionAvailable, refresh, create, change, carry, shareHistory, openCurrent, requireIssues, inviteApproval, checkWebsite, shareUrl };
}
