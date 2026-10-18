import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, MessageSquare, X } from "lucide-react";
import { ESCAPE_PRIORITY, focusAfterDismiss, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { ISSUE_STATUS_LABEL, type ChangeDraft, type CompareSelection, type Issue, type ReviewVersion } from "./types";

export default function CompareDialog({ selection, versions, issues, changes, onClose, onOpenIssue }: { selection: CompareSelection; versions: ReviewVersion[]; issues: Issue[]; changes: ChangeDraft[]; onClose: () => void; onOpenIssue: (issue: Issue) => void }) {
  const [kind, setKind] = useState(selection.kind);
  const [left, setLeft] = useState(versions[0]?.id);
  const [right, setRight] = useState(versions.find((version) => version.isCurrent)?.id ?? versions[1]?.id);
  const close = useRef<HTMLButtonElement>(null);
  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => {
    const previous = document.querySelector<HTMLElement>(".footer-compare") ?? document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => close.current?.focus());
    return () => { cancelAnimationFrame(frame); focusAfterDismiss(previous?.isConnected ? previous : null); };
  }, []);
  function column(id: string) {
    const data = issues.filter((issue) => issue.versionId === id);
    const done = data.filter((issue) => issue.status === "done").length;
    return <section className="compare-column"><div className="compare-summary"><span><b>{data.length}</b> góp ý</span><span><b>{data.length - done}</b> đang mở</span><span><Check size={13} /><b>{done}</b> hoàn thành</span></div><div className="compare-issue-list">{data.length ? data.map((issue) => <button type="button" key={issue.id} onClick={() => onOpenIssue(issue)}><span><b>{issue.code}</b><em className={issue.status === "done" ? "is-done" : ""}>{ISSUE_STATUS_LABEL[issue.status]}</em></span><p>{issue.title}</p><small>{issue.author} · {issue.comments.length} phản hồi</small></button>) : <p className="compare-empty">Chưa có góp ý trong phiên bản này.</p>}</div></section>;
  }
  return createPortal(<div className="compare-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="compare-dialog" role="dialog" aria-modal="true" aria-labelledby="compare-heading" onKeyDown={(event) => {
    if (event.key !== "Tab") return; const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled)')); const first = items[0]; const last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}><header><div><h2 id="compare-heading">So sánh review</h2><p>Đối chiếu góp ý và các đề xuất chỉnh sửa.</p></div><button ref={close} type="button" aria-label="Đóng so sánh" onClick={onClose}><X size={19} /></button></header>
    <nav className="compare-tabs" aria-label="Kiểu so sánh"><button type="button" aria-pressed={kind === "versions"} onClick={() => setKind("versions")}><MessageSquare size={14} />Góp ý theo phiên bản</button><button type="button" aria-pressed={kind === "proposal"} onClick={() => setKind("proposal")}><ArrowRight size={14} />Trước / Sau</button></nav>
    {kind === "versions" ? <><div className="compare-version-selectors"><select aria-label="Phiên bản bên trái" value={left} onChange={(event) => setLeft(event.target.value)}>{versions.map((version) => <option key={version.id} value={version.id} disabled={version.id === right}>{version.title}</option>)}</select><select aria-label="Phiên bản bên phải" value={right} onChange={(event) => setRight(event.target.value)}>{versions.map((version) => <option key={version.id} value={version.id} disabled={version.id === left}>{version.title}</option>)}</select></div><div className="compare-columns">{column(left)}{column(right)}</div></> : <div className="compare-proposals">{changes.length ? changes.map((change) => <article key={change.id}><h3>{change.title}</h3><div><section><small>Trước</small><p>{change.before}</p></section><section><small>Sau</small><p>{change.after}</p></section></div></article>) : <p className="compare-empty">Chưa có đề xuất chỉnh sửa trong phiên bản này.</p>}</div>}
    <footer>Dữ liệu review trong trình duyệt · Chưa có ảnh chụp website theo phiên bản.</footer>
  </section></div>, document.body);
}
