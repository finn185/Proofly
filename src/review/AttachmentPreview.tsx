import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { ESCAPE_PRIORITY, focusAfterDismiss, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import type { CommentAttachment } from "./types";

export default function AttachmentPreview({ attachment, onClose }: { attachment: CommentAttachment; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEscapeDismiss(true, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => focusAfterDismiss(previous?.isConnected ? previous : null);
  }, []);
  return createPortal(<div className="attachment-preview-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="attachment-preview" role="dialog" aria-modal="true" aria-label={`View image ${attachment.name}`} onKeyDown={(event) => {
      if (event.key === "Tab") { const links = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a,button")); const first = links[0]; const last = links[links.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } }
    }}>
      <header><strong>{attachment.name}</strong><a href={attachment.url} download={attachment.name}><Download size={15} />Download</a><button ref={closeButton} type="button" aria-label="Close preview" onClick={onClose}><X size={20} /></button></header><img src={attachment.url} alt={attachment.name} />
    </section>
  </div>, document.body);
}
