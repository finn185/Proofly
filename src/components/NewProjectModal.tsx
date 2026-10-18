import { useEffect, useRef, useState } from "react";
import { Globe, X, Link2, Pencil, Loader2 } from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { slugify, websiteUrl } from "@/workspace/store";

function suggestedName(value: string) {
  try {
    const hostname = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, "");
    return hostname.split(".")[0].replace(/^./, (letter) => letter.toUpperCase());
  } catch {
    return "";
  }
}

export default function NewProjectModal({
  isOpen,
  onClose,
  onCreateProject,
  closeAfterCreate = true,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (project: { name: string; websiteUrl: string; isCustom: boolean; slug: string }) => void;
  closeAfterCreate?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);

  useEscapeDismiss(isOpen && !busy, onClose, ESCAPE_PRIORITY.modal);

  useEffect(() => {
    if (isOpen) {
      setUrl("");
      setName("");
      setSlug("");
      setSlugEdited(false);
      setError("");
      const frame = requestAnimationFrame(() => input.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || composing.current) return;
    const value = url.trim();
    if (!value) {
      setError("Please enter a website URL.");
      input.current?.focus();
      return;
    }
    try {
      const parsed = new URL(websiteUrl(value));
      setBusy(true);
      const demo = ["studio-shoes.com", "www.studio-shoes.com"].includes(parsed.hostname);
      onCreateProject({
        name: name.trim() || (demo ? "Studio Shoes" : suggestedName(parsed.href)),
        websiteUrl: demo ? "https://studio-shoes.com" : parsed.href,
        isCustom: !demo,
        slug: slugify(slug || name || suggestedName(parsed.href)),
      });
      if (closeAfterCreate) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create project. Please try again.");
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const currentDisplayTitle = name.trim() || suggestedName(url) || "Example";
  const currentDisplayHost = (() => {
    try {
      return new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).hostname;
    } catch {
      return url.trim() || "example.com";
    }
  })();

  return (
    <div
      className="project-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="project-dialog project-dialog-stepper"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-heading"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled)")
          );
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <header className="project-dialog-top">
          <h2 id="new-project-heading">Create a new project</h2>
          <button type="button" className="project-dialog-close" aria-label="Close modal" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="project-dialog-body">
          {/* Left Vertical Stepper */}
          <aside className="project-stepper">
            <div className="project-step is-active">
              <span className="project-step-num">1</span>
              <span className="project-step-label">Website URL</span>
            </div>
            <div className="project-step-line" />
            <div className="project-step">
              <span className="project-step-num">2</span>
              <span className="project-step-label">Project details</span>
            </div>
            <div className="project-step-line" />
            <div className="project-step">
              <span className="project-step-num">3</span>
              <span className="project-step-label">Create</span>
            </div>
          </aside>

          {/* Right Content Form */}
          <form className="project-form" onSubmit={submit}>
            <div className="project-form-header">
              <h3>Enter your website URL</h3>
              <p>We'll automatically suggest a project name and slug for you.</p>
            </div>

            <div className="project-field">
              <label htmlFor="website-url">Website URL</label>
              <div className="project-input-wrap">
                <Globe size={16} className="project-input-icon text-slate-400" />
                <input
                  ref={input}
                  id="website-url"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  placeholder="https://example.com"
                  value={url}
                  onCompositionStart={() => {
                    composing.current = true;
                  }}
                  onCompositionEnd={() => {
                    composing.current = false;
                  }}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (!name || name === suggestedName(url)) {
                      setName(suggestedName(next));
                      if (!slugEdited) setSlug(slugify(suggestedName(next)));
                    }
                    setUrl(next);
                    setError("");
                  }}
                  aria-invalid={!!error}
                  aria-describedby={error ? "project-url-error" : undefined}
                />
              </div>
              {error && (
                <p id="project-url-error" className="project-dialog-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            {/* Live detection preview card */}
            <div className="project-detection-card">
              <div className="project-detection-status">
                <Loader2 size={13} className="animate-spin text-[#087BFF]" />
                <span>Detecting website...</span>
              </div>
              <div className="project-detection-preview">
                <div className="project-detection-thumbnail">
                  <div className="project-thumb-bar"><i /><i /><i /></div>
                  <div className="project-thumb-content">
                    <span>Preview</span>
                    <small>{currentDisplayHost}</small>
                  </div>
                </div>
                <div className="project-detection-meta">
                  <h4>{currentDisplayTitle}</h4>
                  <p>https://{currentDisplayHost}</p>
                </div>
                <button
                  type="button"
                  className="project-detection-edit"
                  onClick={() => input.current?.focus()}
                  title="Edit URL"
                >
                  <Pencil size={14} />
                </button>
              </div>
            </div>

            {/* Name and Slug 2-col row */}
            <div className="project-row-2col">
              <div className="project-field">
                <label htmlFor="project-name">Project Name</label>
                <input
                  id="project-name"
                  maxLength={80}
                  placeholder="Example"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (!slugEdited) setSlug(slugify(event.target.value));
                  }}
                />
              </div>

              <div className="project-field">
                <label htmlFor="project-slug">Project Slug</label>
                <div className="project-input-wrap">
                  <Link2 size={15} className="project-input-icon text-slate-400" />
                  <input
                    id="project-slug"
                    maxLength={60}
                    value={slug}
                    placeholder="example"
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    title="Use lowercase letters, numbers and single hyphens."
                    onChange={(event) => {
                      setSlug(event.target.value);
                      setSlugEdited(true);
                    }}
                  />
                </div>
                <small className="project-field-hint">This will be used to identify your project internally.</small>
              </div>
            </div>


            <footer className="project-footer">
              <button type="button" className="project-cancel-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="project-submit-btn" disabled={busy}>
                {busy ? "Creating…" : "Create Project"}
              </button>
            </footer>
          </form>
        </div>
      </section>
    </div>
  );
}
