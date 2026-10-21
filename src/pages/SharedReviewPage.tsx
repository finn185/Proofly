import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import ReviewPage from "./ReviewPage";
import ReviewAccessScreen, { ReviewRetryButton, ReviewSignInLink } from "@/review/ReviewAccessScreen";
import { prewarmPreviewSession } from "@/review/previewSession";
import { DEMO_REVIEW_PROJECT, isReviewToken, resolveReviewAccess, type ReviewAccess } from "@/review/reviewAccess";

class ReviewErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <ReviewAccessScreen status="unavailable" actions={<ReviewRetryButton onClick={() => window.location.reload()} />} />
      : this.props.children;
  }
}

function SessionLoading() {
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 15000);
    return () => window.clearTimeout(timer);
  }, []);
  return <ReviewAccessScreen status={timedOut ? "timeout" : "loading"}
    actions={timedOut ? <ReviewRetryButton onClick={() => window.location.reload()} /> : undefined} />;
}

function ReviewLinkResolver({ token }: { token: string }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isDemo = token === "demo" || token === "saleor";
  const [access, setAccess] = useState<ReviewAccess | { status: "loading" }>(() =>
    isDemo ? { status: "allowed", project: DEMO_REVIEW_PROJECT } : { status: "loading" }
  );
  const [switching, setSwitching] = useState(false);
  const [actionError, setActionError] = useState("");
  const request = useRef<AbortController | null>(null);
  const returnTo = location.pathname + location.search + location.hash;
  const loginUrl = `/login?redirectTo=${encodeURIComponent(returnTo)}`;

  const checkAccess = useCallback(async (background = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!background) setAccess({ status: "loading" });
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
      setAccess({ status: "timeout" });
    }, 15000);
    controller.signal.addEventListener("abort", () => window.clearTimeout(timeout), { once: true });
    try {
      const result = await resolveReviewAccess(token, user, controller.signal);
      if (result.status === "allowed") void prewarmPreviewSession(result.project.id, result.project.websiteUrl);
      if (!controller.signal.aborted) {
        setAccess((previous) => previous.status === "allowed" && result.status === "allowed" &&
          JSON.stringify(previous.project) === JSON.stringify(result.project) ? previous : result);
      }
    } catch {
      if (!controller.signal.aborted && !timedOut) setAccess({ status: navigator.onLine ? "unavailable" : "offline" });
    } finally {
      window.clearTimeout(timeout);
    }
  }, [token, user]);

  useEffect(() => {
    if (isDemo) {
      void prewarmPreviewSession(DEMO_REVIEW_PROJECT.id, DEMO_REVIEW_PROJECT.websiteUrl);
      setAccess({ status: "allowed", project: DEMO_REVIEW_PROJECT });
      return;
    }
    void checkAccess();
    const refresh = () => { if (document.visibilityState === "visible") void checkAccess(true); };
    const offline = () => { request.current?.abort(); setAccess({ status: "offline" }); };
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request.current?.abort();
      window.clearInterval(interval);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [checkAccess, isDemo]);

  async function switchAccount() {
    if (switching) return;
    setSwitching(true);
    setActionError("");
    try {
      await signOut();
      navigate(loginUrl, { replace: true });
    } catch {
      setActionError("We couldn’t sign you out. Check your connection and try again.");
      setSwitching(false);
    }
  }

  if (access.status === "allowed") {
    return <ReviewPage key={`${access.project.id}:${access.project.websiteUrl}`} initialProject={access.project} clientReview />;
  }
  const canSignIn = !user && ["auth_required", "forbidden", "not_found", "session_expired"].includes(access.status);
  const canSwitch = !!user && ["auth_required", "forbidden", "not_found", "session_expired"].includes(access.status);
  const canRetry = !["loading", "invalid_link", "revoked"].includes(access.status);
  return <ReviewAccessScreen status={access.status}
    email={canSwitch ? user?.email : undefined} error={actionError}
    actions={!(canSignIn || canSwitch || canRetry) ? undefined : <>
      {canSignIn && <ReviewSignInLink to={loginUrl} />}
      {canSwitch && <button type="button" className="review-access-button" disabled={switching} onClick={() => void switchAccount()}>{switching ? "Signing out…" : "Use another account"}</button>}
      {canRetry && <ReviewRetryButton onClick={() => void checkAccess()} label={["auth_required", "forbidden", "archived"].includes(access.status) ? "Check access again" : "Try again"} />}
    </>} />;
}

export default function SharedReviewPage() {
  const { token, "*": extraPath } = useParams();
  const { user, loading } = useAuth();
  if (!token || !isReviewToken(token) || extraPath) return <ReviewAccessScreen status="invalid_link" />;
  const isDemo = token === "demo" || token === "saleor";
  if (isDemo) {
    void prewarmPreviewSession(DEMO_REVIEW_PROJECT.id, DEMO_REVIEW_PROJECT.websiteUrl);
  }
  if (loading && !isDemo) return <SessionLoading />;
  // Remount on link/account changes, so a previous grant can never flash on a new route.
  return <ReviewErrorBoundary key={isDemo ? token : `${token}:${user?.id ?? "guest"}`}>
    <ReviewLinkResolver token={token} />
  </ReviewErrorBoundary>;
}
