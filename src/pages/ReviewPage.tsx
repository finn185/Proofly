import type { DocumentPoint } from "@/review/documentCoordinates";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import {
  createProject,
  updateProject,
  projects,
  fetchProjectById,
  fetchIssuesForProject,
  syncIssueToSupabase,
  syncIssueStatusToSupabase,
  deleteIssueFromSupabase,
  syncCommentToSupabase,
} from "@/workspace/store";
import { useAuth } from "@/lib/AuthContext";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { X, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { ESCAPE_PRIORITY, focusAfterDismiss, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { useReviewHistory } from "@/review/useReviewHistory";
import type { ReviewAction } from "@/review/history";
import { canvasFeedback, changeReply, deleteFeedback, isOpenFeedback, updateFeedback, type IssuePatch, type ReplyPatch } from "@/review/feedback";
import ReviewNotice from "@/review/ReviewNotice";
import { useReviewNotices } from "@/review/useReviewNotices";
import { useCanvasDeselect } from "@/review/useCanvasDeselect";
import CompareDialog from "@/review/CompareDialog";
import { TooltipProvider } from "@/components/ui/menu";
import ReviewHeader from "@/review/ReviewHeader";
import ReviewFooter from "@/review/ReviewFooter";
import EdgeTabs from "@/review/EdgeTabs";
import AnnotationLayer from "@/review/AnnotationLayer";
import { CommentLayer, type CommentDraft } from "@/review/CommentLayer";
import ProxyPreview from "@/review/ProxyPreview";
import { fitViewport, viewportWidth } from "@/review/viewport";
import NewProjectModal from "@/components/NewProjectModal";
import {
  ActivityPanel,
  ChangesPanel,
  FeedbackPanel,
  PagesPanel,
  VersionsPanel,
} from "@/review/panels";
import { ACTIVITY, CHANGES, ISSUES, PARTICIPANTS, VERSIONS } from "@/review/mockData";
import type {
  AppMode,
  Annotation,
  CompareSelection,
  DemoRoute,
  PanelTab,
  MarkupToolId,
  ReviewVersion,
  ToolId,
  Issue,
  IssueArea,
  CommentAttachment,
  ViewportPresetId,
} from "@/review/types";

interface ProjectData {
  id: string;
  name: string;
  websiteUrl: string;
  isCustom: boolean;
}

const DEFAULT_PROJECT: ProjectData = {
  id: "",
  name: "My Project",
  websiteUrl: "",
  isCustom: true,
};

export default function ReviewPage({ initialProject, clientReview = false }: { initialProject?: ProjectData; clientReview?: boolean } = {}) {
  const navigate = useNavigate();
  const { projectId: routeProjectId, id: routeId } = useParams();
  const { user, profile } = useAuth();
  const authorName = profile?.name || user?.user_metadata?.name || user?.email?.split("@")[0] || "Reviewer";
  const [project, setProject] = useState<ProjectData>(() => {
    if (initialProject) return initialProject;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const queryId = urlParams.get("project") || urlParams.get("projectId");
      const all = projects();
      if (queryId) {
        const match = all.find((p) => p.id === queryId);
        if (match) return { id: match.id, name: match.name, websiteUrl: match.websiteUrl, isCustom: true };
      }
      if (all.length > 0) {
        return { id: all[0].id, name: all[0].name, websiteUrl: all[0].websiteUrl, isCustom: true };
      }
      const saved = JSON.parse(localStorage.getItem("proofly-current-project-v1") ?? "null");
      if (saved && typeof saved.id === "string" && !saved.id.startsWith("proj_demo") && typeof saved.name === "string" && typeof saved.websiteUrl === "string" && ["http:", "https:"].includes(new URL(saved.websiteUrl).protocol)) {
        return saved;
      }
    } catch {
      // Fallback
    }
    return DEFAULT_PROJECT;
  });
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
  const [activePanel, setActivePanel] = useState<PanelTab | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId | null>("select");
  const [activeMarkup, setActiveMarkup] = useState<MarkupToolId>("rectangle");
  const [activeColor, setActiveColor] = useState<string>("#087BFF");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [route, setRoute] = useState<DemoRoute>("/");
  const [selectedVersionId, setSelectedVersionId] = useState(
    VERSIONS.find((v) => v.isCurrent)?.id ?? VERSIONS[0]?.id ?? "v1",
  );
  const [viewportPreset, setViewportPreset] = useState<ViewportPresetId>("desktop");
  const [customWidth, setCustomWidth] = useState(1024);
  const [canvasWidth, setCanvasWidth] = useState(1440);
  const [canvasHeight, setCanvasHeight] = useState(900);
  const desktopWidth = 1440;
  const [compare, setCompare] = useState<CompareSelection | null>(null);
  const [issues, setIssues] = useState<Issue[]>(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("proofly-feedback-v2") ??
        localStorage.getItem("proofly-demo-feedback-v1") ??
        "null"
      );
      if (Array.isArray(saved) && saved.every((item) => item && typeof item.id === "string" && typeof item.title === "string" && typeof item.code === "string" && typeof item.pagePath === "string" && typeof item.versionId === "string" && typeof item.createdAtTimestamp === "number" && Array.isArray(item.comments))) {
        const mapped = saved.map((item) => {
          const fallback = ISSUES.find((d) => d.id === item.id);
          const base = fallback ? { ...item, anchor: item.anchor ?? fallback.anchor, area: item.area ?? fallback.area } : item;
          if (base.area && (!base.area.color || base.area.color === "#8b5cf6" || base.area.color === "#7c3aed")) {
            base.area = { ...base.area, color: fallback?.area?.color || "#087BFF" };
          }
          return base;
        });

        return mapped;
      }
    } catch { /* Fall back to empty feedback */ }
    return [];
  });
  const [annotations, setAnnotations] = useState<Annotation[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("proofly-annotations-v1") ?? "[]");
      if (Array.isArray(saved)) {
        return saved
          .filter((item) => item && typeof item.id === "string" && typeof item.scope === "string" && ["arrow", "rectangle", "circle", "pen", "highlight"].includes(item.kind) && [item.x, item.y, item.w, item.h].every(Number.isFinite) && Array.isArray(item.points) && item.points.every((point: DocumentPoint) => Number.isFinite(point.x) && Number.isFinite(point.y)))
          .map((item) => (item.color === "#8b5cf6" || item.color === "#7c3aed" ? { ...item, color: "#087BFF" } : item));
      }
    } catch { /* Keep review usable when browser storage is unavailable. */ }
    return [];
  });
  const annotationsRef = useRef(annotations);
  const writeAnnotations = useCallback((next: Annotation[]) => { annotationsRef.current = next; setAnnotations(next); }, []);
  const [storageError, setStorageError] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, CommentDraft>>({});
  const [dismissedDraftScopes, setDismissedDraftScopes] = useState<Record<string, true>>({});
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [canvasIssueId, setCanvasIssueId] = useState<string | null>(null);
  const [hoveredIssueId, setHoveredIssueId] = useState<string | null>(null);
  const [canvasSelection, setCanvasSelection] = useState<"issue" | "annotation" | null>(null);
  const [completionRevision, setCompletionRevision] = useState(0);

  const [searchParams] = useSearchParams();

  // Sync project from route parameter (/project/:projectId or /projects/:id)
  useEffect(() => {
    if (initialProject) return;
    const targetId = routeProjectId || routeId;
    if (targetId && targetId !== project.id) {
      const match = projects().find((p) => p.id === targetId);
      if (match) {
        setProject({ id: match.id, name: match.name, websiteUrl: match.websiteUrl, isCustom: match.isCustom });
      } else {
        fetchProjectById(targetId).then((found) => {
          if (found) {
            setProject({ id: found.id, name: found.name, websiteUrl: found.websiteUrl, isCustom: found.isCustom });
          }
        });
      }
    }
  }, [routeProjectId, routeId, project.id, initialProject]);

  useEffect(() => {
    if (initialProject) setProject(initialProject);
  }, [initialProject]);

  // Load issues from Supabase for this project
  useEffect(() => {
    if (project?.id) {
      fetchIssuesForProject(project.id).then((fetched) => {
        if (fetched && fetched.length > 0) {
          setIssues(fetched);
        }
      });
    }
  }, [project?.id]);

  useEffect(() => {
    const targetIssueId = searchParams.get("issueId") || searchParams.get("issue");
    if (targetIssueId) {
      const found = issues.find(i => i.projectId === project.id && (i.id === targetIssueId || i.code === targetIssueId || i.code === `#${targetIssueId}`));
      if (found) {
        setSelectedIssueId(found.id);
        setCanvasIssueId(found.id);
        setCanvasSelection("issue");
        setActivePanel("feedback");
        if (found.pagePath && (found.pagePath === "/" || found.pagePath.startsWith("/"))) {
          setRoute(found.pagePath as DemoRoute);
        }
      }
    }
  }, [searchParams, issues, project.id]);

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
    pushNotice(action.label, { undo: true });
  }, [record, pushNotice]);
  const handleUndo = useCallback(() => {
    const label = undo();
    invalidateUndo();
    if (label) notify(`Undone: ${label}`);
  }, [undo, notify, invalidateUndo]);
  const handleRedo = useCallback(() => {
    const label = redo();
    invalidateUndo();
    if (label) notify(`Redone: ${label}`);
  }, [redo, notify, invalidateUndo]);
  const issuesRef = useRef(issues);
  const nextIssueNumber = useRef(Math.max(0, ...issues.map((issue) => Number(issue.code.slice(1)) || 0)));
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("proofly-next-feedback-number-v1"));
      if (Number.isSafeInteger(saved) && saved >= 0) nextIssueNumber.current = Math.max(nextIssueNumber.current, saved);
    } catch { /* The issue list still provides a safe starting number. */ }
  }, []);
  const writeIssues = useCallback((next: Issue[]) => { issuesRef.current = next; setIssues(next); }, []);
  const commitIssues = useCallback((label: string, update: (previous: Issue[]) => Issue[], removeAnnotationId?: string) => {
    const before = issuesRef.current;
    const after = update(before);
    if (after === before) return false;
    writeIssues(after);
    const beforeShapes = annotationsRef.current;
    const afterShapes = removeAnnotationId ? beforeShapes.filter((item) => item.id !== removeAnnotationId) : beforeShapes;
    if (afterShapes !== beforeShapes) writeAnnotations(afterShapes);
    recordAction({ label, undo: () => { writeIssues(before); if (afterShapes !== beforeShapes) writeAnnotations(beforeShapes); }, redo: () => { writeIssues(after); if (afterShapes !== beforeShapes) writeAnnotations(afterShapes); } });
    return true;
  }, [writeIssues, writeAnnotations, recordAction]);
  const commitAnnotations = useCallback((next: Annotation[], label: string) => {
    const before = annotationsRef.current;
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    writeAnnotations(next);
    recordAction({ label, undo: () => writeAnnotations(before), redo: () => writeAnnotations(next) });
  }, [writeAnnotations, recordAction]);
  useEffect(() => {
    const timer = window.setTimeout(() => { try { localStorage.setItem("proofly-annotations-v1", JSON.stringify(annotations)); } catch { notify("Could not save markups to browser storage.", true); } }, 450);
    return () => clearTimeout(timer);
  }, [annotations, notify]);

  useEffect(() => {
    if (selectedIssueId && !issues.some((issue) => issue.id === selectedIssueId)) setSelectedIssueId(null);
    if (canvasIssueId && !issues.some((issue) => issue.id === canvasIssueId)) { setCanvasIssueId(null); setCanvasSelection((previous) => previous === "issue" ? null : previous); }
  }, [issues, selectedIssueId, canvasIssueId]);
  useEffect(() => { clearHistory(); clearNotices(); }, [project.id, selectedVersionId, clearHistory, clearNotices]);
  useEffect(() => { try { localStorage.setItem("proofly-current-project-v1", JSON.stringify(project)); } catch { notify("Could not save project information.", true); } }, [project, notify]);

  const selectedVersion: ReviewVersion =
    VERSIONS.find((v) => v.id === selectedVersionId) ??
    VERSIONS[0] ?? {
      id: "v1",
      ordinal: 1,
      title: "Version 1.0",
      notes: "Initial version",
      state: "in-review",
      createdBy: "System",
      createdAt: "Today",
      isCurrent: true,
    };
  const isHistory = Boolean(selectedVersion && !selectedVersion.isCurrent);
  const commentScope = `${project.id}:${selectedVersionId}:${route}`;
  const commentDraft = commentDrafts[commentScope];
  const visibleCommentDraft = dismissedDraftScopes[commentScope] ? undefined : commentDraft;
  const canComment = !isHistory;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem("proofly-feedback-v2", JSON.stringify(issues));
        localStorage.setItem("proofly-demo-feedback-v1", JSON.stringify(issues));
        localStorage.setItem("proofly-next-feedback-number-v1", String(nextIssueNumber.current));
        window.dispatchEvent(new Event("proofly-workspace-change"));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [issues]);

  useEffect(() => {
    const handleWorkspaceChange = () => {
      try {
        const saved = JSON.parse(localStorage.getItem("proofly-feedback-v2") ?? "null");
        if (Array.isArray(saved) && saved.length > 0) {
          setIssues((prev) => {
            const currentStr = JSON.stringify(prev);
            const newStr = JSON.stringify(saved);
            return currentStr === newStr ? prev : saved;
          });
        }
      } catch { /* ignore */ }
    };
    window.addEventListener("proofly-workspace-change", handleWorkspaceChange);
    return () => window.removeEventListener("proofly-workspace-change", handleWorkspaceChange);
  }, []);

  const discardComment = useCallback(() => {
    setCommentDrafts((previous) => { const next = { ...previous }; delete next[commentScope]; return next; });
  }, [commentScope]);

  const submittedDraft = useRef<CommentDraft | null>(null);

  function submitComment() {
    if (!canComment || (!commentDraft?.text.trim() && !commentDraft?.attachments?.length)) return;
    if (submittedDraft.current === commentDraft) return;
    submittedDraft.current = commentDraft;

    const draftText = commentDraft.text.trim();
    const draftAttachments = commentDraft.attachments || [];
    const draftX = commentDraft.x;
    const draftY = commentDraft.y;
    const draftArea = commentDraft.area;
    const draftViewport = commentDraft.viewportWidth;

    const now = Date.now();
    const fallbackTitle = draftAttachments.length > 0 ? "Visual reference attached" : "Comment";
    const existing = issues.find(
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
    if (!existing) {
      const nextNum = ++nextIssueNumber.current;
      const initialComments = draftAttachments.length > 0
        ? [
            {
              id: crypto.randomUUID(),
              author: authorName,
              authorRole: "owner" as const,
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
        anchor: { x: draftX, y: draftY, viewportWidth: draftViewport, documentHeight: commentDraft.documentHeight },
        area: draftArea,
        anchorLabel: draftArea ? "Area" : "Pin",
      };
      commitIssues(`Created feedback #${nextNum}`, (previous) => [
        ...previous,
        newIssue,
      ], commentDraft.annotationId);
      void syncIssueToSupabase(newIssue);
      if (initialComments.length > 0) {
        void syncCommentToSupabase(newIssue.id, initialComments[0]);
      }
    }

    discardComment();
    setSelectedIssueId(targetIssueId);
    setCanvasIssueId(targetIssueId);
    setCanvasSelection("issue");
    setActivePanel("feedback");
    setRailCollapsed(false);
    setMode("inspect");
    setActiveTool("select");
  }

  function handleDeleteIssue(issueId: string) {
    handleDeleteIssues([issueId]);
  }

  function handleDeleteIssues(ids: string[]) {
    if (isHistory) return;
    const targets = issuesRef.current.filter((issue) => ids.includes(issue.id) && issue.versionId === selectedVersionId);
    if (!targets.length) return;
    const label = targets.length === 1 ? `Deleted feedback ${targets[0].code}` : `Deleted ${targets.length} comments`;
    commitIssues(label, (previous) => deleteFeedback(previous, targets.map((issue) => issue.id)));
    targets.forEach((issue) => {
      void deleteIssueFromSupabase(issue.id);
    });
    if (targets.some((issue) => issue.id === selectedIssueId)) setSelectedIssueId(null);
    if (targets.some((issue) => issue.id === canvasIssueId)) { setCanvasIssueId(null); setCanvasSelection(null); }
    setHoveredIssueId(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("#review-panel-feedback .feedback-row-open")?.focus({ preventScroll: true }));
  }

  function handleUpdateIssues(ids: string[], patch: IssuePatch) {
    if (isHistory) return false;
    const targets = issuesRef.current.filter((issue) => ids.includes(issue.id) && issue.versionId === selectedVersionId);
    if (!targets.length || patch.title !== undefined && !patch.title.trim()) return false;
    const change = patch.title !== undefined ? { ...patch, title: patch.title.trim(), editedAt: "Just now" } : patch;
    const action = patch.status === "done" ? "Resolved" : patch.status ? "Updated status for" : "Updated";
    const ok = commitIssues(`${action} ${targets.length === 1 ? `feedback ${targets[0].code}` : `${targets.length} comments`}`, (previous) => updateFeedback(previous, targets.map((issue) => issue.id), change));
    if (ok) {
      targets.forEach((issue) => {
        if (change.status) {
          void syncIssueStatusToSupabase(issue.id, change.status);
        }
      });
    }
    return ok;
  }

  function handleChangeReply(issueId: string, replyId: string, patch: ReplyPatch | null) {
    if (isHistory || !issuesRef.current.some((issue) => issue.id === issueId && issue.versionId === selectedVersionId)) return false;
    if (patch && !patch.body.trim() && !patch.attachments?.length) return false;
    return commitIssues(patch ? "Edited reply" : "Deleted reply", (previous) => changeReply(previous, issueId, replyId, patch));
  }

  const [issueFocusRequest, setIssueFocusRequest] = useState(0);
  const selectIssue = useCallback((id: string | null) => {
    setIssueFocusRequest(value => value + 1);
    setSelectedIssueId(id);
    setCanvasIssueId(id);
    setCanvasSelection(id ? "issue" : null);
    const issue = issues.find((item) => item.id === id);
    if (issue) setRoute(issue.pagePath as DemoRoute);
  }, [issues]);

  const selectCanvasIssue = useCallback((id: string | null) => {
    setCanvasIssueId(id);
    setCanvasSelection(id ? "issue" : null);
  }, []);

  const handleMoveIssue = useCallback((issueId: string, point: DocumentPoint, area?: IssueArea) => {
    const before = issuesRef.current.find((issue) => issue.id === issueId)?.area;
    const resizing = area && before && (area.w !== before.w || area.h !== before.h);
    commitIssues(resizing ? "Resized feedback area" : "Repositioned feedback pin", (previous) =>
      previous.map((issue) =>
        issue.id === issueId
          ? {
              ...issue,
              anchor: issue.anchor ? { ...issue.anchor, ...point } : { ...point, viewportWidth: 1440 },
              area: area ? { ...issue.area, ...area } : issue.area,
            }
          : issue
      )
    );
  }, [commitIssues]);

  const handleAnnotationSelection = useCallback((id: string | null) => {
    setCanvasSelection((previous) => id ? "annotation" : previous === "annotation" ? null : previous);
  }, []);

  function requestEditIssue(id: string) {
    selectIssue(id);
    setActivePanel("feedback");
    setRailCollapsed(false);
    setEditIssueRequest({ id, at: Date.now() });
  }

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
    if (!issue || issue.pagePath !== route) return;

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
    () => CHANGES.filter((c) => c.versionId === selectedVersionId),
    [selectedVersionId],
  );

  const reviewedPages = useMemo(() => {
    const paths = Array.from(
      new Set(
        issuesForProject
          .map((i) => (typeof i.pagePath === "string" ? i.pagePath.trim() : ""))
          .filter((p): p is string => Boolean(p))
      )
    );
    return paths.map((path) => ({
      path,
      title: path === "/" ? "Homepage" : path.replace(/^\//, "").replace(/[-/]/g, " "),
      lastChecked: "Recently",
      feedbackCount: issuesForVersion.filter((issue) => issue.pagePath === path && isOpenFeedback(issue)).length,
    }));
  }, [issuesForProject, issuesForVersion]);

  const panelCounts = {
    feedback: issuesForVersion.filter(isOpenFeedback).length,
    changes: changesForVersion.length,
    versions: 0,
    pages: reviewedPages.length,
    activity: 0,
  };

  function handleSelectVersion(id: string) {
    setSelectedVersionId(id);
    setSelectedIssueId(null);
    setCanvasIssueId(null);
    setCanvasSelection(null);
    setCompare(null);
  }

  function handleSelectPanel(tab: PanelTab) {
    setRailCollapsed(false);
    setActivePanel((prev) => (prev === tab ? null : tab));
  }

  const handleSelectTool = useCallback((tool: ToolId) => {
    setActiveTool(tool);
    setMode(tool === "comment" ? "comment" : "inspect");
    if (tool === "comment") {
      setDismissedDraftScopes((previous) => {
        if (!previous[commentScope]) return previous;
        const next = { ...previous };
        delete next[commentScope];
        return next;
      });
    }
  }, [commentScope]);

  const dismissComment = useCallback(() => {
    setDismissedDraftScopes((previous) => ({ ...previous, [commentScope]: true }));
    handleSelectTool("select");
    requestAnimationFrame(() => focusAfterDismiss(document.querySelector<HTMLButtonElement>('[data-review-tool="comment"]')));
  }, [commentScope, handleSelectTool]);

  const closePanel = useCallback(() => {
    setActivePanel(null);
    setHoveredIssueId(null);
    requestAnimationFrame(() => focusAfterDismiss(document.getElementById(`review-tab-${activePanel}`)));
  }, [activePanel]);

  useEscapeDismiss(activePanel !== null, closePanel, ESCAPE_PRIORITY.panel);
  useEscapeDismiss(compare !== null, () => setCompare(null), ESCAPE_PRIORITY.compare);
  useEscapeDismiss(canvasSelection === "issue" && canvasIssueId !== null && mode !== "browse", () => { setCanvasIssueId(null); setCanvasSelection(null); setHoveredIssueId(null); }, ESCAPE_PRIORITY.selection);
  useEscapeDismiss(mode !== "inspect" || activeTool !== "select", () => handleSelectTool("select"), ESCAPE_PRIORITY.tool);

  const handleModeChange = useCallback((m: AppMode) => {
    if (m === "comment") { handleSelectTool("comment"); return; }
    setMode(m);
    if (m === "browse") setActiveTool(null);
    if (m === "inspect") setActiveTool((t) => !t || t === "comment" ? "select" : t);
  }, [handleSelectTool]);

  const hasCommentDraft = Boolean(commentDraft);
  const placeComment = useCallback((point: DocumentPoint, area?: IssueArea, annotationId?: string) => {
    if (!canComment) return false;
    if (hasCommentDraft) {
      handleSelectTool("comment");
      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Comment content"]')?.focus());
      return false;
    }
    setCommentDrafts((previous) => ({ ...previous, [commentScope]: { ...point, area, annotationId, text: "", viewportWidth: canvasTargetWidth } }));
    handleSelectTool("comment");
    return true;
  }, [canComment, hasCommentDraft, commentScope, canvasTargetWidth, handleSelectTool]);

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

  function handleCreateProject(newProj: { name: string; websiteUrl: string; isCustom: boolean; slug: string }) {
    const created = createProject(newProj);
    navigate(`/projects/${created.id}/created`);
  }

  function handleUrlChange(newUrl: string) {
    if (clientReview) return;
    let normalized = newUrl.trim();
    if (!normalized.startsWith("http://") && !normalized.startsWith("https://")) {
      normalized = `https://${normalized}`;
    }
    let parsedUrl: URL;
    try { parsedUrl = new URL(normalized); if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || parsedUrl.port) throw new Error("protocol"); } catch { notify("Please enter a valid public HTTPS website URL without credentials or custom ports.", true); return; }
    const isCustom = !["studio-shoes.com", "www.studio-shoes.com"].includes(parsedUrl.hostname);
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
      name: isCustom ? derivedName : "Studio Shoes",
      websiteUrl: normalized,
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
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (isNewProjectModalOpen || e.defaultPrevented || e.isComposing || e.repeat || target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="menu"]')) {
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        if (document.querySelector('[data-review-gesturing="true"]')) return;
        if (e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) handleRedo(); else handleUndo(); }
        if (e.key.toLowerCase() === "y" && !e.shiftKey) { e.preventDefault(); handleRedo(); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === "Delete" || e.key === "Backspace") && canvasSelection === "issue" && canvasIssueId && !isHistory) {
        e.preventDefault(); handleDeleteIssue(canvasIssueId); return;
      }
      const key = e.key.toLowerCase();
      if (key === "1") handleModeChange("browse");
      if (key === "2") handleModeChange("inspect");
      if (key === "f" && !e.shiftKey) {
        e.preventDefault();
        setActivePanel((p) => (p === "feedback" ? null : "feedback"));
        setRailCollapsed(false);
        return;
      }
      if (isHistory) return;
      if (key === "v" && !e.shiftKey) handleSelectTool("select");
      if (key === "m") handleSelectTool("markup");
      const shape = ({ a: "arrow", r: "rectangle", o: "circle", p: "pen", h: "highlight" } as const)[key as "a" | "r" | "o" | "p" | "h"];
      if (shape && !e.shiftKey) {
        handleSelectTool("markup");
        setActiveMarkup(shape);
      }
      if (e.shiftKey && key === "l") { handleSelectTool("markup"); setActiveMarkup("arrow"); }
      if ((key === "c" && !e.shiftKey) || key === "3") handleSelectTool("comment");
      if (key === "t" && !e.shiftKey) handleSelectTool("edit-text");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isNewProjectModalOpen, isHistory, handleModeChange, handleSelectTool, canvasSelection, canvasIssueId, handleUndo, handleRedo]);

  const canvasRatio = fitViewport(canvasTargetWidth, canvasWidth).scale;
  const customCanvasWidth = Math.max(1, canvasWidth - 24);
  const customCanvasRatio = fitViewport(canvasTargetWidth, customCanvasWidth).scale;
  const headlineKey = `${project.id}:${selectedVersionId}`;

  const reviewLayers = <>
    <AnnotationLayer tool={mode === "browse" ? null : activeTool} markup={activeMarkup} color={activeColor} onColorChange={setActiveColor} scope={`${headlineKey}:${route}`} readOnly={isHistory}
      selectedIssueId={canvasSelection === "issue" ? canvasIssueId : null} onSelectionChange={handleAnnotationSelection}
      value={annotations} onChange={commitAnnotations} draftAnnotationId={visibleCommentDraft?.annotationId}
      onComment={placeComment} />
    {mode !== "browse" && <CommentLayer
      drawing={mode === "inspect" && activeTool === "markup"}
      placing={canComment && mode === "comment" && !commentDraft}
      draft={visibleCommentDraft} issues={issuesForPage}
      selectedId={canvasSelection === "issue" ? canvasIssueId : null}
      hoveredId={hoveredIssueId} onHover={setHoveredIssueId}
      onMoveIssue={isHistory ? undefined : handleMoveIssue}
      onDeleteIssue={handleDeleteIssue} onEditIssue={requestEditIssue}
      onResolveIssue={(id, done) => handleUpdateIssues([id], { status: done ? "done" : "reopened" })}
      onPlace={({ area, ...point }) => placeComment(point, area)}
      onSelect={selectCanvasIssue} onOpenIssue={openIssue} pagePath={route}
      onDraftChange={updateCommentDraft} onDraftCancel={discardComment}
      onDraftDismiss={dismissComment} onDraftSubmit={submitComment}
    />}
  </>;

  return (
    <TooltipProvider>
      <div className="proofly-review fixed inset-0 flex h-full w-full flex-col bg-zinc-50 overflow-hidden">
        <ReviewHeader
          clientReview={clientReview}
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
          participants={PARTICIPANTS}
        />

        {/* Content area */}
        <div className={cn("relative flex-1 overflow-hidden", activePanel && "feedback-workspace")} id="canvas-area">
          <div className="absolute inset-0 overflow-y-auto overflow-x-hidden bg-white" data-demo-scroll style={{ scrollbarGutter: "stable" }}>
            {project.websiteUrl ? (
              <ProxyPreview mode={mode} focusRequest={issueFocusRequest} pagePath={route} onNavigate={(path) => setRoute(path as DemoRoute)} selectedIssueId={selectedIssueId} projectId={project.id} websiteUrl={project.websiteUrl} name={project.name}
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

          {/* Compare overlay */}
          {compare && (
            <CompareDialog selection={compare} versions={VERSIONS} issues={issuesForProject} changes={changesForVersion} onClose={() => setCompare(null)} onOpenIssue={(issue) => { handleSelectVersion(issue.versionId); openIssue(issue.id); setCompare(null); }} />
          )}

          {/* Vertical Tabs Dock & Sliding Panel */}
          <div className="review-dock pointer-events-none absolute inset-y-0 right-3 flex items-center gap-2 py-3 z-30">
            {/* Keep Feedback mounted so hiding the dock preserves reply drafts and filters. */}
              <div hidden={!activePanel} className="review-panel-slot pointer-events-auto" role="region" aria-labelledby={activePanel ? `review-tab-${activePanel}` : undefined} id={activePanel ? `review-panel-${activePanel}` : undefined}>
                <div className="feedback-panel-host" hidden={activePanel !== "feedback"}>
                  <FeedbackPanel
                    key={`${project.id}:${selectedVersionId}`}
                    currentUserName={authorName}
                    readOnly={isHistory}
                    visible={activePanel === "feedback"}
                    completionRevision={completionRevision}
                    editRequest={editIssueRequest}
                    onUpdateIssues={handleUpdateIssues}
                    onDeleteIssues={handleDeleteIssues}
                    onChangeReply={handleChangeReply}
                    onNotify={notify}
                    onCreate={() => handleModeChange("comment")}
                    onStatusChange={(issueId, status) => {
                      handleUpdateIssues([issueId], { status });
                    }}
                    onDeleteIssue={handleDeleteIssue}
                    issues={issuesForVersion}
                    selectedIssueId={selectedIssueId}
                    hoveredIssueId={hoveredIssueId}
                    onHoverIssue={setHoveredIssueId}
                    onSelectIssue={selectIssue}
                    onReply={(issueId, comment) => {
                      if (isHistory) return false;
                      const c = {
                        ...comment,
                        author: authorName,
                        authorRole: user ? ("owner" as const) : ("guest" as const),
                      };
                      void syncCommentToSupabase(issueId, c);
                      return commitIssues("Posted reply", (previous) => previous.map((issue) => issue.versionId === selectedVersionId && issue.id === issueId ? { ...issue, comments: [...issue.comments, c] } : issue));
                    }}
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
                  <VersionsPanel
                    versions={VERSIONS}
                    selectedVersionId={selectedVersionId}
                    onSelectVersion={handleSelectVersion}
                    onClose={closePanel}
                  />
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

          <ReviewFooter versions={VERSIONS} selectedVersionId={selectedVersionId}
            onSelectVersion={handleSelectVersion} onCompareSelect={setCompare} compareSelection={compare}
            activeTool={mode === "browse" ? null : activeTool} activeMarkup={activeMarkup}
            activeColor={activeColor} onSelectColor={setActiveColor}
            onSelectTool={handleSelectTool}
            onSelectMarkup={(tool) => { setActiveMarkup(tool); handleSelectTool("markup"); }}
            disabled={isHistory}
          />
          <ReviewNotice notices={notices.map((notice) => ({ ...notice, undo: notice.undo && canUndo }))} onUndo={handleUndo} onDismiss={dismissNotice} />
          {canComment && mode === "comment" && !commentDraft && <div className="comment-hint" role="status">
            <span>Click to drop a pin or drag to select an area.</span>
            <button type="button" onClick={() => placeComment({ x: 50, y: 20 })}>Comment on page</button>
            <button type="button" aria-label="Exit comment tool" onClick={() => handleSelectTool("select")}><X size={14} /></button>
          </div>}
          {storageError && <div className="feedback-storage-error" role="alert">Could not save to browser storage. Changes will only persist for this session.</div>}

          {/* History read-only banner */}
          {isHistory && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 border-b border-amber-200 bg-amber-50/95 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
              Read-only version — Live preview reflects current site.
            </div>
          )}
        </div>

        {/* Create new project modal (P0 Create Project Flow) */}
        {!clientReview && <NewProjectModal
          isOpen={isNewProjectModalOpen}
          onClose={closeNewProject}
          onCreateProject={handleCreateProject}
        />}
      </div>
    </TooltipProvider>
  );
}
