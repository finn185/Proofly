import { useState } from "react";
import type { Issue, ReviewVersion } from "./types";
import { type useVersions, versionError } from "./useVersions";

export default function VersionApprovalControls({ version, issues, store }: {
  version: ReviewVersion; issues: Issue[]; store: ReturnType<typeof useVersions>;
}) {
  const [required, setRequired] = useState(version.requiredIssueIds || []);
  const [issueId, setIssueId] = useState(issues[0]?.id || "");
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setError(""); setMessage("");
    try { await action(); } catch (failure) { setError(versionError(failure)); }
  }
  return <details className="version-approval-controls"><summary>Approval requirements & invitations</summary>
    <p>Approval applies only to the selected feedback and its current revision. Closing a review does not approve it.</p>
    <fieldset><legend>Required feedback</legend>{issues.map(issue => <label key={issue.id} className="version-page-option"><input type="checkbox" checked={required.includes(issue.id)} onChange={e => setRequired(ids => e.target.checked ? [...ids, issue.id] : ids.filter(id => id !== issue.id))} />{issue.code} — {issue.title}</label>)}</fieldset>
    <button type="button" disabled={store.busy} onClick={() => void run(async () => { await store.requireIssues(version, required); setMessage("Approval requirements saved."); })}>Save requirements</button>
    <form className="version-editor" onSubmit={event => { event.preventDefault(); void run(async () => {
      const token = await store.inviteApproval(issueId, email);
      setLink(await store.shareUrl(version.id, undefined, token));
      setMessage("Invitation created. Share this link with the invited reviewer; no email has been sent.");
    }); }}>
      <label>Feedback<select required value={issueId} onChange={e => setIssueId(e.target.value)}><option value="" disabled>Select feedback</option>{issues.map(issue => <option value={issue.id} key={issue.id}>{issue.code} — {issue.title}</option>)}</select></label>
      <label>Reviewer email<input required type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="reviewer@example.com" /></label>
      <p>The reviewer signs in with this email. For private projects, invite them to the project first.</p>
      <button type="submit" disabled={store.busy || !issueId} className="version-primary">Create approval link</button>
    </form>
    {link && <label>Approval link<input readOnly value={link} onFocus={event => event.target.select()} /><button type="button" onClick={() => void run(async () => { await navigator.clipboard.writeText(link); setMessage("Approval link copied."); })}>Copy</button></label>}
    {message && <p role="status" className="version-success">{message}</p>}{error && <p role="alert" className="version-error">{error}</p>}
  </details>;
}
