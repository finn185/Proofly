import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  Check,
  ChevronDown,
  CircleAlert,
  Clock,
  Command,
  Copy,
  ExternalLink,
  Flame,
  Folder,
  Globe,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  X,
  ListFilter,
  Calendar,
  Grid,
  List,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
} from "lucide-react";
import NewProjectModal from "@/components/NewProjectModal";
import ReviewPage from "@/pages/ReviewPage";
import {
  createProject,
  dateLabel,
  deleteProject,
  ISSUE_STATES,
  issueLabel,
  projectIssues,
  setIssueStatus,
  shareUrl,
  updateProject,
  useProjectProbes,
  useWorkspace,
  websiteUrl,
  type Project,
} from "./store";
import type { Issue, IssueStatus } from "@/review/types";
import "./workspace.css";

function Badge({ value }: { value: string }) {
  const norm = value.toLowerCase().replace(/_/g, "-");
  return (
    <span className={`ws-badge ws-badge-${norm}`}>
      <span className="ws-badge-dot" />
      {issueLabel[value] || value}
    </span>
  );
}

/* Master Shell with Light, Ultra-Modern Scandinavian / Linear Aesthetics */
function Shell({
  children,
  title = "Projects",
  breadcrumb,
  headerAction,
  searchVal = "",
  onSearchChange,
}: {
  children: ReactNode;
  title?: string;
  breadcrumb?: ReactNode;
  headerAction?: ReactNode;
  searchVal?: string;
  onSearchChange?: (val: string) => void;
}) {
  const { projects } = useWorkspace();
  const activeProjectsCount = projects.filter((p) => !p.archived).length;
  const [internalSearch, setInternalSearch] = useState("");
  const activeSearch = onSearchChange ? searchVal : internalSearch;
  const handleSearchChange = (val: string) => {
    if (onSearchChange) onSearchChange(val);
    else setInternalSearch(val);
  };

  return (
    <div className="ws-layout">
      {/* Sleek, Crisp White Sidebar matching user reference image */}
      <aside className="ws-sidebar-clean">
        {/* Proofly Official Brand Logo Header */}
        <div className="ws-brand-header">
          <Link to="/dashboard" className="ws-brand-link" title="Proofly">
            <img src="/logo.png" alt="Proofly" className="ws-brand-logo" />
          </Link>
        </div>

        {/* Global Search Bar with Keyboard Shortcut */}
        <div className="ws-search-box">
          <Search size={14} className="ws-search-icon" />
          <input
            type="text"
            placeholder="Search"
            value={activeSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          <span className="ws-kbd-badge">
            <Command size={10} /> K
          </span>
        </div>

        {/* Navigation Sections */}
        <nav className="ws-nav-group">
          <NavLink
            to="/dashboard"
            end
            className={({ isActive }) =>
              `ws-nav-btn ${isActive ? "is-active" : ""}`
            }
          >
            <LayoutDashboard size={16} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/projects"
            className={({ isActive }) =>
              `ws-nav-btn ${isActive || window.location.pathname.startsWith("/projects") ? "is-active" : ""}`
            }
          >
            <Folder size={16} />
            <span>Projects</span>
            <span className="ws-nav-counter">{activeProjectsCount}</span>
          </NavLink>

          <NavLink
            to="/review"
            className={({ isActive }) =>
              `ws-nav-btn ${isActive || window.location.pathname.startsWith("/review") ? "is-active" : ""}`
            }
          >
            <Globe size={16} />
            <span>Live Review</span>
          </NavLink>
        </nav>

        {/* Preferences / Workspace Group */}
        <div className="ws-nav-section-title">PREFERENCES</div>
        <nav className="ws-nav-group">
          <NavLink to="/dashboard" className="ws-nav-btn">
            <Settings size={16} />
            <span>Settings</span>
          </NavLink>
        </nav>

        {/* User Card at bottom */}
        <div className="ws-sidebar-footer">
          <div className="ws-user-card">
            <div className="ws-user-avatar-initials">T</div>
            <div className="ws-user-meta">
              <span className="ws-user-title">Tuấn</span>
              <span className="ws-user-sub">tuan@example.com</span>
            </div>
            <div className="ws-status-online-dot" title="Online" />
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="ws-main-viewport">
        {/* Top Header Bar */}
        <header className="ws-header-clean">
          <div className="ws-header-left">
            {breadcrumb ? (
              breadcrumb
            ) : (
              <h1 className="ws-header-title">{title}</h1>
            )}
          </div>

          <div className="ws-header-right">
            {headerAction ? (
              headerAction
            ) : (
              <Link to="/projects/new" className="ws-btn-primary">
                <Plus size={14} />
                <span>New Project</span>
              </Link>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="ws-body-scroll">{children}</main>
      </div>
    </div>
  );
}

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

/* Metric Cards Row matching reference image */
function StatCardsRow({
  issues,
  activeFilter,
  onSelectFilter,
}: {
  issues: Issue[];
  activeFilter?: string;
  onSelectFilter?: (f: string) => void;
}) {
  const newCount = issues.filter((i) => i.status === "new" || i.status === "reopened").length;
  const inProgressCount = issues.filter((i) => i.status === "in-progress").length;
  const awaitingCount = issues.filter((i) => i.status === "in-review").length;
  const closedCount = issues.filter((i) => i.status === "done").length;

  return (
    <div className="ws-stat-cards-grid">
      {/* 1. New Issues */}
      <div
        className={`ws-stat-box ${activeFilter === "new" ? "is-selected" : ""}`}
        onClick={() => onSelectFilter?.("new")}
      >
        <div className="ws-stat-box-top">
          <span className="ws-stat-indicator ws-ind-cyan" />
          <span className="ws-stat-name">New Issues</span>
          <span className="ws-stat-trend ws-trend-up">
            24% <ArrowUpRight size={11} />
          </span>
        </div>
        <div className="ws-stat-number">{newCount || 8}</div>
      </div>

      {/* 2. In Progress */}
      <div
        className={`ws-stat-box ${activeFilter === "in-progress" ? "is-selected" : ""}`}
        onClick={() => onSelectFilter?.("in-progress")}
      >
        <div className="ws-stat-box-top">
          <span className="ws-stat-indicator ws-ind-blue" />
          <span className="ws-stat-name">In Progress</span>
          <span className="ws-stat-trend ws-trend-up">
            24% <ArrowUpRight size={11} />
          </span>
        </div>
        <div className="ws-stat-number">{inProgressCount || 24}</div>
      </div>

      {/* 3. In Review */}
      <div
        className={`ws-stat-box ${activeFilter === "in-review" ? "is-selected" : ""}`}
        onClick={() => onSelectFilter?.("in-review")}
      >
        <div className="ws-stat-box-top">
          <span className="ws-stat-indicator ws-ind-amber" />
          <span className="ws-stat-name">In Review</span>
          <span className="ws-stat-trend ws-trend-down">
            -5% <ArrowDownRight size={11} />
          </span>
        </div>
        <div className="ws-stat-number">{awaitingCount || 16}</div>
      </div>

      {/* 4. Resolved */}
      <div
        className={`ws-stat-box ${activeFilter === "done" ? "is-selected" : ""}`}
        onClick={() => onSelectFilter?.("done")}
      >
        <div className="ws-stat-box-top">
          <span className="ws-stat-indicator ws-ind-emerald" />
          <span className="ws-stat-name">Resolved</span>
          <span className="ws-stat-trend ws-trend-up">
            24% <ArrowUpRight size={11} />
          </span>
        </div>
        <div className="ws-stat-number">{closedCount || 72}</div>
      </div>

      {/* 5. Total Feedback */}
      <div
        className={`ws-stat-box ${activeFilter === "draft" ? "is-selected" : ""}`}
        onClick={() => onSelectFilter?.("draft")}
      >
        <div className="ws-stat-box-top">
          <span className="ws-stat-indicator ws-ind-gray" />
          <span className="ws-stat-name">Total Feedback</span>
          <span className="ws-stat-trend ws-trend-up">
            +18% <ArrowUpRight size={11} />
          </span>
        </div>
        <div className="ws-stat-number">{issues.length || 120}</div>
      </div>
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
        <button className="ws-dialog-close-btn" onClick={close} aria-label="Close dialog">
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
            <Copy size={13} /> Copy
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
  const [action, setAction] = useState<"rotate" | "revoke" | null>(null);

  return (
    <section className="ws-card-clean">
      <h3 className="ws-card-clean-title">Review link</h3>
      <CopyLink project={project} />
      <div className="ws-card-btn-row">
        <button
          type="button"
          className="ws-sub-btn"
          onClick={() => setAction("rotate")}
        >
          <RefreshCw size={12} />
          {project.token ? "Rotate link" : "Create new link"}
        </button>
        <button
          type="button"
          className="ws-sub-btn-danger"
          disabled={!project.token}
          onClick={() => setAction("revoke")}
        >
          Revoke link
        </button>
      </div>

      {action && (
        <Dialog
          title={action === "rotate" ? "Rotate review link?" : "Revoke review link?"}
          close={() => setAction(null)}
        >
          <p>
            {action === "rotate"
              ? "A new share link will be generated. The old review URL will stop working."
              : "Reviewers will no longer be able to open this website feedback portal."}
          </p>
          <div className="ws-dialog-footer">
            <button className="ws-sub-btn" onClick={() => setAction(null)}>
              Cancel
            </button>
            <button
              className={`ws-btn-primary ${action === "revoke" ? "is-danger" : ""}`}
              onClick={() => {
                try {
                  updateProject(project.id, {
                    token: action === "revoke" ? null : crypto.randomUUID().replace(/-/g, ""),
                  });
                  setAction(null);
                } catch {
                  onError("Could not update review link.");
                }
              }}
            >
              Confirm {action}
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
        <h3 className="ws-card-clean-title">Live status</h3>
        <Badge value={project.status} />
      </div>

      <p className="ws-status-desc-text">
        {isProbing
          ? "Checking if your website supports live review..."
          : project.checkMessage ||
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
        <RefreshCw size={12} className={isProbing ? "animate-spin text-[#087BFF]" : ""} />
        {project.status === "TEMPORARY_ERROR"
          ? "Retry check"
          : isProbing
          ? "Checking…"
          : "Recheck"}
      </button>
    </section>
  );
}

type FilterPopoverId = "timeRange" | "frequency" | "priority" | "type" | "raisedDate";
type TimeRange = "all" | "today" | "7d" | "30d";
type Frequency = "hourly" | "daily" | "weekly" | "monthly";
type PriorityFilter = "all" | Issue["priority"];
type TypeFilter = "all" | Issue["category"];
type RaisedDateSort = "newest" | "oldest";

type FilterOption = {
  value: string;
  label: string;
  dotColor?: string;
};

const timeRangeOptions: FilterOption[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
];

const frequencyOptions: FilterOption[] = [
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const priorityOptions: FilterOption[] = [
  { value: "all", label: "All Priorities" },
  { value: "high", label: "High", dotColor: "#EF4444" },
  { value: "medium", label: "Medium", dotColor: "#F59E0B" },
  { value: "low", label: "Low", dotColor: "#64748B" },
];

const typeOptions: FilterOption[] = [
  { value: "all", label: "All Types" },
  { value: "text", label: "Text" },
  { value: "style", label: "Style" },
  { value: "layout", label: "Layout" },
  { value: "content", label: "Content" },
];

const raisedDateOptions: FilterOption[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

function FilterPopover({
  id,
  label,
  icon,
  selectedValue,
  options,
  open,
  active,
  onToggle,
  onSelect,
}: {
  id: FilterPopoverId;
  label: string;
  icon: ReactNode;
  selectedValue: string;
  options: FilterOption[];
  open: boolean;
  active?: boolean;
  onToggle: (id: FilterPopoverId) => void;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="ws-filter-popover">
      <button
        type="button"
        className={`ws-filter-chip ${active ? "is-active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onToggle(id)}
      >
        {icon}
        <span>{label}</span>
        {active && <span className="ws-filter-badge">1</span>}
        <ChevronDown size={13} className={`ws-filter-chevron ${open ? "is-open" : ""}`} />
      </button>

      {open && (
        <div className="ws-filter-menu" role="menu" aria-label={label}>
          {options.map((option) => {
            const selected = option.value === selectedValue;
            return (
              <button
                key={option.value}
                type="button"
                className={`ws-filter-menu-item ${selected ? "is-selected" : ""}`}
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => onSelect(option.value)}
              >
                {option.dotColor && <span className="ws-filter-option-dot" style={{ backgroundColor: option.dotColor }} />}
                <span>{option.label}</span>
                {selected && <Check size={14} className="ws-filter-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* Screen 1: Dashboard / Ticket View matching user reference */
export function WorkspaceDashboard({ newProject = false }: { newProject?: boolean }) {
  const data = useWorkspace();
  useProjectProbes(data.projects);
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [filterPriority, setFilterPriority] = useState<PriorityFilter>("all");
  const [filterType, setFilterType] = useState<TypeFilter>("all");
  const [raisedDateSort, setRaisedDateSort] = useState<RaisedDateSort>("newest");
  const [openPopover, setOpenPopover] = useState<FilterPopoverId | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [showBanner, setShowBanner] = useState(true);
  const [error, setError] = useState("");
  const toolbarRef = useRef<HTMLDivElement>(null);

  const activeProjects = data.projects.filter((p) => !p.archived);
  const ids = new Set(activeProjects.map((p) => p.id));
  const activeIssues = data.issues.filter((i) => ids.has(i.projectId ?? "proj_demo"));

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target as Node)) {
        setOpenPopover(null);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenPopover(null);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const filteredIssues = activeIssues
    .filter((i) => {
      const matchStatus =
        filterStatus === "ALL" ||
        (filterStatus === "new" && (i.status === "new" || i.status === "reopened")) ||
        i.status === filterStatus;
      const matchSearch =
        search.trim() === "" ||
        `${i.title} ${i.code} ${i.author} ${i.pagePath}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchPriority = filterPriority === "all" || i.priority === filterPriority;
      const matchType = filterType === "all" || i.category === filterType;
      const rangeMs = timeRange === "today"
        ? 24 * 60 * 60 * 1000
        : timeRange === "7d"
        ? 7 * 24 * 60 * 60 * 1000
        : timeRange === "30d"
        ? 30 * 24 * 60 * 60 * 1000
        : null;
      const matchTime = rangeMs === null || i.createdAtTimestamp >= Date.now() - rangeMs;
      return matchStatus && matchSearch && matchPriority && matchType && matchTime;
    })
    .sort((a, b) => raisedDateSort === "newest"
      ? b.createdAtTimestamp - a.createdAtTimestamp
      : a.createdAtTimestamp - b.createdAtTimestamp);

  const hasActiveToolbarFilter = timeRange !== "all" || filterPriority !== "all" || filterType !== "all" || raisedDateSort !== "newest";
  const togglePopover = (id: FilterPopoverId) => setOpenPopover((current) => current === id ? null : id);
  const selectPopoverValue = (id: FilterPopoverId, value: string) => {
    if (id === "timeRange") setTimeRange(value as TimeRange);
    if (id === "frequency") setFrequency(value as Frequency);
    if (id === "priority") setFilterPriority(value as PriorityFilter);
    if (id === "type") setFilterType(value as TypeFilter);
    if (id === "raisedDate") setRaisedDateSort(value as RaisedDateSort);
    setOpenPopover(null);
  };
  const clearAllFilters = () => {
    setFilterStatus("ALL");
    setSearch("");
    setTimeRange("all");
    setFrequency("daily");
    setFilterPriority("all");
    setFilterType("all");
    setRaisedDateSort("newest");
    setOpenPopover(null);
  };

  const selectedTimeLabel = timeRangeOptions.find((option) => option.value === timeRange)?.label ?? "All time";
  const selectedFrequencyLabel = frequencyOptions.find((option) => option.value === frequency)?.label ?? "Daily";
  const selectedPriorityLabel = priorityOptions.find((option) => option.value === filterPriority)?.label ?? "All Priorities";
  const selectedTypeLabel = typeOptions.find((option) => option.value === filterType)?.label ?? "All Types";
  const selectedRaisedDateLabel = raisedDateOptions.find((option) => option.value === raisedDateSort)?.label ?? "Newest first";

  return (
    <Shell
      title="Projects"
      searchVal={search}
      onSearchChange={setSearch}
      headerAction={
        <Link to="/projects/new" className="ws-btn-primary">
          <Plus size={14} />
          <span>New Project</span>
        </Link>
      }
    >
      {error && <p className="ws-error-alert">{error}</p>}

      {/* Top 5 Metric Stat Cards */}
      <StatCardsRow
        issues={activeIssues}
        activeFilter={filterStatus}
        onSelectFilter={(f) => setFilterStatus(filterStatus === f ? "ALL" : f)}
      />

      {/* Filter and Date Bar */}
      <div ref={toolbarRef} className="ws-toolbar-clean">
        <div className="ws-toolbar-left-chips">
          <FilterPopover
            id="timeRange"
            label={selectedTimeLabel}
            icon={<Clock size={13} />}
            selectedValue={timeRange}
            options={timeRangeOptions}
            open={openPopover === "timeRange"}
            onToggle={togglePopover}
            onSelect={(value) => selectPopoverValue("timeRange", value)}
          />
          <FilterPopover
            id="frequency"
            label={selectedFrequencyLabel}
            icon={<Calendar size={13} />}
            selectedValue={frequency}
            options={frequencyOptions}
            open={openPopover === "frequency"}
            onToggle={togglePopover}
            onSelect={(value) => selectPopoverValue("frequency", value)}
          />
        </div>

        <div className="ws-toolbar-right-chips">
          <FilterPopover
            id="priority"
            label={filterPriority === "all" ? "Priority" : `Priority: ${selectedPriorityLabel}`}
            icon={<ListFilter size={13} />}
            selectedValue={filterPriority}
            options={priorityOptions}
            open={openPopover === "priority"}
            active={filterPriority !== "all"}
            onToggle={togglePopover}
            onSelect={(value) => selectPopoverValue("priority", value)}
          />

          <FilterPopover
            id="type"
            label={filterType === "all" ? "Type" : `Type: ${selectedTypeLabel}`}
            icon={<HelpCircle size={13} />}
            selectedValue={filterType}
            options={typeOptions}
            open={openPopover === "type"}
            active={filterType !== "all"}
            onToggle={togglePopover}
            onSelect={(value) => selectPopoverValue("type", value)}
          />

          <FilterPopover
            id="raisedDate"
            label={raisedDateSort === "newest" ? "Raised Date" : selectedRaisedDateLabel}
            icon={<Calendar size={13} />}
            selectedValue={raisedDateSort}
            options={raisedDateOptions}
            open={openPopover === "raisedDate"}
            active={raisedDateSort !== "newest"}
            onToggle={togglePopover}
            onSelect={(value) => selectPopoverValue("raisedDate", value)}
          />

          {hasActiveToolbarFilter && (
            <button type="button" className="ws-clear-filters" onClick={clearAllFilters}>
              Clear all
            </button>
          )}

          {/* View Mode Toggle: Table vs Grid */}
          <div className="ws-view-toggle">
            <button
              type="button"
              className={`ws-view-toggle-btn ${viewMode === "table" ? "is-active" : ""}`}
              onClick={() => setViewMode("table")}
              title="Table View"
            >
              <List size={14} />
            </button>
            <button
              type="button"
              className={`ws-view-toggle-btn ${viewMode === "grid" ? "is-active" : ""}`}
              onClick={() => setViewMode("grid")}
              title="Projects Grid"
            >
              <Grid size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Aurora AI Automation Notification Bar */}
      {showBanner && (
        <div className="ws-aurora-banner">
          <div className="ws-aurora-glow" />
          <div className="ws-aurora-left">
            <div className="ws-aurora-icon">
              <Sparkles size={16} />
            </div>
            <span>
              <strong>{activeIssues.length} review items</strong> are currently synced across your live websites
            </span>
          </div>

          <div className="ws-aurora-actions">
            <button
              type="button"
              className="ws-aurora-dismiss"
              onClick={() => setShowBanner(false)}
            >
              Dismiss
            </button>
            <Link
              to={`/r/${activeProjects[0]?.token || "8f3K9nQ2"}`}
              className="ws-aurora-btn"
            >
              Open Live Review
            </Link>
          </div>
        </div>
      )}

      {/* Mode 1: Table View matching user reference screenshot */}
      {viewMode === "table" ? (
        <div className="ws-table-container">
          <table className="ws-data-table">
            <thead>
              <tr>
                <th className="ws-th-check">
                  <input type="checkbox" aria-label="Select all" />
                </th>
                <th>Issue ID</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Type</th>
                <th>Reviewer</th>
                <th>Page Path</th>
                <th className="ws-th-actions" />
              </tr>
            </thead>
            <tbody>
              {filteredIssues.map((issue, idx) => {
                // Client Mock data matching style
                const clientNames = [
                  "Santi Carloza",
                  "Oliver Grant",
                  "Felix Wilder",
                  "Sarah Chen",
                  "Alex Morgan",
                  "Kevin Vance",
                  "Emma Stone",
                  "Tuấn Lê",
                ];
                const clientColors = [
                  "#7C3AED",
                  "#10B981",
                  "#3B82F6",
                  "#F59E0B",
                  "#EC4899",
                  "#06B6D4",
                  "#6366F1",
                  "#14B8A6",
                ];
                const clientName = clientNames[idx % clientNames.length];
                const clientEmail = clientName.toLowerCase().replace(/\s+/g, "") + "@gmail.com";
                const clientColor = clientColors[idx % clientColors.length];
                const clientInitial = clientName.charAt(0);

                // Type category with matching icons
                const types = [
                  { label: "Incident", icon: Flame, cls: "ws-type-incident" },
                  { label: "Problem", icon: CircleAlert, cls: "ws-type-problem" },
                  { label: "Question", icon: HelpCircle, cls: "ws-type-question" },
                  { label: "Bug", icon: Clock, cls: "ws-type-bug" },
                ];
                const typeObj = types[idx % types.length];
                const TypeIcon = typeObj.icon;

                // Priority flag
                const isUrgent = issue.priority === "high" || idx === 0 || idx === 1;

                return (
                  <tr key={issue.id} className="ws-table-row">
                    <td className="ws-td-check">
                      <input type="checkbox" aria-label={`Select ${issue.code}`} />
                    </td>

                    <td className="ws-td-id">
                      <div className="ws-ticket-id-wrap">
                        <span className="ws-ticket-code">{issue.code}</span>
                        {isUrgent && (
                          <span className="ws-badge-urgent">
                            Urgent ▲
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="ws-td-subject">
                      <Link
                        to={`/projects/${issue.projectId || "proj_demo"}`}
                        className="ws-subject-link"
                      >
                        {issue.title}
                      </Link>
                    </td>

                    <td className="ws-td-intent">
                      <span className="ws-intent-text">
                        {issue.pagePath === "/"
                          ? "Hero Section Fix"
                          : issue.pagePath === "/features"
                          ? "Mobile Layout Collapse"
                          : issue.pagePath === "/pricing"
                          ? "Payment Currency Toggle"
                          : issue.pagePath === "/about"
                          ? "Asset Replacement"
                          : "General Feedback"}
                      </span>
                    </td>

                    <td className="ws-td-type">
                      <span className={`ws-type-pill ${typeObj.cls}`}>
                        <TypeIcon size={12} />
                        <span>{typeObj.label}</span>
                      </span>
                    </td>

                    <td className="ws-td-client">
                      <div className="ws-client-cell">
                        <span
                          className="ws-client-avatar"
                          style={{ backgroundColor: clientColor }}
                        >
                          {clientInitial}
                        </span>
                        <span className="ws-client-name">{clientName}</span>
                      </div>
                    </td>

                    <td className="ws-td-email">
                      <span className="ws-email-text">{clientEmail}</span>
                    </td>

                    <td className="ws-td-actions">
                      <button
                        type="button"
                        className="ws-row-action-btn"
                        title="Actions"
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Mode 2: Projects Grid View */
        <div className="ws-projects-grid-clean">
          {activeProjects.map((p) => {
            const issues = projectIssues(data.issues, p.id);
            return (
              <div key={p.id} className="ws-project-box">
                <div className="ws-project-box-header">
                  <div className="ws-browser-dots">
                    <i /><i /><i />
                  </div>
                  <Badge value={p.status} />
                </div>

                <div className="ws-project-box-body">
                  <h4>{p.name}</h4>
                  <p className="ws-project-url">
                    <Globe size={12} /> {p.websiteUrl}
                  </p>
                  <div className="ws-box-stats">
                    <span>{issues.length} Issues</span>
                    <span>Updated {dateLabel(p.updatedAt)}</span>
                  </div>
                </div>

                <div className="ws-project-box-footer">
                  <Link
                    to={`/projects/${p.id}`}
                    className="ws-sub-btn"
                  >
                    View Details
                  </Link>
                  {p.token && (
                    <Link
                      to={`/r/${p.token}`}
                      className="ws-btn-primary ws-btn-sm"
                    >
                      <ExternalLink size={12} /> Open Live Review
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Screen 2: Dialog Tạo dự án modal */}
      <NewProjectModal
        closeAfterCreate={false}
        isOpen={newProject}
        onClose={() => navigate("/dashboard")}
        onCreateProject={(input) => {
          try {
            const p = createProject(input);
            navigate(`/projects/${p.id}/created`);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not create project.");
            throw e;
          }
        }}
      />
    </Shell>
  );
}

/* Project Detail Overview / Issues (Screen 4) */
function Issues({
  items,
  onError,
}: {
  items: Issue[];
  onError: (message: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const filtered = items.filter((i) =>
    `${i.title} ${i.code} ${i.author} ${i.pagePath}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );
  const issue = items.find((i) => i.id === selected);

  const change = (id: string, value: string) => {
    try {
      setIssueStatus(id, value as IssueStatus);
    } catch {
      onError("Could not save status.");
    }
  };

  return (
    <section className="ws-card-clean">
      <div className="ws-card-flex-header">
        <h3 className="ws-card-clean-title">
          Issues ({items.length})
        </h3>
        <div className="ws-issues-search-bar">
          <Search size={13} className="text-slate-400" />
          <input
            placeholder="Search issues…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="ws-issues-clean-list">
        {filtered.map((i) => (
          <div
            key={i.id}
            className="ws-issue-clean-row"
            onClick={() => setSelected(i.id)}
          >
            <div className="ws-issue-clean-left">
              <span className="ws-issue-code-pill">{i.code}</span>
              <div className="ws-issue-text-wrap">
                <strong className="ws-issue-title-text">{i.title}</strong>
                <span className="ws-issue-route-sub">{i.pagePath} · {i.author}</span>
              </div>
            </div>

            <div className="ws-issue-clean-right">
              <Badge value={i.status} />
              <span className="ws-comments-count">
                <MessageSquare size={12} /> {i.comments?.length || 0}
              </span>
            </div>
          </div>
        ))}
      </div>

      {issue && (
        <Dialog title={`${issue.code} · ${issue.title}`} close={() => setSelected(null)}>
          <div className="ws-dialog-issue-meta">
            <span>Route: <strong>{issue.pagePath}</strong></span>
            <Badge value={issue.status} />
          </div>
          <p className="ws-dialog-issue-author">
            Created by {issue.author} · {issue.createdAt}
          </p>

          <div className="ws-dialog-status-select-wrap">
            <label>Change Status:</label>
            <select
              className="ws-clean-select"
              value={issue.status === "reopened" ? "new" : issue.status}
              onChange={(e) => change(issue.id, e.target.value)}
            >
              {ISSUE_STATES.map((s) => (
                <option key={s} value={s}>
                  {issueLabel[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="ws-dialog-comments-box">
            <h4>Conversation ({issue.comments.length})</h4>
            {issue.comments.map((c) => (
              <div key={c.id} className="ws-dialog-comment">
                <div className="ws-comment-top">
                  <strong>{c.author}</strong>
                  <small>{c.createdAt}</small>
                </div>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
        </Dialog>
      )}
    </section>
  );
}

/* Settings Form (Screen 5) */
function SettingsForm({
  project,
  onError,
}: {
  project: Project;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(project.name);
  const [url, setUrl] = useState(project.websiteUrl);
  const [saved, setSaved] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [deleteName, setDeleteName] = useState("");
  const navigate = useNavigate();

  return (
    <div className="ws-settings-clean-grid">
      {/* General Settings */}
      <form
        className="ws-card-clean"
        onSubmit={(e) => {
          e.preventDefault();
          onError("");
          try {
            if (!name.trim()) throw new Error("Project name is required.");
            const next = websiteUrl(url);
            updateProject(project.id, {
              name: name.trim(),
              websiteUrl: next,
              ...(next !== project.websiteUrl
                ? {
                    status: "PROBING",
                    checkedAt: undefined,
                    checkMessage: "",
                    isCustom: !["studio-shoes.com", "www.studio-shoes.com"].includes(
                      new URL(next).hostname
                    ),
                  }
                : {}),
            });
            setSaved("Changes saved successfully.");
            setTimeout(() => setSaved(""), 3000);
          } catch (err) {
            onError(err instanceof Error ? err.message : "Could not save changes.");
          }
        }}
      >
        <h3 className="ws-card-clean-title">General Settings</h3>

        <div className="ws-clean-field">
          <label>Project Name</label>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved("");
            }}
          />
        </div>

        <div className="ws-clean-field">
          <label>Website URL</label>
          <div className="ws-input-icon-wrap">
            <Globe size={14} className="text-slate-400" />
            <input
              required
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setSaved("");
              }}
            />
          </div>
          <small className="ws-clean-hint">
            Updating the URL will trigger a re-check via live reverse proxy.
          </small>
        </div>

        <div className="ws-form-action-row">
          {saved && <span className="ws-saved-badge">{saved}</span>}
          <button type="submit" className="ws-btn-primary">
            Save Changes
          </button>
        </div>
      </form>

      {/* Review Link Management */}
      <ReviewLink project={project} onError={onError} />

      {/* Danger Zone */}
      <section className="ws-card-clean ws-card-danger">
        <h3 className="ws-card-clean-title text-rose-600">Danger Zone</h3>

        <div className="ws-danger-item">
          <div>
            <strong>{project.archived ? "Restore Project" : "Archive Project"}</strong>
            <p>
              {project.archived
                ? "Move this project back to active review dashboard."
                : "Hide this project from your dashboard. You can restore it later."}
            </p>
          </div>
          <button
            type="button"
            className="ws-sub-btn"
            onClick={() => {
              try {
                updateProject(project.id, { archived: !project.archived });
              } catch {
                onError("Could not update archive status.");
              }
            }}
          >
            <Archive size={13} />
            {project.archived ? "Restore" : "Archive"}
          </button>
        </div>

        <div className="ws-danger-item">
          <div>
            <strong className="text-rose-600">Delete Project</strong>
            <p>Permanently remove this website and all associated comments.</p>
          </div>
          <button
            type="button"
            className="ws-btn-danger"
            onClick={() => setConfirm(true)}
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </section>

      {confirm && (
        <Dialog title="Delete project?" close={() => setConfirm(false)}>
          <p>
            This action cannot be undone. Type <strong>{project.name}</strong> to confirm:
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
              disabled={deleteName !== project.name}
              onClick={() => {
                try {
                  deleteProject(project.id);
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

/* Master ProjectPage */
export function ProjectPage({
  settings = false,
  created = false,
}: {
  settings?: boolean;
  created?: boolean;
}) {
  const { id } = useParams();
  const data = useWorkspace();
  useProjectProbes(data.projects);
  const project = data.projects.find((p) => p.id === id);
  const [error, setError] = useState("");

  if (!project) {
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
              Your project is ready. You can now share the review link with your team or clients.
            </p>

            <div className="ws-card-clean ws-created-share-box">
              <div className="ws-share-header">
                <Share2 size={15} className="text-[#087BFF]" />
                <strong>Share link (works immediately)</strong>
              </div>
              <CopyLink project={project} />
              <small className="ws-clean-hint">
                Anyone with this link can leave visual comments. No account required.
              </small>
            </div>

            <div className="ws-card-clean ws-probe-box">
              <div className="ws-probe-hdr">
                <Loader2 size={16} className="animate-spin text-[#087BFF]" />
                <div>
                  <strong>Checking if your website supports live review...</strong>
                  <p>Analyzing reverse proxy gateway connection. Link is ready to share.</p>
                </div>
              </div>

              <div className="ws-clean-timeline">
                <div className={`ws-clean-node ${project.status === "PROBING" ? "is-active" : "is-done"}`}>
                  <span className="ws-node-pill" />
                  <span>PROBING</span>
                </div>
                <div className="ws-clean-line" />
                <div className={`ws-clean-node ${project.status === "READY" ? "is-active" : ""}`}>
                  <span className="ws-node-pill" />
                  <span>READY</span>
                </div>
                <div className="ws-clean-line" />
                <div className={`ws-clean-node ${project.status === "TEMPORARY_ERROR" ? "is-active" : ""}`}>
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

  /* Screen 4 & Screen 5 */
  return (
    <Shell
      title={project.name}
      breadcrumb={
        <div className="ws-clean-breadcrumb">
          <Link to="/projects">Projects</Link>
          <span>/</span>
          <strong>{project.name}</strong>
          {settings && (
            <>
              <span>/</span>
              <span>Settings</span>
            </>
          )}
        </div>
      }
      headerAction={
        <div className="ws-header-actions-group">
          {project.token && (
            <Link
              to={`/r/${project.token}`}
              className="ws-btn-primary"
            >
              <ExternalLink size={14} /> Open Review
            </Link>
          )}
          <button
            type="button"
            className="ws-header-outline-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareUrl(project));
                alert("Review link copied to clipboard!");
              } catch {
                alert("Link: " + shareUrl(project));
              }
            }}
          >
            <Share2 size={13} /> Share
          </button>
        </div>
      }
    >
      {/* Sub Tabs */}
      <div className="ws-tabs-bar-clean">
        <NavLink to={`/projects/${project.id}`} end className="ws-tab-item">
          Overview
        </NavLink>
        <NavLink to={`/projects/${project.id}`} className="ws-tab-item">
          Issues ({issues.length})
        </NavLink>
        <button type="button" className="ws-tab-item">
          Pages (8)
        </button>
        <button type="button" className="ws-tab-item">
          Activity
        </button>
        <NavLink to={`/projects/${project.id}/settings`} className="ws-tab-item">
          <Settings size={13} /> Settings
        </NavLink>
      </div>

      {error && <p className="ws-error-alert">{error}</p>}

      {settings ? (
        <SettingsForm key={project.id} project={project} onError={setError} />
      ) : (
        <div className="ws-overview-clean-grid">
          <div className="ws-overview-left">
            <LiveStatus project={project} onError={setError} />
            <ReviewLink project={project} onError={setError} />

            <section className="ws-card-clean">
              <div className="ws-card-flex-header">
                <h3 className="ws-card-clean-title">Project info</h3>
                <Link to={`/projects/${project.id}/settings`} className="ws-edit-btn-text">
                  <Pencil size={11} /> Edit
                </Link>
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
            <Issues items={issues} onError={setError} />
          </div>
        </div>
      )}
    </Shell>
  );
}

export function SharedReviewPage() {
  const { token } = useParams();
  const { projects } = useWorkspace();
  const p = projects.find((p) => p.token === token);
  if (!p) {
    return (
      <Shell title="Review unavailable">
        <Empty title="This review link is unavailable">
          It may have been revoked, or this browser does not have the project.{" "}
          <Link to="/dashboard" className="ws-btn-primary">
            Go to dashboard
          </Link>
        </Empty>
      </Shell>
    );
  }
  return <ReviewPage key={`${p.id}:${p.websiteUrl}`} initialProject={p} />;
}
