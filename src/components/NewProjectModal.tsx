import { useEffect, useRef, useState } from "react";
import { X, Link2, Plus } from "lucide-react";
import { ESCAPE_PRIORITY, useEscapeDismiss } from "@/lib/useEscapeDismiss";
import { slugify, websiteUrl } from "@/workspace/store";
import "@/workspace/workspace.css";

function suggestedName(value: string) {
  try {
    const hostname = new URL(
      /^https?:\/\//i.test(value) ? value : `https://${value}`,
    ).hostname.replace(/^www\./, "");
    return hostname
      .split(".")[0]
      .replace(/^./, (letter) => letter.toUpperCase());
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
  onCreateProject: (project: {
    name: string;
    websiteUrl: string;
    isCustom: boolean;
    slug: string;
  }) => void;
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
      const previous = document.activeElement as HTMLElement | null;
      setUrl("");
      setName("");
      setSlug("");
      setSlugEdited(false);
      setError("");
      const frame = requestAnimationFrame(() => input.current?.focus());
      return () => {
        cancelAnimationFrame(frame);
        if (previous?.isConnected) previous.focus({ preventScroll: true });
      };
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
      const demo = ["storefront.saleor.io", "studio-shoes.com", "www.studio-shoes.com"].includes(
        parsed.hostname,
      );
      onCreateProject({
        name:
          name.trim() || (demo ? "Saleor Storefront" : suggestedName(parsed.href)),
        websiteUrl: demo ? "https://storefront.saleor.io/" : parsed.href,
        isCustom: !demo,
        slug: slugify(slug || name || (demo ? "saleor-storefront" : suggestedName(parsed.href))),
      });
      if (closeAfterCreate) onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create project. Please try again.",
      );
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="project-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="project-dialog project-dialog-stepper project-dialog-compact"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-heading"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              "button:not(:disabled),input:not(:disabled)",
            ),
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
          <span className="ws-feature-icon ws-tone-blue">
            <Plus size={27} />
          </span>
          <div>
            <h2 id="new-project-heading">Create New Project</h2>
            <p>Add your website to start collecting feedback.</p>
          </div>
          <button
            type="button"
            className="project-dialog-close"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="project-dialog-body">
          <form onSubmit={submit} className="project-dialog-form">
            <div className="project-field">
              <label htmlFor="project-url">Website URL</label>
              <div className="project-input-wrap">
                <Link2 size={18} className="project-input-icon" />
                <input
                  ref={input}
                  id="project-url"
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
                <p
                  id="project-url-error"
                  className="project-dialog-error"
                  role="alert"
                >
                  {error}
                </p>
              )}
              <small className="project-field-hint" style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "6px" }}>
                <span>No URL ready?</span>
                <button
                  type="button"
                  onClick={() => {
                    setUrl("https://storefront.saleor.io/");
                    setName("Saleor Storefront");
                    if (!slugEdited) setSlug("saleor-storefront");
                    setError("");
                  }}
                  style={{ color: "#0866F5", fontWeight: 600, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" }}
                >
                  Use Saleor Storefront sample
                </button>
              </small>
            </div>
            <div className="project-field">
              <label htmlFor="project-name">Project Name</label>
              <input
                id="project-name"
                maxLength={80}
                placeholder="Your website name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (!slugEdited) setSlug(slugify(event.target.value));
                }}
              />
              <small className="project-field-hint">
                Suggested from your website address. You can edit it.
              </small>
            </div>
            <div className="project-field">
              <label htmlFor="project-slug">Project Slug</label>
              <input
                id="project-slug"
                maxLength={60}
                value={slug}
                placeholder="your-project"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                title="Use lowercase letters, numbers and single hyphens."
                onChange={(event) => {
                  setSlug(event.target.value);
                  setSlugEdited(true);
                }}
              />
              <small className="project-field-hint">
                A unique identifier for your project.
              </small>
            </div>
            <footer className="project-footer">
              <button
                type="button"
                className="project-cancel-btn"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="project-submit-btn"
                disabled={busy}
              >
                {busy ? "Creating…" : "Create Project"}
              </button>
            </footer>
          </form>
        </div>
      </section>
    </div>
  );
}
