import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { liveRefresh } from "@/lib/liveRefresh";
import { useAuth } from "@/lib/AuthContext";
import { versionError } from "./useVersions";

interface Invitation {
  versionId: string; issueId: string; issueTitle: string; issueCode: string;
  email: string; status: string; reason?: string; versionOrdinal: number; stale: boolean; needsAnchor: boolean;
  observation?: { status: string; checked_at: string };
}
export default function ApprovalRequest({ token, selectedVersionId, onClose }: {
  token: string; selectedVersionId: string; onClose: () => void;
}) {
  const { user } = useAuth();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const loop = liveRefresh(async signal => {
      const { data, error } = await supabase.rpc("resolve_version_approval", { invite_token: token }).abortSignal(signal);
      if (error) throw error;
      return () => { setInvitation(data); setError(""); };
    }, failure => setError(versionError(failure)));
    void loop.refresh(); return () => loop.dispose();
  }, [token, revision, selectedVersionId]);
  const fresh = invitation?.observation?.status === "MATCH" && Date.now() - Date.parse(invitation.observation.checked_at) < 120_000;
  async function decide(decision: "approved" | "rejected") {
    setBusy(true); setError("");
    try {
      const { error } = await supabase.rpc("decide_version_approval", { invite_token: token, decision, reason });
      if (error) throw error;
      setRevision(value => value + 1); window.dispatchEvent(new Event("proofly-review-saved"));
      setMessage("Your decision was saved for this feedback revision and baseline.");
    } catch (failure) { setError(versionError(failure)); }
    finally { setBusy(false); }
  }
  return <aside className="approval-request" role="region" aria-label="Approval invitation">
    <div className="version-actions"><h2>Review approval</h2><button type="button" aria-label="Close approval invitation" onClick={onClose}>Close</button></div>
    {!user && <a href={`/login?redirectTo=${encodeURIComponent(window.location.pathname + window.location.search)}`} className="version-primary">Sign in with the invited email</a>}
    {error && <p role="alert" className="version-error">{error}</p>}
    {invitation && <><h3>V{invitation.versionOrdinal} · {invitation.issueCode} — {invitation.issueTitle}</h3><p>Invited reviewer: {invitation.email}</p><p>Status: {invitation.status}</p>
      {invitation.reason && <p>{invitation.reason}</p>}
      {invitation.needsAnchor && <p>Place a new pin on the carried feedback first, then ask the owner for a fresh invitation.</p>}
      {invitation.stale ? <p>This invitation is stale. Ask the owner for a new invitation.</p> : invitation.status === "pending" && <>
        <p>{fresh ? "The latest server response matches the saved baseline." : "A fresh matching website check is required before recording a decision."} This check covers server responses, not every dynamic browser state.</p>
        <button type="button" disabled={busy} onClick={async () => {
          setBusy(true);
          const { error } = await supabase.rpc("refresh_version_observation", { target_version: invitation.versionId });
          setBusy(false); if (error) setError(versionError(error)); else setMessage("Website check requested. This panel updates automatically.");
        }}>Check website again</button>
        <label>Decision notes<textarea maxLength={5000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <div className="version-actions"><button type="button" className="version-primary" disabled={busy || !fresh || invitation.needsAnchor || invitation.versionId !== selectedVersionId} onClick={() => void decide("approved")}>Approve feedback</button><button type="button" disabled={busy || !fresh || invitation.needsAnchor || invitation.versionId !== selectedVersionId} onClick={() => void decide("rejected")}>Request changes</button></div>
      </>}
    </>}
    {message && <p role="status">{message}</p>}
  </aside>;
}
