import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LoaderCircle, AlertCircle } from "lucide-react";
import ReviewSurface from "./ReviewSurface";
import { PREVIEW_CANVAS_POINTER_DOWN } from "./useCanvasDeselect";
import { DocumentCoordinates, LegacyDocumentHeight, DOCUMENT_VIEW_CHANGED } from "./documentCoordinates";
import type { AppMode } from "./types";

interface Props {
  mode?: AppMode;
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
}
interface Session {
  id: string;
  nonce: string;
  previewUrl: string;
  expiresAt: number;
  remote: boolean;
}
type Phase = "connecting" | "loading" | "live" | "error";
const API = "/api/preview-sessions";

async function readResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    if (response.status === 404) throw new Error("Không tìm thấy gateway API (404). Vui lòng kiểm tra máy chủ.");
    throw new Error("Không nhận được phản hồi từ gateway. Hãy bấm Thử lại; nếu vẫn lỗi, hãy mở ứng dụng qua địa chỉ 127.0.0.1 được in ra khi khởi động.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Không kết nối được gateway.");
  return data;
}

export default function ProxyPreview({ mode = "inspect", projectId, websiteUrl, name, width, availableWidth, height, children, pagePath, onNavigate, selectedIssueId, focusRequest }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("connecting");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [geometry, setGeometry] = useState({ x: 0, y: 0, width, height, viewportWidth: width, viewportHeight: height });
  const [isDraggingScrollbar, setIsDraggingScrollbar] = useState(false);
  const scrollbarDragStart = useRef<{ startY: number; startScrollY: number } | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const currentPath = useRef<string | null>(null);
  const probeNote = useRef("");
  const isBrowsing = mode === "browse";
  const navigate = useRef(onNavigate);
  navigate.current = onNavigate;
  const send = (type: string, payload: object) => {
    if (session) frame.current?.contentWindow?.postMessage({ protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type, ...payload }, session.remote ? "*" : new URL(session.previewUrl).origin);
  };
  useEffect(() => {
    if (phase === "live" && currentPath.current !== null && pagePath !== currentPath.current) {
      setPhase("loading");
      send("NAVIGATE", { path: pagePath });
    }
  }, [pagePath]);
  const prevDims = useRef({ width: geometry.width, height: geometry.height });
  useLayoutEffect(() => {
    window.dispatchEvent(new Event("scroll"));
    if (prevDims.current.width !== geometry.width || prevDims.current.height !== geometry.height) {
      prevDims.current = { width: geometry.width, height: geometry.height };
      window.dispatchEvent(new Event(DOCUMENT_VIEW_CHANGED));
    }
  }, [geometry]);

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
      send("SCROLL", { x: event.deltaX * unit, y: event.deltaY * unit });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [session, phase, height, isBrowsing]);

  // Support keyboard navigation in inspect/comment modes (Arrow keys, PageUp/Down, Space, Home/End)
  useEffect(() => {
    if (!session || isBrowsing || phase !== "live") return;
    const onKeyDown = (event: KeyboardEvent) => {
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
    const timeout = window.setTimeout(() => controller.abort(new Error("Website phản hồi quá chậm. Vui lòng kết nối lại.")), 35_000);
    let id: string | undefined;
    let disposed = false;
    setSession(null); setPhase("connecting"); setError(""); setNotice("");
    currentPath.current = null;
    async function connect() {
      try {
        const created = await readResponse(await fetch(API, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectId, websiteUrl, appOrigin: window.location.origin }), signal: controller.signal,
        }));
        id = created.id;
        while (!controller.signal.aborted) {
          const data = await readResponse(await fetch(`${API}/${id}`, { signal: controller.signal, cache: "no-store" }));
          if (data.status === "PREVIEW_AVAILABLE") {
            const preview = new URL(data.previewUrl);
            const remote = preview.pathname.startsWith("/__proofly__/s/");
            const hostSession = !remote && /^[a-f0-9]{40}\.localhost$/.test(preview.hostname) && preview.protocol === "http:";
            if ((!hostSession && !remote) || preview.username || preview.password
              || typeof data.nonce !== "string" || !Number.isFinite(data.expiresAt)) throw new Error("Gateway trả về địa chỉ xem trước không hợp lệ.");
            // The gateway can only infer the public origin from proxy headers, and
            // hosted sandboxes (Bolt.new, StackBlitz) often report `http` or an
            // internal host. Mixed content, `frame-ancestors` and postMessage target
            // origins all compare against the real page origin, so a path-scoped
            // preview must always be requested through the origin serving this page.
            if (remote) { preview.protocol = window.location.protocol; preview.host = window.location.host; }
            // A remote preview is same-origin with this page, so the response can be
            // inspected before mounting the iframe. Without this the only signal is a
            // silent 25 s "no response" timeout that hides the real cause (proxy 404,
            // upstream error page, a CSP that forbids framing, ...).
            if (remote) {
              let probe: Response;
              try {
                probe = await fetch(preview.href, { cache: "no-store", headers: { "x-proofly-probe": "1" }, signal: controller.signal });
              } catch {
                throw new Error(`Không gọi được ${preview.href} từ chính origin này. Proxy của môi trường chạy đang chặn đường dẫn xem trước.`);
              }
              const html = await probe.text();
              const csp = probe.headers.get("content-security-policy") ?? "";
              const ancestors = (/frame-ancestors\s+([^;]+)/i.exec(csp)?.[1] ?? "").trim();
              const frameOptions = probe.headers.get("x-frame-options");
              const problems: string[] = [];
              if (!probe.ok) problems.push(`HTTP ${probe.status}`);
              if (!html.includes("proofly-preview-v1")) problems.push("phản hồi không phải HTML của gateway");
              if (ancestors && !ancestors.split(/\s+/).includes(window.location.origin)) problems.push(`CSP frame-ancestors="${ancestors}" không khớp ${window.location.origin}`);
              if (frameOptions) problems.push(`X-Frame-Options: ${frameOptions}`);
              console.info("[proofly] preview probe", { url: preview.href, status: probe.status, contentType: probe.headers.get("content-type"), ancestors, frameOptions, bridge: html.includes("proofly-preview-v1"), length: html.length });
              probeNote.current = ` Chẩn đoán: gateway trả HTTP ${probe.status} ${probe.headers.get("content-type") ?? "?"}, bridge=${html.includes("proofly-preview-v1") ? "có" : "không"}, frame-ancestors=${ancestors || "không đặt"}, X-Frame-Options=${frameOptions ?? "không đặt"}.`;
              if (problems.length) throw new Error(`Bản xem trước không dùng được: ${problems.join("; ")}.`);
            }
            if (!disposed) { setSession({ id: data.id, nonce: data.nonce, previewUrl: preview.href, expiresAt: data.expiresAt, remote }); setPhase("loading"); }
            return;
          }
          if (data.status !== "PROBING") throw new Error(data.error?.message ?? "Website này chưa tương thích với bản xem trước.");
          await new Promise<void>((resolve) => {
            const finish = () => { clearTimeout(timer); controller.signal.removeEventListener("abort", finish); resolve(); };
            const timer = window.setTimeout(finish, 200);
            controller.signal.addEventListener("abort", finish, { once: true });
          });
        }
        throw controller.signal.reason;
      } catch (failure) {
        if (!disposed) { setPhase("error"); setError(failure instanceof Error ? failure.message : "Không tải được website qua gateway."); }
      } finally { clearTimeout(timeout); }
    }
    void connect();
    return () => {
      disposed = true; clearTimeout(timeout); controller.abort();
      if (id) void fetch(`${API}/${id}`, { method: "DELETE", keepalive: true }).catch(() => {});
    };
  }, [projectId, websiteUrl, attempt]);

  useEffect(() => {
    if (!session) return;
    let lastSequence = 0;
    let pending = false;
    let heardFromFrame = false;
    let timer: number;
    const fail = (message: string) => { setPhase("error"); setError(message); };
    // A silent iframe is the hardest failure to explain, so ask the gateway whether
    // the frame ever reached it: "never arrived" points at the hosting proxy, while
    // "arrived with 200" points at the document itself.
    const diagnose = async () => {
      let detail = probeNote.current;
      try {
        const info = await (await fetch(`${API}/${session.id}?debug=1`, { cache: "no-store" })).json();
        const hits = Array.isArray(info.diagnostics) ? info.diagnostics as Array<{ status: number }> : [];
        detail += hits.length
          ? ` Gateway đã nhận ${hits.length} request tải document từ iframe (HTTP ${hits[hits.length - 1].status || "?"}) nhưng iframe không gửi được tín hiệu về app.`
          : " Gateway không ghi nhận request tải document nào từ iframe — proxy của môi trường chạy đang chặn đường dẫn xem trước.";
      } catch { /* Diagnostics are best effort. */ }
      fail(`Trang không phản hồi qua gateway. Website có thể yêu cầu đăng nhập, chống bot hoặc dùng tính năng chưa hỗ trợ.${detail}`);
    };
    const waitForPage = () => {
      pending = true;
      clearTimeout(timer);
      timer = window.setTimeout(() => { void diagnose(); }, 25_000);
    };
    waitForPage();
    const isRemote = session.remote;
    const previewOrigin = new URL(session.previewUrl).origin;
    const origin = isRemote ? "null" : previewOrigin;
    const target = isRemote ? "*" : previewOrigin;
    const pingFrame = () => {
      frame.current?.contentWindow?.postMessage({ protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type: "PING" }, target);
    };
    function receive(event: MessageEvent) {
      const message = event.data;
      const isValidOrigin = event.origin === origin || (isRemote && (event.origin === "null" || event.origin === previewOrigin || event.origin === window.location.origin));
      if (event.source !== frame.current?.contentWindow || !isValidOrigin || !message || typeof message !== "object"
          || message.protocol !== "proofly-preview-v1" || message.sessionId !== session!.id || message.nonce !== session!.nonce
          || !Number.isSafeInteger(message.seq) || message.seq < 1 || typeof message.detail !== "string" || message.detail.length > 300) return;
      // A full page navigation restarts the bridge's per-document counter.
      if (message.type === "HELLO") {
        lastSequence = 0;
        waitForPage();
        pingFrame();
      }
      if (message.seq <= lastSequence) return;
      lastSequence = message.seq;
      heardFromFrame = true;
      if (message.type === "NAVIGATING") { setPhase("loading"); waitForPage(); }
      if (message.type === "GEOMETRY") {
        const g = message.geometry;
        if (g && [g.x, g.y, g.width, g.height, g.viewportWidth, g.viewportHeight].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 10_000_000)
          && g.width > 0 && g.height > 0 && g.viewportWidth > 0 && g.viewportHeight > 0) {
          setGeometry(previous => Object.keys(previous).every(key => previous[key as keyof typeof previous] === g[key]) ? previous : g);
          if (g.height > 50) {
            clearTimeout(timer);
            pending = false;
            setPhase("live");
          }
        }
      }
      if (["LOADED", "NAVIGATED"].includes(message.type)) {
        try {
          const path = message.pagePath;
          if (typeof path !== "string" || !path.startsWith("/") || path.length > 8192) return;
          if (currentPath.current !== path) { currentPath.current = path; navigate.current(path); }
        } catch { /* Ignore malformed navigation metadata. */ }
      }
      if (message.type === "CANVAS_POINTER_DOWN") frame.current?.dispatchEvent(new Event(PREVIEW_CANVAS_POINTER_DOWN, { bubbles: true }));
      if (message.type === "LOADED" || message.type === "ALIVE") {
        clearTimeout(timer);
        pending = false;
        setPhase("live");
      }
      if (message.type === "BLOCKED") setNotice(message.detail);
    }
    window.addEventListener("message", receive);

    const early1 = window.setTimeout(pingFrame, 150);
    const early2 = window.setTimeout(pingFrame, 500);
    const early3 = window.setTimeout(pingFrame, 1200);

    const heartbeat = window.setInterval(() => {
      if (Date.now() >= session.expiresAt) { fail("Phiên xem trước đã hết hạn. Bấm Thử lại để tiếp tục."); return; }
      if (!pending && !heardFromFrame) waitForPage();
      heardFromFrame = false;
      pingFrame();
    }, 4_000);
    return () => {
      clearTimeout(timer);
      clearTimeout(early1);
      clearTimeout(early2);
      clearTimeout(early3);
      clearInterval(heartbeat);
      window.removeEventListener("message", receive);
    };
  }, [session]);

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
    const targetY = (clickY / trackRect.height) * maxScroll;
    send("SCROLL_TO", { y: Math.max(0, Math.min(maxScroll, targetY)) });
  };

  return <div className="flex h-full flex-col bg-zinc-100">
    {notice && <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Đóng thông báo xem trước" className="ml-3 underline">Đóng</button></div>}
    <div ref={container} className="relative flex flex-1 items-center justify-center overflow-hidden p-3">
      {phase === "error" ? <div className="max-w-lg rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-sm" role="alert">
        <AlertCircle className="mx-auto mb-3 size-7 text-amber-600" /><h2 className="font-semibold text-zinc-900">Không thể mở bản xem trước</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">{error}</p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Thử lại</button>
      </div> : <>
        {session && <ReviewSurface width={width} availableWidth={availableWidth}>
          <iframe ref={frame} src={session.previewUrl} title={name} className="block w-full border-0 bg-white"
            style={{ height, pointerEvents: isBrowsing ? "auto" : "none" }}
            sandbox={session.remote ? "allow-scripts" : "allow-scripts allow-same-origin"} referrerPolicy="no-referrer"
            onLoad={() => {
              frame.current?.contentWindow?.postMessage(
                { protocol: "proofly-preview-v1", sessionId: session.id, nonce: session.nonce, type: "PING" },
                session.remote ? "*" : new URL(session.previewUrl).origin
              );
            }}
            onError={() => { setPhase("error"); setError("Không kết nối được tới trang xem trước."); }} />
          {phase === "live" && <div ref={overlay} style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: isBrowsing ? "none" : "auto" }}>
            <div style={{ position: "absolute", width: geometry.width, height: geometry.height, transform: `translate(${-geometry.x}px, ${-geometry.y}px)`, willChange: "transform" }}>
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
        {phase !== "live" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-100/95 text-center text-sm text-zinc-600" role="status">
          <LoaderCircle className="size-7 animate-spin text-indigo-600" /><p>{phase === "connecting" ? "Đang kết nối tới website…" : "Đang tải nội dung và tài nguyên…"}</p>
        </div>}
      </>}
    </div>
  </div>;
}
