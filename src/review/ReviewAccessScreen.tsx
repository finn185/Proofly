import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Archive, ArrowLeft, ArrowRight, CircleAlert, Clock3, Link2Off, LoaderCircle, LockKeyhole, RefreshCw, ShieldCheck, ShieldX, WifiOff } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";
import type { ReviewBlockReason } from "./reviewAccess";
import "./review-access.css";

type ScreenStatus = ReviewBlockReason | "loading";
const content: Record<ScreenStatus, { title: string; description: string; hint: string; icon: typeof LockKeyhole; label: string }> = {
  loading: { title: "Opening your review", description: "We’re checking the review link and your access. This will only take a moment.", hint: "Your review will open here when it’s ready.", icon: LoaderCircle, label: "Connecting" },
  auth_required: { title: "Private Project Review", description: "This review is shared with invited people only. Sign in with the email address invited to this project to view it and leave feedback.", hint: "Need an invitation? Ask the project owner to add your email address.", icon: LockKeyhole, label: "Invitation required" },
  forbidden: { title: "Access restricted", description: "Your account doesn’t have access to this private review. Use your invited account, or ask the project owner to invite you.", hint: "Already received an invitation? Check access again to continue.", icon: ShieldX, label: "Access required" },
  invalid_link: { title: "Invalid review link", description: "This review URL is incomplete or isn’t in a valid format. Open the full link shared by the project owner.", hint: "Make sure the complete address was copied, including the review code.", icon: Link2Off, label: "Check your link" },
  not_found: { title: "Review unavailable", description: "We couldn’t find an accessible review at this address. The project may have been removed, the link may have changed, or access may be restricted.", hint: "Ask the project owner for a current review link or an invitation.", icon: Link2Off, label: "Review not found" },
  revoked: { title: "This review link is no longer active", description: "The project owner disabled or replaced this link. You’ll need a new review link to continue.", hint: "Contact the project owner for the latest link.", icon: Link2Off, label: "Link disabled" },
  archived: { title: "This project is archived", description: "Reviews are paused while this project is archived. The project owner can restore it to reopen the review.", hint: "Check with the project owner if you still need to leave feedback.", icon: Archive, label: "Review paused" },
  session_expired: { title: "Please sign in again", description: "Your session could not be verified. Sign in again with your invited email address to continue this review.", hint: "We’ll bring you back to this review after you sign in.", icon: LockKeyhole, label: "Session expired" },
  offline: { title: "You’re offline", description: "We need an internet connection to verify your access and open this review.", hint: "Reconnect to the internet. We’ll automatically check again.", icon: WifiOff, label: "Connection lost" },
  timeout: { title: "This is taking longer than expected", description: "We couldn’t verify the review in time. Please try again in a moment.", hint: "Your link may still be valid. This is a temporary connection problem.", icon: Clock3, label: "Connection timed out" },
  rate_limited: { title: "Please try again shortly", description: "There have been too many requests. Wait a moment before checking this review again.", hint: "Keep this link open and try again shortly.", icon: Clock3, label: "Please wait" },
  unavailable: { title: "We couldn’t open this review", description: "The review service is temporarily unavailable. Please try again in a moment.", hint: "If this continues, let the project owner know you couldn’t connect.", icon: CircleAlert, label: "Something went wrong" },
  invalid_project: { title: "This review isn’t ready yet", description: "The project doesn’t have a valid website to review. The project owner needs to update its website address.", hint: "Check again after the project owner updates the project.", icon: CircleAlert, label: "Project needs attention" },
};

export default function ReviewAccessScreen({ status, email, actions, error }: {
  status: ScreenStatus;
  email?: string;
  actions?: ReactNode;
  error?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { title, description, hint, icon: Icon, label } = content[status];
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} · Proofly Review`;
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = previousTitle; };
  }, [title]);

  return (
    <div className="review-access-page">
      <header className="review-access-header">
        <Link to="/" aria-label="Proofly home"><ProoflyLogo size="sm" /></Link>
        <span><ShieldCheck size={14} aria-hidden="true" /> Client review</span>
      </header>
      <main className="review-access-main" aria-labelledby="review-access-title" aria-busy={status === "loading"}>
        <section className="review-access-card">
          <div className={`review-access-icon ${status === "loading" ? "is-loading" : ""}`}><Icon size={28} strokeWidth={1.6} aria-hidden="true" /></div>
          <p className="review-access-label">{label}</p>
          <h1 id="review-access-title" ref={heading} tabIndex={-1}>{title}</h1>
          <p className="review-access-description" role={status === "loading" ? "status" : undefined}>{description}</p>
          {email && <div className="review-access-account"><span>Signed in as</span><strong>{email}</strong></div>}
          {actions && <div className="review-access-actions">{actions}</div>}
          {error && <p className="review-access-error" role="alert">{error}</p>}
          <div className="review-access-help">{hint}</div>
        </section>
        <Link to="/" className="review-access-home"><ArrowLeft size={14} aria-hidden="true" /> Back to Proofly</Link>
      </main>
      <footer className="review-access-footer">Shared with purpose. Reviewed with Proofly.</footer>
    </div>
  );
}

export function ReviewRetryButton({ onClick, label = "Try again" }: { onClick: () => void; label?: string }) {
  return <button className="review-access-button is-secondary" type="button" onClick={onClick}><RefreshCw size={15} aria-hidden="true" />{label}</button>;
}

export function ReviewSignInLink({ to }: { to: string }) {
  return <Link className="review-access-button" to={to}>Sign in to continue<ArrowRight size={15} aria-hidden="true" /></Link>;
}
