import { ActivityFeed } from "./ActivityFeed";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Folder,
  Globe,
  LayoutDashboard,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Pin,
  Trash2,
  X,
  Loader2,
  Users,
  UserPlus,
  Shield,
  Crown,
  FileText,
  CheckCircle2,
  Layers,
  Link2,
  Mail,
  Edit3,
  Eye,
  Upload,
  Image,
} from "lucide-react";
import { uploadImage } from "@/lib/upload";
import { useAuth } from "@/lib/AuthContext";
import {
  dateLabel,
  cleanCheckMessageString,
  deleteProject,
  projectIssues,
  shareUrl,
  updateProject,
  updateProjectAccess,
  toggleProjectPin,
  useProjectProbes,
  useWorkspace,
  websiteUrl,
  fetchProjectMembersFromSupabase,
  fetchProjectById,
  fetchIssuesForProject,
  addProjectMember,
  removeProjectMember,
  updateProjectMemberRole,
  getProjectRole,
  canManageProject,
  canManageMembers,
  canDeleteProject,
  type Project,
  type ProjectMember,
} from "./store";
import type { Issue } from "@/review/types";
import "./workspace.css";
import ProjectThumbnail from "./ProjectThumbnail";
import {
  ActionItem,
  ActionMenu,
  Avatar,
  AvatarStack,
  Badge,
  Shell,
  statusLabels,
} from "./WorkspaceUI";
import { ProjectIssuesTab } from "./FeedbackViews";
import { ProjectPagesTab, projectRoutes } from "./ProjectPages";
export { WorkspaceDashboard } from "./ProjectsHub";

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ws-empty-clean">
      <div className="ws-empty-icon-wrap">
        <Folder size={26} />
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      className="ws-dialog-premium"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <header className="ws-dialog-hdr">
        <h2 id={headingId}>{title}</h2>
        <button
          className="ws-dialog-close-btn"
          onClick={close}
          aria-label="Close dialog"
        >
          <X size={16} />
        </button>
      </header>
      <div className="ws-dialog-content">{children}</div>
    </dialog>
  );
}

function CopyLink({ project }: { project: Project }) {
  const [copied, setCopied] = useState(false);
  const link = shareUrl(project);

  return (
    <div className="ws-copy-field">
      <input
        aria-label="Review link"
        readOnly
        value={link}
        placeholder="Review link revoked"
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        className="ws-copy-btn-action"
        disabled={!project.token}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {
            alert("Could not copy link automatically.");
          }
        }}
      >
        {copied ? (
          <>
            <Check size={13} /> Copied
          </>
        ) : (
          <>
            <Copy size={16} /> Copy Link
          </>
        )}
      </button>
    </div>
  );
}

function ReviewLink({
  project,
  onError,
}: {
  project: Project;
  onError: (message: string) => void;
}) {
  const { user } = useAuth();
  const { members } = useWorkspace();
  const userRole = getProjectRole(project, members, user?.id, user?.email);
  const canManage = canManageProject(userRole);
  const [action, setAction] = useState<"rotate" | "revoke" | null>(null);
  const [updatingAccess, setUpdatingAccess] = useState(false);

  return (
    <section className="ws-card-clean ws-review-link-card">
      <div
        className="ws-review-link-heading"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 240, flex: 1 }}>
          <span className="ws-feature-icon ws-tone-purple" style={{ flexShrink: 0 }}>
            <Link2 size={24} />
          </span>
          <div>
            <h3>Review Link</h3>
            <p>
              {project.isPrivate
                ? "Private review link restricted to invited team members."
                : "Anyone with this link can leave visual feedback."}
            </p>
          </div>
        </div>
        <button
          className="ws-link-access"
          role="switch"
          aria-checked={!!project.token}
          disabled={updatingAccess || !canManage}
          style={{ flexShrink: 0, maxWidth: "100%", margin: 0 }}
          onClick={() => {
            if (!canManage) return;
            setAction(project.token ? "revoke" : "rotate");
          }}
        >
          <Globe size={20} />
          <span>
            Link access
            <small>
              {project.token
                ? project.isPrivate
                  ? "Private (Team only)"
                  : "Public (Anyone can comment)"
                : "Review link disabled"}
            </small>
          </span>
          <i className={project.token ? "is-on" : ""} />
        </button>
      </div>

      {/* Privacy Mode Selector */}
      <div
        style={{
          marginTop: 14,
          marginBottom: 14,
          padding: "12px 14px",
          background: project.isPrivate ? "#F8FAFC" : "#F0FDF4",
          border: `1px solid ${project.isPrivate ? "#E2E8F0" : "#BBF7D0"}`,
          borderRadius: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {project.isPrivate ? (
            <Shield size={18} style={{ color: "#64748B", flexShrink: 0 }} />
          ) : (
            <Globe size={18} style={{ color: "#16A34A", flexShrink: 0 }} />
          )}
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: project.isPrivate ? "#1E293B" : "#15803D",
              }}
            >
              {project.isPrivate
                ? "Private Project (Team & Invited Only)"
                : "Public Link (Anyone with link)"}
            </div>
            <div style={{ fontSize: 12, color: "#64748B" }}>
              {project.isPrivate
                ? "Restricted to members invited to this project or workspace."
                : "Anyone who has the review link can view and drop comments without logging in."}
            </div>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            className="ws-sub-btn"
            style={{
              fontSize: 12,
              padding: "5px 12px",
              whiteSpace: "nowrap",
              borderColor: project.isPrivate ? "#CBD5E1" : "#86EFAC",
              backgroundColor: "#FFFFFF",
            }}
            disabled={updatingAccess}
            onClick={async () => {
              setUpdatingAccess(true);
              try {
                await updateProjectAccess(project.id, { isPrivate: !project.isPrivate });
              } catch {
                onError("Could not update privacy setting.");
              } finally {
                setUpdatingAccess(false);
              }
            }}
          >
            {project.isPrivate ? "Switch to Public" : "Make Private"}
          </button>
        )}
      </div>

      <CopyLink project={project} />
      {project.token && (
        <div className="ws-share-shortcuts">
          <Link to={`/r/${project.token}`}>
            <MessageSquare size={24} />
            <span>
              <strong>Open Review Portal</strong>
            </span>
            <ChevronRight size={16} />
          </Link>
          <a
            href={`mailto:?subject=${encodeURIComponent(`Review ${project.name}`)}&body=${encodeURIComponent(shareUrl(project))}`}
          >
            <Mail size={24} />
            <span>
              <strong>Email to Clients</strong>
            </span>
            <ChevronRight size={16} />
          </a>
        </div>
      )}
      {canManage && (
        <div className="ws-card-btn-row">
          <button
            type="button"
            className="ws-sub-btn"
            onClick={() => setAction("rotate")}
          >
            <RefreshCw size={12} />
            {project.token ? "Rotate link" : "Create new link"}
          </button>
        </div>
      )}

      {action && (
        <Dialog
          title={
            action === "rotate" ? "Rotate review link?" : "Revoke review link?"
          }
          close={() => { if (!updatingAccess) setAction(null); }}
        >
          <p>
            {action === "rotate"
              ? "A new share link will be generated. The old review URL will stop working."
              : "Reviewers will no longer be able to open this website feedback portal."}
          </p>
          <div className="ws-dialog-footer">
            <button className="ws-sub-btn" disabled={updatingAccess} onClick={() => setAction(null)}>
              Cancel
            </button>
            <button
              className={`ws-btn-primary ${action === "revoke" ? "is-danger" : ""}`}
              disabled={updatingAccess}
              onClick={async () => {
                setUpdatingAccess(true);
                try {
                  const oldTokens = project.previousTokens || [];
                  const nextPrevious =
                    project.token && !oldTokens.includes(project.token)
                      ? [...oldTokens, project.token]
                      : oldTokens;
                  await updateProjectAccess(project.id, {
                    token:
                      action === "revoke"
                        ? null
                        : crypto.randomUUID().replace(/-/g, ""),
                    previousTokens: nextPrevious,
                  });
                  setAction(null);
                } catch {
                  onError("Could not update review link.");
                } finally {
                  setUpdatingAccess(false);
                }
              }}
            >
              {updatingAccess ? "Saving…" : `Confirm ${action}`}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function LiveStatus({
  project,
  onError,
}: {
  project: Project;
  onError: (message: string) => void;
}) {
  const isProbing = project.status === "PROBING";

  return (
    <section className="ws-card-clean">
      <div className="ws-card-flex-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Globe size={15} style={{ color: "#087BFF" }} />
          <h3 className="ws-card-clean-title">Live status</h3>
        </div>
        <Badge value={project.status} />
      </div>

      <p className="ws-status-desc-text">
        {isProbing
          ? "Checking if your website supports live review..."
          : cleanCheckMessageString(project.checkMessage) ||
            (project.status === "READY"
              ? "Your website is ready for live review."
              : "Update the website URL or retry the check.")}
      </p>

      {project.checkedAt && (
        <span className="ws-last-checked-label">
          Last checked: {dateLabel(project.checkedAt)}
        </span>
      )}

      <button
        type="button"
        className="ws-sub-btn ws-btn-block"
        disabled={isProbing || project.archived}
        onClick={() => {
          try {
            updateProject(project.id, { status: "PROBING", checkMessage: "" });
          } catch {
            onError("Could not save the check request.");
          }
        }}
      >
        <RefreshCw
          size={12}
          className={isProbing ? "animate-spin text-[#087BFF]" : ""}
        />
        {project.status === "TEMPORARY_ERROR"
          ? "Retry check"
          : isProbing
            ? "Checking…"
            : "Recheck"}
      </button>
    </section>
  );
}

function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  itemLabel = "items",
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  itemLabel?: string;
  onPageChange: (page: number) => void;
}) {
  if (totalItems <= 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  const pages: (number | "...")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (currentPage > 3) pages.push("...");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  return (
    <nav className="ws-pagination" aria-label={`${itemLabel} pagination`}>
      <div className="ws-pagination-info">
        Showing{" "}
        <strong>
          {startItem}–{endItem}
        </strong>{" "}
        of <strong>{totalItems}</strong> {itemLabel}
      </div>

      <div className="ws-pagination-controls">
        <button
          type="button"
          className="ws-pagination-btn"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
          <span>Prev</span>
        </button>

        <div className="ws-pagination-pages">
          {pages.map((p, idx) =>
            p === "..." ? (
              <span
                key={`dots-${idx}`}
                className="ws-pagination-page is-ellipsis"
              >
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={`ws-pagination-page ${p === currentPage ? "is-active" : ""}`}
                aria-label={`Page ${p}`}
                aria-current={p === currentPage ? "page" : undefined}
                onClick={() => onPageChange(p as number)}
              >
                {p}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          className="ws-pagination-btn"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}

/* Screen 1: Dashboard / Ticket View matching user reference */
/* Modern High-Precision SVG Donut Chart with Segment Gaps & Hover States */
interface DonutSegment {
  id: string;
  label: string;
  count: number;
  color: string;
  bgTint: string;
}

function ModernDonutChart({
  total,
  segments,
  title = "Projects",
  onSelectSegment,
}: {
  total: number;
  segments: DonutSegment[];
  title?: string;
  onSelectSegment?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);

  const size = 136;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;

  const nonZeroSegments = segments.filter((s) => s.count > 0);
  const totalCount = Math.max(
    1,
    nonZeroSegments.reduce((sum, s) => sum + s.count, 0),
  );
  const gapAngle = nonZeroSegments.length > 1 ? 3 : 0;
  const totalGapLength =
    (gapAngle / 360) * circumference * nonZeroSegments.length;
  const availableCircumference = circumference - totalGapLength;

  let currentOffset = 0;
  const computedSegments = nonZeroSegments.map((seg) => {
    const fraction = seg.count / totalCount;
    const strokeDash = fraction * availableCircumference;
    const strokeGap = circumference - strokeDash;
    const offset = currentOffset;
    currentOffset -= strokeDash + (gapAngle / 360) * circumference;
    return {
      ...seg,
      percentage: Math.round((seg.count / totalCount) * 100),
      strokeDash,
      strokeGap,
      offset,
    };
  });

  const activeSegmentData = segments.find((s) => s.id === hovered);

  return (
    <div className="ws-donut-modern-wrap">
      <div className="ws-donut-svg-container">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="ws-donut-modern-svg"
          style={{ transform: "rotate(-90deg)" }}
        >
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={strokeWidth}
          />
          {computedSegments.map((seg) => {
            const isHovered = hovered === seg.id;
            const isDimmed = hovered !== null && !isHovered;
            return (
              <circle
                key={seg.id}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? strokeWidth + 2.5 : strokeWidth}
                strokeDasharray={`${seg.strokeDash} ${seg.strokeGap}`}
                strokeDashoffset={seg.offset}
                strokeLinecap="round"
                className="ws-donut-slice"
                style={{
                  opacity: isDimmed ? 0.35 : 1,
                  transition: "all 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
                  cursor: "pointer",
                  filter: isHovered
                    ? `drop-shadow(0 0 6px ${seg.color}66)`
                    : "none",
                }}
                onMouseEnter={() => setHovered(seg.id)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectSegment?.(seg.id)}
              />
            );
          })}
        </svg>

        <div className="ws-donut-center-metric">
          {activeSegmentData ? (
            <>
              <span
                className="ws-donut-val"
                style={{ color: activeSegmentData.color }}
              >
                {activeSegmentData.count}
              </span>
              <span className="ws-donut-sub-active">
                {activeSegmentData.label}
              </span>
            </>
          ) : (
            <>
              <span className="ws-donut-val">{total}</span>
              <span className="ws-donut-sub">{title}</span>
            </>
          )}
        </div>
      </div>

      <div className="ws-donut-modern-legend">
        {segments.map((seg) => {
          const isHovered = hovered === seg.id;
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div
              key={seg.id}
              className={`ws-donut-legend-row ${isHovered ? "is-hovered" : ""}`}
              onMouseEnter={() => setHovered(seg.id)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectSegment?.(seg.id)}
            >
              <div className="ws-legend-left">
                <span
                  className="ws-legend-dot"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="ws-legend-name">{seg.label}</span>
              </div>
              <div className="ws-legend-right">
                <span className="ws-legend-count">{seg.count}</span>
                <span
                  className="ws-legend-pct"
                  style={{ backgroundColor: seg.bgTint || "#F1F5F9" }}
                >
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Issues by Status Widget with 7-Day Resolution Velocity */
function IssuesByStatusWidget({
  totalIssues,
  newCount,
  inProgressCount,
  inReviewCount,
  doneCount,
  activeFilter,
  onToggleFilter,
}: {
  totalIssues: number;
  newCount: number;
  inProgressCount: number;
  inReviewCount: number;
  doneCount: number;
  activeFilter: string | null;
  onToggleFilter: (filter: string) => void;
}) {
  const resolvedPct =
    totalIssues > 0 ? Math.round((doneCount / totalIssues) * 100) : 50;

  const weeklyData = [
    { day: "Mon", newIssues: 2, resolved: 3 },
    { day: "Tue", newIssues: 4, resolved: 2 },
    { day: "Wed", newIssues: 3, resolved: 4 },
    { day: "Thu", newIssues: 5, resolved: 3 },
    { day: "Fri", newIssues: 3, resolved: 5 },
    { day: "Sat", newIssues: 1, resolved: 2 },
    { day: "Sun", newIssues: 2, resolved: 3 },
  ];

  return (
    <div className="ws-dash-chart-card">
      <div className="ws-dash-card-header-flex">
        <h3 className="ws-dash-card-title">Issues by Status</h3>
        <div className="ws-velocity-badge" title="Overall Resolution Rate">
          <CheckCircle2 size={13} className="text-[#10B981]" />
          <span>{resolvedPct}% Resolved</span>
        </div>
      </div>

      <div className="ws-status-progress-track">
        <div
          className="ws-prog-seg ws-prog-new"
          style={{
            width: `${totalIssues > 0 ? (newCount / totalIssues) * 100 : 25}%`,
          }}
          title={`New: ${newCount}`}
        />
        <div
          className="ws-prog-seg ws-prog-progress"
          style={{
            width: `${totalIssues > 0 ? (inProgressCount / totalIssues) * 100 : 25}%`,
          }}
          title={`In Progress: ${inProgressCount}`}
        />
        <div
          className="ws-prog-seg ws-prog-review"
          style={{
            width: `${totalIssues > 0 ? (inReviewCount / totalIssues) * 100 : 25}%`,
          }}
          title={`In Review: ${inReviewCount}`}
        />
        <div
          className="ws-prog-seg ws-prog-done"
          style={{
            width: `${totalIssues > 0 ? (doneCount / totalIssues) * 100 : 25}%`,
          }}
          title={`Done: ${doneCount}`}
        />
      </div>

      <div className="ws-dash-pills-row">
        <button
          type="button"
          className={`ws-dash-status-pill ${activeFilter === "new" ? "is-active" : ""}`}
          onClick={() => onToggleFilter("new")}
        >
          <span
            className="ws-dash-pill-dot"
            style={{ backgroundColor: "#087BFF" }}
          />
          <span>New</span>
          <strong>{newCount}</strong>
        </button>

        <button
          type="button"
          className={`ws-dash-status-pill ${activeFilter === "in-progress" ? "is-active" : ""}`}
          onClick={() => onToggleFilter("in-progress")}
        >
          <span
            className="ws-dash-pill-dot"
            style={{ backgroundColor: "#F59E0B" }}
          />
          <span>In Progress</span>
          <strong>{inProgressCount}</strong>
        </button>

        <button
          type="button"
          className={`ws-dash-status-pill ${activeFilter === "in-review" ? "is-active" : ""}`}
          onClick={() => onToggleFilter("in-review")}
        >
          <span
            className="ws-dash-pill-dot"
            style={{ backgroundColor: "#8B5CF6" }}
          />
          <span>In Review</span>
          <strong>{inReviewCount}</strong>
        </button>

        <button
          type="button"
          className={`ws-dash-status-pill ${activeFilter === "done" ? "is-active" : ""}`}
          onClick={() => onToggleFilter("done")}
        >
          <span
            className="ws-dash-pill-dot"
            style={{ backgroundColor: "#10B981" }}
          />
          <span>Done</span>
          <strong>{doneCount}</strong>
        </button>
      </div>

      <div className="ws-velocity-section">
        <div className="ws-velocity-top">
          <span className="ws-velocity-title">7-Day Resolution Velocity</span>
          <div className="ws-velocity-legend-micro">
            <span className="ws-micro-legend-item">
              <i style={{ backgroundColor: "#087BFF" }} /> Reported
            </span>
            <span className="ws-micro-legend-item">
              <i style={{ backgroundColor: "#10B981" }} /> Resolved
            </span>
          </div>
        </div>

        <div className="ws-velocity-bars">
          {weeklyData.map((w) => (
            <div
              key={w.day}
              className="ws-velocity-col"
              title={`${w.day}: ${w.newIssues} reported, ${w.resolved} resolved`}
            >
              <div className="ws-bar-pair">
                <div
                  className="ws-bar-rep"
                  style={{
                    height: `${Math.min(38, Math.max(6, w.newIssues * 7))}px`,
                  }}
                />
                <div
                  className="ws-bar-res"
                  style={{
                    height: `${Math.min(38, Math.max(6, w.resolved * 7))}px`,
                  }}
                />
              </div>
              <span className="ws-velocity-day-label">{w.day}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Figma / Linear Pro Issues Table matching user reference */
/* Dashboard Bottom Projects Table Card */
function DashboardProjectsTable({
  projects,
  allIssues,
  search,
  onSearchChange,
  filterLiveStatus,
  onFilterLiveStatusChange,
  sortBy,
  onSortByChange,
}: {
  projects: Project[];
  allIssues: Issue[];
  search: string;
  onSearchChange: (s: string) => void;
  filterLiveStatus: string;
  onFilterLiveStatusChange: (s: string) => void;
  sortBy: "newest" | "oldest" | "issues";
  onSortByChange: (s: any) => void;
}) {
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 4;

  const totalPages = Math.max(1, Math.ceil(projects.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paged = projects.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  return (
    <div className="ws-dash-projects-card">
      <div className="ws-dash-projects-top">
        <h3 className="ws-dash-card-title">Projects</h3>

        <div className="ws-dash-filters-group">
          <div className="ws-toolbar-search" style={{ width: 220 }}>
            <Search size={14} />
            <input
              placeholder="Search projects..."
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setCurrentPage(1);
              }}
            />
            {search && (
              <button type="button" onClick={() => onSearchChange("")}>
                <X size={12} />
              </button>
            )}
          </div>

          <select
            className="ws-dash-select"
            value={filterLiveStatus}
            onChange={(e) => {
              onFilterLiveStatusChange(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="ALL">All Live Status</option>
            <option value="READY">Ready</option>
            <option value="PROBING">Probing</option>
            <option value="TEMPORARY_ERROR">Temp. Error</option>
            <option value="UNSUPPORTED">Unsupported</option>
          </select>

          <select
            className="ws-dash-select"
            value={sortBy}
            onChange={(e) => {
              onSortByChange(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="newest">⇅ Newest first</option>
            <option value="oldest">⇅ Oldest first</option>
            <option value="issues">⇅ Most issues</option>
          </select>
        </div>
      </div>

      <div className="ws-dash-table-wrap">
        <table className="ws-dash-table">
          <thead>
            <tr>
              <th>Project</th>
              <th>Issues</th>
              <th>Live Status</th>
              <th>Last Updated</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  style={{
                    textAlign: "center",
                    padding: "36px 16px",
                    color: "#64748B",
                  }}
                >
                  No projects found matching the filter criteria.
                </td>
              </tr>
            ) : (
              paged.map((p) => {
                const pIssues = projectIssues(allIssues, p.id);
                const newI = pIssues.filter(
                  (i) => i.status === "new" || i.status === "reopened",
                ).length;
                const progI = pIssues.filter(
                  (i) => i.status === "in-progress",
                ).length;
                const reviewI = pIssues.filter(
                  (i) => i.status === "in-review",
                ).length;
                const doneI = pIssues.filter((i) => i.status === "done").length;

                return (
                  <tr key={p.id}>
                    <td>
                      <div className="ws-dash-proj-cell">
                        <div className="ws-dash-proj-thumb">
                          {p.name.charAt(0)}
                        </div>
                        <div className="ws-dash-proj-meta">
                          <Link
                            to={`/projects/${p.id}`}
                            className="ws-dash-proj-title"
                          >
                            {p.name}
                          </Link>
                          <span className="ws-dash-proj-url">
                            {p.websiteUrl}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="ws-issues-count-cell">
                        <span style={{ fontWeight: 700, fontSize: 13 }}>
                          {pIssues.length}
                        </span>
                        <div className="ws-issues-dots">
                          {newI > 0 && (
                            <i
                              style={{ backgroundColor: "#087BFF" }}
                              title={`${newI} New`}
                            />
                          )}
                          {progI > 0 && (
                            <i
                              style={{ backgroundColor: "#F59E0B" }}
                              title={`${progI} In Progress`}
                            />
                          )}
                          {reviewI > 0 && (
                            <i
                              style={{ backgroundColor: "#8B5CF6" }}
                              title={`${reviewI} In Review`}
                            />
                          )}
                          {doneI > 0 && (
                            <i
                              style={{ backgroundColor: "#10B981" }}
                              title={`${doneI} Done`}
                            />
                          )}
                        </div>
                      </div>
                    </td>

                    <td>
                      <span
                        className={`ws-live-status-pill ws-live-${p.status.toLowerCase()}`}
                      >
                        <span className="ws-live-dot" />
                        {p.status === "READY"
                          ? "Ready"
                          : p.status === "PROBING"
                            ? "Probing"
                            : p.status === "TEMPORARY_ERROR"
                              ? "Temp. Error"
                              : "Unsupported"}
                      </span>
                    </td>

                    <td>
                      <span style={{ color: "#64748B", fontSize: 12 }}>
                        {dateLabel(p.updatedAt)}
                      </span>
                    </td>

                    <td style={{ textAlign: "right", position: "relative" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Link
                          to={`/projects/${p.id}`}
                          className="ws-sub-btn"
                          style={{
                            height: 28,
                            fontSize: 11.5,
                            padding: "0 8px",
                          }}
                        >
                          Details
                        </Link>
                        {p.token && (
                          <Link
                            to={`/r/${p.token}`}
                            className="ws-btn-primary"
                            style={{
                              height: 28,
                              fontSize: 11.5,
                              padding: "0 8px",
                            }}
                          >
                            <ExternalLink size={11} /> Review
                          </Link>
                        )}
                        <button
                          type="button"
                          className="ws-pro-action-btn"
                          onClick={() =>
                            setActiveMenuId(activeMenuId === p.id ? null : p.id)
                          }
                        >
                          <MoreHorizontal size={14} />
                        </button>

                        {activeMenuId === p.id && (
                          <>
                            <div
                              style={{ position: "fixed", inset: 0, zIndex: 40 }}
                              onClick={() => setActiveMenuId(null)}
                            />
                            <div
                              className="ws-pro-menu-popover"
                              style={{ right: 0, top: 32, zIndex: 50 }}
                            >
                              <Link
                                to={`/projects/${p.id}`}
                                onClick={() => setActiveMenuId(null)}
                              >
                                <Layers size={12} /> Go to Project
                              </Link>
                              {p.token && (
                                <Link
                                  to={`/r/${p.token}`}
                                  target="_blank"
                                  onClick={() => setActiveMenuId(null)}
                                >
                                  <ExternalLink size={12} /> Open Live Review
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(
                                      shareUrl(p),
                                    );
                                  } catch {}
                                  setActiveMenuId(null);
                                }}
                              >
                                <Share2 size={12} /> Copy Share Link
                              </button>
                              <Link
                                to={`/projects/${p.id}/settings`}
                                onClick={() => setActiveMenuId(null)}
                              >
                                <Settings size={12} /> Project Settings
                              </Link>
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {projects.length > PAGE_SIZE && (
        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={projects.length}
          pageSize={PAGE_SIZE}
          itemLabel="projects"
          onPageChange={setCurrentPage}
        />
      )}
    </div>
  );
}

/* Screen 0: Executive Dashboard matching reference Image 1 */
export function ExecutiveDashboard() {
  const { user, profile } = useAuth();
  const userName =
    profile?.name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "there";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const data = useWorkspace();
  useProjectProbes(data.projects);

  const [search, setSearch] = useState("");
  const [filterLiveStatus, setFilterLiveStatus] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "issues">(
    "newest",
  );
  const [statusPillFilter, setStatusPillFilter] = useState<string | null>(null);

  const activeProjects = data.projects.filter((p) => !p.archived);
  const allIssues = data.issues;

  // 4 Top Stats
  const totalProjects = activeProjects.length;
  const totalIssues = allIssues.length;
  const openIssues = allIssues.filter((i) => i.status !== "done").length;
  const resolvedIssues = allIssues.filter((i) => i.status === "done").length;
  const openPct =
    totalIssues > 0 ? Math.round((openIssues / totalIssues) * 100) : 50;
  const resolvedPct =
    totalIssues > 0 ? Math.round((resolvedIssues / totalIssues) * 100) : 50;

  // Issues by status counts
  const newCount = allIssues.filter(
    (i) => i.status === "new" || i.status === "reopened",
  ).length;
  const inProgressCount = allIssues.filter(
    (i) => i.status === "in-progress",
  ).length;
  const inReviewCount = allIssues.filter(
    (i) => i.status === "in-review",
  ).length;
  const doneCount = resolvedIssues;

  // Live status segments for modern donut chart
  const donutSegments: DonutSegment[] = [
    {
      id: "READY",
      label: "Ready",
      count: activeProjects.filter((p) => p.status === "READY").length,
      color: "#10B981",
      bgTint: "#ECFDF5",
    },
    {
      id: "PROBING",
      label: "Probing",
      count: activeProjects.filter((p) => p.status === "PROBING").length,
      color: "#087BFF",
      bgTint: "#EFF6FF",
    },
    {
      id: "TEMPORARY_ERROR",
      label: "Temp. Error",
      count: activeProjects.filter((p) => p.status === "TEMPORARY_ERROR")
        .length,
      color: "#F59E0B",
      bgTint: "#FFFBEB",
    },
    {
      id: "UNSUPPORTED",
      label: "Unsupported",
      count: activeProjects.filter((p) => p.status === "UNSUPPORTED").length,
      color: "#EF4444",
      bgTint: "#FEF2F2",
    },
  ];

  // Filtered & sorted projects table
  const displayedProjects = activeProjects
    .filter((p) => {
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.websiteUrl.toLowerCase().includes(search.toLowerCase());
      const matchLive =
        filterLiveStatus === "ALL" || p.status === filterLiveStatus;
      const issues = projectIssues(allIssues, p.id);
      const matchStatusPill =
        !statusPillFilter ||
        (statusPillFilter === "new" &&
          issues.some((i) => i.status === "new" || i.status === "reopened")) ||
        issues.some((i) => i.status === statusPillFilter);
      return matchSearch && matchLive && matchStatusPill;
    })
    .sort((a, b) => {
      if (sortBy === "oldest") return a.createdAt - b.createdAt;
      if (sortBy === "issues")
        return (
          projectIssues(allIssues, b.id).length -
          projectIssues(allIssues, a.id).length
        );
      return b.createdAt - a.createdAt;
    });

  return (
    <Shell title="Dashboard">
      {/* Greeting Header matching reference Image 1 */}
      <div className="ws-dash-greeting">
        <h2>
          {greeting}, {userName} 👋
        </h2>
        <p>Here's what's happening with your projects today.</p>
      </div>

      {/* 4 Top KPI Cards matching Image 1 */}
      <div className="ws-dash-kpis">
        <div className="ws-dash-kpi-card">
          <div className="ws-dash-kpi-icon ws-kpi-blue">
            <Layers size={22} />
          </div>
          <div className="ws-dash-kpi-body">
            <span className="ws-dash-kpi-title">Total Projects</span>
            <span className="ws-dash-kpi-val">{totalProjects}</span>
            <span className="ws-dash-kpi-delta">+2 this week</span>
          </div>
        </div>

        <div className="ws-dash-kpi-card">
          <div className="ws-dash-kpi-icon ws-kpi-purple">
            <MessageSquare size={22} />
          </div>
          <div className="ws-dash-kpi-body">
            <span className="ws-dash-kpi-title">Total Issues</span>
            <span className="ws-dash-kpi-val">{totalIssues}</span>
            <span className="ws-dash-kpi-delta">+5 this week</span>
          </div>
        </div>

        <div className="ws-dash-kpi-card">
          <div className="ws-dash-kpi-icon ws-kpi-orange">
            <Flame size={22} />
          </div>
          <div className="ws-dash-kpi-body">
            <span className="ws-dash-kpi-title">Open Issues</span>
            <span className="ws-dash-kpi-val">{openIssues}</span>
            <span className="ws-dash-kpi-delta" style={{ color: "#D97706" }}>
              {openPct}%
            </span>
          </div>
        </div>

        <div className="ws-dash-kpi-card">
          <div className="ws-dash-kpi-icon ws-kpi-green">
            <CheckCircle2 size={22} />
          </div>
          <div className="ws-dash-kpi-body">
            <span className="ws-dash-kpi-title">Resolved</span>
            <span className="ws-dash-kpi-val">{resolvedIssues}</span>
            <span className="ws-dash-kpi-delta">{resolvedPct}%</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Modern Issues by Status + Live Status Donut */}
      <div className="ws-dash-analytics-row">
        {/* Left: Issues by Status Widget with 7-Day Velocity */}
        <IssuesByStatusWidget
          totalIssues={totalIssues}
          newCount={newCount}
          inProgressCount={inProgressCount}
          inReviewCount={inReviewCount}
          doneCount={doneCount}
          activeFilter={statusPillFilter}
          onToggleFilter={(f) =>
            setStatusPillFilter(statusPillFilter === f ? null : f)
          }
        />

        {/* Right: Modern SVG Donut Chart */}
        <div className="ws-dash-chart-card">
          <h3 className="ws-dash-card-title">Live Status</h3>
          <ModernDonutChart
            total={totalProjects}
            segments={donutSegments}
            title="Projects"
            onSelectSegment={(id) =>
              setFilterLiveStatus(filterLiveStatus === id ? "ALL" : id)
            }
          />
        </div>
      </div>

      {/* Bottom Section: Projects Table matching reference Image 1 */}
      <DashboardProjectsTable
        projects={displayedProjects}
        allIssues={allIssues}
        search={search}
        onSearchChange={setSearch}
        filterLiveStatus={filterLiveStatus}
        onFilterLiveStatusChange={setFilterLiveStatus}
        sortBy={sortBy}
        onSortByChange={setSortBy}
      />
    </Shell>
  );
}

/* ==========================================================================
   Project Detail View Tabs: Overview, Issues, Pages, Members, Activity, Settings
   ========================================================================== */

/* Figma & Linear Task Inspector Drawer */
/* Tab 4: Members Management Tab (QUẢN LÝ MEMBER) */
function ProjectMembersTab({ project }: { project: Project }) {
  const { user } = useAuth();
  const { members } = useWorkspace();
  const projectMembersList = members.filter((m) => m.projectId === project.id);
  const userRole = getProjectRole(project, projectMembersList, user?.id, user?.email);
  const canManage = canManageMembers(userRole);

  useEffect(() => {
    void fetchProjectMembersFromSupabase(project.id);
  }, [project.id]);

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ProjectMember["role"]>("reviewer");
  const [status, setStatus] = useState<ProjectMember["status"]>("active");
  const [error, setError] = useState("");
  const [inviting, setInviting] = useState(false);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim()) {
      setError("Name and email are required.");
      return;
    }
    const colors = [
      "#087BFF",
      "#7C3AED",
      "#10B981",
      "#F59E0B",
      "#EC4899",
      "#06B6D4",
    ];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];
    setInviting(true);

    try {
      await addProjectMember({
        projectId: project.id,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        status,
        avatarColor,
      });
      setName("");
      setEmail("");
      setIsInviteOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not save this member. Please try again.");
    } finally {
      setInviting(false);
    }
  };

  return (
    <div>
      <div className="ws-members-header">
        <div className="ws-header-title-group">
          <span className="ws-feature-icon ws-tone-blue">
            <Users size={24} />
          </span>
          <div>
            <h3>Team Members</h3>
            <p>Invite teammates or clients to collaborate on this project.</p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            className="ws-btn-primary"
            onClick={() => setIsInviteOpen(true)}
          >
            <UserPlus size={14} />
            <span>Invite People</span>
          </button>
        )}
      </div>

      {/* Members Table */}
      <div className="ws-members-table-card">
        <table className="ws-members-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Joined</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {projectMembersList.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{
                    textAlign: "center",
                    padding: "36px 16px",
                    color: "#64748B",
                  }}
                >
                  No members assigned to this project yet. Click "Invite Member"
                  to add team members.
                </td>
              </tr>
            ) : (
              projectMembersList.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="ws-member-user-cell">
                      <Avatar name={m.name} color={m.avatarColor} />
                      <div className="ws-member-meta">
                        <strong>{m.name}</strong>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span style={{ color: "#475569" }}>{m.email}</span>
                  </td>

                  <td>
                    <span className={`ws-role-pill ws-role-${m.role}`}>
                      {m.role === "owner" && <Crown size={11} />}
                      {m.role === "admin" && <Shield size={11} />}
                      {m.role === "reviewer" && <Edit3 size={11} />}
                      {m.role === "client" && <Eye size={11} />}
                      {m.role === "approver" && <CheckCircle2 size={11} />}
                      {m.role}
                    </span>
                  </td>

                  <td>
                    <Badge value={m.status} />
                  </td>

                  <td>
                    <span style={{ color: "#64748B" }}>{m.joinedAt}</span>
                  </td>

                  <td style={{ textAlign: "right" }}>
                    <div
                      className="ws-member-actions"
                      style={{ justifyContent: "flex-end" }}
                    >
                      {canManage && m.role !== "owner" && (
                        <ActionMenu
                          label={`Manage ${m.name}`}
                          trigger={<MoreHorizontal size={18} />}
                        >
                          {(["admin", "reviewer", "client", "approver"] as const).map(
                            (nextRole) => (
                              <ActionItem
                                key={nextRole}
                                onSelect={async () => {
                                  try {
                                    await updateProjectMemberRole(m.id, nextRole);
                                  } catch (err: any) {
                                    alert(err?.message || "Could not update member role.");
                                  }
                                }}
                              >
                                Set role: {nextRole}
                                {m.role === nextRole ? " ✓" : ""}
                              </ActionItem>
                            ),
                          )}
                          <ActionItem
                            onSelect={async () => {
                              if (
                                window.confirm(`Remove ${m.name} from project?`)
                              ) {
                                try {
                                  await removeProjectMember(m.id);
                                } catch (err: any) {
                                  alert(err?.message || "Could not remove member.");
                                }
                              }
                            }}
                          >
                            Remove member
                          </ActionItem>
                        </ActionMenu>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Invite Member Modal */}
      {isInviteOpen && (
        <Dialog
          title={`Invite people to ${project.name}`}
          close={() => setIsInviteOpen(false)}
        >
          <p className="ws-clean-hint">
            Members are saved in this browser. Share the review link to give
            collaborators access.
          </p>

          <form onSubmit={handleInvite}>
            <div className="ws-modal-body">
              {error && <p className="ws-error-alert">{error}</p>}

              <div className="ws-clean-field">
                <label htmlFor="invite-name">Full Name</label>
                <input
                  id="invite-name"
                  required
                  placeholder="e.g. Sarah Chen"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="ws-clean-field">
                <label htmlFor="invite-email">Email Address</label>
                <input
                  id="invite-email"
                  required
                  type="email"
                  placeholder="sarah@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="ws-clean-field">
                <label htmlFor="invite-role">Project Role</label>
                <select
                  id="invite-role"
                  className="ws-clean-select"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as ProjectMember["role"])
                  }
                >
                  <option value="admin">Admin (Full project control)</option>
                  <option value="reviewer">
                    Reviewer (Can comment & inspect)
                  </option>
                  <option value="client">
                    Client (Guest view & visual feedback)
                  </option>
                  <option value="approver">
                    Approver (Authorized to approve changes)
                  </option>
                </select>
              </div>

              <div className="ws-clean-field">
                <label htmlFor="invite-status">Invitation Status</label>
                <select
                  id="invite-status"
                  className="ws-clean-select"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as ProjectMember["status"])
                  }
                >
                  <option value="active">Active (Immediate Access)</option>
                  <option value="invited">Invited (local record)</option>
                </select>
              </div>
            </div>

            <div className="ws-modal-footer">
              <button
                type="button"
                className="ws-sub-btn"
                onClick={() => setIsInviteOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="ws-btn-primary" disabled={inviting}>
                <UserPlus size={14} /> {inviting ? "Adding..." : "Add Member"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}

/* Tab 5: Activity Tab */
/* Settings Form (Screen 5) */
function SettingsForm({
  project,
  onError,
}: {
  project: Project;
  onError: (message: string) => void;
}) {
  const { user } = useAuth();
  const { members } = useWorkspace();
  const userRole = getProjectRole(project, members, user?.id, user?.email);
  const canManage = canManageProject(userRole);
  const canDelete = canDeleteProject(userRole);

  const [name, setName] = useState(project.name);
  const [url, setUrl] = useState(project.websiteUrl);
  const [previewImageUrl, setPreviewImageUrl] = useState(project.previewImageUrl || "");
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [deleteName, setDeleteName] = useState("");
  const navigate = useNavigate();

  async function handleCoverUpload(file: File) {
    if (uploadingCover || !canManage) return;
    setUploadingCover(true);
    onError("");
    try {
      const res = await uploadImage(file, { bucket: "project-previews" });
      setPreviewImageUrl(res.url);
      await updateProject(project.id, { previewImageUrl: res.url });
      setSaved("Cover image updated successfully.");
      setTimeout(() => setSaved(""), 3000);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not upload cover image.");
    } finally {
      setUploadingCover(false);
    }
  }

  return (
    <div className="ws-settings-clean-grid">
      {/* General Settings */}
      <form
        className="ws-card-clean ws-settings-section"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!canManage) return;
          onError("");
          try {
            if (!name.trim()) throw new Error("Project name is required.");
            const next = websiteUrl(url);
            await updateProject(project.id, {
              name: name.trim(),
              websiteUrl: next,
              previewImageUrl: previewImageUrl || undefined,
              ...(next !== project.websiteUrl
                ? {
                    status: "PROBING",
                    checkedAt: undefined,
                    checkMessage: "",
                    isCustom: ![
                      "studio-shoes.com",
                      "www.studio-shoes.com",
                    ].includes(new URL(next).hostname),
                  }
                : {}),
            });
            setSaved("Changes saved successfully.");
            setTimeout(() => setSaved(""), 3000);
          } catch (err) {
            onError(
              err instanceof Error ? err.message : "Could not save changes.",
            );
          }
        }}
      >
        <div className="ws-settings-intro">
          <span className="ws-feature-icon ws-tone-blue">
            <FileText size={25} />
          </span>
          <div>
            <h3>Project Information</h3>
            <p>
              {canManage
                ? "Basic details and cover image about your project."
                : "View-only access: only project owners and admins can edit project details."}
            </p>
          </div>
        </div>
        <div className="ws-settings-fields">
          <div className="ws-clean-field">
            <label htmlFor="settings-project-name">Project Name</label>
            <input
              id="settings-project-name"
              required
              disabled={!canManage}
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved("");
              }}
            />
          </div>

          <div className="ws-clean-field">
            <label htmlFor="settings-project-url">Website URL</label>
            <div className="ws-input-icon-wrap">
              <Globe size={14} className="text-slate-400" />
              <input
                id="settings-project-url"
                required
                disabled={!canManage}
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setSaved("");
                }}
              />
            </div>
            <small className="ws-clean-hint">
              This is the main URL used for reviews. Changing it starts a new
              website check.
            </small>
          </div>

          <div className="ws-clean-field">
            <label>Project Cover / Thumbnail</label>
            <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 6 }}>
              <div
                style={{
                  width: 140,
                  height: 80,
                  borderRadius: 8,
                  border: "1px solid #E2E8F0",
                  overflow: "hidden",
                  backgroundColor: "#F8FAFC",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  flexShrink: 0,
                }}
              >
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt="Cover preview"
                    style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "center" }}
                  />
                ) : (
                  <div style={{ textAlign: "center", color: "#94A3B8" }}>
                    <Image size={24} style={{ margin: "0 auto 4px" }} />
                    <span style={{ fontSize: 10, display: "block" }}>No cover</span>
                  </div>
                )}
                {uploadingCover && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      backgroundColor: "rgba(255,255,255,0.8)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Loader2 size={18} className="animate-spin text-[#087BFF]" />
                  </div>
                )}
              </div>

              {canManage && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleCoverUpload(file);
                      e.target.value = "";
                    }}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="ws-sub-btn"
                      disabled={uploadingCover}
                      onClick={() => coverInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      {uploadingCover ? "Uploading..." : previewImageUrl ? "Change Cover" : "Upload Cover"}
                    </button>
                    {previewImageUrl && (
                      <button
                        type="button"
                        className="ws-sub-btn"
                        style={{ color: "#EF4444" }}
                        onClick={async () => {
                          setPreviewImageUrl("");
                          await updateProject(project.id, { previewImageUrl: undefined });
                        }}
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    )}
                  </div>
                  <small className="ws-clean-hint" style={{ margin: 0 }}>
                    Recommended: 16:9 ratio, PNG, JPG, or WebP up to 10 MB.
                  </small>
                </div>
              )}
            </div>
          </div>

          {canManage && (
            <div className="ws-form-action-row">
              {saved && <span className="ws-saved-badge">{saved}</span>}
              <button type="submit" className="ws-btn-primary">
                Save Changes
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Review Link Management */}
      <section className="ws-card-clean ws-settings-section">
        <div className="ws-settings-intro">
          <span className="ws-feature-icon ws-tone-purple">
            <Globe size={25} />
          </span>
          <div>
            <h3>Website Configuration</h3>
            <p>Check how your website loads for feedback and review.</p>
          </div>
        </div>
        <LiveStatus project={project} onError={onError} />
      </section>

      {/* Danger Zone */}
      {(canManage || canDelete) && (
        <section className="ws-card-clean ws-card-danger ws-settings-section">
          <div className="ws-settings-intro">
            <span className="ws-feature-icon ws-tone-red">
              <Trash2 size={25} />
            </span>
            <div>
              <h3>Danger Zone</h3>
              <p>Manage or permanently remove your project.</p>
            </div>
          </div>
          <div>
            {canManage && (
              <div className="ws-danger-item">
                <div>
                  <strong>
                    {project.archived ? "Restore Project" : "Archive Project"}
                  </strong>
                  <p>
                    {project.archived
                      ? "Move this project back to active review dashboard."
                      : "Hide this project from your dashboard. You can restore it later."}
                  </p>
                </div>
                <button
                  type="button"
                  className="ws-sub-btn"
                  onClick={async () => {
                    try {
                      await updateProject(project.id, { archived: !project.archived });
                    } catch {
                      onError("Could not update archive status.");
                    }
                  }}
                >
                  <Archive size={13} />
                  {project.archived ? "Restore" : "Archive"}
                </button>
              </div>
            )}

            {canDelete && (
              <div className="ws-danger-item">
                <div>
                  <strong className="text-rose-600">Delete Project</strong>
                  <p>
                    Permanently remove this website and all associated comments.
                  </p>
                </div>
                <button
                  type="button"
                  className="ws-btn-danger"
                  onClick={() => setConfirm(true)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {confirm && (
        <Dialog title="Delete project?" close={() => setConfirm(false)}>
          <p>
            This action cannot be undone. Type <strong>{project.name}</strong>{" "}
            to confirm:
          </p>
          <div className="ws-clean-field">
            <input
              value={deleteName}
              placeholder={project.name}
              onChange={(e) => setDeleteName(e.target.value)}
            />
          </div>
          <div className="ws-dialog-footer">
            <button className="ws-sub-btn" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="ws-btn-danger"
              disabled={deleteName !== project.name || !canDelete}
              onClick={async () => {
                try {
                  await deleteProject(project.id);
                  navigate("/dashboard");
                } catch {
                  onError("Could not delete project.");
                }
              }}
            >
              Delete Project
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* Master ProjectPage with 6 Functional Tabs */
/* Master ProjectPage with 6 Functional Tabs */
export function ProjectPage({
  settings = false,
  created = false,
}: {
  settings?: boolean;
  created?: boolean;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const data = useWorkspace();
  useProjectProbes(data.projects);
  const project = data.projects.find((p) => p.id === id);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!project);
  const [copiedLink, setCopiedLink] = useState(false);

  const initialTab = (() => {
    if (settings) return "settings";
    const tab = params.get("tab");
    if (
      tab &&
      [
        "overview",
        "issues",
        "pages",
        "members",
        "activity",
        "settings",
      ].includes(tab)
    ) {
      return tab as
        | "overview"
        | "issues"
        | "pages"
        | "members"
        | "activity"
        | "settings";
    }
    return "overview";
  })();

  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (!id) return;
    const projectId = id;
    let isCancelled = false;
    async function init(pid: string) {
      if (!project) {
        setLoading(true);
        await fetchProjectById(pid);
        if (!isCancelled) setLoading(false);
      }
      void fetchIssuesForProject(pid);
      void fetchProjectMembersFromSupabase(pid);
    }
    void init(projectId);
    return () => {
      isCancelled = true;
    };
  }, [id, project]);

  useEffect(() => {
    const tab = params.get("tab");
    setActiveTab(
      settings
        ? "settings"
        : tab &&
            [
              "overview",
              "issues",
              "pages",
              "members",
              "activity",
              "settings",
            ].includes(tab)
          ? (tab as typeof activeTab)
          : "overview",
    );
  }, [settings, params, id]);

  if (!project) {
    if (loading) {
      return (
        <Shell title="Loading Project...">
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "96px 20px",
              gap: 16,
            }}
          >
            <Loader2 size={36} className="animate-spin text-[#087BFF]" />
            <p
              style={{
                color: "#64748B",
                fontSize: "0.95rem",
                fontWeight: 500,
              }}
            >
              Loading project details...
            </p>
          </div>
        </Shell>
      );
    }
    return (
      <Shell title="Project Not Found">
        <Empty title="Project not found">
          <Link to="/dashboard" className="ws-btn-primary">
            Return to dashboard
          </Link>
        </Empty>
      </Shell>
    );
  }

  const issues = projectIssues(data.issues, project.id);
  const projectMembersList = data.members.filter(
    (m) => m.projectId === project.id,
  );

  const allRoutes = projectRoutes(issues);

  /* Screen 3: Project Created Successfully */
  if (created) {
    return (
      <Shell
        title="Project Created"
        breadcrumb={
          <div className="ws-clean-breadcrumb">
            <Link to="/projects">Projects</Link>
            <span>/</span>
            <strong>Project Created</strong>
          </div>
        }
      >
        <div className="ws-created-wrap">
          <div className="ws-created-card">
            <div className="ws-success-badge">
              <Check size={28} />
            </div>

            <h2 className="ws-created-h2">Project created successfully!</h2>
            <p className="ws-created-sub">
              Your project has been saved. You can now copy its review link.
            </p>

            <div className="ws-card-clean ws-created-share-box">
              <div className="ws-share-header">
                <Share2 size={15} className="text-[#087BFF]" />
                <strong>Share link (works immediately)</strong>
              </div>
              <CopyLink project={project} />
              <small className="ws-clean-hint">
                Anyone with this link can leave visual comments. No account
                required.
              </small>
            </div>

            <div className="ws-card-clean ws-probe-box">
              <div className="ws-probe-hdr">
                {project.status === "PROBING" ? (
                  <Loader2 size={16} className="animate-spin text-[#087BFF]" />
                ) : (
                  <Badge value={project.status} />
                )}
                <div>
                  <strong>
                    {project.status === "PROBING"
                      ? "Checking if your website supports live review..."
                      : project.status === "READY"
                        ? "Your website is ready for review"
                        : "The website check needs attention"}
                  </strong>
                  <p>
                    {cleanCheckMessageString(project.checkMessage) ||
                      "Your review link is available while the website check runs."}
                  </p>
                </div>
              </div>

              <div className="ws-clean-timeline">
                <div
                  className={`ws-clean-node ${project.status === "PROBING" ? "is-active" : "is-done"}`}
                >
                  <span className="ws-node-pill" />
                  <span>PROBING</span>
                </div>
                <div className="ws-clean-line" />
                <div
                  className={`ws-clean-node ${project.status === "READY" ? "is-active" : ""}`}
                >
                  <span className="ws-node-pill" />
                  <span>READY</span>
                </div>
                <div className="ws-clean-line" />
                <div
                  className={`ws-clean-node ${project.status === "TEMPORARY_ERROR" ? "is-active" : ""}`}
                >
                  <span className="ws-node-pill" />
                  <span>ERROR</span>
                </div>
              </div>
            </div>

            <div className="ws-created-btns">
              {project.token && (
                <Link
                  to={`/r/${project.token}`}
                  className="ws-sub-btn ws-btn-lg"
                >
                  Open Live Review
                </Link>
              )}
              <Link
                to={`/projects/${project.id}`}
                className="ws-btn-primary ws-btn-lg"
              >
                Go to Project
              </Link>
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  const selectTab = (tab: typeof activeTab) => {
    if (settings && tab !== "settings") {
      navigate(`/projects/${project.id}?tab=${tab}`);
      return;
    }
    setActiveTab(tab);
    setParams({ tab }, { replace: true });
  };

  return (
    <Shell>
      <Link className="ws-back-link" to="/projects">
        <ChevronLeft size={16} />
        Back to Projects
      </Link>
      <section className="ws-project-hero">
        <div className="ws-project-hero-preview">
          <ProjectThumbnail project={project} linked={false} />
        </div>
        <div className="ws-project-hero-info">
          <div>
            <h1>{project.name}</h1>
            <Badge value={project.archived ? "Archived" : project.status} />
          </div>
          <a href={project.websiteUrl} target="_blank" rel="noreferrer">
            {project.websiteUrl}
            <ExternalLink size={16} />
          </a>
        </div>
        <div className="ws-project-hero-actions">
          <button
            className="ws-sub-btn"
            aria-pressed={!!project.pinned}
            onClick={() => {
              try {
                toggleProjectPin(project.id);
              } catch {
                setError("Could not save pinned project.");
              }
            }}
          >
            <Pin
              size={14}
              fill={project.pinned ? "#EAB308" : "none"}
              color={project.pinned ? "#CA8A04" : "currentColor"}
            />
            {project.pinned ? "Pinned" : "Pin project"}
          </button>
          <button
            className="ws-team-trigger"
            aria-label="View project team"
            onClick={() => selectTab("members")}
          >
            <AvatarStack members={projectMembersList} />
          </button>
          {project.token && (
            <Link to={`/r/${project.token}`} className="ws-btn-primary">
              Open Review <ExternalLink size={15} />
            </Link>
          )}
          <button
            className="ws-sub-btn"
            onClick={async () => {
              if (project.token) {
                try {
                  await navigator.clipboard.writeText(shareUrl(project));
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2500);
                } catch {
                  selectTab("members");
                }
              } else {
                selectTab("members");
              }
            }}
          >
            <Share2 size={16} />
            {copiedLink ? "Link Copied!" : "Share Link"}
          </button>
          <Link
            className="ws-icon-button"
            aria-label="Project settings"
            to={`/projects/${project.id}/settings`}
          >
            <Settings size={18} />
          </Link>
        </div>
      </section>

      {/* 6 Stateful Working Sub Tabs */}
      <div className="ws-tabs-bar-clean">
        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "overview" ? "is-active" : ""}`}
          onClick={() => selectTab("overview")}
        >
          <LayoutDashboard size={14} />
          <span>Overview</span>
        </button>

        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "issues" ? "is-active" : ""}`}
          onClick={() => selectTab("issues")}
        >
          <FileText size={14} />
          <span>Feedback & Issues</span>
          <span className="ws-tab-counter">{issues.length}</span>
        </button>

        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "pages" ? "is-active" : ""}`}
          onClick={() => selectTab("pages")}
        >
          <Globe size={14} />
          <span>Pages Audited</span>
          <span className="ws-tab-counter">{allRoutes.length}</span>
        </button>

        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "members" ? "is-active" : ""}`}
          onClick={() => selectTab("members")}
        >
          <Users size={14} />
          <span>Share & Team</span>
          <span className="ws-tab-counter">{projectMembersList.length}</span>
        </button>

        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "activity" ? "is-active" : ""}`}
          onClick={() => selectTab("activity")}
        >
          <Clock size={14} />
          <span>Activity</span>
        </button>

        <button
          type="button"
          className={`ws-tab-btn ${activeTab === "settings" ? "is-active" : ""}`}
          onClick={() => selectTab("settings")}
        >
          <Settings size={14} />
          <span>Settings</span>
        </button>
      </div>

      {error && <p className="ws-error-alert">{error}</p>}

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div>
          {/* Top 4 Interactive Metric Cards */}
          <div className="ws-dash-kpis" style={{ marginBottom: 20 }}>
            <div
              className="ws-dash-kpi-card"
              style={{
                cursor: "pointer",
                transition: "transform 0.15s, box-shadow 0.15s",
              }}
              onClick={() => selectTab("issues")}
              title="Click to view all issues"
            >
              <div className="ws-dash-kpi-icon ws-kpi-blue">
                <FileText size={20} />
              </div>
              <div className="ws-dash-kpi-body">
                <span className="ws-dash-kpi-title">Total Issues</span>
                <span className="ws-dash-kpi-val">{issues.length}</span>
                <span className="ws-dash-kpi-delta">
                  {issues.filter((i) => i.status !== "done").length} open
                </span>
              </div>
            </div>

            <div
              className="ws-dash-kpi-card"
              style={{
                cursor: "pointer",
                transition: "transform 0.15s, box-shadow 0.15s",
              }}
              onClick={() => selectTab("settings")}
              title="Click to view live check in settings"
            >
              <div className="ws-dash-kpi-icon ws-kpi-green">
                <CheckCircle2 size={20} />
              </div>
              <div className="ws-dash-kpi-body">
                <span className="ws-dash-kpi-title">Live Status</span>
                <span className="ws-dash-kpi-val" style={{ fontSize: 18 }}>
                  {project.status}
                </span>
                <span className="ws-dash-kpi-delta">
                  {statusLabels[project.status]}
                </span>
              </div>
            </div>

            <div
              className="ws-dash-kpi-card"
              style={{
                cursor: "pointer",
                transition: "transform 0.15s, box-shadow 0.15s",
              }}
              onClick={() => selectTab("pages")}
              title="Click to view audited pages"
            >
              <div className="ws-dash-kpi-icon ws-kpi-purple">
                <Globe size={20} />
              </div>
              <div className="ws-dash-kpi-body">
                <span className="ws-dash-kpi-title">Audited Pages</span>
                <span className="ws-dash-kpi-val">{allRoutes.length}</span>
                <span
                  className="ws-dash-kpi-delta"
                  style={{ color: "#64748B" }}
                >
                  Ready for feedback
                </span>
              </div>
            </div>

            <div
              className="ws-dash-kpi-card"
              style={{
                cursor: "pointer",
                transition: "transform 0.15s, box-shadow 0.15s",
              }}
              onClick={() => selectTab("members")}
              title="Click to manage team & collaborators"
            >
              <div className="ws-dash-kpi-icon ws-kpi-orange">
                <Users size={20} />
              </div>
              <div className="ws-dash-kpi-body">
                <span className="ws-dash-kpi-title">Team Members</span>
                <span className="ws-dash-kpi-val">
                  {projectMembersList.length}
                </span>
                <span
                  className="ws-dash-kpi-delta"
                  style={{ color: "#D97706" }}
                >
                  Collaborators
                </span>
              </div>
            </div>
          </div>

          <div className="ws-overview-clean-grid">
            <div className="ws-overview-left">
              <LiveStatus project={project} onError={setError} />

              {/* Compact Review Link Card (fits 320px sidebar without overflow) */}
              <section className="ws-card-clean">
                <div
                  className="ws-card-flex-header"
                  style={{ marginBottom: 10 }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Link2 size={15} style={{ color: "#7C3AED" }} />
                    <h3 className="ws-card-clean-title">Review Link</h3>
                  </div>
                  <Badge
                    value={
                      project.token
                        ? project.isPrivate
                          ? "Private"
                          : "Public"
                        : "Disabled"
                    }
                  />
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "#64748B",
                    margin: "0 0 12px 0",
                    lineHeight: 1.4,
                  }}
                >
                  {project.isPrivate
                    ? "Private review link restricted to invited team members."
                    : "Anyone with this link can leave visual feedback."}
                </p>
                {project.token ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="ws-btn-primary"
                      style={{
                        flex: 1,
                        height: 34,
                        fontSize: 12,
                        justifyContent: "center",
                        gap: 6,
                      }}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(shareUrl(project));
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2500);
                        } catch {}
                      }}
                    >
                      <Copy size={13} />
                      {copiedLink ? "Copied!" : "Copy Link"}
                    </button>
                    <Link
                      to={`/r/${project.token}`}
                      className="ws-sub-btn"
                      style={{ height: 34, fontSize: 12, padding: "0 10px" }}
                      title="Open live review portal"
                    >
                      <ExternalLink size={13} />
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ws-sub-btn ws-btn-block"
                    style={{ fontSize: 12 }}
                    onClick={() => selectTab("members")}
                  >
                    Configure in Share & Team
                  </button>
                )}
              </section>

              <section className="ws-card-clean">
                <div className="ws-card-flex-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <FileText size={15} style={{ color: "#087BFF" }} />
                    <h3 className="ws-card-clean-title">Project info</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectTab("settings")}
                    className="ws-edit-btn-text"
                    style={{
                      border: 0,
                      background: "transparent",
                      cursor: "pointer",
                    }}
                  >
                    <Pencil size={11} /> Edit
                  </button>
                </div>

                <div className="ws-info-clean-list">
                  <div className="ws-info-clean-item">
                    <span>Name</span>
                    <strong>{project.name}</strong>
                  </div>
                  <div className="ws-info-clean-item">
                    <span>Website URL</span>
                    <span className="ws-info-url">{project.websiteUrl}</span>
                  </div>
                  <div className="ws-info-clean-item">
                    <span>Created</span>
                    <span>{dateLabel(project.createdAt)}</span>
                  </div>
                  <div className="ws-info-clean-item">
                    <span>Last updated</span>
                    <span>{dateLabel(project.updatedAt)}</span>
                  </div>
                </div>
              </section>
            </div>

            <div className="ws-overview-right">
              {/* Feedback Resolution Status Card */}
              {issues.length > 0 && (
                <section
                  className="ws-card-clean"
                  style={{ padding: "18px 20px", marginBottom: 18 }}
                >
                  <div
                    className="ws-card-flex-header"
                    style={{ marginBottom: 12 }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <CheckCircle2 size={15} style={{ color: "#10B981" }} />
                      <h3 className="ws-card-clean-title">
                        Feedback Progress
                      </h3>
                    </div>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#10B981",
                      }}
                    >
                      {Math.round(
                        (issues.filter((i) => i.status === "done").length /
                          issues.length) *
                          100,
                      )}
                      % Resolved
                    </span>
                  </div>

                  <div
                    style={{
                      height: 8,
                      width: "100%",
                      borderRadius: 9999,
                      background: "#F1F5F9",
                      overflow: "hidden",
                      marginBottom: 14,
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${issues.length > 0 ? Math.round((issues.filter((i) => i.status === "done").length / issues.length) * 100) : 0}%`,
                        backgroundColor: "#10B981",
                        borderRadius: 9999,
                        transition: "width 0.3s ease",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      flexWrap: "wrap",
                      fontSize: 12,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => selectTab("issues")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#087BFF",
                        }}
                      />
                      <span style={{ color: "#64748B" }}>New:</span>
                      <strong>
                        {
                          issues.filter(
                            (i) =>
                              i.status === "new" || i.status === "reopened",
                          ).length
                        }
                      </strong>
                    </button>

                    <button
                      type="button"
                      onClick={() => selectTab("issues")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#F59E0B",
                        }}
                      />
                      <span style={{ color: "#64748B" }}>In Progress:</span>
                      <strong>
                        {
                          issues.filter((i) => i.status === "in-progress")
                            .length
                        }
                      </strong>
                    </button>

                    <button
                      type="button"
                      onClick={() => selectTab("issues")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#8B5CF6",
                        }}
                      />
                      <span style={{ color: "#64748B" }}>Review:</span>
                      <strong>
                        {issues.filter((i) => i.status === "in-review").length}
                      </strong>
                    </button>

                    <button
                      type="button"
                      onClick={() => selectTab("issues")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#10B981",
                        }}
                      />
                      <span style={{ color: "#64748B" }}>Resolved:</span>
                      <strong>
                        {issues.filter((i) => i.status === "done").length}
                      </strong>
                    </button>
                  </div>
                </section>
              )}

              {/* Recent Issues Preview */}
              <section
                className="ws-card-clean"
                style={{ padding: "18px 20px", marginBottom: 18 }}
              >
                <div className="ws-card-flex-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <MessageSquare size={15} style={{ color: "#087BFF" }} />
                    <h3 className="ws-card-clean-title">
                      Recent Feedback ({issues.length})
                    </h3>
                  </div>
                  {issues.length > 0 && (
                    <button
                      type="button"
                      className="ws-edit-btn-text"
                      style={{
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                      }}
                      onClick={() => selectTab("issues")}
                    >
                      View all issues →
                    </button>
                  )}
                </div>

                {issues.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "36px 16px",
                      color: "#64748B",
                    }}
                  >
                    <MessageSquare
                      size={28}
                      style={{ margin: "0 auto 10px", color: "#94A3B8" }}
                    />
                    <p
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: "#1E293B",
                        margin: "0 0 6px",
                      }}
                    >
                      No feedback reported yet
                    </p>
                    <p
                      style={{
                        fontSize: 12,
                        color: "#64748B",
                        margin: "0 0 16px",
                      }}
                    >
                      Open the live review portal to start dropping comments on
                      your website.
                    </p>
                    {project.token && (
                      <Link
                        to={`/r/${project.token}`}
                        className="ws-btn-primary"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12,
                          padding: "6px 14px",
                        }}
                      >
                        Start Live Review <ExternalLink size={12} />
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="ws-issues-clean-list">
                    {issues.slice(0, 5).map((i) => (
                      <div
                        key={i.id}
                        className="ws-issue-clean-row"
                        onClick={() =>
                          navigate(
                            `/projects/${project.id}?tab=issues&issue=${encodeURIComponent(i.id)}`,
                          )
                        }
                        title={`View issue ${i.code}`}
                      >
                        <div className="ws-issue-clean-left">
                          <span className="ws-issue-code-pill">{i.code}</span>
                          <div className="ws-issue-text-wrap">
                            <strong className="ws-issue-title-text">
                              {i.title}
                            </strong>
                            <span className="ws-issue-route-sub">
                              {i.pagePath} · {i.author}
                            </span>
                          </div>
                        </div>

                        <div className="ws-issue-clean-right">
                          <Badge value={i.status} />
                          <span className="ws-comments-count">
                            <MessageSquare size={12} />{" "}
                            {i.comments?.length || 0}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Audited Pages Preview */}
              <section
                className="ws-card-clean"
                style={{ padding: "18px 20px", marginBottom: 18 }}
              >
                <div className="ws-card-flex-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Globe size={15} style={{ color: "#087BFF" }} />
                    <h3 className="ws-card-clean-title">
                      Audited Pages ({allRoutes.length})
                    </h3>
                  </div>
                  {allRoutes.length > 0 && (
                    <button
                      type="button"
                      className="ws-edit-btn-text"
                      style={{
                        border: 0,
                        background: "transparent",
                        cursor: "pointer",
                      }}
                      onClick={() => selectTab("pages")}
                    >
                      View all pages →
                    </button>
                  )}
                </div>

                {allRoutes.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "24px 16px",
                      color: "#64748B",
                      fontSize: 12.5,
                    }}
                  >
                    No audited pages yet. Pages appear automatically when
                    feedback is added.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      marginTop: 12,
                    }}
                  >
                    {allRoutes.slice(0, 4).map((route) => {
                      const routeIssues = issues.filter(
                        (i) => i.pagePath === route,
                      );
                      const openCount = routeIssues.filter(
                        (i) => i.status !== "done",
                      ).length;
                      return (
                        <div
                          key={route}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "8px 12px",
                            borderRadius: 8,
                            background: "#F8FAFC",
                            border: "1px solid #E2E8F0",
                            fontSize: 12.5,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <Globe size={14} style={{ color: "#64748B" }} />
                            <strong>{route}</strong>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <span style={{ color: "#64748B", fontSize: 11.5 }}>
                              {openCount} open / {routeIssues.length} total
                            </span>
                            <Link
                              to={`/projects/${project.id}?tab=issues&page=${encodeURIComponent(route)}`}
                              className="ws-sub-btn"
                              style={{
                                fontSize: 11,
                                height: 24,
                                padding: "0 8px",
                              }}
                            >
                              Issues
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Members Quick Preview */}
              <section
                className="ws-card-clean"
                style={{ padding: "18px 20px" }}
              >
                <div className="ws-card-flex-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Users size={15} style={{ color: "#087BFF" }} />
                    <h3 className="ws-card-clean-title">
                      Team & Reviewers ({projectMembersList.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="ws-edit-btn-text"
                    style={{
                      border: 0,
                      background: "transparent",
                      cursor: "pointer",
                    }}
                    onClick={() => selectTab("members")}
                  >
                    Manage team →
                  </button>
                </div>

                {projectMembersList.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "24px 16px",
                      color: "#64748B",
                    }}
                  >
                    <p style={{ fontSize: 12.5, margin: "0 0 10px" }}>
                      No team members assigned yet.
                    </p>
                    <button
                      type="button"
                      className="ws-sub-btn"
                      style={{ fontSize: 12 }}
                      onClick={() => selectTab("members")}
                    >
                      <UserPlus size={13} /> Invite People
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    {projectMembersList.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "6px 12px",
                          borderRadius: 8,
                          background: "#F8FAFC",
                          border: "1px solid #E2E8F0",
                        }}
                      >
                        <div
                          className="ws-member-avatar"
                          style={{
                            width: 24,
                            height: 24,
                            fontSize: 10,
                            backgroundColor: m.avatarColor || "#087BFF",
                          }}
                        >
                          {m.name.charAt(0)}
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>
                          {m.name}
                        </span>
                        <span
                          className={`ws-role-pill ws-role-${m.role}`}
                          style={{ fontSize: 10, padding: "2px 5px" }}
                        >
                          {m.role}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Issues (Trello Kanban & Figma Task Inspector) */}
      {activeTab === "issues" && (
        <ProjectIssuesTab
          project={project}
          items={issues}
          members={projectMembersList}
          onError={setError}
        />
      )}

      {/* Tab 3: Pages */}
      {activeTab === "pages" && (
        <ProjectPagesTab project={project} issues={issues} />
      )}

      {/* Tab 4: Members (QUẢN LÝ MEMBER) */}
      {activeTab === "members" && (
        <div className="ws-share-team">
          <ReviewLink project={project} onError={setError} />
          <ProjectMembersTab project={project} />
        </div>
      )}

      {/* Tab 5: Activity */}
      {activeTab === "activity" && <ActivityFeed projectId={project.id} />}

      {/* Tab 6: Settings */}
      {activeTab === "settings" && (
        <SettingsForm key={project.id} project={project} onError={setError} />
      )}
    </Shell>
  );
}
