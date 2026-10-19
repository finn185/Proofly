import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, MessageSquare, X } from "lucide-react";
import { ESCAPE_PRIORITY, focusAfterDismiss, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { ISSUE_STATUS_LABEL, type ChangeDraft, type CompareSelection, type Issue, type ReviewVersion } from "./types";

export default function CompareDialog({ selection, versions, issues, changes, onClose, onOpenIssue }: { selection: CompareSelection; versions: ReviewVersion[]; issues: Issue[]; changes: ChangeDraft[]; onClose: () => void; onOpenIssue: (issue: Issue) => void }) {
  const [kind, setKind] = useState(selection.kind);
  const [left, setLeft] = useState(versions.find(v => v.id === selection.left)?.id || versions[0]?.id || "");
  const [right, setRight] = useState(versions.find(v => v.id === selection.right && v.id !== left)?.id || versions.find(v => v.isCurrent && v.id !== left)?.id || versions.find(v => v.id !== left)?.id || "");
  const close = useRef<HTMLButtonElement>(null);
  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => {
    const previous = document.querySelector<HTMLElement>(".footer-compare") ?? document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => close.current?.focus());
    return () => { cancelAnimationFrame(frame); focusAfterDismiss(previous?.isConnected ? previous : null); };
  }, []);
  function column(id: string) {
    const version = versions.find(v => v.id === id);
    if (!version) return <section className="compare-column"><p className="compare-empty">Select an accessible version.</p></section>;
    const data = issues.filter((issue) => issue.versionId === id);
    const proposals = changes.filter(change => change.versionId === id);
    const other = versions.find(v => v.id === (id === left ? right : left));
    const root = (issue: Issue) => {
      let current = issue; const visited = new Set<string>();
      while (current.sourceIssueId && !visited.has(current.id)) {
        visited.add(current.id);
        const source = issues.find(i => i.id === current.sourceIssueId);
        if (!source) return current.sourceIssueId;
        current = source;
      }
      return current.id;
    };
    const done = data.filter((issue) => issue.status === "done").length;
    return <section className="compare-column"><div className="compare-version-meta"><h3>V{version.ordinal} — {version.title}</h3><p>{version.notes || "No release notes."}</p><p>{version.pageScope.join(", ")} · {version.state}</p><p>{version.capturedAt ? `Captured ${new Date(version.capturedAt).toLocaleString()}` : "No completed baseline"}</p>{other && other.pageScope.join() !== version.pageScope.join() && <p className="text-amber-700">Page scope differs between these versions.</p>}</div><div className="compare-summary"><span><b>{data.length}</b> comments</span><span><b>{data.length - done}</b> open</span><span><Check size={13} /><b>{done}</b> resolved</span></div><div className="compare-issue-list">{kind === "proposal" ? (proposals.length ? proposals.map(change => <article className="compare-proposal-card" key={change.id}><strong>{change.pagePath} · {change.title}</strong><p><small>Before</small><br />{change.before}</p><p><small>After</small><br />{change.after}</p></article>) : <p className="compare-empty">No saved proposals in this version.</p>) : data.length ? data.map((issue) => <button type="button" key={issue.id} onClick={() => onOpenIssue(issue)}><span><b>{issue.code}</b><em className={issue.status === "done" ? "is-done" : ""}>{ISSUE_STATUS_LABEL[issue.status]}</em></span><p>{issue.title}</p><small>{issue.author} · {issue.comments.length} replies</small>{issues.find(candidate => candidate.versionId === other?.id && root(candidate) === root(issue)) && <small>Linked feedback: {issues.find(candidate => candidate.versionId === other?.id && root(candidate) === root(issue))?.code}</small>}{issue.sourceIssueId && <small>Carried forward · {issue.anchor ? "pin updated" : "pin needs a new location"}</small>}</button>) : <p className="compare-empty">No comments in this version.</p>}</div></section>;
  }
  return createPortal(<div className="compare-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="compare-dialog" role="dialog" aria-modal="true" aria-labelledby="compare-heading" onKeyDown={(event) => {
    if (event.key !== "Tab") return; const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled)')); const first = items[0]; const last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}><header><div><h2 id="compare-heading">Compare Reviews</h2><p>Compare feedback, scope and saved proposals across versions.</p></div><button ref={close} type="button" aria-label="Close compare dialog" onClick={onClose}><X size={19} /></button></header>
    <nav className="compare-tabs" aria-label="Compare mode"><button type="button" aria-pressed={kind === "versions"} onClick={() => setKind("versions")}><MessageSquare size={14} />Feedback by version</button><button type="button" aria-pressed={kind === "proposal"} onClick={() => setKind("proposal")}><ArrowRight size={14} />Before / After</button></nav>
    {versions.length < 2 ? <p className="compare-empty">At least two accessible versions are needed to compare reviews.</p> : <><div className="compare-version-selectors"><select aria-label="Left version" value={left} onChange={event => setLeft(event.target.value)}>{versions.map(version => <option key={version.id} value={version.id} disabled={version.id === right}>V{version.ordinal} — {version.title}</option>)}</select><select aria-label="Right version" value={right} onChange={event => setRight(event.target.value)}>{versions.map(version => <option key={version.id} value={version.id} disabled={version.id === left}>V{version.ordinal} — {version.title}</option>)}</select></div><div className="compare-columns">{column(left)}{column(right)}</div></>}
    <footer>Metadata and saved proposals · No screenshot or pixel comparison</footer>
  </section></div>, document.body);
}
