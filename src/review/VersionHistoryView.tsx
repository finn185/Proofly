import { GitBranch } from "lucide-react";
import type { ReviewVersion } from "./types";
import type { VersionPage } from "./useVersions";

export default function VersionHistoryView({ version, captures, loading, error, onVersions }: {
  version?: ReviewVersion; captures: VersionPage[]; loading: boolean; error: string | null; onVersions: () => void;
}) {
  return <div className="version-history-view"><div className="version-history-content">
    <GitBranch size={30} /><h2>{loading ? "Loading review version…" : version ? `V${version.ordinal} — ${version.title}` : "Review version unavailable"}</h2>
    {error && <p role="alert" className="version-error">{error}</p>}
    {version ? <>
      <p>{version.state === "draft" ? "This draft is being prepared. Publish it to start a live review." : "This milestone is read-only. Its feedback and captured context are preserved."}</p>
      {version.notes && <blockquote>{version.notes}</blockquote>}
      <div className="version-history-empty"><strong>No saved screenshot for this version</strong><p>You can read feedback and baseline details. The current website is not a recording of this milestone.</p></div>
      {version.baselineError && <p role="alert" className="version-error">{version.baselineError}</p>}
      {version.connectionChanged && <p className="version-error">The project connection changed after this baseline. Capture the draft again or create a new version to continue reviewing.</p>}
      <dl><dt>State</dt><dd>{version.state}</dd><dt>Baseline</dt><dd>{version.baselineStatus.toLowerCase()}</dd><dt>Pages</dt><dd>{version.pageScope.join(", ")}</dd></dl>
      {captures.filter(page => page.version_id === version.id).map(page => <details key={page.page_path}><summary>{page.page_path} · {new Date(page.observed_at).toLocaleString()}</summary><p>Server response · HTTP {page.http_status}</p><p className="version-fingerprint">SHA-256: {page.fingerprint}</p></details>)}
    </> : !loading && <p>This version may still be preparing, or your review link does not grant access to it.</p>}
    <button type="button" className="version-primary" onClick={onVersions}>Open versions</button>
  </div></div>;
}
