import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, MessageSquare, MousePointer2, X } from "lucide-react";

const COMMENTS = [
  { id: 1, x: "18%", y: "28%", author: "Sarah Chen", role: "Designer", text: "Can we tighten the spacing around this headline?", status: "Open" },
  { id: 2, x: "62%", y: "32%", author: "Minh Le", role: "Client", text: "Let's try a warmer tone for this product image.", status: "In progress" },
  { id: 3, x: "53%", y: "68%", author: "Daniel Kim", role: "Developer", text: "Price updated to match the product catalog.", status: "Resolved" },
];

export default function ProductPreview() {
  const [mode, setMode] = useState<"feedback" | "inspect">("feedback");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedComment = COMMENTS.find(comment => comment.id === selectedId);

  return (
    <div id="product-preview" className="product-preview">
      <div className="product-preview-toolbar">
        <span className="preview-workspace"><span className="preview-status-dot" /> Review workspace</span>
        <div className="preview-modes" aria-label="Preview mode">
          <button type="button" aria-pressed={mode === "feedback"} onClick={() => setMode("feedback")}><MessageSquare size={14} /> Feedback</button>
          <button type="button" aria-pressed={mode === "inspect"} onClick={() => setMode("inspect")}><MousePointer2 size={14} /> Inspect</button>
        </div>
        <Link to="/r/demo" className="preview-demo-link">Try live demo <ExternalLink size={13} /></Link>
      </div>
      <div className="product-preview-screen">
        <img
          src={mode === "feedback" ? "/assets/proofly/proofly-product-feedback-showcase.png" : "/assets/proofly/proofly-product-inspect-showcase.png"}
          alt={mode === "feedback" ? "Website review workspace with pinned feedback and a shared discussion panel" : "Website inspection workspace with text and style editing tools"}
          width={1672}
          height={941}
          loading="eager"
        />
        {mode === "feedback" && COMMENTS.map(comment => (
          <button key={comment.id} type="button" className={"preview-pin " + (selectedId === comment.id ? "is-selected" : "")} style={{ left: comment.x, top: comment.y }} aria-label={"View comment by " + comment.author} aria-pressed={selectedId === comment.id} onClick={() => setSelectedId(selectedId === comment.id ? null : comment.id)}>{comment.id}</button>
        ))}
        {mode === "feedback" && selectedComment && (
          <div className="preview-comment" role="region" aria-label={"Comment from " + selectedComment.author}>
            <div className="preview-comment-header"><span className="preview-comment-avatar">{selectedComment.author.charAt(0)}</span><div><strong>{selectedComment.author}</strong><span>{selectedComment.role}</span></div><button type="button" aria-label="Close comment" onClick={() => setSelectedId(null)}><X size={15} /></button></div>
            <p>{selectedComment.text}</p>
            <div className="preview-comment-meta"><span>Comment #{selectedComment.id}</span><span>{selectedComment.status}</span></div>
          </div>
        )}
      </div>
      <div className="product-preview-caption"><span>{mode === "feedback" ? "Click a numbered pin to explore the feedback." : "Preview how text and style proposals stay in context."}</span><span>Interactive product preview</span></div>
    </div>
  );
}
