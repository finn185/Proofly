import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { liveRefresh } from "@/lib/liveRefresh";
import { openRealtimeChannel } from "@/lib/realtimeChannel";
import { cacheProjectIssues, mapDbIssue, mapDbProjectMember, type ProjectMember } from "@/workspace/store";
import {
  emitIncomingLiveDrag,
  fetchCollabRoomState,
  getCollabSessionId,
  mergeFallbackOperations,
  publishCollabSnapshot,
  publishPresence,
  recordIncomingBatch,
  sameValue,
  setCollaborationChannel,
  setCollaborationScope,
  subscribeCollabEvents,
} from "./collaboration";
import { DEMO_PROJECT_ID, DEMO_SEED_DB_ISSUES, DEMO_SEED_MEMBERS } from "./demoSeed";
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
  const sessionId = useRef(getCollabSessionId());
  const callbacks = useRef({ onSnapshot, onMembers, onAccessLost });
  callbacks.current = { onSnapshot, onMembers, onAccessLost };
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(() => refreshRef.current(), []);
  const lastDbState = useRef<{
    issues: any[];
    markups: any[];
    textEdits: any[];
    opEvents: any[];
    members: any[];
  }>({
    issues: projectId === DEMO_PROJECT_ID ? DEMO_SEED_DB_ISSUES : [],
    markups: [],
    textEdits: [],
    opEvents: [],
    members: [],
  });
  const supabasePeopleRef = useRef<Participant[]>([]);
  const gatewayPeopleRef = useRef<Participant[]>([]);

  useEffect(() => {
    setCollaborationScope(projectId, versionId);
    setParticipants([]);
    setLoadError(null);
    setStatus(navigator.onLine ? "connecting" : "offline");
    if (!projectId || !versionId) return;
    let active = true;
    let connected = false;

    const myParticipantId = userId || `guest-${sessionId.current}`;
    const colors = ["#087BFF", "#9333ea", "#059669", "#db2777", "#d97706"];
    const myColor = colors[[...myParticipantId].reduce((sum, c) => sum + c.charCodeAt(0), 0) % colors.length];
    const myParticipant: Participant = {
      id: myParticipantId,
      name,
      role,
      color: myColor,
      online: true,
    };

    const syncCombinedParticipants = () => {
      if (!active) return;
      const merged = new Map<string, Participant>();
      for (const p of gatewayPeopleRef.current) {
        if (p?.id && p?.name) merged.set(p.id, { ...p, online: true });
      }
      for (const p of supabasePeopleRef.current) {
        if (p?.id && p?.name) merged.set(p.id, { ...p, online: true });
      }
      const next = [...merged.values()];
      setParticipants(prev => sameValue(prev, next) ? prev : next);
    };

    const applyImmediateMerge = () => {
      if (!active) return;
      const merged = mergeFallbackOperations(
        projectId,
        lastDbState.current.issues,
        lastDbState.current.markups,
        lastDbState.current.textEdits,
        lastDbState.current.opEvents
      );
      const mapped = merged.issues.map(mapDbIssue);
      callbacks.current.onSnapshot(mapped, merged.markups, merged.textEdits);
      cacheProjectIssues(projectId, mapped);
      if (lastDbState.current.members.length > 0) {
        callbacks.current.onMembers(lastDbState.current.members.map(mapDbProjectMember));
      } else if (projectId === DEMO_PROJECT_ID) {
        callbacks.current.onMembers(DEMO_SEED_MEMBERS);
      }
      setStatus(!navigator.onLine ? "offline" : "live");
    };

    if (projectId === DEMO_PROJECT_ID) {
      if (lastDbState.current.issues.length === 0) {
        lastDbState.current.issues = DEMO_SEED_DB_ISSUES;
      }
      applyImmediateMerge();
    }

    const unsubscribeCollab = subscribeCollabEvents(projectId, {
      onBatch: () => {
        applyImmediateMerge();
      },
      onSnapshot: (snap) => {
        if (lastDbState.current.issues.length === 0 && snap.issues?.length > 0) {
          lastDbState.current.issues = snap.issues;
        }
        if (lastDbState.current.markups.length === 0 && snap.markups?.length > 0) {
          lastDbState.current.markups = snap.markups;
        }
        if (lastDbState.current.textEdits.length === 0 && snap.textEdits?.length > 0) {
          lastDbState.current.textEdits = snap.textEdits;
        }
        if (lastDbState.current.members.length === 0 && snap.members?.length > 0) {
          lastDbState.current.members = snap.members;
        }
        applyImmediateMerge();
      },
      onPresence: (people) => {
        gatewayPeopleRef.current = people;
        syncCombinedParticipants();
      },
    });

    publishPresence(projectId, myParticipant);
    const presenceInterval = window.setInterval(() => {
      if (active && navigator.onLine) publishPresence(projectId, myParticipant);
    }, 25_000);

    const loop = liveRefresh(async signal => {
      const isDemo = projectId === DEMO_PROJECT_ID;
      const [issues, markups, members, textEdits, access, opEvents, roomState] = await Promise.all([
        supabase.from("issues").select("*, comments(*)").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("review_markups").select("payload").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("project_members").select("*").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("review_text_edits").select("*").eq("project_id", projectId).order("created_at").abortSignal(signal),
        supabase.from("projects").select("id").eq("id", projectId).abortSignal(signal).maybeSingle(),
        supabase.from("activity_events").select("id, detail, created_at").eq("project_id", projectId).eq("summary", "__review_op_v1__").order("created_at", { ascending: true }).abortSignal(signal),
        fetchCollabRoomState(projectId),
      ]);
      if (!isDemo) {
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
      }

      const dbIssues = (issues.data && issues.data.length > 0)
        ? issues.data
        : (roomState?.snapshot?.issues?.length ? roomState.snapshot.issues : (isDemo ? DEMO_SEED_DB_ISSUES : []));
      const dbMarkups = (markups.data && markups.data.length > 0) ? markups.data : (roomState?.snapshot?.markups || []);
      const dbTextEdits = (textEdits.data && textEdits.data.length > 0) ? textEdits.data : (roomState?.snapshot?.textEdits || []);
      const dbMembers = (members.data && members.data.length > 0) ? members.data : (roomState?.snapshot?.members || []);
      const dbOpEvents = opEvents.data || [];

      lastDbState.current = {
        issues: dbIssues,
        markups: dbMarkups,
        textEdits: dbTextEdits,
        opEvents: dbOpEvents,
        members: dbMembers,
      };

      if (
        (issues.data && issues.data.length > 0) ||
        (markups.data && markups.data.length > 0) ||
        (textEdits.data && textEdits.data.length > 0) ||
        (members.data && members.data.length > 0)
      ) {
        publishCollabSnapshot(projectId, {
          issues: issues.data || [],
          markups: markups.data || [],
          textEdits: textEdits.data || [],
          members: members.data || [],
        });
      }

      if (roomState?.participants) {
        gatewayPeopleRef.current = roomState.participants;
      }

      const merged = mergeFallbackOperations(
        projectId,
        dbIssues,
        dbMarkups,
        dbTextEdits,
        dbOpEvents
      );
      const mapped = merged.issues.map(mapDbIssue);
      return () => {
        callbacks.current.onSnapshot(mapped, merged.markups, merged.textEdits);
        callbacks.current.onMembers(
          dbMembers.length > 0
            ? dbMembers.map(mapDbProjectMember)
            : isDemo
              ? DEMO_SEED_MEMBERS
              : []
        );
        cacheProjectIssues(projectId, mapped);
        syncCombinedParticipants();
        setLoadError(null);
        setStatus(!navigator.onLine ? "offline" : "live");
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
      config: { broadcast: { self: false }, presence: { key: sessionId.current } },
    }, channel => {
      setCollaborationChannel(channel);
      channel.on("broadcast", { event: "review_op" }, ({ payload }) => {
        if (!active || !payload?.batch || payload.senderId === sessionId.current) return;
        if (recordIncomingBatch(projectId, payload.batch)) {
          applyImmediateMerge();
        }
      });
      channel.on("broadcast", { event: "live_drag" }, ({ payload }) => {
        if (!active || payload?.senderId === sessionId.current) return;
        emitIncomingLiveDrag(projectId, payload?.drag ?? null);
      });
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
        supabasePeopleRef.current = [...people.values()];
        syncCombinedParticipants();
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
      let subscribedOnce = false;
      channel.subscribe(async state => {
        if (!active) return;
        connected = state === "SUBSCRIBED";
        if (connected) {
          const tracked = await channel.track(myParticipant);
          if (!active) return;
          if (tracked !== "ok") { connected = false; }
          if (subscribedOnce) scheduleRefresh();
          subscribedOnce = true;
        } else {
          supabasePeopleRef.current = [];
          syncCombinedParticipants();
          setStatus(navigator.onLine ? "live" : "offline");
        }
      });
    });
    const offline = () => { connected = false; setStatus("offline"); setParticipants([]); };
    const online = () => {
      connected = connection.channel?.state === "joined";
      publishPresence(projectId, myParticipant);
      void loop.refresh();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    void loop.refresh();
    return () => {
      active = false;
      window.clearInterval(presenceInterval);
      if (realtimeTimer !== null) window.clearTimeout(realtimeTimer);
      unsubscribeCollab();
      setCollaborationChannel(null);
      loop.dispose();
      refreshRef.current = async () => {};
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      connection.dispose();
    };
  }, [projectId, versionId, userId, name, role]);
  return { status, participants, refresh, loadError };
}
