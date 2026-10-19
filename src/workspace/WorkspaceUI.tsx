import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Camera,
  ChevronDown,
  Crown,
  Pin,
  Folder,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Users,
  X,
  Zap,
  LogOut,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { uploadImage } from "@/lib/upload";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { useWorkspace, toggleProjectPin, type ProjectMember } from "./store";

export const statusLabels: Record<string, string> = {
  new: "New",
  reopened: "Reopened",
  "in-progress": "In Progress",
  "in-review": "Review",
  done: "Resolved",
  READY: "Ready",
  PROBING: "Probing",
  TEMPORARY_ERROR: "Error",
  UNSUPPORTED: "Unsupported",
  active: "Active",
  invited: "Invited",
};

export function Badge({ value }: { value: string }) {
  return (
    <span
      className={`ws-badge ws-badge-${value.toLowerCase().replace(/_/g, "-")}`}
    >
      <span className="ws-badge-dot" />
      {statusLabels[value] || value}
    </span>
  );
}

export function Avatar({
  name,
  color,
  src,
}: {
  name: string;
  color?: string;
  src?: string;
}) {
  const [imgError, setImgError] = useState(false);
  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        className="ws-avatar"
        style={{ objectFit: "cover", borderRadius: "50%", padding: 0 }}
        onError={() => setImgError(true)}
      />
    );
  }
  return (
    <span
      className="ws-avatar"
      title={name}
      style={color ? { backgroundColor: `${color}18`, color } : undefined}
    >
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")}
    </span>
  );
}

export function AvatarStack({ members }: { members: ProjectMember[] }) {
  return (
    <div
      className="ws-avatar-stack"
      aria-label={members.map((member) => member.name).join(", ")}
    >
      {members.slice(0, 3).map((member) => (
        <Avatar key={member.id} name={member.name} color={member.avatarColor} />
      ))}
      {members.length > 3 && (
        <span className="ws-avatar">+{members.length - 3}</span>
      )}
    </div>
  );
}

export function ActionMenu({
  label,
  children,
  trigger,
}: {
  label: string;
  children: ReactNode;
  trigger: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="ws-icon-button" aria-label={label}>
          {trigger}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="ws-action-menu">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export { DropdownMenuItem as ActionItem };

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="ws-search-field">
      <Search size={17} />
      <input
        aria-label={placeholder.replace(/…|\.\.\./g, "")}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export function MetricCard({
  icon,
  label,
  value,
  detail,
  tone = "blue",
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  detail: string;
  tone?: string;
}) {
  return (
    <div className="ws-metric">
      <span className={`ws-feature-icon ws-tone-${tone}`}>{icon}</span>
      <div>
        <span className="ws-metric-label">{label}</span>
        <strong className="ws-metric-value">{value}</strong>
        <span className="ws-metric-detail">{detail}</span>
      </div>
    </div>
  );
}

export function Shell({
  children,
  title,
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
  onSearchChange?: (value: string) => void;
}) {
  const { projects, issues } = useWorkspace();
  const { user, profile, workspace, signOut, updateProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const userName = profile?.name || user?.user_metadata?.name || user?.email?.split("@")[0] || "User";
  const userEmail = user?.email || "";
  const userAvatar = profile?.avatar_url || user?.user_metadata?.avatar_url;
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const workspaceName = workspace?.name || "My Workspace";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [openSection, setOpenSection] = useState<"members" | "settings" | null>(
    () => {
      if (location.pathname.includes("/settings")) return "settings";
      if (location.search.includes("tab=members")) return "members";
      return null;
    },
  );
  useEffect(() => {
    setMobileOpen(false);
    setSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
    if (location.pathname.includes("/settings")) {
      setOpenSection("settings");
    } else if (location.search.includes("tab=members")) {
      setOpenSection("members");
    }
  }, [location.pathname, location.search]);
  const pending = issues.filter((issue) => issue.status !== "done");
  const active = projects.filter((project) => !project.archived);
  const term = onSearchChange ? searchVal : search;
  return (
    <div className="ws-layout">
      {mobileOpen && (
        <button
          className="ws-mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={`ws-sidebar-clean ${mobileOpen ? "is-open" : ""}`}>
        <div className="ws-sidebar-header">
          <Link
            to="/projects"
            className="ws-brand-link"
            aria-label="Proofly projects"
          >
            <img src="/logo.png" alt="Proofly" className="ws-brand-logo" />
          </Link>
          <button
            type="button"
            className="ws-sidebar-close"
            aria-label="Close sidebar"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <nav className="ws-nav-group" aria-label="Workspace navigation">
          <NavLink
            to="/projects"
            className={`ws-nav-btn ${location.pathname.startsWith("/projects") && !location.search.includes("inbox") ? "is-active" : ""}`}
          >
            <Folder size={21} />
            Projects
          </NavLink>
          <Link
            to="/projects?view=inbox"
            className={`ws-nav-btn ${location.search.includes("inbox") ? "is-active" : ""}`}
          >
            <MessageSquare size={21} />
            Inbox
            {pending.length > 0 && (
              <span className="ws-inbox-count">{pending.length}</span>
            )}
          </Link>
          <NavLink
            to="/activity"
            className={({ isActive }) =>
              `ws-nav-btn ${isActive ? "is-active" : ""}`
            }
          >
            <Zap size={21} />
            Activity
          </NavLink>
          {(["members", "settings"] as const).map((section) => {
            const isOpen = openSection === section;
            return (
              <div className="ws-nav-section" key={section}>
                <button
                  type="button"
                  className={`ws-nav-btn ${isOpen ? "is-open" : ""}`}
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenSection((cur) => (cur === section ? null : section))
                  }
                >
                  {section === "members" ? (
                    <Users size={21} />
                  ) : (
                    <Settings size={21} />
                  )}
                  {section === "members" ? "Project teams" : "Project settings"}
                  <ChevronDown
                    size={14}
                    className={`ws-nav-chevron ${isOpen ? "is-rotated" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="ws-nav-subitems">
                    {active.map((project) => {
                      const isSubActive =
                        section === "members"
                          ? location.pathname === `/projects/${project.id}` &&
                            location.search.includes("tab=members")
                          : location.pathname ===
                            `/projects/${project.id}/settings`;
                      return (
                        <Link
                          key={project.id}
                          to={
                            section === "members"
                              ? `/projects/${project.id}?tab=members`
                              : `/projects/${project.id}/settings`
                          }
                          className={isSubActive ? "is-active" : ""}
                          title={project.name}
                        >
                          {section === "members" ? (
                            <Users size={13} />
                          ) : (
                            <Settings size={13} />
                          )}
                          <span>{project.name}</span>
                        </Link>
                      );
                    })}
                    {!active.length && <small>No active projects</small>}
                  </div>
                )}
              </div>
            );
          })}
          <section className="ws-favorites" aria-label="Favorite projects">
            <h3>Favorites</h3>
            {projects
              .filter((p) => p.pinned && !p.archived)
              .map((project) => (
                <div key={project.id}>
                  <Link to={`/projects/${project.id}`}>
                    <Folder size={16} />
                    <span>{project.name}</span>
                  </Link>
                  <button
                    className="ws-icon-button ws-pin-btn"
                    aria-label={`Unpin ${project.name}`}
                    onClick={() => toggleProjectPin(project.id)}
                  >
                    <Pin size={13} fill="#EAB308" color="#CA8A04" />
                  </button>
                </div>
              ))}
            {!projects.some((p) => p.pinned && !p.archived) && (
              <p>Pin projects from their menu for quick access.</p>
            )}
          </section>
        </nav>
        <div className="ws-upgrade-card">
          <Crown size={20} />
          <strong>Upgrade to Pro</strong>
          <p>Explore plans for your next project.</p>
          <Link to="/#pricing">View Plans</Link>
        </div>
      </aside>
      <div className="ws-main-viewport">
        <header className="ws-header-clean">
          <button
            className="ws-icon-button ws-mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={21} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ws-workspace-switch">
                <Avatar name={workspaceName} />
                <span>{workspaceName}</span>
                <ChevronDown size={15} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="ws-action-menu">
              <DropdownMenuItem asChild>
                <Link to="/projects">All projects ({active.length})</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/review">Live Review</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="ws-global-search">
            <SearchField
              value={term}
              onChange={onSearchChange || setSearch}
              placeholder="Search projects, feedback, or teammates..."
            />
            {!onSearchChange && term.trim() && (
              <div className="ws-search-results">
                {projects
                  .filter((project) =>
                    `${project.name} ${project.websiteUrl}`
                      .toLowerCase()
                      .includes(term.toLowerCase()),
                  )
                  .map((project) => (
                    <Link
                      key={project.id}
                      to={`/projects/${project.id}`}
                      onClick={() => setSearch("")}
                    >
                      <Folder size={15} />
                      {project.name}
                    </Link>
                  ))}
                {issues
                  .filter((issue) =>
                    `${issue.title} ${issue.author}`
                      .toLowerCase()
                      .includes(term.toLowerCase()),
                  )
                  .slice(0, 5)
                  .map((issue) => (
                    <Link
                      key={issue.id}
                      to={`/projects/${issue.projectId || "proj_demo"}?tab=issues&issue=${issue.id}`}
                      onClick={() => setSearch("")}
                    >
                      <MessageSquare size={15} />
                      {issue.title}
                    </Link>
                  ))}
                <span>Search results for “{term}”</span>
              </div>
            )}
          </div>
          <ActionMenu
            label="Open feedback inbox"
            trigger={
              <span className="ws-notification-icon">
                <Bell size={21} />
                {pending.length > 0 && <i />}
              </span>
            }
          >
            <DropdownMenuItem asChild>
              <Link to="/projects?view=inbox">
                {pending.length} open feedback items
              </Link>
            </DropdownMenuItem>
          </ActionMenu>
          <ActionMenu
            label="Workspace menu"
            trigger={
              <>
                <Avatar name={userName} src={userAvatar} />
                <ChevronDown size={15} />
              </>
            }
          >
            {user && (
              <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--ws-line)", marginBottom: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <Avatar name={userName} src={userAvatar} />
                  <div>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: 13, color: "var(--ws-ink)" }}>{userName}</p>
                    <p style={{ margin: 0, fontSize: 11, color: "#64748b" }}>{userEmail}</p>
                  </div>
                </div>
              </div>
            )}
            <DropdownMenuItem asChild>
              <Link to="/dashboard">Workspace activity</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/projects">My projects</Link>
            </DropdownMenuItem>
            {user && (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file || uploadingAvatar) return;
                    setUploadingAvatar(true);
                    try {
                      const res = await uploadImage(file);
                      await updateProfile({ avatar_url: res.url });
                    } catch (err) {
                      console.warn("Avatar upload failed:", err);
                    } finally {
                      setUploadingAvatar(false);
                      e.target.value = "";
                    }
                  }}
                />
                <DropdownMenuItem
                  onSelect={() => avatarInputRef.current?.click()}
                  style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
                >
                  <Camera size={14} />
                  <span>{uploadingAvatar ? "Uploading photo..." : "Change avatar photo"}</span>
                </DropdownMenuItem>
                {userAvatar && (
                  <DropdownMenuItem
                    onSelect={async () => {
                      await updateProfile({ avatar_url: "" });
                    }}
                    style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, color: "#64748b" }}
                  >
                    <X size={14} />
                    <span>Remove avatar photo</span>
                  </DropdownMenuItem>
                )}
              </>
            )}
            {user ? (
              <DropdownMenuItem
                onSelect={async () => {
                  try {
                    await signOut();
                    navigate("/login");
                  } catch {
                    window.alert("Could not sign out. Check your connection and try again.");
                  }
                }}
                style={{ color: "#ef4444", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link to="/login" style={{ color: "var(--ws-blue)" }}>Sign in to account</Link>
              </DropdownMenuItem>
            )}
          </ActionMenu>
        </header>
        <main className="ws-body-scroll">
          {(title || breadcrumb || headerAction) && (
            <div className="ws-context-bar">
              <div>{breadcrumb || <h1>{title}</h1>}</div>
              {headerAction}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
