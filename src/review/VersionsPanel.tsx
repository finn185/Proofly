import { useState } from "react";
import { Check, GitBranch, Plus, X } from "lucide-react";
import type { Issue, ReviewVersion } from "./types";
import { type useVersions, type VersionForm, versionError } from "./useVersions";
import VersionApprovalControls from "./VersionApprovalControls";

type VersionStore = ReturnType<typeof useVersions>;
export default function VersionsPanel({ store, issues, onSelect, onClose }: {
  store: VersionStore; issues: Issue[]; onSelect: (id: string) => void; onClose: () => void;
}) {
  const [editing, setEditing] = useState<ReviewVersion | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ version: ReviewVersion; action: "publish" | "close" | "archive" } | null>(null);
  const [carryIds, setCarryIds] = useState<string[]>([]);
  const [carryTarget, setCarryTarget] = useState<string | null>(null);
  const [sharedLink, setSharedLink] = useState("");
  async function run(action: () => Promise<unknown>, success?: string) {
    setError(null); setMessage(null);
    try { await action(); if (success) setMessage(success); }
    catch (failure) { setError(versionError(failure)); }
  }
  async function copy(version: ReviewVersion) {
    const url = new URL(window.location.href); url.searchParams.set("version", version.id);
    url.searchParams.delete("approval"); url.searchParams.delete("issue"); url.searchParams.delete("issueId");
    if (version.id !== store.selectedId) url.searchParams.delete("grant");
    await navigator.clipboard.writeText(url.href);
  }
  return <section className="versions-panel">
    <header className="versions-heading"><div><h2>Versions</h2><p>Review milestones for this project</p></div><button type="button" aria-label="Close versions" onClick={onClose}><X size={18} /></button></header>
    <div className="versions-body">
      {store.loading && <p role="status">Loading versions…</p>}
      {(error || store.error) && <div role="alert" className="version-error">{error || store.error}<button type="button" onClick={() => void store.refresh()}>Refresh</button></div>}
      {message && <p role="status" className="version-success">{message}</p>}
      {sharedLink && <label>Version link<input className="version-share-link" readOnly value={sharedLink} onFocus={event => event.target.select()} /><button type="button" onClick={() => void run(() => navigator.clipboard.writeText(sharedLink), "Link copied.")}>Copy link</button></label>}
      {store.canManage && !editing && <button type="button" className="version-primary" disabled={store.busy} onClick={() => { setEditing("new"); setError(null); }}><Plus size={15} />New version</button>}
      {editing && <VersionEditor key={editing === "new" ? "new" : editing.id} version={editing === "new" ? undefined : editing} pages={store.pages} busy={store.busy}
        onCancel={() => setEditing(null)} onSave={async (form, requestId) => {
          const id = editing === "new" ? await store.create(form, requestId) : (await store.change(editing, "edit", form), editing.id);
          setEditing(null); onSelect(id); setMessage("Draft saved. Capture runs automatically; publish when it is ready.");
        }} />}
      {!store.loading && !store.versions.length && <p>No review versions are available yet. The initial review is being prepared.</p>}
      {store.versions.map(version => {
        const feedback = issues.filter(issue => issue.versionId === version.id);
        const eligible = issues.filter(issue => issue.versionId !== version.id && issue.status !== "done" && version.pageScope.includes(issue.pagePath)
          && !feedback.some(copy => copy.sourceIssueId === issue.id));
        return <article key={version.id} className={`version-card ${store.selectedId === version.id ? "is-selected" : ""}`}>
          <button type="button" className="version-select" onClick={() => onSelect(version.id)} aria-pressed={store.selectedId === version.id}>
            <GitBranch size={17} /><strong>V{version.ordinal} — {version.title}</strong>{store.selectedId === version.id && <Check size={16} />}
          </button>
          <div className="version-badges"><span>{version.state === "in-review" ? "In review" : version.state}</span>{version.isCurrent && <span className="current">Current</span>}<span>Baseline: {version.baselineStatus.toLowerCase()}</span></div>
          {version.notes && <p className="version-notes">{version.notes}</p>}
          <p className="version-meta">{version.createdBy} · {version.createdAt}</p>
          <p className="version-meta">{feedback.length} feedback · {feedback.filter(i => i.status !== "done").length} open · {version.pageScope.length} pages</p>
          <p className="version-meta">Approval: {version.approval?.status || "Not requested"} · {version.approval?.approved || 0}/{version.approval?.required || 0} required feedback</p>
          <details><summary>Page scope & capture</summary><ul>{version.pageScope.map(path => <li key={path}>{path}</li>)}</ul>
            <p>{version.capturedAt ? `Captured ${new Date(version.capturedAt).toLocaleString()}` : "No completed capture yet."}</p>
            <p>Baseline records server responses. It does not save a playable website or all dynamic content.</p>
          </details>
          <details><summary>Recent activity</summary><ul>{store.events.filter(event => event.version_id === version.id).map(event => <li key={event.id}>{event.action.replace(/-/g, " ")} · {new Date(event.created_at).toLocaleString()}</li>)}</ul></details>
          {version.baselineError && <p className="version-error">{version.baselineError}</p>}
          <div className="version-actions">
            <button type="button" onClick={() => void run(() => copy(version), "Version link copied. Existing access permissions still apply.")}>Copy link</button>
            {store.canManage && <>
              {version.state !== "draft" && <button type="button" disabled={store.busy} onClick={() => void run(async () => { const grant = await store.shareHistory(version); setSharedLink(await store.shareUrl(version.id, grant)); }, "History access granted for this version. Share the link only with its intended reviewers.")}>Share history</button>}
              {version.state === "draft" && <>
                <button type="button" disabled={store.busy} onClick={() => setEditing(version)}>Edit draft</button>
                <button type="button" disabled={store.busy || !eligible.length} onClick={() => { setCarryTarget(version.id); setCarryIds([]); }}>Carry feedback</button>
                <button type="button" disabled={store.busy || version.baselineStatus !== "READY" || version.connectionChanged} onClick={() => setConfirm({ version, action: "publish" })}>Publish</button>
              </>}
              {(version.state === "draft" || !version.baselineDigest && version.isCurrent) && version.baselineStatus !== "CAPTURING" && <button type="button" disabled={store.busy} onClick={() => void run(() => store.change(version, "retry"), "Capture queued.")}>Retry capture</button>}
              {version.state === "in-review" && <button type="button" disabled={store.busy} onClick={() => setConfirm({ version, action: "close" })}>Close review</button>}
              {(version.state === "closed" || version.state === "draft") && <button type="button" disabled={store.busy} onClick={() => setConfirm({ version, action: "archive" })}>Archive</button>}
            </>}
          </div>
          {store.canManage && version.isCurrent && version.state === "in-review" && <VersionApprovalControls key={version.id} version={version} issues={feedback} store={store} />}
          {carryTarget === version.id && <fieldset className="version-carry"><legend>Open feedback to copy into V{version.ordinal}</legend><p>Original threads stay in their source version. Copied feedback starts as New and needs a new pin.</p>
            {eligible.map(issue => <label key={issue.id}><input type="checkbox" checked={carryIds.includes(issue.id)} onChange={e => setCarryIds(ids => e.target.checked ? [...ids, issue.id] : ids.filter(id => id !== issue.id))} />{issue.code} — {issue.title}</label>)}
            <div className="version-actions"><button type="button" disabled={store.busy || !carryIds.length} onClick={() => void run(async () => { const count = await store.carry(version, carryIds); setCarryTarget(null); setMessage(`${count} feedback items copied.`); })}>Copy selected ({carryIds.length})</button><button type="button" onClick={() => setCarryTarget(null)}>Cancel</button></div>
          </fieldset>}
          {confirm?.version.id === version.id && <div className="version-confirm" role="group" aria-label="Confirm version action">
            <p>{confirm.action === "publish" ? `Publish V${version.ordinal}? The current review will close. Its feedback stays in its own version.` : confirm.action === "close" ? "Close this review? Feedback becomes read-only. Closing does not mean approved." : "Archive this version? Its history and feedback will remain available to project members."}</p>
            <div className="version-actions"><button type="button" disabled={store.busy} onClick={() => void run(async () => { await store.change(confirm.version, confirm.action); setConfirm(null); }, "Version updated.")}>Confirm {confirm.action}</button><button type="button" disabled={store.busy} onClick={() => setConfirm(null)}>Cancel</button></div>
          </div>}
        </article>;
      })}
    </div><footer className="panel-footer">Published milestones are immutable. History is read-only.</footer>
  </section>;
}

function VersionEditor({ version, pages, busy, onCancel, onSave }: {
  version?: ReviewVersion; pages: string[]; busy: boolean; onCancel: () => void;
  onSave: (form: VersionForm, requestId: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(version?.title || "");
  const [notes, setNotes] = useState(version?.notes || "");
  const [scope, setScope] = useState(version?.pageScope || [pages[0] || "/"]);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  return <form className="version-editor" onSubmit={async event => {
    event.preventDefault(); setError(null);
    try { await onSave({ title: title.trim(), notes, pages: scope }, requestId); }
    catch (failure) { setError(versionError(failure)); }
  }} onChange={() => setRequestId(crypto.randomUUID())}>
    <h3>{version ? `Edit V${version.ordinal}` : "New review version"}</h3>
    <label>Title<input autoFocus required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="Client revisions" /></label>
    <label>What changed?<textarea maxLength={5000} rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Describe what reviewers should check…" /></label>
    <fieldset><legend>Pages to review (up to 20)</legend>{pages.map(page => <label className="version-page-option" key={page}><input type="checkbox" checked={scope.includes(page)} disabled={!scope.includes(page) && scope.length >= 20} onChange={e => setScope(paths => e.target.checked ? [...paths, page] : paths.filter(p => p !== page))} />{page}</label>)}</fieldset>
    {error && <p role="alert" className="version-error">{error}</p>}
    <div className="version-actions"><button className="version-primary" disabled={busy || !title.trim() || !scope.length} type="submit">{busy ? "Saving…" : "Save draft"}</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
