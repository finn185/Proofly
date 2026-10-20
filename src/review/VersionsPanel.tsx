import { useState } from "react";
import { Check, CheckCircle2, CircleDot, Copy, Archive, Lock, MoreHorizontal, Pencil, Plus, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import type { Issue, ReviewVersion } from "./types";
import { type useVersions, type VersionForm, versionError } from "./useVersions";

type VersionStore = ReturnType<typeof useVersions>;

const STATE_BADGE: Record<ReviewVersion["state"], { label: string; className: string }> = {
  "in-review": { label: "In Review", className: "is-live" },
  draft: { label: "Draft", className: "is-draft" },
  closed: { label: "Closed", className: "is-closed" },
  archived: { label: "Archived", className: "is-archived" },
};

export default function VersionsPanel({
  store,
  issues,
  onSelect,
  onClose,
}: {
  store: VersionStore;
  issues: Issue[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<ReviewVersion | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ version: ReviewVersion; action: "publish" | "close" | "archive" } | null>(null);
  const [carryIds, setCarryIds] = useState<string[]>([]);
  const [carryTarget, setCarryTarget] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, success?: string) {
    setError(null);
    setMessage(null);
    try {
      await action();
      if (success) {
        setMessage(success);
        window.setTimeout(() => setMessage((prev) => (prev === success ? null : prev)), 3000);
      }
    } catch (failure) {
      setError(versionError(failure));
    }
  }

  async function copy(version: ReviewVersion) {
    const url = new URL(window.location.href);
    url.searchParams.set("version", version.id);
    url.searchParams.delete("approval");
    url.searchParams.delete("issue");
    url.searchParams.delete("issueId");
    if (version.id !== store.selectedId) url.searchParams.delete("grant");
    await navigator.clipboard.writeText(url.href);
  }

  return (
    <section className="review-panel versions-panel" aria-label="Versions">
      <header className="feedback-header versions-header">
        <h2>Versions</h2>
        <span className="panel-count">{store.versions.length}</span>
        {store.canManage && !editing && (
          <button
            type="button"
            className="feedback-create"
            disabled={store.busy}
            onClick={() => {
              setEditing("new");
              setError(null);
            }}
          >
            <Plus size={13} />
            New version
          </button>
        )}
        <button
          type="button"
          className="panel-icon-button ml-auto"
          aria-label="Close versions"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      <div className="versions-body">
        {store.loading && <p role="status" className="versions-empty-text">Loading versions…</p>}

        {(error || store.error) && (
          <div role="alert" className="version-error">
            <span>{error || store.error}</span>
            <button type="button" onClick={() => void store.refresh()}>Retry</button>
          </div>
        )}

        {message && (
          <p role="status" className="version-success">
            <Check size={13} />
            {message}
          </p>
        )}

        {editing && (
          <VersionEditor
            key={editing === "new" ? "new" : editing.id}
            version={editing === "new" ? undefined : editing}
            pages={store.pages}
            busy={store.busy}
            onCancel={() => setEditing(null)}
            onSave={async (form, requestId) => {
              const id =
                editing === "new"
                  ? await store.create(form, requestId)
                  : (await store.change(editing, "edit", form), editing.id);
              setEditing(null);
              onSelect(id);
              setMessage("Version saved.");
            }}
          />
        )}

        {!store.loading && !store.versions.length && (
          <p className="versions-empty-text">No versions yet. Create a version to track review rounds.</p>
        )}

        {store.versions.map((version) => {
          const isSelected = store.selectedId === version.id;
          const feedback = issues.filter((issue) => issue.versionId === version.id);
          const openCount = feedback.filter((i) => i.status !== "done").length;
          const resolvedCount = feedback.length - openCount;
          const eligible = issues.filter(
            (issue) =>
              issue.versionId !== version.id &&
              issue.status !== "done" &&
              version.pageScope.includes(issue.pagePath) &&
              !feedback.some((copyItem) => copyItem.sourceIssueId === issue.id)
          );
          const badge = version.isCurrent
            ? { label: "Current", className: "is-current" }
            : STATE_BADGE[version.state];

          return (
            <article
              key={version.id}
              className={cn("version-card", isSelected && "is-selected")}
            >
              <div className="version-card-top">
                <button
                  type="button"
                  className="version-select"
                  onClick={() => onSelect(version.id)}
                  aria-pressed={isSelected}
                >
                  <span className={cn("version-ordinal", isSelected && "is-selected")}>
                    V{version.ordinal}
                  </span>
                  <strong className="version-title">{version.title}</strong>
                </button>

                <span className={cn("version-badge", badge.className)}>{badge.label}</span>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="panel-icon-button version-menu-trigger"
                    aria-label={`Actions for V${version.ordinal}`}
                  >
                    <MoreHorizontal size={15} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem
                      onSelect={() => void run(() => copy(version), "Version link copied.")}
                    >
                      <Copy size={14} />
                      Copy link
                    </DropdownMenuItem>

                    {store.canManage && (
                      <>
                        <DropdownMenuItem onSelect={() => setEditing(version)}>
                          <Pencil size={14} />
                          Edit details
                        </DropdownMenuItem>

                        {version.state === "draft" && (
                          <>
                            {eligible.length > 0 && (
                              <DropdownMenuItem
                                onSelect={() => {
                                  setCarryTarget(version.id);
                                  setCarryIds([]);
                                }}
                              >
                                <Sparkles size={14} />
                                Carry open feedback ({eligible.length})
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onSelect={() => setConfirm({ version, action: "publish" })}
                            >
                              <Send size={14} />
                              Publish version
                            </DropdownMenuItem>
                          </>
                        )}

                        {version.state === "in-review" && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => setConfirm({ version, action: "close" })}
                            >
                              <Lock size={14} />
                              Complete & close
                            </DropdownMenuItem>
                          </>
                        )}

                        {(version.state === "closed" || version.state === "draft") && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-rose-600 focus:text-rose-700"
                              onSelect={() => setConfirm({ version, action: "archive" })}
                            >
                              <Archive size={14} />
                              Archive
                            </DropdownMenuItem>
                          </>
                        )}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div
                className="version-card-body"
                onClick={() => onSelect(version.id)}
                role="presentation"
              >
                {version.notes && <p className="version-notes">{version.notes}</p>}

                <div className="version-stats">
                  <span className="version-stat-feedback">
                    {openCount > 0 ? (
                      <>
                        <CircleDot size={12} className="text-amber-500 shrink-0" />
                        <b>{openCount} open</b>
                        {resolvedCount > 0 && <span className="text-zinc-400">· {resolvedCount} done</span>}
                      </>
                    ) : feedback.length > 0 ? (
                      <>
                        <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                        <b className="text-emerald-700">All {resolvedCount} resolved</b>
                      </>
                    ) : (
                      <span className="text-zinc-400">No feedback</span>
                    )}
                  </span>

                  <span className="version-stat-author">
                    {version.createdBy} · {version.createdAt}
                  </span>
                </div>
              </div>

              {carryTarget === version.id && (
                <fieldset className="version-carry">
                  <legend>Copy open feedback to V{version.ordinal}</legend>
                  <div className="version-carry-list">
                    {eligible.map((issue) => (
                      <label key={issue.id}>
                        <input
                          type="checkbox"
                          checked={carryIds.includes(issue.id)}
                          onChange={(e) =>
                            setCarryIds((ids) =>
                              e.target.checked
                                ? [...ids, issue.id]
                                : ids.filter((id) => id !== issue.id)
                            )
                          }
                        />
                        <span>
                          <b>{issue.code}</b> {issue.title}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="version-actions">
                    <button
                      type="button"
                      className="version-primary"
                      disabled={store.busy || !carryIds.length}
                      onClick={() =>
                        void run(async () => {
                          const count = await store.carry(version, carryIds);
                          setCarryTarget(null);
                          setMessage(`${count} feedback copied.`);
                        })
                      }
                    >
                      Copy ({carryIds.length})
                    </button>
                    <button type="button" onClick={() => setCarryTarget(null)}>
                      Cancel
                    </button>
                  </div>
                </fieldset>
              )}

              {confirm?.version.id === version.id && (
                <div className="version-confirm" role="group" aria-label="Confirm version action">
                  <p>
                    {confirm.action === "publish"
                      ? `Make V${version.ordinal} the active review version?`
                      : confirm.action === "close"
                        ? `Mark V${version.ordinal} as completed (read-only)?`
                        : `Archive V${version.ordinal}?`}
                  </p>
                  <div className="version-actions">
                    <button
                      type="button"
                      className="version-primary"
                      disabled={store.busy}
                      onClick={() =>
                        void run(async () => {
                          await store.change(confirm.version, confirm.action);
                          setConfirm(null);
                        }, "Version updated.")
                      }
                    >
                      Confirm
                    </button>
                    <button type="button" disabled={store.busy} onClick={() => setConfirm(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function VersionEditor({
  version,
  pages,
  busy,
  onCancel,
  onSave,
}: {
  version?: ReviewVersion;
  pages: string[];
  busy: boolean;
  onCancel: () => void;
  onSave: (form: VersionForm, requestId: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(version?.title || "");
  const [notes, setNotes] = useState(version?.notes || "");
  const [scope] = useState(version?.pageScope || (pages.length ? pages : ["/"]));
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="version-editor"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        try {
          await onSave({ title: title.trim(), notes: notes.trim(), pages: scope }, requestId);
        } catch (failure) {
          setError(versionError(failure));
        }
      }}
      onChange={() => setRequestId(crypto.randomUUID())}
    >
      <h3>{version ? `Edit V${version.ordinal}` : "New version"}</h3>
      <label>
        <span>Title</span>
        <input
          autoFocus
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Client revisions, Pre-launch QA"
        />
      </label>
      <label>
        <span>Summary (optional)</span>
        <textarea
          maxLength={5000}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What changed in this round?"
        />
      </label>
      {error && (
        <p role="alert" className="version-error">
          {error}
        </p>
      )}
      <div className="version-actions">
        <button
          className="version-primary"
          disabled={busy || !title.trim()}
          type="submit"
        >
          {busy ? "Saving…" : version ? "Save changes" : "Create version"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
