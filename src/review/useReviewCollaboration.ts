import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { liveRefresh } from "@/lib/liveRefresh";
import { openRealtimeChannel } from "@/lib/realtimeChannel";
import { cacheProjectIssues, mapDbIssue, mapDbProjectMember, type ProjectMember } from "@/workspace/store";
import { mergeFallbackOperations, sameValue, setCollaborationScope } from "./collaboration";
import type { Annotation, Issue, Participant, TextEdit, UserRole } from "./types";

export type CollaborationStatus = "connecting" | "live" | "reconnecting" | "offline";
export const collaborationLabel: Record<CollaborationStatus, string> = {
  connecting: "Connecting collaboration…", live: "Live updates connected",
  reconnecting: "Reconnecting · checking for updates", offline: "Offline · changes cannot be saved",
};

export function useReviewCollaboration({ projectId, versionId, userId, name, role, onSnapshot, onMembers, onAccessLost }: {
  projectId: string; versionId: string; userId?: string; name: string; role: UserRole;
  onSnapshot: (issues: Issue[], annotations: Annotation[], textEdits: TextEdit[]) => void;
  onMembers: (members: ProjectMember[]) => void;
  onAccessLost: () => void;
}) {
  const [status, setStatus] = useState<CollaborationStatus>("connecting");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const sessionId = useRef(crypto.randomUUID());
  const callbacks = useRef({ onSnapshot, onMembers, onAccessLost });
  callbacks.current = { onSnapshot, onMembers, onAccessLost };
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    setCollaborationScope(projectId, versionId);
    setParticipants([]);
    setLoadError(null);
    setStatus(navigator.onLine ? "connecting" : "offline");
    if (!projectId || !versionId) return;
    let active = true;
    let connected = false;
    const loop = liveRefresh(async signal => {
      const [issues, markups, members, textEdits, access, opEvents] = await Promise.all([
        supabase.from("issues").select("*, comments(*)").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("review_markups").select("payload").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("project_members").select("*").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("review_text_edits").select("*").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("projects").select("id").eq("id", projectId).abortSignal(signal).maybeSingle(),
        supabase.from("activity_events").select("id, detail, created_at").eq("project_id", projectId).eq("summary", "__review_op_v1__").order("created_at", { ascending: true }).abortSignal(signal),
      ]);
      if (access.error) throw access.error;
      if (!access.data) return () => {
        callbacks.current.onSnapshot([], [], []);
        callbacks.current.onMembers([]);
        setParticipants([]);
        callbacks.current.onAccessLost();
      };
      if (issues.error) throw issues.error;
      if (markups.error) throw markups.error;
      if (textEdits.error) throw textEdits.error;
      if (members.error) throw members.error;

      const merged = mergeFallbackOperations(
        projectId,
        issues.data || [],
        markups.data || [],
        textEdits.data || [],
        opEvents.data || []
      );
      const mapped = merged.issues.map(mapDbIssue);
      return () => {
        callbacks.current.onSnapshot(mapped, merged.markups, merged.textEdits);
        callbacks.current.onMembers((members.data || []).map(mapDbProjectMember));
        cacheProjectIssues(projectId, mapped);
        setLoadError(null);
        setStatus(!navigator.onLine ? "offline" : connected ? "live" : "reconnecting");
      };
    }, error => {
      setLoadError(error && typeof error === "object" && "message" in error ? String(error.message) : "Could not load the latest review changes.");
      setStatus(navigator.onLine ? "reconnecting" : "offline");
    });
    refreshRef.current = loop.refresh;
    let realtimeTimer: number | null = null;
    const scheduleRefresh = () => {
      if (realtimeTimer !== null) window.clearTimeout(realtimeTimer);
      realtimeTimer = window.setTimeout(() => {
        realtimeTimer = null;
        if (active) void loop.refresh();
      }, 120);
    };
    const connection = openRealtimeChannel(`proofly:project:${projectId}:version:${versionId}`, {
      config: { private: true, presence: { key: sessionId.current } },
    }, channel => {
    channel.on("presence", { event: "sync" }, () => {
      if (!active || !connected) return;
      const people = new Map<string, Participant>();
      for (const entries of Object.values(channel.presenceState())) {
        for (const entry of entries) {
          const person = entry as unknown as Participant;
          if (typeof person.id === "string" && typeof person.name === "string") {
            people.set(person.id, { id: person.id, name: person.name, role: person.role, color: person.color, online: true });
          }
        }
      }
      const nextPeople = [...people.values()];
      setParticipants(prev => sameValue(prev, nextPeople) ? prev : nextPeople);
    });
    for (const table of ["issues", "review_markups", "review_text_edits", "project_members", "activity_events"] as const) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `project_id=eq.${projectId}` }, (payload) => {
        if (table === "activity_events" && payload?.new && (payload.new as any).summary && (payload.new as any).summary !== "__review_op_v1__") return;
        scheduleRefresh();
      });
      // DELETE payloads may contain only a primary key; don't depend on a project filter.
      channel.on("postgres_changes", { event: "DELETE", schema: "public", table }, () => { scheduleRefresh(); });
    }
    channel.on("postgres_changes", { event: "*", schema: "public", table: "comments" }, () => { scheduleRefresh(); });
    channel.on("postgres_changes", { event: "*", schema: "public", table: "projects", filter: `id=eq.${projectId}` }, () => { scheduleRefresh(); });
    channel.subscribe(async state => {
      if (!active) return;
      connected = state === "SUBSCRIBED";
      if (connected) {
        const id = userId || `guest-${sessionId.current}`;
        const colors = ["#087BFF", "#9333ea", "#059669", "#db2777", "#d97706"];
        const color = colors[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % colors.length];
        const tracked = await channel.track({ id, name, role, color, online: true });
        if (!active) return;
        if (tracked !== "ok") { connected = false; setParticipants([]); }
        scheduleRefresh();
      } else {
        setParticipants([]);
        setStatus(navigator.onLine ? "reconnecting" : "offline");
      }
    });
    });
    const offline = () => { connected = false; setStatus("offline"); setParticipants([]); };
    const online = () => {
      // A brief offline interval can leave the websocket joined without a new
      // SUBSCRIBED callback. The fresh snapshot still gates the live indicator.
      connected = connection.channel?.state === "joined";
      void loop.refresh();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    void loop.refresh();
    return () => {
      active = false;
      if (realtimeTimer !== null) window.clearTimeout(realtimeTimer);
      loop.dispose();
      refreshRef.current = async () => {};
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      connection.dispose();
    };
  }, [projectId, versionId, userId, name, role]);
  return { status, participants, refresh, loadError };
}
