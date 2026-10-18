import { useEffect, useRef, useState } from "react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { Check, X } from "lucide-react";

export default function EditableHeadline({ value, enabled, onKeep }: { value: string; enabled: boolean; onKeep: (value: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const editor = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!enabled) setEditing(false); }, [enabled]);
  useEffect(() => {
    if (!editing || !editor.current) return;
    editor.current.focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor.current);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }, [editing]);
  const start = () => { if (enabled && !editing) { setDraft(value); setEditing(true); } };
  const cancel = () => { setDraft(value); setEditing(false); };
  const keep = () => { if (draft.trim()) { onKeep(draft.trim()); setEditing(false); } };
  useEscapeDismiss(editing, cancel, ESCAPE_PRIORITY.editor);
  return <div className={`editable-headline ${enabled ? "can-edit" : ""} ${editing ? "is-editing" : ""}`}>
    {enabled && !editing && <span className="headline-edit-hint">Click to edit headline</span>}
    <h1 key={editing ? "editing" : "viewing"} ref={editor} className="text-4xl font-bold leading-tight tracking-tight text-zinc-900" contentEditable={editing ? "plaintext-only" : false} suppressContentEditableWarning role={editing ? "textbox" : undefined} aria-label={editing ? "Headline content" : undefined} tabIndex={enabled ? 0 : undefined} onClick={start} onInput={(event) => setDraft(event.currentTarget.textContent ?? "")} onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || event.repeat) return;
      if (editing && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancel(); }
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (editing) keep(); else start(); }
    }}>{value}</h1>
    {editing && <div className="headline-edit-actions"><span>Edit copy</span><button type="button" onClick={cancel}><X size={13} />Cancel</button><button type="button" className="keep-edit" disabled={!draft.trim()} onClick={keep}><Check size={13} />Save</button></div>}
  </div>;
}
