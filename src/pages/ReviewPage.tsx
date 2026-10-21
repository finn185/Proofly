import type { DocumentPoint } from "@/review/documentCoordinates";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import {
  createProject,
  updateProject,
  projects,
  fetchProjectById,
  fetchProjectsFromSupabase,
  fetchProjectMembersFromSupabase,
  getProjectRole,
  type ProjectMember,
} from "@/workspace/store";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabase";
import { annotationOperations, applyOptimisticReactionToIssues, applyReviewOperations, applyReviewReaction, getCollabSessionId, guestReviewerIdentity, issueOperations, reverseOperations, sameValue, type ReviewOperation } from "@/review/collaboration";
import { useReviewCollaboration } from "@/review/useReviewCollaboration";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { X, Globe, Lock, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, focusAfterDismiss, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { useReviewHistory } from "@/review/useReviewHistory";
import type { ReviewAction } from "@/review/history";
import { canvasFeedback, changeReply, deleteFeedback, isOpenFeedback, updateFeedback, type IssuePatch, type ReplyPatch } from "@/review/feedback";
import ReviewNotice from "@/review/ReviewNotice";
import { useReviewNotices } from "@/review/useReviewNotices";
import { useCanvasDeselect } from "@/review/useCanvasDeselect";
import CompareSplitView from "@/review/CompareSplitView";
import { TooltipProvider } from "@/components/ui/menu";
import ReviewHeader from "@/review/ReviewHeader";
import ReviewFooter from "@/review/ReviewFooter";
import KeyboardShortcutsModal from "@/review/KeyboardShortcutsModal";
import EdgeTabs from "@/review/EdgeTabs";
import AnnotationLayer from "@/review/AnnotationLayer";
import { CommentLayer, type CommentDraft } from "@/review/CommentLayer";
import ProxyPreview from "@/review/ProxyPreview";
import { isEquivalentReviewPath, normalizeReviewPath, prewarmPreviewSession } from "@/review/previewSession";
import { fitViewport, viewportWidth } from "@/review/viewport";
import NewProjectModal from "@/components/NewProjectModal";
import {
  ActivityPanel,
  ChangesPanel,
  FeedbackPanel,
  PagesPanel,
} from "@/review/panels";
import { ACTIVITY } from "@/review/mockData";
import VersionsPanel from "@/review/VersionsPanel";
import VersionHistoryView from "@/review/VersionHistoryView";
import ApprovalRequest from "@/review/ApprovalRequest";
import { useVersions } from "@/review/useVersions";
import { DEMO_PROJECT_ID, DEMO_SALEOR_PROJECT, DEMO_SEED_MEMBERS } from "@/review/demoSeed";
import type {
  AppMode,
  Annotation,
  CompareSelection,
  DemoRoute,
  PanelTab,
  MarkupToolId,
  Participant,
  ToolId,
  Issue,
  IssueArea,
  CommentAttachment,
  ViewportPresetId,
  TextEdit,
  TextEditDraft,
  ElementContext,
} from "@/review/types";

interface ProjectData {
  id: string;
  name: string;
  websiteUrl: string;
  isCustom: boolean;
  ownerId?: string;
  token?: string | null;
}

const DEFAULT_PROJECT: ProjectData = {
  id: DEMO_SALEOR_PROJECT.id,
  name: DEMO_SALEOR_PROJECT.name,
  websiteUrl: DEMO_SALEOR_PROJECT.websiteUrl,
  isCustom: false,
  token: DEMO_SALEOR_PROJECT.token,
};

export default function ReviewPage({ initialProject, clientReview = false }: { initialProject?: ProjectData; clientReview?: boolean } = {}) {
  const navigate = useNavigate();
  const { projectId: routeProjectId, id: routeId, token: reviewToken } = useParams();
  const { user, profile } = useAuth();
  const authorName = user ? (profile?.name || user?.user_metadata?.name || user?.email?.split("@")[0] || "Member") : "Guest";
  const [project, setProject] = useState<ProjectData>(() => {
    if (initialProject) return initialProject;
    return DEFAULT_PROJECT;
  });
  const [accessStatus, setAccessStatus] = useState<"loading" | "allowed" | "forbidden" | "not_found" | "empty">(
    initialProject ? "allowed" : "loading"
  );
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>(() =>
    initialProject?.id === DEMO_PROJECT_ID ? DEMO_SEED_MEMBERS : []
  );
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const newProjectTrigger = useRef<HTMLElement | null>(null);
  const openNewProject = useCallback(() => {
    if (clientReview) return;
    newProjectTrigger.current = document.activeElement as HTMLElement | null;
    setIsNewProjectModalOpen(true);
  }, [clientReview]);
  const closeNewProject = useCallback(() => {
    setIsNewProjectModalOpen(false);
    requestAnimationFrame(() => {
      const trigger = newProjectTrigger.current?.isConnected ? newProjectTrigger.current : document.querySelector<HTMLElement>('.header-project [aria-haspopup="menu"]');
      focusAfterDismiss(trigger);
    });
  }, []);
  const [mode, setMode] = useState<AppMode>("inspect");
  const isDemoProject = project.id === DEMO_PROJECT_ID || reviewToken === "demo" || reviewToken === "saleor";
  const [activePanel, setActivePanel] = useState<PanelTab | null>(() =>
    initialProject?.id === DEMO_PROJECT_ID ? "feedback" : null
  );
  const [activeTool, setActiveTool] = useState<ToolId | null>("select");
  const [activeMarkup, setActiveMarkup] = useState<MarkupToolId>("rectangle");
  const [activeColor, setActiveColor] = useState<string>("#087BFF");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [route, setRoute] = useState<DemoRoute>("/");
  const [viewportPreset, setViewportPreset] = useState<ViewportPresetId>("desktop");
  const [customWidth, setCustomWidth] = useState(1024);
  const [canvasWidth, setCanvasWidth] = useState(1440);
  const [canvasHeight, setCanvasHeight] = useState(900);
  const desktopWidth = 1440;
  const [compare, setCompare] = useState<CompareSelection | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const annotationsRef = useRef(annotations);
  const writeAnnotations = useCallback((next: Annotation[]) => {
    annotationsRef.current = next;
    setAnnotations(previous => sameValue(previous, next) ? previous : next);
  }, []);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, CommentDraft>>({});
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [relocatingIssueId, setRelocatingIssueId] = useState<string | null>(null);
  const [canvasIssueId, setCanvasIssueId] = useState<string | null>(null);
  const [hoveredIssueId, setHoveredIssueId] = useState<string | null>(null);
  const [canvasSelection, setCanvasSelection] = useState<"issue" | "annotation" | null>(null);
  const [completionRevision, setCompletionRevision] = useState(0);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const isSpaceDown = useRef(false);
  const modeBeforeSpace = useRef<AppMode | null>(null);
  const toolBeforeSpace = useRef<ToolId | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const queryProjectId = searchParams.get("project") || searchParams.get("projectId");
  const versionStore = useVersions(accessStatus === "allowed" ? project.id : "", searchParams.get("version"), reviewToken || project.token || undefined, searchParams.get("grant"));
  const { versions, selectedId: selectedVersionId } = versionStore;
  const userRole = useMemo(() => {
    if (user?.id && (project.ownerId === user.id || versionStore.canManage)) return "owner";
    const fullProject = projects().find((p) => p.id === project.id);
    return getProjectRole(fullProject || (project as any), projectMembers, user?.id, user?.email);
  }, [project, projectMembers, user?.id, user?.email, versionStore.canManage]);
  const selectedVersion = versions.find(version => version.id === selectedVersionId);
  // Only explicitly closed or archived versions are treated as read-only historical milestones.
  // Active review versions always load the live website preview.
  const isHistory = Boolean(selectedVersion && (selectedVersion.state === "closed" || selectedVersion.state === "archived"));


  // Sync project & verify access from route parameter (/project/:projectId, query params, or default /review)
  useEffect(() => {
    let active = true;

    async function loadAndVerify() {
      if (initialProject) {
        setProject(initialProject);
        setAccessStatus("allowed");
        const membersList = await fetchProjectMembersFromSupabase(initialProject.id);
        if (active) {
          setProjectMembers(
            membersList.length > 0
              ? membersList
              : initialProject.id === DEMO_PROJECT_ID
                ? DEMO_SEED_MEMBERS
                : []
          );
        }
        return;
      }

      const targetId = routeProjectId || routeId || queryProjectId;
      if (targetId === DEMO_PROJECT_ID || targetId === "demo") {
        setProject(DEFAULT_PROJECT);
        setProjectMembers(DEMO_SEED_MEMBERS);
        setAccessStatus("allowed");
        return;
      }

      if (targetId) {
        setAccessStatus("loading");
        // The member list is requested while the project loads; it is reused when the
        // route id is the project id (a share token needs its own follow-up request).
        const speculativeMembers = fetchProjectMembersFromSupabase(targetId);
        const found = await fetchProjectById(targetId);
        if (!active) return;
        if (!found) {
          setAccessStatus("not_found");
          return;
        }

        // Start connecting to the website while access checks finish.
        void prewarmPreviewSession(found.id, found.websiteUrl);
        const membersList = found.id === targetId
          ? await speculativeMembers
          : await fetchProjectMembersFromSupabase(found.id);
        if (!active) return;
        setProjectMembers(membersList);

        const role = getProjectRole(found, membersList, user?.id, user?.email);
        if (found.isPrivate && role === "guest") {
          setAccessStatus("forbidden");
          return;
        }

        setProject({
          id: found.id,
          name: found.name,
          websiteUrl: found.websiteUrl,
          isCustom: found.isCustom,
          ownerId: found.ownerId,
          token: found.token,
        });
        setAccessStatus("allowed");
      } else {
        setAccessStatus("loading");
        const projs = await fetchProjectsFromSupabase();
        if (!active) return;
        if (!projs || projs.length === 0) {
          setProject(DEFAULT_PROJECT);
          setProjectMembers(DEMO_SEED_MEMBERS);
          setAccessStatus("allowed");
          return;
        }

        let saved: any = null;
        try {
          saved = JSON.parse(localStorage.getItem("proofly-current-project-v1") ?? "null");
        } catch {}

        const activeProj = (saved?.id && projs.find((p) => p.id === saved.id)) || projs[0];
        setProject({
          id: activeProj.id,
          name: activeProj.name,
          websiteUrl: activeProj.websiteUrl,
          isCustom: activeProj.isCustom,
          ownerId: activeProj.ownerId,
          token: activeProj.token,
        });

        void prewarmPreviewSession(activeProj.id, activeProj.websiteUrl);
        const membersList = await fetchProjectMembersFromSupabase(activeProj.id);
        if (!active) return;
        setProjectMembers(membersList);
        setAccessStatus("allowed");
      }
    }

    void loadAndVerify();

    return () => {
      active = false;
    };
  }, [routeProjectId, routeId, queryProjectId, user?.id, user?.email, initialProject]);

  const issuesRef = useRef(issues);
  const [textEdits, setTextEdits] = useState<TextEdit[]>([]);
  const textEditsRef = useRef(textEdits);
  const nextIssueNumber = useRef(0);
  const pendingSaves = useRef(0);
  const writeIssues = useCallback((next: Issue[]) => {
    issuesRef.current = next;
    nextIssueNumber.current = Math.max(0, ...next.map(issue => Number(issue.code.slice(1)) || 0));
    setIssues(previous => sameValue(previous, next) ? previous : next);
  }, []);
  const applySnapshot = useCallback((next: Issue[], shapes: Annotation[], edits: TextEdit[]) => {
    if (pendingSaves.current > 0) return;
    writeIssues(next);
    writeAnnotations(shapes);
    textEditsRef.current = edits;
    setTextEdits(previous => sameValue(previous, edits) ? previous : edits);
  }, [writeIssues, writeAnnotations]);
  const handleMembersSnapshot = useCallback((nextMembers: ProjectMember[]) => {
    setProjectMembers(previous => sameValue(previous, nextMembers) ? previous : nextMembers);
  }, []);
  const handleAccessLost = useCallback(() => setAccessStatus("forbidden"), []);
  const previousProjectId = useRef(project.id);
  useEffect(() => {
    if (previousProjectId.current === project.id) return;
    previousProjectId.current = project.id;
    writeIssues([]);
    writeAnnotations([]);
    textEditsRef.current = [];
    setTextEdits([]);
    setSelectedIssueId(null);
    setCanvasIssueId(null);
  }, [project.id, writeIssues, writeAnnotations]);
  const collaboration = useReviewCollaboration({
    projectId: accessStatus === "allowed" ? project.id : "", versionId: selectedVersionId, userId: user?.id, name: authorName, role: userRole,
    onSnapshot: applySnapshot, onMembers: handleMembersSnapshot,
    onAccessLost: handleAccessLost,
  });
  const refreshReview = collaboration.refresh;
  const historyScope = useRef(`${project.id}:${selectedVersionId}`);
  historyScope.current = `${project.id}:${selectedVersionId}`;
  const participants: Participant[] = useMemo(() => {
    const online = new Map(collaboration.participants.map(person => [person.id, person]));
    const list: Participant[] = projectMembers.map(member => {
      const person = member.userId ? online.get(member.userId) : undefined;
      if (person) online.delete(person.id);
      return {
        id: member.userId || member.id,
        name: member.name,
        email: member.email,
        role: project.ownerId && member.userId === project.ownerId ? "owner" : member.role,
        color: person?.color || member.avatarColor || "#087BFF",
        online: Boolean(person) || Boolean(user?.id && member.userId === user.id),
        isCurrentUser: Boolean(user?.id && (member.userId === user.id || (user.email && member.email?.toLowerCase() === user.email.toLowerCase()))),
        isGuest: false,
      };
    });
    const myGuestId = `guest-${getCollabSessionId()}`;
    const activeOthers: Participant[] = [...online.values()].map(person => {
      const isMe = Boolean(user?.id && person.id === user.id) || (!user && person.id === myGuestId);
      const isGuest = person.id.startsWith("guest-") || person.role === "guest";
      return {
        ...person,
        email: isMe && user?.email ? user.email : person.email,
        avatar: isMe && profile?.avatar_url ? profile.avatar_url : person.avatar,
        role: isMe && user?.id && (project.ownerId === user.id || versionStore.canManage) ? "owner" : person.role,
        isCurrentUser: isMe,
        isGuest,
        online: true,
      };
    });
    const combined = [...activeOthers, ...list];
    if (!combined.some(p => p.isCurrentUser)) {
      combined.unshift({
        id: user?.id || "current-guest",
        name: authorName,
        email: user?.email,
        avatar: profile?.avatar_url || undefined,
        role: user ? (project.ownerId === user.id || versionStore.canManage ? "owner" : userRole) : "guest",
        color: user ? "#087BFF" : "#71717a",
        online: true,
        isCurrentUser: true,
        isGuest: !user,
      });
    }
    return combined.sort((a, b) => Number(Boolean(b.isCurrentUser)) - Number(Boolean(a.isCurrentUser)) || Number(b.online) - Number(a.online));
  }, [projectMembers, collaboration.participants, user, profile?.avatar_url, project.ownerId, versionStore.canManage, authorName, userRole]);


  useEffect(() => {
    const targetIssueId = searchParams.get("issueId") || searchParams.get("issue");
    if (targetIssueId) {
      const found = issues.find(i => i.projectId === project.id && (i.id === targetIssueId || i.code === targetIssueId || i.code === `#${targetIssueId}`));
      if (found) {
        if (found.versionId !== selectedVersionId) {
          // A link explicitly naming a version must not select feedback from a
          // different milestone. Legacy issue-only links resolve its real scope.
          if (!searchParams.get("version") && versions.some(version => version.id === found.versionId)) {
            versionStore.select(found.versionId);
            setSearchParams(previous => { const next = new URLSearchParams(previous); next.set("version", found.versionId); return next; }, { replace: true });
          }
          return;
        }
        setSelectedIssueId(found.id);
        setCanvasIssueId(found.id);
        setCanvasSelection("issue");
        setActivePanel("feedback");
        if (found.pagePath && (found.pagePath === "/" || found.pagePath.startsWith("/"))) {
          setRoute(found.pagePath as DemoRoute);
        }
      }
    }
  }, [searchParams, issues, project.id, selectedVersionId, versions, versionStore.select, setSearchParams]);

  const previousIssueStatuses = useRef(new Map(issues.map((issue) => [issue.id, issue.status])));
  useLayoutEffect(() => {
    const completed = new Set(issues.filter((issue) => issue.status === "done" && previousIssueStatuses.current.has(issue.id) && previousIssueStatuses.current.get(issue.id) !== "done").map((issue) => issue.id));
    previousIssueStatuses.current = new Map(issues.map((issue) => [issue.id, issue.status]));
    if (!completed.size) return;
    setCompletionRevision((previous) => previous + 1);
    setSelectedIssueId((previous) => previous && completed.has(previous) ? null : previous);
    setCanvasIssueId((previous) => previous && completed.has(previous) ? null : previous);
    setHoveredIssueId((previous) => previous && completed.has(previous) ? null : previous);
    if (canvasIssueId && completed.has(canvasIssueId)) setCanvasSelection((previous) => previous === "issue" ? null : previous);
  }, [issues, canvasIssueId]);
  useLayoutEffect(() => {
    // An archived location is shown only for an explicitly opened archive thread.
    if (activePanel === "feedback" || !selectedIssueId || !issues.some((issue) => issue.id === selectedIssueId && issue.status === "done")) return;
    setSelectedIssueId(null);
    setCanvasIssueId((previous) => previous === selectedIssueId ? null : previous);
    if (canvasIssueId === selectedIssueId) setCanvasSelection((previous) => previous === "issue" ? null : previous);
  }, [activePanel, selectedIssueId, canvasIssueId, issues]);
  useCanvasDeselect(canvasSelection === "issue", () => { setCanvasSelection(null); setCanvasIssueId(null); setHoveredIssueId(null); });
  const [editIssueRequest, setEditIssueRequest] = useState<{ id: string; at: number } | null>(null);
  const { record, undo, redo, clear: clearHistory, canUndo, canRedo } = useReviewHistory();
  const { notices, pushNotice, dismissNotice, clearNotices, invalidateUndo } = useReviewNotices();
  const notify = useCallback((message: string, error = false) => pushNotice(message, { error, dedupeKey: error ? `error:${message}` : undefined }), [pushNotice]);
  const recordAction = useCallback((action: ReviewAction) => {
    record(action);
  }, [record]);
  const handleUndo = useCallback(() => {
    void undo().catch(error => notify(error.message || "Could not undo this change.", true));
    invalidateUndo();
  }, [undo, invalidateUndo, notify]);
  const handleRedo = useCallback(() => {
    void redo().catch(error => notify(error.message || "Could not redo this change.", true));
    invalidateUndo();
  }, [redo, invalidateUndo, notify]);
  const [savingCount, setSavingCount] = useState(0);
  const postSaveRefreshTimer = useRef<number | null>(null);
  const schedulePostSaveRefresh = useCallback(() => {
    if (postSaveRefreshTimer.current !== null) window.clearTimeout(postSaveRefreshTimer.current);
    postSaveRefreshTimer.current = window.setTimeout(() => {
      postSaveRefreshTimer.current = null;
      if (pendingSaves.current === 0) void refreshReview();
    }, 350);
  }, [refreshReview]);
  useEffect(() => () => {
    if (postSaveRefreshTimer.current !== null) window.clearTimeout(postSaveRefreshTimer.current);
  }, []);
  const executeOperations = useCallback(async (operations: ReviewOperation[]) => {
    if (!navigator.onLine) throw new Error("You are offline. Reconnect before saving changes.");
    if (postSaveRefreshTimer.current !== null) {
      window.clearTimeout(postSaveRefreshTimer.current);
      postSaveRefreshTimer.current = null;
    }
    setSavingCount(count => count + 1);
    pendingSaves.current++;
    try { return await applyReviewOperations(operations); }
    finally {
      pendingSaves.current--;
      setSavingCount(count => Math.max(0, count - 1));
      if (pendingSaves.current === 0) schedulePostSaveRefresh();
    }
  }, [schedulePostSaveRefresh]);
  const commitOperations = useCallback(async (
    label: string,
    operations: ReviewOperation[],
    onOptimisticUndo?: () => void,
    onOptimisticRedo?: () => void
  ) => {
    if (!operations.length) return false;
    const projectId = project.id;
    const scope = `${projectId}:${selectedVersionId}`;
    let saved = await executeOperations(operations);
    if (historyScope.current !== scope) return true;
    recordAction({ label,
      undo: async () => {
        onOptimisticUndo?.();
        try {
          saved = reverseOperations(await executeOperations(reverseOperations(saved)));
        } catch (err) {
          onOptimisticRedo?.();
          throw err;
        }
      },
      redo: async () => {
        onOptimisticRedo?.();
        try {
          saved = await executeOperations(saved);
        } catch (err) {
          onOptimisticUndo?.();
          throw err;
        }
      },
    });
    return true;
  }, [executeOperations, recordAction, project.id, selectedVersionId]);
  const commitIssues = useCallback(async (label: string, update: (previous: Issue[]) => Issue[], removeAnnotationId?: string) => {
    const before = issuesRef.current;
    const next = update(before);
    const beforeAnnotations = annotationsRef.current;
    const nextAnnotations = removeAnnotationId
      ? beforeAnnotations.filter(item => item.id !== removeAnnotationId)
      : beforeAnnotations;
    const operations = issueOperations(before, next);
    if (removeAnnotationId) {
      operations.push(...annotationOperations(project.id, beforeAnnotations, nextAnnotations));
    }
    if (!operations.length) return false;
    // Apply optimistically in 0ms so pins, comments, and replies feel instantaneous
    writeIssues(next);
    if (removeAnnotationId) writeAnnotations(nextAnnotations);
    try {
      return await commitOperations(
        label,
        operations,
        () => {
          writeIssues(before);
          if (removeAnnotationId) writeAnnotations(beforeAnnotations);
        },
        () => {
          writeIssues(next);
          if (removeAnnotationId) writeAnnotations(nextAnnotations);
        }
      );
    } catch (error) {
      writeIssues(before);
      if (removeAnnotationId) writeAnnotations(beforeAnnotations);
      throw error;
    }
  }, [commitOperations, project.id, writeIssues, writeAnnotations]);
  const commitAnnotations = useCallback((next: Annotation[], label: string, before = annotationsRef.current) => {
    const operations = annotationOperations(project.id, before, next);
    if (!operations.length) return;
    writeAnnotations(next);
    void commitOperations(
      label,
      operations,
      () => writeAnnotations(before),
      () => writeAnnotations(next)
    ).catch(error => {
      writeAnnotations(before);
      notify(error.message || "Could not save markup.", true);
    });
  }, [project.id, commitOperations, writeAnnotations, notify]);

  const saveTextEdit = useCallback(async (draft: TextEditDraft) => {
    if (isHistory) throw new Error("This version is read-only.");
    let existing = (draft.editId ? textEditsRef.current.find(edit => edit.id === draft.editId) : undefined)
      ?? textEditsRef.current.find(edit => edit.version_key === selectedVersionId && isEquivalentReviewPath(edit.page_path, route) && edit.selector === draft.selector);

    if (!existing) {
      const { data: dbEdit } = await supabase
        .from("review_text_edits")
        .select("*")
        .eq("project_id", project.id)
        .eq("version_key", selectedVersionId)
        .eq("page_path", route)
        .eq("selector", draft.selector)
        .maybeSingle();
      if (dbEdit) existing = dbEdit as TextEdit;
    }

    const editId = existing?.id || crypto.randomUUID();
    const operation: ReviewOperation = existing ? {
      table: "review_text_edits", id: existing.id,
      before: { after_text: existing.after_text }, after: { after_text: draft.after },
    } : {
      table: "review_text_edits", id: editId, before: null,
      after: { project_id: project.id, version_key: selectedVersionId, page_path: route,
        selector: draft.selector, before_text: draft.before, after_text: draft.after },
    };

    const optimisticEdit: TextEdit = {
      id: editId,
      project_id: project.id,
      version_key: selectedVersionId,
      page_path: route,
      selector: draft.selector,
      before_text: existing?.before_text ?? draft.before,
      after_text: draft.after,
    };
    const previousEdits = textEditsRef.current;
    const nextEdits = existing
      ? previousEdits.map(e => e.id === existing!.id ? optimisticEdit : e)
      : [...previousEdits, optimisticEdit];
    textEditsRef.current = nextEdits;
    setTextEdits(nextEdits);

    try {
      await commitOperations(
        "Edited website text",
        [operation],
        () => { textEditsRef.current = previousEdits; setTextEdits(previousEdits); },
        () => { textEditsRef.current = nextEdits; setTextEdits(nextEdits); }
      );
    } catch (err: unknown) {
      const isConflict = err instanceof Error && err.message.includes("another reviewer");
      if (isConflict) {
        const { data: latest } = await supabase
          .from("review_text_edits")
          .select("*")
          .eq("project_id", project.id)
          .eq("version_key", selectedVersionId)
          .eq("page_path", route)
          .eq("selector", draft.selector)
          .maybeSingle();
        if (latest) {
          const retryOp: ReviewOperation = {
            table: "review_text_edits", id: latest.id,
            before: { after_text: (latest as TextEdit).after_text },
            after: { after_text: draft.after },
          };
          await commitOperations("Edited website text", [retryOp]);
          return;
        }
      }
      textEditsRef.current = previousEdits;
      setTextEdits(previousEdits);
      throw err;
    }
  }, [isHistory, selectedVersionId, route, project.id, commitOperations]);

  useEffect(() => {
    if (selectedIssueId && !issues.some((issue) => issue.id === selectedIssueId)) setSelectedIssueId(null);
    if (canvasIssueId && !issues.some((issue) => issue.id === canvasIssueId)) { setCanvasIssueId(null); setCanvasSelection((previous) => previous === "issue" ? null : previous); }
  }, [issues, selectedIssueId, canvasIssueId]);
  useEffect(() => { clearHistory(); clearNotices(); }, [project.id, selectedVersionId, clearHistory, clearNotices]);
  useEffect(() => { try { localStorage.setItem("proofly-current-project-v1", JSON.stringify(project)); } catch { notify("Could not save project information.", true); } }, [project, notify]);

  const commentScope = `${project.id}:${selectedVersionId}:${route}`;
  const activeCommentScope = useRef(commentScope);
  activeCommentScope.current = commentScope;
  const commentDraft = commentDrafts[commentScope];
  const visibleCommentDraft = commentDraft;
  const canComment = !isHistory;
  const previousVersion = useRef("");
  useEffect(() => {
    if (selectedVersion && previousVersion.current !== selectedVersion.id) {
      previousVersion.current = selectedVersion.id;
      if (!selectedVersion.pageScope.some(p => isEquivalentReviewPath(p, route))) setRoute((selectedVersion.pageScope[0] || "/") as DemoRoute);
    }
  }, [selectedVersion, route]);

  const discardComment = useCallback(() => {
    setCommentDrafts((previous) => { const next = { ...previous }; delete next[commentScope]; return next; });
  }, [commentScope]);

  const submittedDraft = useRef<CommentDraft | null>(null);
  const isSubmittingComment = useRef(false);

  const submitComment = useCallback(async (overrideText?: string, overrideAttachments?: CommentAttachment[]) => {
    const currentDraft = commentDraft;
    if (!canComment || !currentDraft) return;
    const draftText = (overrideText !== undefined ? overrideText : currentDraft.text).trim();
    const draftAttachments = overrideAttachments !== undefined ? overrideAttachments : (currentDraft.attachments || []);
    if (!draftText && !draftAttachments.length) return;
    if (isSubmittingComment.current) return;
    if (submittedDraft.current === currentDraft && overrideText === undefined) return;
    isSubmittingComment.current = true;
    submittedDraft.current = currentDraft;

    const draftX = currentDraft.x;
    const draftY = currentDraft.y;
    const draftArea = currentDraft.area;
    const draftViewport = currentDraft.viewportWidth;

    const now = Date.now();
    const fallbackTitle = draftAttachments.length > 0 ? "Visual reference attached" : "Comment";
    const existing = issuesRef.current.find(
      (prev) =>
        (prev.projectId ?? DEFAULT_PROJECT.id) === project.id &&
        prev.title.trim().toLowerCase() === (draftText || fallbackTitle).toLowerCase() &&
        prev.pagePath === route &&
        prev.versionId === selectedVersionId &&
        Math.abs((prev.anchor?.x ?? 0) - draftX) < 2 &&
        Math.abs((prev.anchor?.y ?? 0) - draftY) < 2 &&
        now - prev.createdAtTimestamp < 5000
    );
    const targetIssueId = existing?.id ?? crypto.randomUUID();

    // Update UI state optimistically in 0ms before waiting for server save!
    discardComment();
    if (activeCommentScope.current === commentScope) {
      setSelectedIssueId(targetIssueId);
      setCanvasIssueId(targetIssueId);
      setCanvasSelection("issue");
      setActivePanel("feedback");
      setRailCollapsed(false);
      setMode("inspect");
      setActiveTool("select");
    }
    isSubmittingComment.current = false;

    if (!existing) {
      const nextNum = ++nextIssueNumber.current;
      const initialComments = draftAttachments.length > 0
        ? [
            {
              id: crypto.randomUUID(),
              author: authorName,
              authorRole: userRole,
              body: draftText || fallbackTitle,
              createdAt: "Just now",
              attachments: draftAttachments,
            },
          ]
        : [];
      const newIssue: Issue = {
        id: targetIssueId,
        projectId: project.id,
        code: `#${nextNum}`,
        title: draftText || fallbackTitle,
        pagePath: route,
        status: "new",
        priority: "medium",
        category: "content",
        versionId: selectedVersionId,
        author: authorName,
        createdAt: "Just now",
        createdAtTimestamp: now,
        comments: initialComments,
        anchor: { x: draftX, y: draftY, viewportWidth: draftViewport, documentHeight: currentDraft.documentHeight },
        area: currentDraft.elementContext ? undefined : draftArea,
        anchorLabel: currentDraft.elementContext?.label || (draftArea ? "Area" : "Pin"),
        elementSelector: currentDraft.elementContext?.selector,
        elementContext: currentDraft.elementContext,
      };

      try {
        await commitIssues(`Created feedback #${nextNum}`, (previous) => [
          ...previous,
          newIssue,
        ], currentDraft.annotationId);
      } catch (err: any) {
        notify(err?.message || "Could not save feedback to server", true);
        submittedDraft.current = null;
      }
    }
  }, [canComment, commentDraft, project.id, route, selectedVersionId, discardComment, commentScope, authorName, userRole, commitIssues, notify]);

  const handleDeleteIssues = useCallback(async (ids: string[]) => {
    if (isHistory) return;
    const targets = issuesRef.current.filter((issue) => ids.includes(issue.id) && issue.versionId === selectedVersionId);
    if (!targets.length) return;
    const targetIds = targets.map((issue) => issue.id);
    if (targets.some((issue) => issue.id === selectedIssueId)) setSelectedIssueId(null);
    if (targets.some((issue) => issue.id === canvasIssueId)) { setCanvasIssueId(null); setCanvasSelection(null); }
    setHoveredIssueId(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("#review-panel-feedback .feedback-row-open")?.focus({ preventScroll: true }));
    try {
      const label = targets.length === 1 ? `Deleted feedback ${targets[0].code}` : `Deleted ${targets.length} comments`;
      await commitIssues(label, (previous) => deleteFeedback(previous, targetIds));
    } catch (err: any) {
      notify(err?.message || "Failed to delete feedback from server", true);
    }
  }, [isHistory, selectedVersionId, selectedIssueId, canvasIssueId, commitIssues, notify]);

  const handleDeleteIssue = useCallback((issueId: string) => {
    void handleDeleteIssues([issueId]);
  }, [handleDeleteIssues]);

  const handleUpdateIssues = useCallback(async (ids: string[], patch: IssuePatch, expected?: IssuePatch) => {
    if (isHistory) return false;
    const targets = issuesRef.current.filter((issue) => ids.includes(issue.id) && issue.versionId === selectedVersionId);
    if (!targets.length || (patch.title !== undefined && !patch.title.trim())) return false;
    const change = patch.title !== undefined ? { ...patch, title: patch.title.trim(), editedAt: "Just now" } : patch;

    const beforeAll = issuesRef.current;
    const nextAll = updateFeedback(beforeAll, ids, change);
    const beforeTargets = targets.map(issue => ({ ...issue, ...expected }));
    const operations = issueOperations(beforeTargets, updateFeedback(beforeTargets, ids, change));
    if (!operations.length) return false;

    // Optimistic update in 0ms
    writeIssues(nextAll);

    const action = patch.status === "done" ? "Resolved" : patch.status ? "Updated status for" : "Updated";
    const label = `${action} ${targets.length === 1 ? `feedback ${targets[0].code}` : `${targets.length} comments`}`;
    void commitOperations(
      label,
      operations,
      () => writeIssues(beforeAll),
      () => writeIssues(nextAll)
    ).catch((err: any) => {
      writeIssues(beforeAll);
      notify(err?.message || "Failed to update feedback on server", true);
    });
    return true;
  }, [isHistory, selectedVersionId, writeIssues, commitOperations, notify]);

  const handleChangeReply = useCallback(async (issueId: string, replyId: string, patch: ReplyPatch | null, expected?: ReplyPatch) => {
    if (isHistory || !issuesRef.current.some((issue) => issue.id === issueId && issue.versionId === selectedVersionId)) return false;
    if (patch && patch.body !== undefined && !patch.body.trim() && !patch.attachments?.length) return false;

    const beforeAll = issuesRef.current;
    const nextAll = changeReply(beforeAll, issueId, replyId, patch);
    const beforeExpected = beforeAll.map(issue => issue.id !== issueId ? issue : {
      ...issue, comments: issue.comments.map(reply => reply.id === replyId ? { ...reply, ...expected } : reply),
    });
    const operations = issueOperations(beforeExpected, changeReply(beforeExpected, issueId, replyId, patch));
    if (!operations.length) return false;

    // Optimistic update in 0ms
    writeIssues(nextAll);

    void commitOperations(
      patch ? "Edited reply" : "Deleted reply",
      operations,
      () => writeIssues(beforeAll),
      () => writeIssues(nextAll)
    ).catch((err: any) => {
      writeIssues(beforeAll);
      notify(err?.message || "Failed to update reply on server", true);
    });
    return true;
  }, [isHistory, selectedVersionId, writeIssues, commitOperations, notify]);

  const reactionRequests = useRef(new Set<string>());
  const [guestReactionId] = useState(guestReviewerIdentity);
  const reactionIdentity = user?.id || guestReactionId;
  const handleToggleReaction = useCallback((issueId: string, replyId: string | undefined, emoji: string) => {
    const key = [issueId, replyId, emoji].join(":");
    if (reactionRequests.current.has(key)) return;
    const beforeAll = issuesRef.current;
    const issue = beforeAll.find(item => item.id === issueId);
    const target = replyId ? issue?.comments.find(comment => comment.id === replyId) : issue;
    if (!target) return;
    const added = target.reactionActors?.[emoji]
      ? !target.reactionActors[emoji][reactionIdentity] : !target.reactions?.[emoji]?.includes(authorName);
    const reactionParams = {
      targetId: replyId || issueId,
      reply: Boolean(replyId),
      emoji,
      reviewer: authorName,
      added,
      actor: reactionIdentity,
    };

    // Optimistically apply reaction in 0ms!
    const nextAll = applyOptimisticReactionToIssues(beforeAll, reactionParams);
    writeIssues(nextAll);

    reactionRequests.current.add(key);
    if (postSaveRefreshTimer.current !== null) {
      window.clearTimeout(postSaveRefreshTimer.current);
      postSaveRefreshTimer.current = null;
    }
    pendingSaves.current++;
    setSavingCount(count => count + 1);
    void (async () => {
      try {
        if (!navigator.onLine) throw new Error("You are offline. Reconnect before saving reactions.");
        await applyReviewReaction(reactionParams);
      } catch (error) {
        writeIssues(beforeAll);
        notify(error instanceof Error ? error.message : "Could not save reaction.", true);
      } finally {
        reactionRequests.current.delete(key);
        pendingSaves.current--;
        setSavingCount(count => Math.max(0, count - 1));
        if (pendingSaves.current === 0) schedulePostSaveRefresh();
      }
    })();
  }, [authorName, reactionIdentity, writeIssues, notify, schedulePostSaveRefresh]);

  const [issueFocusRequest, setIssueFocusRequest] = useState(0);
  const selectIssue = useCallback((id: string | null) => {
    setIssueFocusRequest(value => value + 1);
    setSelectedIssueId(id);
    setCanvasIssueId(id);
    setCanvasSelection(id ? "issue" : null);
    const issue = issues.find((item) => item.id === id);
    if (issue && !isEquivalentReviewPath(issue.pagePath, route)) {
      setRoute(issue.pagePath as DemoRoute);
    }
  }, [issues, route]);

  const selectCanvasIssue = useCallback((id: string | null) => {
    setCanvasIssueId(id);
    setCanvasSelection(id ? "issue" : null);
  }, []);

  const handleMoveIssue = useCallback((issueId: string, point: DocumentPoint, area?: IssueArea) => {
    const before = issuesRef.current.find((issue) => issue.id === issueId)?.area;
    const resizing = area && before && (area.w !== before.w || area.h !== before.h);
    void commitIssues(resizing ? "Resized feedback area" : "Repositioned feedback pin", (previous) =>
      previous.map((issue) =>
        issue.id === issueId
          ? {
              ...issue,
              anchor: issue.anchor ? { ...issue.anchor, ...point } : { ...point, viewportWidth: 1440 },
              area: area ? { ...issue.area, ...area } : issue.area,
            }
          : issue
      )
    ).catch(error => notify(error.message || "Could not move feedback.", true));
  }, [commitIssues, notify]);

  const handleAnnotationSelection = useCallback((id: string | null) => {
    setCanvasSelection((previous) => id ? "annotation" : previous === "annotation" ? null : previous);
  }, []);

  const requestEditIssue = useCallback((id: string) => {
    selectIssue(id);
    setActivePanel("feedback");
    setRailCollapsed(false);
    setEditIssueRequest({ id, at: Date.now() });
  }, [selectIssue]);

  const canvasTargetWidth = viewportWidth(viewportPreset, customWidth, desktopWidth);

  /* Track actual canvas width to scale demo viewport */
  useEffect(() => {
    const el = document.querySelector("[data-demo-scroll]") || document.getElementById("canvas-area");
    if (!el) return;
    let frame = 0;
    const ro = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = Math.max(1, Math.round(entry.contentRect.width));
        setCanvasWidth(width);
        setCanvasHeight(Math.round(entry.contentRect.height));
      });
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  /* Auto scroll page to selected pin or region */
  useEffect(() => {
    if (!selectedIssueId || project.isCustom) return;
    const issue = issues.find((i) => i.id === selectedIssueId);
    if (!issue || !isEquivalentReviewPath(issue.pagePath, route)) return;

    const timer = setTimeout(() => {
      const pinEl = document.getElementById(`figma-pin-${selectedIssueId}`) || document.getElementById(`figma-area-${selectedIssueId}`);
      const scrollContainer = document.querySelector("[data-demo-scroll]") as HTMLElement | null;
      if (pinEl && scrollContainer) {
        const containerRect = scrollContainer.getBoundingClientRect();
        const pinRect = pinEl.getBoundingClientRect();
        if (pinRect.top < containerRect.top + 48 || pinRect.bottom > containerRect.bottom - 72) {
          const targetTop = scrollContainer.scrollTop + pinRect.top - containerRect.top - containerRect.height / 2 + pinRect.height / 2;
          scrollContainer.scrollTo({ top: Math.max(0, targetTop), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
        pinEl.classList.remove("figma-pin-flash");
        pinEl.classList.add("figma-pin-flash");
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [selectedIssueId, route, issueFocusRequest]);

  const issuesForProject = useMemo(() => issues.filter((issue) => (issue.projectId ?? DEFAULT_PROJECT.id) === project.id), [issues, project.id]);
  const issuesForVersion = useMemo(() => issuesForProject.filter((issue) => issue.versionId === selectedVersionId), [issuesForProject, selectedVersionId]);
  const inspectedResolvedId = activePanel === "feedback" && canvasSelection === "issue" && canvasIssueId === selectedIssueId ? selectedIssueId : null;
  const issuesForPage = useMemo(() => canvasFeedback(issuesForVersion, route, inspectedResolvedId), [issuesForVersion, route, inspectedResolvedId]);
  const changesForVersion = useMemo(
    () => textEdits.filter(edit => edit.version_key === selectedVersionId).map(edit => ({
      id: edit.id, title: edit.selector, kind: "text" as const, status: "submitted" as const,
      versionId: edit.version_key, pagePath: edit.page_path, before: edit.before_text, after: edit.after_text,
    })),
    [selectedVersionId, textEdits],
  );

  const reviewedPages = useMemo(() => {
    const paths = selectedVersion?.pageScope || [];
    return paths.map((path) => ({
      path,
      title: path === "/" ? "Homepage" : path.replace(/^\//, "").replace(/[-/]/g, " "),
      lastChecked: "Recently",
      feedbackCount: issuesForVersion.filter((issue) => issue.pagePath === path && isOpenFeedback(issue)).length,
    }));
  }, [selectedVersion, issuesForVersion]);

  const pageTextEdits = useMemo(
    () => textEdits.filter(edit => edit.version_key === selectedVersionId && isEquivalentReviewPath(edit.page_path, route)),
    [textEdits, selectedVersionId, route]
  );

  const panelCounts = useMemo(() => ({
    feedback: issuesForVersion.filter(isOpenFeedback).length,
    changes: changesForVersion.length,
    versions: versions.length,
    pages: reviewedPages.length,
    activity: 0,
  }), [issuesForVersion, changesForVersion.length, versions.length, reviewedPages.length]);

  const handleSelectVersion = useCallback((id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    setRelocatingIssueId(null);
    versionStore.select(id);
    setSearchParams(previous => { const next = new URLSearchParams(previous); next.set("version", id); next.delete("issueId"); next.delete("issue"); return next; }, { replace: true });
    setActiveTool("select");
    setMode("inspect");
    const nextVersion = versions.find(version => version.id === id);
    if (nextVersion && !nextVersion.pageScope.some(p => isEquivalentReviewPath(p, route))) setRoute((nextVersion.pageScope[0] || "/") as DemoRoute);
    setSelectedIssueId(null);
    setCanvasIssueId(null);
    setCanvasSelection(null);
    setCompare(null);
  }, [versionStore.select, setSearchParams, versions, route]);

  const handleSelectPanel = useCallback((tab: PanelTab) => {
    setRailCollapsed(false);
    setActivePanel((prev) => (prev === tab ? null : tab));
  }, []);

  const blurToolbarFocus = useCallback(() => {
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl?.tagName === "IFRAME" ||
      activeEl?.closest(".editing-tools, .markup-popover, .header-modes, .management-rail, .editing-footer, .review-header")
    ) {
      activeEl.blur();
    }
  }, []);

  const handleSelectTool = useCallback((tool: ToolId) => {
    blurToolbarFocus();
    discardComment();
    if (tool !== "comment" && tool !== "select-element") {
      setRelocatingIssueId(null);
    }
    setCanvasIssueId(null);
    setCanvasSelection(null);
    setHoveredIssueId(null);
    setActiveTool(tool);
    setMode("inspect");
  }, [blurToolbarFocus, discardComment]);

  const dismissComment = useCallback(() => {
    discardComment();
  }, [discardComment]);

  const closePanel = useCallback(() => {
    setActivePanel(null);
    setHoveredIssueId(null);
    blurToolbarFocus();
  }, [blurToolbarFocus]);

  useEscapeDismiss(relocatingIssueId !== null, () => { setRelocatingIssueId(null); setActiveTool("select"); blurToolbarFocus(); }, ESCAPE_PRIORITY.composer);
  useEscapeDismiss(activePanel !== null, closePanel, ESCAPE_PRIORITY.panel);
  useEscapeDismiss(compare !== null, () => setCompare(null), ESCAPE_PRIORITY.compare);
  useEscapeDismiss(canvasSelection === "issue" && canvasIssueId !== null && mode !== "browse", () => { setCanvasIssueId(null); setCanvasSelection(null); setHoveredIssueId(null); }, ESCAPE_PRIORITY.selection);
  useEscapeDismiss(mode !== "inspect" || activeTool !== "select", () => handleSelectTool("select"), ESCAPE_PRIORITY.tool);
  useEscapeDismiss(isShortcutsOpen, () => setIsShortcutsOpen(false), ESCAPE_PRIORITY.modal);

  const handleModeChange = useCallback((m: AppMode) => {
    blurToolbarFocus();
    discardComment();
    setMode(m);
    if (m === "browse") {
      setRelocatingIssueId(null);
      setCanvasIssueId(null);
      setCanvasSelection(null);
      setHoveredIssueId(null);
      setActiveTool(null);
    }
    if (m === "inspect") setActiveTool((t) => !t || t === "comment" || t === "select-element" ? "select" : t);
  }, [blurToolbarFocus, discardComment]);

  const placeComment = useCallback((point: DocumentPoint, area?: IssueArea, annotationId?: string) => {
    if (!canComment) return false;
    setCommentDrafts((previous) => ({
      ...previous,
      [commentScope]: {
        ...point,
        area,
        annotationId,
        elementContext: undefined,
        text: previous[commentScope]?.text || "",
        attachments: previous[commentScope]?.attachments,
        viewportWidth: canvasTargetWidth,
      },
    }));
    setActiveTool("comment");
    setMode("inspect");
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Comment content"]')?.focus());
    return true;
  }, [canComment, commentScope, canvasTargetWidth]);

  const moveCommentDraft = useCallback((point: DocumentPoint) => {
    setCommentDrafts((previous) => {
      const current = previous[commentScope];
      if (!current) return previous;
      return {
        ...previous,
        [commentScope]: {
          ...current,
          x: point.x,
          y: point.y,
          ...(point.documentHeight ? { documentHeight: point.documentHeight } : {}),
        },
      };
    });
  }, [commentScope]);

  const handleElementSelect = useCallback(({ anchor: point, elementContext }: { elementContext: ElementContext; anchor: DocumentPoint; area: IssueArea }) => {
    if (!canComment) return;
    if (relocatingIssueId) {
      const targetId = relocatingIssueId;
      setRelocatingIssueId(null);
      setActiveTool("select");
      void commitIssues("Linked feedback to element", (previous) =>
        previous.map((issue) =>
          issue.id === targetId
            ? {
                ...issue,
                anchor: { ...point, viewportWidth: canvasTargetWidth },
                area: undefined,
                anchorLabel: elementContext.label || "Element",
                elementSelector: elementContext.selector,
                elementContext,
              }
            : issue
        )
      ).catch((error) => notify(error.message, true));
      return;
    }
    setCommentDrafts((previous) => ({
      ...previous,
      [commentScope]: {
        ...point,
        area: undefined,
        elementContext,
        text: previous[commentScope]?.text || "",
        attachments: previous[commentScope]?.attachments,
        viewportWidth: canvasTargetWidth,
      },
    }));
    setActiveTool("select-element");
    setMode("inspect");
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Comment content"]')?.focus());
  }, [canComment, relocatingIssueId, commitIssues, canvasTargetWidth, notify, commentScope]);

  const focusedElementContext = useMemo(() => {
    if (visibleCommentDraft?.elementContext) return visibleCommentDraft.elementContext;
    const targetId = hoveredIssueId || (canvasSelection === "issue" ? canvasIssueId : null);
    if (!targetId) return null;
    const issue = issuesForPage.find((item) => item.id === targetId);
    if (!issue) return null;
    if (issue.elementContext) return issue.elementContext;
    if (issue.elementSelector) {
      return {
        selector: issue.elementSelector,
        tagName: "element",
        label: issue.anchorLabel || issue.elementSelector,
      } as ElementContext;
    }
    return null;
  }, [visibleCommentDraft, hoveredIssueId, canvasSelection, canvasIssueId, issuesForPage]);

  const updateCommentDraft = useCallback((text: string, attachments?: CommentAttachment[]) => {
    setCommentDrafts((previous) => previous[commentScope]
      ? {
          ...previous,
          [commentScope]: {
            ...previous[commentScope],
            text,
            ...(attachments !== undefined ? { attachments } : {}),
          },
        }
      : previous);
  }, [commentScope]);

  const openIssue = useCallback((id: string | null) => {
    selectIssue(id);
    if (id) {
      setActivePanel("feedback");
      setRailCollapsed(false);
    }
  }, [selectIssue]);

  function handleViewportChange(preset: ViewportPresetId, width?: number) {
    const previousPreset = viewportPreset;
    const previousWidth = customWidth;
    setViewportPreset(preset);
    if (preset === "custom" && width) setCustomWidth(width);
    if (preset === previousPreset && (preset !== "custom" || width === previousWidth)) return;
    recordAction({ label: "Changed viewport size", undo: () => { setViewportPreset(previousPreset); setCustomWidth(previousWidth); }, redo: () => { setViewportPreset(preset); if (width) setCustomWidth(width); } });
  }

  async function handleCreateProject(newProj: { name: string; websiteUrl: string; isCustom: boolean; slug: string }) {
    try {
      const created = await createProject(newProj);
      navigate(`/projects/${created.id}/created`);
    } catch (err: any) {
      notify(err?.message || "Could not create project. Please try again.", true);
    }
  }

  function handleUrlChange(newUrl: string) {
    if (clientReview) return;
    let normalized = newUrl.trim();
    if (!normalized.startsWith("http://") && !normalized.startsWith("https://")) {
      normalized = `https://${normalized}`;
    }
    let parsedUrl: URL;
    try { parsedUrl = new URL(normalized); if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || parsedUrl.port) throw new Error("protocol"); } catch { notify("Please enter a valid public HTTPS website URL without credentials or custom ports.", true); return; }
    const isCustom = !["storefront.saleor.io", "studio-shoes.com", "www.studio-shoes.com"].includes(parsedUrl.hostname);
    if (initialProject) {
      try {
        updateProject(project.id, { websiteUrl: parsedUrl.href, isCustom, status: "PROBING", checkMessage: "", checkedAt: undefined });
        setProject(previous => ({ ...previous, websiteUrl: parsedUrl.href, isCustom }));
        setRoute("/");
      } catch { notify("Could not save website URL.", true); }
      return;
    }
    let derivedName = project.name;
    try {
      const parsed = new URL(normalized);
      const host = parsed.hostname.replace(/^www\./, "");
      derivedName = host.split(".")[0];
      derivedName = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);
    } catch {
      // ignore
    }

    setProject({
      id: isCustom ? `proj_${Date.now()}` : DEFAULT_PROJECT.id,
      name: isCustom ? derivedName : DEFAULT_PROJECT.name,
      websiteUrl: isCustom ? normalized : DEFAULT_PROJECT.websiteUrl,
      isCustom,
    });
    setSelectedIssueId(null); setCanvasIssueId(null); setCanvasSelection(null); setActivePanel(null); setCompare(null); setRoute("/");
  }

  function handleResetToDemo() {
    if (initialProject) { navigate("/review"); return; }
    clearHistory();
    setProject(DEFAULT_PROJECT);
    setSelectedIssueId(null); setCanvasIssueId(null); setCanvasSelection(null); setActivePanel(null); setCompare(null);
    setRoute("/");
  }

  /* Keyboard and toolbar share the same transitions; panels stay independent. */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        isNewProjectModalOpen ||
        e.defaultPrevented ||
        e.isComposing ||
        target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]:not([data-markup-popover]), [role="menu"]')
      ) {
        return;
      }

      // Spacebar temporary Hand / Browse tool (Figma style)
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        if (!isSpaceDown.current) {
          isSpaceDown.current = true;
          modeBeforeSpace.current = mode;
          toolBeforeSpace.current = activeTool;
          if (mode !== "browse") {
            setMode("browse");
            setActiveTool(null);
          }
        }
        return;
      }

      if (e.repeat) return;

      if (e.ctrlKey || e.metaKey) {
        if (document.querySelector('[data-review-gesturing="true"]')) return;
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
          return;
        }
        if (e.key.toLowerCase() === "y" && !e.shiftKey) {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (e.key === "\\" || e.key === "|") {
          e.preventDefault();
          setRailCollapsed((prev) => !prev);
          return;
        }
        return;
      }

      if (e.altKey) return;

      if ((e.key === "Delete" || e.key === "Backspace") && canvasSelection === "issue" && canvasIssueId && !isHistory) {
        e.preventDefault();
        handleDeleteIssue(canvasIssueId);
        return;
      }

      // '?' or 'Shift + /' -> Toggle shortcuts modal (Figma style)
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      // '\' -> Toggle side dock
      if (e.key === "\\" || e.key === "|") {
        e.preventDefault();
        setRailCollapsed((prev) => !prev);
        return;
      }

      const key = e.key.toLowerCase();

      // Number keys & Mode switches (Figma style)
      if (key === "1") {
        e.preventDefault();
        handleModeChange("browse");
        return;
      }
      if (key === "2") {
        e.preventDefault();
        handleModeChange("inspect");
        return;
      }
      if (key === "h" && !e.shiftKey) {
        // H -> Hand tool / Browse mode in Figma
        e.preventDefault();
        handleModeChange("browse");
        return;
      }

      // Panel toggles
      if (key === "f" && !e.shiftKey) {
        e.preventDefault();
        setActivePanel((p) => (p === "feedback" ? null : "feedback"));
        setRailCollapsed(false);
        return;
      }
      if (e.shiftKey && key === "v") {
        e.preventDefault();
        setActivePanel((p) => (p === "versions" ? null : "versions"));
        setRailCollapsed(false);
        return;
      }
      if (e.shiftKey && key === "p") {
        e.preventDefault();
        setActivePanel((p) => (p === "pages" ? null : "pages"));
        setRailCollapsed(false);
        return;
      }

      if (isHistory) return;

      // Tools (Figma style)
      if (key === "v" && !e.shiftKey) {
        e.preventDefault();
        handleSelectTool("select");
        return;
      }
      if ((key === "c" && !e.shiftKey) || key === "3") {
        e.preventDefault();
        handleSelectTool("comment");
        return;
      }
      if (key === "e" && !e.shiftKey) {
        e.preventDefault();
        handleSelectTool("select-element");
        return;
      }
      if (key === "t" && !e.shiftKey) {
        e.preventDefault();
        handleSelectTool("edit-text");
        return;
      }
      if (key === "m" && !e.shiftKey) {
        e.preventDefault();
        handleSelectTool("markup");
        return;
      }

      // Markup shapes
      if (!e.shiftKey) {
        if (key === "a" || key === "l") {
          // A or L -> Arrow (Figma style)
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup((prev) => {
            if (prev === "highlight") setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
            return "arrow";
          });
        } else if (key === "r") {
          // R -> Rectangle
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup((prev) => {
            if (prev === "highlight") setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
            return "rectangle";
          });
        } else if (key === "o") {
          // O -> Circle / Oval
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup((prev) => {
            if (prev === "highlight") setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
            return "circle";
          });
        } else if (key === "p") {
          // P -> Pen
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup((prev) => {
            if (prev === "highlight") setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
            return "pen";
          });
        } else if (key === "u") {
          // U -> Highlighter
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup("highlight");
          setActiveColor("#eab308");
        }
      } else {
        if (key === "l") {
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup((prev) => {
            if (prev === "highlight") setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
            return "arrow";
          });
        } else if (key === "h") {
          e.preventDefault();
          handleSelectTool("markup");
          setActiveMarkup("highlight");
          setActiveColor("#eab308");
        }
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space" && isSpaceDown.current) {
        isSpaceDown.current = false;
        if (modeBeforeSpace.current && modeBeforeSpace.current !== "browse") {
          setMode(modeBeforeSpace.current);
          setActiveTool(toolBeforeSpace.current ?? "select");
        }
        modeBeforeSpace.current = null;
        toolBeforeSpace.current = null;
      }
    }

    function onBlur() {
      if (isSpaceDown.current) {
        isSpaceDown.current = false;
        if (modeBeforeSpace.current && modeBeforeSpace.current !== "browse") {
          setMode(modeBeforeSpace.current);
          setActiveTool(toolBeforeSpace.current ?? "select");
        }
        modeBeforeSpace.current = null;
        toolBeforeSpace.current = null;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    isNewProjectModalOpen,
    isHistory,
    mode,
    activeTool,
    handleModeChange,
    handleSelectTool,
    canvasSelection,
    canvasIssueId,
    handleUndo,
    handleRedo,
  ]);

  const canvasRatio = fitViewport(canvasTargetWidth, canvasWidth).scale;
  const customCanvasWidth = Math.max(1, canvasWidth - 24);
  const customCanvasRatio = fitViewport(canvasTargetWidth, customCanvasWidth).scale;
  const headlineKey = `${project.id}:${selectedVersionId}`;

  const handleResolveIssue = useCallback((id: string, done: boolean) => {
    void handleUpdateIssues([id], { status: done ? "done" : "reopened" });
  }, [handleUpdateIssues]);

  const handlePlaceOnCanvas = useCallback(({ area, ...point }: DocumentPoint & { area?: IssueArea }) => {
    if (!relocatingIssueId) return placeComment(point, area);
    if (!canComment) return false;
    const targetId = relocatingIssueId;
    setRelocatingIssueId(null);
    setActiveTool("select");
    void commitIssues("Placed carried feedback pin", previous => previous.map(issue => issue.id === targetId
      ? { ...issue, anchor: { ...point, viewportWidth: canvasTargetWidth }, area } : issue))
      .catch(error => notify(error.message, true));
    return true;
  }, [relocatingIssueId, placeComment, canComment, commitIssues, canvasTargetWidth, notify]);

  const handlePreviewNavigate = useCallback((rawPath: string) => {
    const path = normalizeReviewPath(rawPath);
    setRoute(path as DemoRoute);
    const cleanPathname = path.split(/[?#]/)[0] || "/";
    if (user?.id && project.id !== DEMO_PROJECT_ID && versionStore.canManage && !cleanPathname.startsWith("/__proofly__/") && !versionStore.pages.includes(cleanPathname)) {
      void supabase.rpc("register_review_page", { target_project: project.id, path: cleanPathname }).then(({ error }) => { if (!error) void versionStore.refresh(); });
    }
  }, [user?.id, versionStore.canManage, versionStore.pages, versionStore.refresh, project.id]);

  const handleReplyToIssue = useCallback(async (issueId: string, comment: { id: string; author: string; authorRole?: any; body: string; createdAt: string; attachments?: CommentAttachment[] }) => {
    if (isHistory) return false;
    const finalComment = {
      ...comment,
      id: /^[0-9a-f-]{36}$/i.test(comment.id) ? comment.id : crypto.randomUUID(),
      author: authorName,
      authorRole: userRole,
    };
    void commitIssues("Posted reply", (previous) =>
      previous.map((issue) =>
        issue.versionId === selectedVersionId && issue.id === issueId
          ? { ...issue, comments: [...issue.comments, finalComment] }
          : issue
      )
    ).catch((err: any) => {
      notify(err?.message || "Could not save reply to server", true);
    });
    return true;
  }, [isHistory, authorName, userRole, commitIssues, selectedVersionId, notify]);

  const reviewLayers = <>
    <AnnotationLayer tool={mode === "browse" ? null : activeTool} markup={activeMarkup} color={activeColor} onColorChange={setActiveColor} scope={`${headlineKey}:${route}`} readOnly={!canComment}
      selectedIssueId={canvasSelection === "issue" ? canvasIssueId : null} onSelectionChange={handleAnnotationSelection}
      value={annotations} onChange={commitAnnotations} draftAnnotationId={visibleCommentDraft?.annotationId}
      onComment={placeComment} />
    {mode !== "browse" && <CommentLayer
      drawing={mode === "inspect" && activeTool === "markup"}
      passthrough={mode === "inspect" && (activeTool === "select-element" || activeTool === "edit-text")}
      placing={canComment && activeTool === "comment"}
      draft={relocatingIssueId ? undefined : visibleCommentDraft} issues={issuesForPage}
      selectedId={canvasSelection === "issue" ? canvasIssueId : null}
      hoveredId={hoveredIssueId} onHover={setHoveredIssueId}
      onMoveIssue={!canComment || activeTool !== "select" ? undefined : handleMoveIssue}
      onDeleteIssue={handleDeleteIssue} onEditIssue={requestEditIssue}
      onResolveIssue={handleResolveIssue}
      onPlace={handlePlaceOnCanvas}
      onDraftMove={moveCommentDraft}
      onSelect={selectCanvasIssue} onOpenIssue={openIssue} pagePath={route}
      onDraftChange={updateCommentDraft} onDraftCancel={discardComment}
      onDraftDismiss={dismissComment} onDraftSubmit={submitComment}
      participants={participants}
      authorName={authorName}
      authorAvatar={profile?.avatar_url || undefined}
    />}
  </>;

  if (accessStatus === "loading") {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-zinc-50 text-slate-600 gap-3">
        <Loader2 className="animate-spin text-[#087BFF]" size={36} />
        <p className="text-sm font-medium text-slate-500">Checking project access...</p>
      </div>
    );
  }

  if (accessStatus === "forbidden") {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-zinc-50 p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mb-4 shadow-sm">
          <Lock size={30} />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Access Denied</h2>
        <p className="text-sm text-slate-600 max-w-md mb-6">
          This project is private and you do not have permission to view it. Please contact the project owner to request access.
        </p>
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#087BFF] hover:bg-[#0052CC] rounded-xl shadow-md transition"
        >
          Back to Projects
        </button>
      </div>
    );
  }

  if (accessStatus === "not_found") {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-zinc-50 p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-500 mb-4 shadow-sm">
          <AlertTriangle size={30} />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Project Not Found</h2>
        <p className="text-sm text-slate-600 max-w-md mb-6">
          The requested project does not exist or may have been deleted.
        </p>
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#087BFF] hover:bg-[#0052CC] rounded-xl shadow-md transition"
        >
          Back to Projects
        </button>
      </div>
    );
  }

  if (accessStatus === "empty") {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-zinc-50 p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#087BFF] mb-4 shadow-sm">
          <Globe size={30} />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">No Projects Available</h2>
        <p className="text-sm text-slate-600 max-w-md mb-6">
          You haven't created or joined any projects yet. Create a project to start reviewing websites.
        </p>
        <button
          type="button"
          onClick={openNewProject}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#087BFF] hover:bg-[#0052CC] rounded-xl shadow-md transition"
        >
          Create Project
        </button>
        {!clientReview && (
          <NewProjectModal
            isOpen={isNewProjectModalOpen}
            onClose={closeNewProject}
            onCreateProject={handleCreateProject}
          />
        )}
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="proofly-review fixed inset-0 flex h-full w-full flex-col bg-zinc-50 overflow-hidden">
        <ReviewHeader
          clientReview={clientReview}
          isDemo={isDemoProject}
          projectName={project.name}
          websiteUrl={project.websiteUrl}
          onOpenNewProject={openNewProject}
          onUrlChange={handleUrlChange}
          onResetToDemo={handleResetToDemo}
          isCustomProject={project.isCustom}
          route={route}
          mode={mode}
          onModeChange={handleModeChange}
          viewportPreset={viewportPreset}
          customWidth={customWidth}
          desktopWidth={desktopWidth}
          previewScale={canvasRatio}
          onViewportChange={handleViewportChange}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          participants={participants}
          collaborationStatus={collaboration.status}
          isSaving={savingCount > 0}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
        />

        {/* Content area */}
        <div className={cn("relative flex-1 overflow-hidden", activePanel && "feedback-workspace")} id="canvas-area">
          <div className="absolute inset-0 overflow-y-auto overflow-x-hidden bg-white" data-demo-scroll style={{ scrollbarGutter: "stable" }}>
            {compare && (
              <CompareSplitView
                selection={compare}
                versions={versions}
                currentVersionId={selectedVersionId}
                issues={issuesForProject}
                annotations={annotations}
                textEdits={textEdits}
                projectId={project.id}
                websiteUrl={project.websiteUrl}
                projectName={project.name}
                route={route}
                onNavigate={(path) => setRoute(path as DemoRoute)}
                onClose={() => setCompare(null)}
                onOpenIssue={(issue) => {
                  handleSelectVersion(issue.versionId);
                  openIssue(issue.id);
                  setCompare(null);
                }}
              />
            )}
            <div hidden={Boolean(compare)} className="h-full w-full">
              {versionStore.invalidLink ? (
                <VersionHistoryView version={selectedVersion} captures={versionStore.captures} loading={versionStore.loading}
                  error={versionStore.error || "You do not have access to this version."} onVersions={() => setActivePanel("versions")} />
              ) : project.websiteUrl ? (
                <ProxyPreview key={`${project.id}:${project.websiteUrl}`} mode={mode} activeTool={mode === "browse" || !canComment ? null : activeTool} focusRequest={issueFocusRequest} pagePath={route} onNavigate={handlePreviewNavigate} selectedIssueId={selectedIssueId} projectId={project.id} websiteUrl={project.websiteUrl} name={project.name}
                  textEdits={pageTextEdits} onTextEdit={saveTextEdit}
                  onElementSelect={handleElementSelect} focusedElementContext={focusedElementContext}
                  width={canvasTargetWidth} availableWidth={customCanvasWidth} height={Math.max(320, (canvasHeight - 24) / customCanvasRatio)}>
                  {reviewLayers}
                </ProxyPreview>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-4 p-8 text-center bg-slate-50">
                  <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#087BFF] shadow-sm">
                    <Globe size={32} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">No Website to Review</h3>
                    <p className="text-sm text-slate-500 mt-1 max-w-md">
                      Please select or create a project with a valid website URL to begin live interactive review and markup.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewProject}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#087BFF] hover:bg-[#0052CC] rounded-xl shadow-md shadow-[#087BFF]/20 transition-all hover:shadow-lg active:scale-95"
                  >
                    Create Project
                  </button>
                </div>
              )}
            </div>
          </div>



          {/* Vertical Tabs Dock & Sliding Panel */}
          <div hidden={Boolean(compare)} className="review-dock pointer-events-none absolute inset-y-0 right-3 flex items-center gap-2 py-3 z-30">
            {/* Keep Feedback mounted so hiding the dock preserves reply drafts and filters. */}
              <div hidden={!activePanel} className="review-panel-slot pointer-events-auto" role="region" aria-labelledby={activePanel ? `review-tab-${activePanel}` : undefined} id={activePanel ? `review-panel-${activePanel}` : undefined}>
                <div className="feedback-panel-host" hidden={activePanel !== "feedback"}>
                  <FeedbackPanel
                    key={`${project.id}:${selectedVersionId}`}
                    draftScope={`${user?.id || "guest"}:${project.id}:${selectedVersionId}`}
                    currentUserName={authorName}
                    currentUserId={reactionIdentity}
                    userRole={userRole}
                    readOnly={isHistory}
                    onRelocate={(id) => { selectIssue(id); setRelocatingIssueId(id); setActiveTool("comment"); setMode("inspect"); notify("Click the page to place this feedback’s new pin."); }}
                    onOpenSource={(id) => { const source = issuesForProject.find(issue => issue.id === id); if (source) { handleSelectVersion(source.versionId); openIssue(id); } else notify("The original thread is not included in your access grant.", true); }}
                    visible={activePanel === "feedback"}
                    completionRevision={completionRevision}
                    editRequest={editIssueRequest}
                    onUpdateIssues={handleUpdateIssues}
                    onDeleteIssues={handleDeleteIssues}
                    onChangeReply={handleChangeReply}
                    onToggleReaction={handleToggleReaction}
                    onNotify={notify}
                    onCreate={() => handleSelectTool("comment")}
                    onSelectElementTool={() => handleSelectTool("select-element")}
                    projectName={project.name}
                    websiteUrl={project.websiteUrl}
                    textEdits={pageTextEdits}
                    onStatusChange={(issueId, status) => {
                      void handleUpdateIssues([issueId], { status });
                    }}
                    onDeleteIssue={handleDeleteIssue}
                    issues={issuesForVersion}
                    participants={participants}
                    selectedIssueId={selectedIssueId}
                    hoveredIssueId={hoveredIssueId}
                    onHoverIssue={setHoveredIssueId}
                    onSelectIssue={selectIssue}
                    onReply={handleReplyToIssue}
                    onClose={closePanel}
                  />
                </div>
                {activePanel === "changes" && (
                  <ChangesPanel
                    changes={changesForVersion}
                    onClose={closePanel}
                  />
                )}
                {activePanel === "versions" && (
                  <VersionsPanel key={project.id} store={versionStore} issues={issuesForProject}
                    onSelect={handleSelectVersion} onClose={closePanel} />
                )}
                {activePanel === "pages" && (
                  <PagesPanel
                    pages={reviewedPages}
                    currentRoute={route}
                    onNavigate={(path) => setRoute(path as DemoRoute)}
                    onClose={closePanel}
                  />
                )}
                {activePanel === "activity" && (
                  <ActivityPanel
                    events={ACTIVITY}
                    onClose={closePanel}
                  />
                )}
              </div>

            {/* Vertical Tabs Bar */}
            <EdgeTabs active={activePanel} onSelect={handleSelectPanel} counts={panelCounts} collapsed={railCollapsed} onToggle={() => { setRailCollapsed((value) => !value); setActivePanel(null); }} />
          </div>

          {!compare && (
            <ReviewFooter versions={versions} selectedVersionId={selectedVersionId}
              onSelectVersion={handleSelectVersion} onCompareSelect={setCompare} compareSelection={compare}
              activeTool={mode === "browse" ? null : activeTool} activeMarkup={activeMarkup}
              activeColor={activeColor} onSelectColor={setActiveColor}
              onSelectTool={handleSelectTool}
              onSelectMarkup={(tool) => {
                setActiveMarkup((prev) => {
                  if (tool === "highlight") {
                    setActiveColor("#eab308");
                  } else if (prev === "highlight") {
                    setActiveColor((c) => (c === "#eab308" ? "#087BFF" : c));
                  }
                  return tool;
                });
                handleSelectTool("markup");
              }}
              onOpenShortcuts={() => setIsShortcutsOpen(true)}
              disabled={!canComment}
            />
          )}
          <ReviewNotice notices={notices.map((notice) => ({ ...notice, undo: notice.undo && canUndo }))} onUndo={handleUndo} onDismiss={dismissNotice} />
          {relocatingIssueId && <div className="comment-hint" role="status"><span>Click the page to place the new feedback pin.</span><button type="button" onClick={() => handleSelectTool("select-element")}>Select DOM element</button><button type="button" onClick={() => { setRelocatingIssueId(null); setActiveTool("select"); }}>Cancel</button></div>}
          {!relocatingIssueId && canComment && activeTool === "comment" && !commentDraft && <div className="comment-hint" role="status">
            <span>Click to drop a pin or drag to select an area.</span>
            <button type="button" onClick={() => handleSelectTool("select-element")}>Select element (E)</button>
            <button type="button" onClick={() => placeComment({ x: 50, y: 20 })}>Comment on page</button>
            <button type="button" aria-label="Exit comment tool" onClick={() => handleSelectTool("select")}><X size={14} /></button>
          </div>}
          {collaboration.loadError && <div className="feedback-storage-error" role="alert">Could not load shared changes: {collaboration.loadError} <button type="button" onClick={() => void refreshReview()}>Retry</button></div>}

          {!isHistory && selectedVersion?.observation?.status === "DRIFT" && (
            <div className="version-observation has-drift">
              <span>Website changed since V{selectedVersion.ordinal}. Create a new version before approval.</span>
              <button type="button" disabled={versionStore.busy} onClick={() => void versionStore.checkWebsite(selectedVersion).then(() => notify("Website check queued.")).catch(error => notify(error.message, true))}>Check now</button>
            </div>
          )}
          {versionStore.newVersionAvailable && <div className="version-new-banner">A different version is current. Your draft stays with this milestone. <button type="button" onClick={() => void versionStore.openCurrent().then(id => { if (id) handleSelectVersion(id); }).catch(error => notify(error.message, true))}>Open current version</button></div>}
          {searchParams.get("approval") && <ApprovalRequest token={searchParams.get("approval")!} selectedVersionId={selectedVersionId} onClose={() => setSearchParams(previous => { const next = new URLSearchParams(previous); next.delete("approval"); return next; }, { replace: true })} />}
          {/* History read-only banner */}
          {isHistory && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 border-b border-amber-200 bg-amber-50/95 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
              {selectedVersion ? `V${selectedVersion.ordinal} · ${selectedVersion.state} · Read-only` : "Preparing review version"}
            </div>
          )}
        </div>

        {/* Create new project modal (P0 Create Project Flow) */}
        {!clientReview && <NewProjectModal
          isOpen={isNewProjectModalOpen}
          onClose={closeNewProject}
          onCreateProject={handleCreateProject}
        />}

        {/* Keyboard Shortcuts Cheat Sheet Modal */}
        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
        />
      </div>
    </TooltipProvider>
  );
}
