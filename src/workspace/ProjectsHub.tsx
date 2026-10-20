import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive,
  Pin,
  CheckCircle2,
  Folder,
  Grid,
  List,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Settings,
  ExternalLink,
} from "lucide-react";
import NewProjectModal from "@/components/NewProjectModal";
import {
  createProject,
  toggleProjectPin,
  projectIssues,
  useProjectProbes,
  useWorkspace,
  updateProject,
  setIssueStatus,
  updateIssue,
  addIssueComment,
} from "./store";
import {
  ActionItem,
  ActionMenu,
  AvatarStack,
  Badge,
  MetricCard,
  SearchField,
  Shell,
} from "./WorkspaceUI";
import { IssuesFullTable, TaskDetailDrawer } from "./FeedbackViews";
import { DEMO_PROJECT_ID } from "@/review/demoSeed";
import ProjectThumbnail from "./ProjectThumbnail";

export function WorkspaceDashboard({
  newProject = false,
}: {
  newProject?: boolean;
}) {
  const data = useWorkspace();
  useProjectProbes(data.projects);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [view, setView] = useState(
    params.get("view") === "inbox" ? "list" : "grid",
  );
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [priority, setPriority] = useState("all");
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setView(params.get("view") === "inbox" ? "list" : "grid");
    setPage(1);
  }, [params]);
  useEffect(
    () => setPage(1),
    [tab, search, sort, view, priority, status, range],
  );
  const active = data.projects.filter((project) => !project.archived);
  const activeIds = new Set(active.map((project) => project.id));
  const issues = data.issues.filter((issue) =>
    activeIds.has(issue.projectId || DEMO_PROJECT_ID),
  );
  const open = issues.filter((issue) => issue.status !== "done");
  const attention = active.filter(
    (project) =>
      project.status === "TEMPORARY_ERROR" || project.status === "UNSUPPORTED",
  );
  const filteredIssues = issues.filter(
    (issue) =>
      (priority === "all" || issue.priority === priority) &&
      (status === "all" ||
        issue.status === status ||
        (status === "new" && issue.status === "reopened")) &&
      (range === "all" ||
        issue.createdAtTimestamp >= Date.now() - Number(range) * 86400000),
  );
  const projects = data.projects
    .filter(
      (project) =>
        (tab === "all" ||
          (tab === "active" && !project.archived) ||
          (tab === "attention" &&
            attention.some((item) => item.id === project.id)) ||
          (tab === "archived" && project.archived)) &&
        `${project.name} ${project.websiteUrl}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        ((priority === "all" && status === "all" && range === "all") ||
          filteredIssues.some(
            (issue) => (issue.projectId || DEMO_PROJECT_ID) === project.id,
          )),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "oldest"
          ? a.createdAt - b.createdAt
          : b.createdAt - a.createdAt,
    );
  const selected = data.issues.find((issue) => issue.id === selectedId);
  const selectedProject = data.projects.find(
    (project) => project.id === (selected?.projectId || DEMO_PROJECT_ID),
  );
  const pages = Math.max(1, Math.ceil(projects.length / 6));
  const safePage = Math.min(page, pages);
  function save(action: () => void | Promise<any>) {
    try {
      const res = action();
      if (res instanceof Promise) {
        res.catch((err: any) =>
          setError(err?.message || "Could not save this change. Please try again.")
        );
      }
      setError("");
    } catch (err: any) {
      setError(err?.message || "Could not save this change. Please try again.");
    }
  }
  return (
    <Shell searchVal={search} onSearchChange={setSearch}>
      <div className="ws-page-heading">
        <div>
          <h1>{view === "grid" ? "Projects Hub" : "Feedback Inbox"}</h1>
          <p>
            Manage your websites, collect feedback, and keep your projects
            moving forward.
          </p>
        </div>
        <Link to="/projects/new" className="ws-btn-primary">
          <Plus size={18} />
          New Project
        </Link>
      </div>
      {error && (
        <p className="ws-error-alert" role="alert">
          {error}
        </p>
      )}
      <div className="ws-metrics-row">
        <MetricCard
          icon={<Folder size={27} />}
          label="Active Projects"
          value={active.length}
          detail="Across your workspace"
        />
        <MetricCard
          icon={<MessageSquare size={27} />}
          tone="purple"
          label="Open Feedback"
          value={open.length}
          detail="Awaiting your team's attention"
        />
        <MetricCard
          icon={<CheckCircle2 size={28} />}
          tone="green"
          label="Resolved Rate"
          value={`${issues.length ? Math.round(((issues.length - open.length) / issues.length) * 100) : 0}%`}
          detail={`${issues.length - open.length} feedback items resolved`}
        />
      </div>
      <div className="ws-hub-toolbar">
        <div className="ws-tabs-bar-clean">
          {[
            { id: "all", label: "All Projects", count: data.projects.length },
            { id: "active", label: "Active", count: active.length },
            {
              id: "attention",
              label: "Needs Attention",
              count: attention.length,
            },
            {
              id: "archived",
              label: "Archived",
              count: data.projects.length - active.length,
            },
          ].map((item) => (
            <button
              type="button"
              key={item.id}
              className={`ws-tab-btn ${tab === item.id ? "is-active" : ""}`}
              onClick={() => {
                setTab(item.id);
                setView("grid");
              }}
              aria-pressed={tab === item.id}
            >
              {item.label}
              <span className="ws-tab-counter">{item.count}</span>
            </button>
          ))}
        </div>
        <SearchField
          placeholder="Search projects..."
          value={search}
          onChange={setSearch}
        />
        <select
          aria-label="Sort projects"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          <option value="recent">Sort by: Recent</option>
          <option value="oldest">Sort by: Oldest</option>
          <option value="name">Sort by: Name</option>
        </select>
        <ActionMenu
          label="View and feedback filters"
          trigger={<MoreHorizontal size={18} />}
        >
          <ActionItem onSelect={() => setView("grid")}>
            <Grid size={15} />
            Project grid
          </ActionItem>
          <ActionItem onSelect={() => setView("list")}>
            <List size={15} />
            Feedback list
          </ActionItem>
          {["all", "new", "in-progress", "in-review", "done"].map((value) => (
            <ActionItem key={value} onSelect={() => setStatus(value)}>
              Status: {value} {status === value && "✓"}
            </ActionItem>
          ))}
          {["all", "high", "medium", "low"].map((value) => (
            <ActionItem key={value} onSelect={() => setPriority(value)}>
              Priority: {value} {priority === value && "✓"}
            </ActionItem>
          ))}
          {[
            { value: "all", label: "All time" },
            { value: "1", label: "Today" },
            { value: "7", label: "Last 7 days" },
            { value: "30", label: "Last 30 days" },
          ].map((item) => (
            <ActionItem key={item.value} onSelect={() => setRange(item.value)}>
              {item.label} {range === item.value && "✓"}
            </ActionItem>
          ))}
        </ActionMenu>
      </div>
      {(priority !== "all" || status !== "all" || range !== "all") && (
        <button
          className="ws-filter-reset"
          onClick={() => {
            setPriority("all");
            setStatus("all");
            setRange("all");
          }}
        >
          Clear feedback filters
        </button>
      )}
      {view === "grid" ? (
        <>
          <div className="ws-projects-grid-clean">
            {projects.slice((safePage - 1) * 6, safePage * 6).map((project) => {
              const pending = projectIssues(data.issues, project.id).filter(
                (issue) => issue.status !== "done",
              ).length;
              return (
                <article className="ws-hub-project" key={project.id}>
                  <ProjectThumbnail project={project} />
                  <div className="ws-project-title-row">
                    <Link to={`/projects/${project.id}`}>{project.name}</Link>
                    {project.pinned && (
                      <span title="Pinned project" style={{ display: "inline-flex", alignItems: "center" }}>
                        <Pin
                          size={13}
                          style={{ fill: "#EAB308", color: "#CA8A04", flexShrink: 0 }}
                        />
                      </span>
                    )}
                    <Badge
                      value={project.archived ? "Archived" : project.status}
                    />
                  </div>
                  <a
                    className="ws-project-site"
                    href={project.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {project.websiteUrl.replace(/\/$/, "")}
                    <ExternalLink size={14} />
                  </a>
                  <div className="ws-project-summary">
                    <Link to={`/projects/${project.id}?tab=issues`}>
                      <MessageSquare size={19} />
                      <span>
                        <strong>{pending}</strong> pending feedback
                      </span>
                    </Link>
                    <AvatarStack
                      members={data.members.filter(
                        (member) => member.projectId === project.id,
                      )}
                    />
                  </div>
                  <footer>
                    {project.token ? (
                      <Link
                        to={`/r/${project.token}`}
                        className="ws-btn-primary"
                      >
                        Open Review
                      </Link>
                    ) : (
                      <Link
                        to={`/projects/${project.id}?tab=members`}
                        className="ws-sub-btn"
                      >
                        Review Link
                      </Link>
                    )}
                    <Link className="ws-sub-btn" to={`/projects/${project.id}`}>
                      Manage
                    </Link>
                    <ActionMenu
                      label={`Actions for ${project.name}`}
                      trigger={<MoreHorizontal size={18} />}
                    >
                      <ActionItem
                        onSelect={() =>
                          save(() => toggleProjectPin(project.id))
                        }
                      >
                        <Pin
                          size={14}
                          style={{
                            fill: project.pinned ? "#EAB308" : "none",
                            color: project.pinned ? "#CA8A04" : "currentColor",
                          }}
                        />
                        {project.pinned ? "Unpin project" : "Pin project"}
                      </ActionItem>
                      <ActionItem asChild>
                        <Link to={`/projects/${project.id}/settings`}>
                          <Settings size={15} />
                          Project settings
                        </Link>
                      </ActionItem>
                      <ActionItem
                        onSelect={() =>
                          save(() =>
                            updateProject(project.id, {
                              archived: !project.archived,
                            }),
                          )
                        }
                      >
                        <Archive size={15} />
                        {project.archived
                          ? "Restore project"
                          : "Archive project"}
                      </ActionItem>
                    </ActionMenu>
                  </footer>
                </article>
              );
            })}
          </div>
          {!projects.length && (
            <div className="ws-empty-clean">
              <Folder size={28} />
              <h3>No projects found</h3>
              <p>Create your first project or explore the live Saleor Storefront demo.</p>
              <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginTop: "14px", flexWrap: "wrap" }}>
                <Link to="/projects/new" className="ws-btn-primary">
                  <Plus size={16} />
                  Create Project
                </Link>
                <Link to="/r/demo" className="ws-sub-btn">
                  Explore Saleor Demo
                  <ExternalLink size={14} />
                </Link>
              </div>
            </div>
          )}
          {pages > 1 && (
            <div className="ws-table-pagination">
              <span>
                {projects.length} projects · Page {safePage} of {pages}
              </span>
              <button
                className="ws-sub-btn"
                disabled={safePage === 1}
                onClick={() => setPage(safePage - 1)}
              >
                Previous
              </button>
              <button
                className="ws-sub-btn"
                disabled={safePage === pages}
                onClick={() => setPage(safePage + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <IssuesFullTable
          issues={filteredIssues
            .filter((issue) =>
              `${issue.title} ${issue.author} ${issue.code} ${issue.pagePath}`
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .sort((a, b) =>
              sort === "oldest"
                ? a.createdAtTimestamp - b.createdAtTimestamp
                : b.createdAtTimestamp - a.createdAtTimestamp,
            )}
          onSelectIssue={(issue) => setSelectedId(issue.id)}
          currentPage={page}
          onPageChange={setPage}
        />
      )}
      <NewProjectModal
        isOpen={newProject}
        closeAfterCreate={false}
        onClose={() => navigate("/projects")}
        onCreateProject={async (input) => {
          try {
            const project = await createProject(input);
            navigate(`/projects/${project.id}/created`);
          } catch (err: any) {
            alert(err?.message || "Failed to create project");
          }
        }}
      />
      {selected && selectedProject && (
        <TaskDetailDrawer
          issue={selected}
          project={selectedProject}
          members={data.members.filter(
            (member) => member.projectId === selectedProject.id,
          )}
          onClose={() => setSelectedId(null)}
          onStatusChange={(value) =>
            save(() => setIssueStatus(selected.id, value))
          }
          onUpdateIssue={(updates) =>
            save(() => updateIssue(selected.id, updates))
          }
          onAddComment={(comment) =>
            save(() => addIssueComment(selected.id, comment))
          }
        />
      )}
    </Shell>
  );
}
