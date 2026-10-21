import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LoaderCircle, AlertCircle } from "lucide-react";
import ReviewSurface from "./ReviewSurface";
import { PREVIEW_CANVAS_POINTER_DOWN } from "./useCanvasDeselect";
import { DocumentCoordinates, LegacyDocumentHeight, DOCUMENT_VIEW_CHANGED, type DocumentPoint } from "./documentCoordinates";
import type { AppMode, ElementContext, IssueArea, TextEdit, TextEditDraft, ToolId } from "./types";
import { PREVIEW_API as API, applyResumePath, consumeOrAwaitPrewarmedSession, consumePrewarmedPreviewSession, invalidatePreviewSession, isEquivalentReviewPath, isExpiredSession, normalizeReviewPath, previewAncestors, preparePreviewSession, readPreviewResponse as readResponse, releasePreviewSession, type PreviewSession as Session } from "./previewSession";

interface Props {
  mode?: AppMode;
  activeTool?: ToolId | null;
  projectId: string;
  websiteUrl: string;
  name: string;
  width: number;
  availableWidth: number;
  height: number;
  children?: ReactNode;
  pagePath: string;
  onNavigate: (path: string) => void;
  selectedIssueId: string | null;
  focusRequest: number;
  textEdits?: TextEdit[];
  onTextEdit?: (edit: TextEditDraft) => Promise<void>;
  onElementSelect?: (payload: { elementContext: ElementContext; anchor: DocumentPoint; area: IssueArea }) => void;
  focusedElementContext?: ElementContext | null;
  highlightSelectors?: string[];
  highlightEdits?: TextEdit[];
  activeHighlightSelector?: string | null;
  activeHighlightEditId?: string | null;
  highlightScrollSeq?: number;
  onScrollPositionChange?: (scrollY: number, maxScroll: number) => void;
  syncScrollTarget?: { ratio: number; scrollY?: number; percentY?: number; seq: number } | null;
  compactPadding?: boolean;
}
type Phase = "connecting" | "loading" | "live" | "error";

const ProxyPreview = memo(function ProxyPreview({ mode = "inspect", activeTool = null, projectId, websiteUrl, name, width, availableWidth, height, children, pagePath, onNavigate, selectedIssueId, focusRequest, textEdits = [], onTextEdit, onElementSelect, focusedElementContext = null, highlightSelectors, highlightEdits, activeHighlightSelector = null, activeHighlightEditId = null, highlightScrollSeq = 0, onScrollPositionChange, syncScrollTarget = null, compactPadding = false }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const scrollCallbackRef = useRef(onScrollPositionChange);
  scrollCallbackRef.current = onScrollPositionChange;
  const lastSyncSeqRef = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<Session | null>(() => consumePrewarmedPreviewSession(projectId, websiteUrl, null));
  const [phase, setPhase] = useState<Phase>(() => (session ? "live" : "connecting"));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [failedTextEdit, setFailedTextEdit] = useState<{ text: string; message: string } | null>(null);
  const editCallback = useRef(onTextEdit);
  editCallback.current = onTextEdit;
  const elementSelectCallback = useRef(onElementSelect);
  elementSelectCallback.current = onElementSelect;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const focusedElementRef = useRef(focusedElementContext);
  focusedElementRef.current = focusedElementContext;
  const focusRequestRef = useRef(focusRequest);
  focusRequestRef.current = focusRequest;
  const sharedEdits = useRef(textEdits);
  sharedEdits.current = textEdits;
  const highlightSelectorsRef = useRef(highlightSelectors);
  highlightSelectorsRef.current = highlightSelectors;
  const highlightEditsRef = useRef(highlightEdits);
  highlightEditsRef.current = highlightEdits;
  const activeHighlightRef = useRef(activeHighlightSelector);
  activeHighlightRef.current = activeHighlightSelector;
  const activeHighlightEditIdRef = useRef(activeHighlightEditId);
  activeHighlightEditIdRef.current = activeHighlightEditId;
  const highlightScrollSeqRef = useRef(highlightScrollSeq);
  highlightScrollSeqRef.current = highlightScrollSeq;
  const [geometry, setGeometry] = useState({ x: 0, y: 0, width, height, viewportWidth: width, viewportHeight: height });
  const [isDraggingScrollbar, setIsDraggingScrollbar] = useState(false);
  const scrollbarDragStart = useRef<{ startY: number; startScrollY: number } | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const currentPath = useRef<string | null>(null);
  const pagePathRef = useRef(pagePath);
  pagePathRef.current = pagePath;
  const frameDocument = useRef<string | null>(null);
  const navigationFromDocument = useRef<string | null>(null);
  const resumePath = useRef<string | null>(null);
  const recovery = useRef({ startedAt: 0, attempts: 0 });
  const checkSession = useRef<() => void>(() => {});
  const lastFrameMessageAt = useRef(0);
  const unbridgedReloadTimer = useRef<number | null>(null);
  const restartSession = useCallback(() => {
    resumePath.current = resumePath.current ?? currentPath.current;
    setSession(null);
    setPhase("connecting");
    setAttempt(value => value + 1);
  }, []);
  const recoverSession = useCallback(() => {
    const now = Date.now();
    if (now - recovery.current.startedAt >= 60_000) recovery.current = { startedAt: now, attempts: 0 };
    if (recovery.current.attempts >= 4) {
      setPhase("error");
      setError("The gateway preview session was disconnected. Please ensure the server is running and try again.");
      return;
    }
    recovery.current.attempts++;
    restartSession();
  }, [restartSession]);
  useEffect(() => {
    resumePath.current = null;
    recovery.current = { startedAt: 0, attempts: 0 };
  }, [projectId, websiteUrl]);
  const isBrowsing = mode === "browse";
  const isBrowsingRef = useRef(isBrowsing);
  isBrowsingRef.current = isBrowsing;
  const canBrowseLinks = isBrowsing || activeTool === null || activeTool === "select";
  const canBrowseLinksRef = useRef(canBrowseLinks);
  canBrowseLinksRef.current = canBrowseLinks;
  const interactiveFrame = isBrowsing || activeTool === null || activeTool === "select" || activeTool === "edit-text" || activeTool === "select-element";
  useEffect(() => {
    if (frame.current && document.activeElement === frame.current) {
      frame.current.blur();
    }
  }, [interactiveFrame, activeTool, mode]);
  const navigate = useRef(onNavigate);
  navigate.current = onNavigate;
  const send = (type: string, payload: object) => {
    if (session) frame.current?.contentWindow?.postMessage({ protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type, ...payload }, session.remote ? "*" : new URL(session.previewUrl).origin);
  };
  useEffect(() => {
    const initialUrl = session ? new URL(session.previewUrl) : null;
    const loadedPath = currentPath.current ?? (initialUrl
      ? normalizeReviewPath(initialUrl.pathname + initialUrl.search + initialUrl.hash)
      : "/");
    if (
      session &&
      !(currentPath.current === null && pagePath === "/") &&
      normalizeReviewPath(pagePath) !== loadedPath &&
      !isEquivalentReviewPath(pagePath, loadedPath)
    ) {
      currentPath.current = pagePath;
      resumePath.current = pagePath;
      navigationFromDocument.current = frameDocument.current;
      // The host owns this navigation. Sending NAVIGATE as well races the
      // outgoing document against the iframe's new src.
      if (frame.current) {
        frame.current.src = applyResumePath(session, pagePath).previewUrl;
      }
    }
  }, [pagePath, session]);
  useEffect(() => {
    if (phase !== "loading") return;
    const timer = window.setTimeout(() => {
      setError("The page did not finish loading. Please try again.");
      setPhase("error");
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [phase, pagePath]);
  useEffect(() => {
    if (phase === "live") {
      send("SET_BROWSE_MODE", { enabled: canBrowseLinks });
      send("SET_TEXT_EDIT_MODE", { enabled: activeTool === "edit-text" });
      send("SET_ELEMENT_SELECT_MODE", { enabled: activeTool === "select-element" });
    }
  }, [canBrowseLinks, activeTool, phase]);
  useEffect(() => {
    function onSelectRelative(e: Event) {
      if (phase !== "live") return;
      const direction = (e as CustomEvent<{ direction?: string }>).detail?.direction;
      if (direction === "parent" || direction === "child") {
        send("SELECT_ELEMENT_RELATIVE", { direction });
      }
    }
    window.addEventListener("proofly:select-relative-element", onSelectRelative);
    return () => window.removeEventListener("proofly:select-relative-element", onSelectRelative);
  }, [phase]);
  useEffect(() => {
    if (phase === "live") {
      send("FOCUS_ISSUE_ELEMENT", {
        elementContext: focusedElementContext,
        scrollSeq: focusRequest,
      });
    }
  }, [focusedElementContext, focusRequest, phase, pagePath]);
  useEffect(() => {
    if (phase === "live") {
      send("SYNC_TEXT_EDITS", { edits: textEdits });
      if (highlightSelectors || highlightEdits) {
        const list = highlightEdits ?? [];
        const selectors = highlightSelectors ?? list.map((e) => e.selector);
        send("HIGHLIGHT_TEXT_EDITS", {
          enabled: selectors.length > 0 || list.length > 0,
          selectors,
          edits: list,
          activeSelector: activeHighlightSelector,
          activeEditId: activeHighlightEditId,
          scrollSeq: highlightScrollSeq,
        });
      }
    }
  }, [textEdits, highlightSelectors, highlightEdits, activeHighlightSelector, activeHighlightEditId, highlightScrollSeq, phase, pagePath]);
  const prevDims = useRef({ width: geometry.width, height: geometry.height });
  const scrollEventRaf = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (scrollEventRaf.current === null) {
      scrollEventRaf.current = requestAnimationFrame(() => {
        scrollEventRaf.current = null;
        window.dispatchEvent(new Event("scroll"));
      });
    }
    if (prevDims.current.width !== geometry.width || prevDims.current.height !== geometry.height) {
      prevDims.current = { width: geometry.width, height: geometry.height };
      window.dispatchEvent(new Event(DOCUMENT_VIEW_CHANGED));
    }
  }, [geometry]);
  useEffect(() => () => {
    if (scrollEventRaf.current !== null) cancelAnimationFrame(scrollEventRaf.current);
  }, []);

  // Handle wheel scrolling over the entire preview workspace in inspect and comment modes
  useEffect(() => {
    const element = container.current;
    if (!element || !session || isBrowsing) return;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('.figma-composer-floating, .review-panel, [data-prevent-preview-scroll]')) return;
      if (element.querySelector('.is-dragging, [data-review-gesturing="true"]')) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      // Optimistically update overlay scroll position for 0ms pin/annotation lockstep
      setGeometry((prev) => {
        const maxY = Math.max(0, prev.height - prev.viewportHeight);
        const maxX = Math.max(0, prev.width - prev.viewportWidth);
        const nextY = Math.max(0, Math.min(maxY, prev.y + dy));
        const nextX = Math.max(0, Math.min(maxX, prev.x + dx));
        if (nextY !== prev.y) {
          scrollCallbackRef.current?.(nextY, maxY);
        }
        return nextY === prev.y && nextX === prev.x ? prev : { ...prev, x: nextX, y: nextY };
      });
      send("SCROLL", { x: dx, y: dy });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [session, phase, height, isBrowsing]);

  // Apply external synchronized scroll position from sibling Compare pane or Locate action
  useEffect(() => {
    if (!syncScrollTarget || syncScrollTarget.seq === lastSyncSeqRef.current) return;
    lastSyncSeqRef.current = syncScrollTarget.seq;
    const maxY = Math.max(0, geometry.height - height);
    const targetY =
      typeof syncScrollTarget.percentY === "number"
        ? Math.round(Math.max(0, Math.min(maxY, (syncScrollTarget.percentY / 100) * geometry.height - height / 2)))
        : maxY > 0
          ? Math.round(Math.max(0, Math.min(1, syncScrollTarget.ratio)) * maxY)
          : Math.max(0, syncScrollTarget.scrollY ?? 0);
    setGeometry((prev) => (prev.y === targetY ? prev : { ...prev, y: targetY }));
    if (session && phase === "live") {
      send("SCROLL_TO", { y: targetY });
    }
  }, [syncScrollTarget, geometry.height, height, session, phase]);

  // Support keyboard navigation in inspect/comment modes (Arrow keys, PageUp/Down, Space, Home/End)
  useEffect(() => {
    if (!session || isBrowsing || phase !== "live") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (["ArrowDown", "PageDown", " "].includes(event.key) && !event.shiftKey) {
        event.preventDefault();
        const dy = event.key === "ArrowDown" ? 60 : height * 0.8;
        send("SCROLL", { x: 0, y: dy });
      } else if (["ArrowUp", "PageUp"].includes(event.key) || (event.key === " " && event.shiftKey)) {
        event.preventDefault();
        const dy = event.key === "ArrowUp" ? -60 : -height * 0.8;
        send("SCROLL", { x: 0, y: dy });
      } else if (event.key === "Home") {
        event.preventDefault();
        send("SCROLL_TO", { y: 0 });
      } else if (event.key === "End") {
        event.preventDefault();
        send("SCROLL_TO", { y: geometry.height });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session, isBrowsing, phase, height, geometry.height]);

  useEffect(() => {
    if (!selectedIssueId || phase !== "live") return;
    const timer = setTimeout(() => {
      const pin = document.getElementById(`figma-pin-${selectedIssueId}`) || document.getElementById(`figma-area-${selectedIssueId}`);
      const plane = overlay.current?.firstElementChild;
      if (!pin || !plane) return;
      const bounds = plane.getBoundingClientRect();
      const scale = bounds.height / geometry.height;
      const top = (pin.getBoundingClientRect().top - bounds.top) / scale;
      if (top < geometry.y + 40 || top > geometry.y + geometry.viewportHeight - 80) send("SCROLL_TO", { y: Math.max(0, top - geometry.viewportHeight / 2) });
      pin.classList.remove("figma-pin-flash");
      pin.classList.add("figma-pin-flash");
    }, 150);
    return () => clearTimeout(timer);
  }, [selectedIssueId, phase, pagePath, focusRequest]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(new Error("Website response timed out. Please try reconnecting.")), 35_000);
    let activeSession: Session | null = null;
    let disposed = false;
    setError(""); setNotice("");
    currentPath.current = null;
    frameDocument.current = null;
    navigationFromDocument.current = null;
    const resume = () => attempt > 0 ? resumePath.current : (pagePathRef.current !== "/" ? pagePathRef.current : null);
    async function connect() {
      try {
        if (attempt === 0) {
          const syncCached = consumePrewarmedPreviewSession(projectId, websiteUrl, resume());
          if (syncCached) {
            activeSession = syncCached;
            setSession((prev) => (prev?.id === syncCached.id && prev?.previewUrl === syncCached.previewUrl ? prev : syncCached));
            setPhase("live");
            return;
          }
          // Apply the latest route only after the shared prewarm completes;
          // the user may change pages while the connection is in flight.
          const prewarmed = await consumeOrAwaitPrewarmedSession(projectId, websiteUrl);
          if (disposed) return;
          if (prewarmed) {
            activeSession = applyResumePath(prewarmed, resume());
            setSession(activeSession);
            setPhase("live");
            return;
          }
        }
        if (disposed) return;
        setSession(null);
        setPhase("connecting");
        const ancestorOrigins = previewAncestors();
        const created = await readResponse(await fetch(API, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectId, websiteUrl, appOrigin: window.location.origin, ancestorOrigins }), signal: controller.signal,
        }));
        if (typeof created.id !== "string" || !/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Gateway returned an invalid session ID.");
        if (disposed) return;

        if (created.status === "PREVIEW_AVAILABLE" && created.previewUrl && created.nonce) {
          const next = await preparePreviewSession(created, created.id, ancestorOrigins, controller.signal, resume());
          if (disposed) return;
          activeSession = next;
          releasePreviewSession(projectId, websiteUrl, next);
          setSession(next);
          setPhase("live");
          return;
        }

        while (!controller.signal.aborted) {
          const data = await readResponse(await fetch(`${API}/${created.id}`, { signal: controller.signal, cache: "no-store" }));
          if (disposed) return;
          if (data.status === "PREVIEW_AVAILABLE") {
            const next = await preparePreviewSession(data, created.id, ancestorOrigins, controller.signal, resume());
            if (disposed) return;
            activeSession = next;
            releasePreviewSession(projectId, websiteUrl, next);
            setSession(next);
            setPhase("live");
            return;
          }
          if (data.status !== "PROBING") throw new Error(data.error?.message ?? "This website is not compatible with preview mode.");
          await new Promise<void>((resolve) => {
            const finish = () => { clearTimeout(timer); controller.signal.removeEventListener("abort", finish); resolve(); };
            const timer = window.setTimeout(finish, 80);
            controller.signal.addEventListener("abort", finish, { once: true });
          });
        }
        throw controller.signal.reason;
      } catch (failure) {
        if (!disposed) {
          if (isExpiredSession(failure)) {
            invalidatePreviewSession(projectId, websiteUrl, activeSession?.id);
            activeSession = null;
            recoverSession();
          } else {
            setPhase("error");
            setError(failure instanceof Error ? failure.message : "Unable to load website through gateway.");
          }
        }
      } finally { clearTimeout(timeout); }
    }
    void connect();
    return () => {
      disposed = true; clearTimeout(timeout); controller.abort();
      if (activeSession) releasePreviewSession(projectId, websiteUrl, activeSession);
    };
  }, [projectId, websiteUrl, attempt, recoverSession]);

  useEffect(() => {
    if (!session) return;
    let lastSequence = 0;
    let activeDocument: string | null = null;
    const retiredDocuments = new Set<string>();
    let pending = false;
    let heardFromFrame = false;
    let connected = false;
    let stopped = false;
    let timer: number;
    const diagnostics = new AbortController();
    const fail = (message: string) => { stopped = true; clearTimeout(timer); setPhase("error"); setError(message); };
    const reconnect = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      diagnostics.abort();
      invalidatePreviewSession(projectId, websiteUrl, session.id);
      recoverSession();
    };
    let checking = false;
    let checkedAt = Date.now();
    const verifySession = async () => {
      if (stopped || checking) return;
      checking = true;
      checkedAt = Date.now();
      try {
        await readResponse(await fetch(`${API}/${session.id}`, {
          cache: "no-store", signal: AbortSignal.any([diagnostics.signal, AbortSignal.timeout(5_000)]),
        }));
      } catch (failure) {
        if (!stopped && isExpiredSession(failure)) reconnect();
      } finally { checking = false; }
    };
    const verify = () => { void verifySession(); };
    checkSession.current = verify;
    const diagnose = async () => {
      let message = "Preview took too long to load. Please try again or open in a separate window.";
      try {
        const info = await readResponse(await fetch(`${API}/${session.id}?debug=1`, { cache: "no-store", signal: AbortSignal.any([diagnostics.signal, AbortSignal.timeout(5_000)]) }));
        const hits = Array.isArray(info.diagnostics) ? info.diagnostics as Array<{ status: number }> : [];
        console.warn("[proofly] preview handshake timed out", { sessionId: session.id, connected, diagnostics: hits });
        if (!connected) message = hits.length
          ? "Gateway responded but the browser could not initialize the preview. Please open in a new tab and try again."
          : "Preview iframe failed to connect to the gateway. Please restart the dev server and try again.";
      } catch (failure) {
        if (!stopped && isExpiredSession(failure)) { reconnect(); return; }
      }
      if (!stopped && pending) fail(message);
    };
    const waitForPage = (timeout = 25_000) => {
      pending = true;
      clearTimeout(timer);
      timer = window.setTimeout(() => { void diagnose(); }, timeout);
    };
    waitForPage();
    const previewOrigin = new URL(session.previewUrl).origin;
    const origin = session.remote ? "null" : previewOrigin;
    const target = session.remote ? "*" : previewOrigin;
    const pingFrame = () => {
      frame.current?.contentWindow?.postMessage({ protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type: "PING" }, target);
    };
    function receive(event: MessageEvent) {
      const message = event.data;
      if (stopped || event.source !== frame.current?.contentWindow || (event.origin !== origin && event.origin !== previewOrigin && event.origin !== "null") || !message || typeof message !== "object"
          || message.protocol !== "proofly-preview-v1" || message.sessionId !== session!.id || message.nonce !== session!.nonce
          || !Number.isSafeInteger(message.seq) || message.seq < 1 || typeof message.detail !== "string" || message.detail.length > 300) return;
      // HELLO can arrive before React installs this listener. Every message
      // identifies its document so a missed HELLO cannot strand the new page
      // behind the previous document's sequence counter.
      const documentId = typeof message.documentId === "string" ? message.documentId : null;
      if (documentId && retiredDocuments.has(documentId)) return;
      const newDocument = documentId !== null && documentId !== activeDocument;
      if (newDocument) {
        if (activeDocument) retiredDocuments.add(activeDocument);
        activeDocument = documentId;
        frameDocument.current = documentId;
        navigationFromDocument.current = null;
      }
      if (newDocument || (!documentId && message.type === "HELLO")) {
        lastSequence = 0;
      }
      if (message.seq <= lastSequence) return;
      lastSequence = message.seq;
      if (newDocument || message.type === "HELLO") {
        pending = false;
        clearTimeout(timer);
        setPhase("live");
        pingFrame();
        send("SYNC_TEXT_EDITS", { edits: sharedEdits.current });
        send("SET_BROWSE_MODE", { enabled: canBrowseLinksRef.current });
        send("SET_TEXT_EDIT_MODE", { enabled: activeToolRef.current === "edit-text" });
        send("SET_ELEMENT_SELECT_MODE", { enabled: activeToolRef.current === "select-element" });
        if (focusedElementRef.current) {
          send("FOCUS_ISSUE_ELEMENT", {
            elementContext: focusedElementRef.current,
            scrollSeq: focusRequestRef.current,
          });
        }
        if (highlightSelectorsRef.current || highlightEditsRef.current) {
          const list = highlightEditsRef.current ?? [];
          const selectors = highlightSelectorsRef.current ?? list.map((e) => e.selector);
          send("HIGHLIGHT_TEXT_EDITS", {
            enabled: selectors.length > 0 || list.length > 0,
            selectors,
            edits: list,
            activeSelector: activeHighlightRef.current,
            activeEditId: activeHighlightEditIdRef.current,
            scrollSeq: highlightScrollSeqRef.current,
          });
        }
      }
      heardFromFrame = true;
      connected = true;
      lastFrameMessageAt.current = Date.now();
      if (unbridgedReloadTimer.current !== null) {
        window.clearTimeout(unbridgedReloadTimer.current);
        unbridgedReloadTimer.current = null;
      }
      // Outgoing pages can still emit late LOADED events while the new page is opening.
      // They must not restore the outgoing document's old URL.
      if (activeDocument && navigationFromDocument.current === activeDocument && message.type === "LOADED") return;
      if (message.type === "NAVIGATING") {
        navigationFromDocument.current = activeDocument;
        if (typeof message.pagePath === "string" && message.pagePath.startsWith("/")) {
          resumePath.current = normalizeReviewPath(message.pagePath);
        }
        waitForPage();
      }
      if (message.type === "NAVIGATED") {
        navigationFromDocument.current = null;
      }
      if (message.type === "ALIVE" || message.type === "NAVIGATED") {
        pending = false;
        clearTimeout(timer);
        setPhase("live");
      }
      if (message.type === "GEOMETRY") {
        pending = false;
        clearTimeout(timer);
        setPhase("live");
        const g = message.geometry;
        if (g && [g.x, g.y, g.width, g.height, g.viewportWidth, g.viewportHeight].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 10_000_000)
          && g.width > 0 && g.height > 0 && g.viewportWidth > 0 && g.viewportHeight > 0) {
          setGeometry(previous => Object.keys(previous).every(key => previous[key as keyof typeof previous] === g[key]) ? previous : g);
        }
      }
      if (["NAVIGATING", "LOADED", "NAVIGATED"].includes(message.type)) {
        try {
          const rawPath = message.pagePath;
          if (typeof rawPath === "string" && rawPath.startsWith("/") && rawPath.length <= 8192) {
            const path = normalizeReviewPath(rawPath);
            resumePath.current = path;
            if (currentPath.current !== path) { currentPath.current = path; navigate.current(path); }
          }
        } catch { /* Ignore malformed navigation metadata. */ }
      }
      if (message.type === "CANVAS_POINTER_DOWN") {
        frame.current?.dispatchEvent(new Event(PREVIEW_CANVAS_POINTER_DOWN, { bubbles: true }));
        if (!isBrowsingRef.current && activeToolRef.current !== "edit-text") {
          requestAnimationFrame(() => {
            if (frame.current && document.activeElement === frame.current) {
              frame.current.blur();
            }
          });
        }
      }
      if (message.type === "TEXT_EDIT_BLURRED") {
        if (frame.current && document.activeElement === frame.current) {
          frame.current.blur();
        }
      }
      if (message.type === "KEY_EVENT" && typeof message.key === "string" && typeof message.code === "string") {
        window.dispatchEvent(
          new KeyboardEvent(message.eventType === "keyup" ? "keyup" : "keydown", {
            key: message.key,
            code: message.code,
            shiftKey: Boolean(message.shiftKey),
            ctrlKey: Boolean(message.ctrlKey),
            metaKey: Boolean(message.metaKey),
            altKey: Boolean(message.altKey),
            repeat: Boolean(message.repeat),
            bubbles: true,
            cancelable: true,
          })
        );
      }
      if (message.type === "ELEMENT_SELECTED") {
        const ctx = message.elementContext;
        const anc = message.anchor;
        const ar = message.area;
        if (
          ctx &&
          typeof ctx.selector === "string" &&
          typeof ctx.tagName === "string" &&
          typeof ctx.label === "string" &&
          anc &&
          typeof anc.x === "number" &&
          typeof anc.y === "number" &&
          ar &&
          typeof ar.x === "number" &&
          typeof ar.y === "number" &&
          typeof ar.w === "number" &&
          typeof ar.h === "number" &&
          elementSelectCallback.current
        ) {
          elementSelectCallback.current({
            elementContext: ctx as ElementContext,
            anchor: {
              x: anc.x,
              y: anc.y,
              documentHeight: typeof anc.documentHeight === "number" ? anc.documentHeight : geometry.height,
            },
            area: {
              x: ar.x,
              y: ar.y,
              w: ar.w,
              h: ar.h,
              kind: "rectangle",
              color: "#087BFF",
            },
          });
        }
      }
      if (message.type === "TEXT_EDIT_COMMITTED") {
        const edit = message.edit;
        if (edit && typeof edit.selector === "string" && edit.selector.length <= 2000
          && typeof edit.before === "string" && edit.before.length <= 10000
          && typeof edit.after === "string" && edit.after.length <= 10000
          && (edit.editId === undefined || typeof edit.editId === "string") && editCallback.current) {
          void editCallback.current(edit).then(() => {
            if (!stopped) {
              setFailedTextEdit(null);
              send("SYNC_TEXT_EDITS", { edits: sharedEdits.current });
            }
          }).catch(error => {
            if (!stopped) {
              send("REVERT_TEXT_EDIT", { selector: edit.selector });
              setFailedTextEdit({ text: edit.after, message: error instanceof Error ? error.message : "Could not save text edit." });
            }
          });
        }
      }
      if (message.type === "LOADED") {
        clearTimeout(timer);
        pending = false;
        setPhase("live");
        send("SYNC_TEXT_EDITS", { edits: sharedEdits.current });
        send("SET_BROWSE_MODE", { enabled: canBrowseLinksRef.current });
        send("SET_TEXT_EDIT_MODE", { enabled: activeToolRef.current === "edit-text" });
        send("SET_ELEMENT_SELECT_MODE", { enabled: activeToolRef.current === "select-element" });
        if (focusedElementRef.current) {
          send("FOCUS_ISSUE_ELEMENT", {
            elementContext: focusedElementRef.current,
            scrollSeq: focusRequestRef.current,
          });
        }
        if (highlightSelectorsRef.current || highlightEditsRef.current) {
          const list = highlightEditsRef.current ?? [];
          const selectors = highlightSelectorsRef.current ?? list.map((e) => e.selector);
          send("HIGHLIGHT_TEXT_EDITS", {
            enabled: selectors.length > 0 || list.length > 0,
            selectors,
            edits: list,
            activeSelector: activeHighlightRef.current,
            activeEditId: activeHighlightEditIdRef.current,
            scrollSeq: highlightScrollSeqRef.current,
          });
        }
      }
      if (message.type === "BLOCKED") setNotice(message.detail);
    }
    window.addEventListener("message", receive);
    window.addEventListener("focus", verify);

    verify();
    pingFrame();
    const heartbeat = window.setInterval(() => {
      if (stopped) return;
      if (Date.now() >= session.expiresAt) { reconnect(); return; }
      if (Date.now() - checkedAt >= 30_000) verify();
      if (!pending && !heardFromFrame) waitForPage();
      heardFromFrame = false;
      pingFrame();
    }, 4_000);
    return () => {
      stopped = true;
      diagnostics.abort();
      clearTimeout(timer);
      if (unbridgedReloadTimer.current !== null) {
        window.clearTimeout(unbridgedReloadTimer.current);
        unbridgedReloadTimer.current = null;
      }
      clearInterval(heartbeat);
      window.removeEventListener("message", receive);
      window.removeEventListener("focus", verify);
      if (checkSession.current === verify) checkSession.current = () => {};
    };
  }, [session, recoverSession]);

  const maxScroll = Math.max(0, geometry.height - height);
  const showScrollbar = !isBrowsing && phase === "live" && maxScroll > 10;
  const thumbRatio = Math.min(1, Math.max(0.08, height / Math.max(1, geometry.height)));
  const thumbHeight = Math.max(32, Math.round(height * thumbRatio));
  const availableTrack = Math.max(1, height - thumbHeight);
  const thumbTop = maxScroll > 0 ? Math.round((Math.max(0, Math.min(maxScroll, geometry.y)) / maxScroll) * availableTrack) : 0;

  const handleScrollbarPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture?.(e.pointerId);
    setIsDraggingScrollbar(true);
    scrollbarDragStart.current = { startY: e.clientY, startScrollY: geometry.y };

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!scrollbarDragStart.current) return;
      const dy = moveEvent.clientY - scrollbarDragStart.current.startY;
      const scrollDelta = (dy / availableTrack) * maxScroll;
      const targetY = Math.max(0, Math.min(maxScroll, scrollbarDragStart.current.startScrollY + scrollDelta));
      setGeometry((prev) => (prev.y === targetY ? prev : { ...prev, y: targetY }));
      scrollCallbackRef.current?.(targetY, maxScroll);
      send("SCROLL_TO", { y: targetY });
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      try { target.releasePointerCapture?.(upEvent.pointerId); } catch {}
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setIsDraggingScrollbar(false);
      scrollbarDragStart.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleTrackClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trackRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const clickY = e.clientY - trackRect.top;
    const targetY = Math.max(0, Math.min(maxScroll, (clickY / trackRect.height) * maxScroll));
    setGeometry((prev) => (prev.y === targetY ? prev : { ...prev, y: targetY }));
    scrollCallbackRef.current?.(targetY, maxScroll);
    send("SCROLL_TO", { y: targetY });
  };

  return <div className="flex h-full flex-col bg-zinc-100">
    {notice && <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss preview notice" className="ml-3 underline">Dismiss</button></div>}
    {failedTextEdit && <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900" role="alert">
      <p>{failedTextEdit.message} Your draft is preserved below. Copy it before reopening the latest text.</p>
      <textarea aria-label="Unsaved text edit" readOnly value={failedTextEdit.text} className="mt-2 w-full rounded border border-red-200 bg-white p-2" />
      <button type="button" className="underline" onClick={() => setFailedTextEdit(null)}>Dismiss draft</button>
    </div>}
    <div ref={container} className={`relative flex flex-1 items-center justify-center overflow-hidden ${compactPadding ? "p-1.5" : "p-3"}`}>
      {phase === "error" ? <div className="max-w-lg rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-sm" role="alert">
        <AlertCircle className="mx-auto mb-3 size-7 text-amber-600" /><h2 className="font-semibold text-zinc-900">Unable to load preview</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">{error}</p>
        <button type="button" onClick={() => { recovery.current = { startedAt: 0, attempts: 0 }; restartSession(); }} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Try Again</button>
      </div> : <>
        {session && <ReviewSurface width={width} availableWidth={availableWidth}>
          <iframe ref={frame} src={session.previewUrl} title={name} className="block w-full border-0 bg-white"
            style={{ height, pointerEvents: interactiveFrame && phase !== "loading" ? "auto" : "none" }}
            sandbox={session.remote ? "allow-scripts" : "allow-scripts allow-same-origin"} referrerPolicy="no-referrer"
            onLoad={() => {
              checkSession.current();
              frame.current?.contentWindow?.postMessage(
                { protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type: "PING" },
                session.remote ? "*" : new URL(session.previewUrl).origin
              );
            }}
            onError={() => { setPhase("error"); setError("Could not connect to preview page."); }} />
          {phase === "live" && <div ref={overlay} style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: interactiveFrame ? "none" : "auto" }}>
            <div style={{ position: "absolute", width: geometry.width, height: geometry.height, transform: `translate3d(${-geometry.x}px, ${-geometry.y}px, 0)`, willChange: "transform" }}>
              <DocumentCoordinates.Provider value={geometry.height}><LegacyDocumentHeight.Provider value={height}>{children}</LegacyDocumentHeight.Provider></DocumentCoordinates.Provider>
            </div>
          </div>}
          {showScrollbar && (
            <div
              className="proxy-preview-scrollbar-track"
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                width: 12,
                height,
                zIndex: 40,
                cursor: "pointer",
                pointerEvents: "auto",
              }}
              onClick={handleTrackClick}
            >
              <div
                className="proxy-preview-scrollbar-thumb"
                style={{
                  position: "absolute",
                  right: 2,
                  top: thumbTop,
                  width: 8,
                  height: thumbHeight,
                  borderRadius: 4,
                  backgroundColor: isDraggingScrollbar ? "rgba(79, 70, 229, 0.85)" : "rgba(100, 116, 139, 0.5)",
                  cursor: "grab",
                  transition: isDraggingScrollbar ? "none" : "background-color 150ms",
                }}
                onPointerDown={handleScrollbarPointerDown}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}
        </ReviewSurface>}
        {phase === "connecting" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-100/95 text-center text-sm text-zinc-600" role="status">
          <LoaderCircle className="size-7 animate-spin text-indigo-600" /><p>Connecting to website…</p>
        </div>}
        {phase === "loading" && <div className="pointer-events-none absolute inset-x-0 top-0 z-50 flex justify-center p-3" role="status">
          <div className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs text-zinc-700 shadow-sm">
            <LoaderCircle className="size-4 animate-spin text-indigo-600" /><span>Loading page assets and scripts…</span>
          </div>
        </div>}
      </>}
    </div>
  </div>;
});

export default ProxyPreview;
