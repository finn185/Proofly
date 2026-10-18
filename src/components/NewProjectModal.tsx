import { useEffect, useRef, useState } from "react";
import { ArrowRight, Globe, X } from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";

function suggestedName(value: string) {
  try { const hostname = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, ""); return hostname.split(".")[0].replace(/^./, (letter) => letter.toUpperCase()); } catch { return ""; }
}

export default function NewProjectModal({ isOpen, onClose, onCreateProject }: { isOpen: boolean; onClose: () => void; onCreateProject: (project: { name: string; websiteUrl: string; isCustom: boolean }) => void }) {
  const [url, setUrl] = useState(""); const [name, setName] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null); const composing = useRef(false);
  useEscapeDismiss(isOpen && !busy, onClose, ESCAPE_PRIORITY.modal);
  useEffect(() => { if (isOpen) { setError(""); const frame = requestAnimationFrame(() => input.current?.focus()); return () => cancelAnimationFrame(frame); } }, [isOpen]);
  if (!isOpen) return null;
  function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy || composing.current) return;
    const value = url.trim(); if (!value) { setError("Vui lòng nhập địa chỉ website."); input.current?.focus(); return; }
    try {
      const parsed = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port || !parsed.hostname || /\s/.test(value) || /^[a-z]+:/i.test(value) && !/^https?:\/\//i.test(value)) throw new Error("invalid URL");
      setBusy(true);
      const demo = ["studio-shoes.com", "www.studio-shoes.com"].includes(parsed.hostname);
      onCreateProject({ name: name.trim() || (demo ? "Studio Shoes" : suggestedName(parsed.href)), websiteUrl: demo ? "https://studio-shoes.com" : parsed.href, isCustom: !demo });
      onClose();
    } catch { setError("Nhập URL HTTPS công khai, không dùng cổng riêng hoặc thông tin đăng nhập. Ví dụ: https://example.com"); input.current?.focus(); } finally { setBusy(false); }
  }
  return <div className="project-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="project-dialog" role="dialog" aria-modal="true" aria-labelledby="new-project-heading" onKeyDown={(event) => {
      if (event.key !== "Tab") return; const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')); const first = buttons[0]; const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
      <header><span className="project-dialog-icon"><Globe size={21} /></span><div><h2 id="new-project-heading">Tạo dự án review</h2><p>Đặt tên và chọn website để bắt đầu.</p></div><button type="button" aria-label="Đóng tạo dự án" onClick={onClose}><X size={19} /></button></header>
      <form onSubmit={submit}>
        <label htmlFor="website-url">Địa chỉ website <span>*</span></label><input ref={input} id="website-url" type="text" inputMode="url" autoComplete="url" placeholder="https://example.com" value={url} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }} onChange={(event) => { const next = event.target.value; if (!name || name === suggestedName(url)) setName(suggestedName(next)); setUrl(next); setError(""); }} aria-invalid={!!error} aria-describedby={error ? "project-url-error" : undefined} />
        {error && <p id="project-url-error" className="project-dialog-error" role="alert">{error}</p>}
        <label htmlFor="project-name">Tên dự án</label><input id="project-name" maxLength={80} placeholder="Tên dự án của bạn" value={name} onChange={(event) => setName(event.target.value)} />
        <div className="project-quick-start"><span>Thử với dữ liệu mẫu</span><button type="button" onClick={() => { setUrl("https://studio-shoes.com"); setName("Studio Shoes"); setError(""); }}>Studio Shoes</button></div>
        <p className="project-preview-note">Nhập website HTTPS công khai hoặc chọn Studio Shoes để bắt đầu review.</p>
        <footer><button type="button" onClick={onClose}>Hủy</button><button type="submit" disabled={busy}>{busy ? "Đang mở…" : "Mở dự án"}<ArrowRight size={15} /></button></footer>
      </form>
    </section>
  </div>;
}
