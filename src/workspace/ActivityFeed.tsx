import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  CheckCircle2,
  Folder,
  MessageSquare,
  Users,
  Zap,
} from "lucide-react";
import { cleanCheckMessageString, useWorkspace } from "./store";
import { Avatar, SearchField, Shell } from "./WorkspaceUI";

const categories = [
  "All Activity",
  "Feedback",
  "Projects",
  "Team",
  "System",
] as const;
type Category = (typeof categories)[number];
type Entry = {
  id: string;
  projectId: string;
  category: Category;
  actor: string;
  action: string;
  detail: string;
  time: number | null;
  label?: string;
  href: string;
  resolved?: boolean;
};
const icons = {
  "All Activity": Activity,
  Feedback: MessageSquare,
  Projects: Folder,
  Team: Users,
  System: Zap,
};
const dayKey = (time: number) => new Date(time).toLocaleDateString("en-CA");

export function ActivityPage() {
  return (
    <Shell>
      <ActivityFeed />
    </Shell>
  );
}

export function ActivityFeed({ projectId }: { projectId?: string }) {
  const { projects, issues, members } = useWorkspace();
  const [category, setCategory] = useState<Category>("All Activity");
  const [search, setSearch] = useState("");
  const [selectedProject, setProject] = useState("");
  const [actor, setActor] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    setPage(1);
  }, [category, search, selectedProject, actor, from, until]);
  const scope = projectId || selectedProject;
  const entries: Entry[] = [];
  for (const project of projects) {
    const href = `/projects/${project.id}`;
    entries.push({
      id: `project-${project.id}`,
      projectId: project.id,
      category: "Projects",
      actor: "Project Owner",
      action: "Project created",
      detail: project.name,
      time: project.createdAt,
      href,
    });
    if (project.checkedAt)
      entries.push({
        id: `check-${project.id}`,
        projectId: project.id,
        category: "System",
        actor: "System",
        action: "Website check completed",
        detail: cleanCheckMessageString(project.checkMessage) || project.status,
        time: project.checkedAt,
        href: `${href}/settings`,
      });
  }
  for (const issue of issues) {
    const id = issue.projectId || "proj_demo";
    const href = `/projects/${id}?tab=issues&issue=${encodeURIComponent(issue.id)}`;
    entries.push({
      id: `issue-${issue.id}`,
      projectId: id,
      category: "Feedback",
      actor: issue.author,
      action: "added feedback",
      detail: issue.title,
      time: issue.createdAtTimestamp || null,
      href,
      resolved: issue.status === "done",
    });
    for (const comment of issue.comments) {
      const parsedTime = comment.createdAt ? Date.parse(comment.createdAt) : NaN;
      entries.push({
        id: `comment-${issue.id}-${comment.id}`,
        projectId: id,
        category: "Feedback",
        actor: comment.author,
        action: "commented on feedback",
        detail: comment.body,
        time: !Number.isNaN(parsedTime) ? parsedTime : null,
        label: comment.createdAt,
        href,
      });
    }
  }
  for (const member of members) {
    const parsedJoined = member.joinedAt ? Date.parse(member.joinedAt) : NaN;
    entries.push({
      id: `member-${member.id}`,
      projectId: member.projectId,
      category: "Team",
      actor: member.name,
      action:
        member.status === "invited"
          ? "was invited to the project"
          : "joined the project",
      detail: `${member.email} · ${member.role}`,
      time: !Number.isNaN(parsedJoined) ? parsedJoined : null,
      label: member.joinedAt,
      href: `/projects/${member.projectId}?tab=members`,
    });
  }
  const scoped = entries.filter(
    (entry) =>
      (!scope || entry.projectId === scope) &&
      projects.some((p) => p.id === entry.projectId),
  );
  const filtered = scoped
    .filter((entry) => {
      const project = projects.find((p) => p.id === entry.projectId);
      const date = entry.time ? dayKey(entry.time) : "";
      return (
        (category === "All Activity" || entry.category === category) &&
        (!actor || entry.actor === actor) &&
        `${entry.actor} ${entry.action} ${entry.detail} ${project?.name}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!from || (!!date && date >= from)) &&
        (!until || (!!date && date <= until))
      );
    })
    .sort((a, b) => (b.time || 0) - (a.time || 0));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const groups = new Map<string, Entry[]>();
  for (const entry of paged) {
    const key = entry.time ? dayKey(entry.time) : "Earlier activity";
    groups.set(key, [...(groups.get(key) || []), entry]);
  }
  const reset = () => {
    setCategory("All Activity");
    setSearch("");
    setProject("");
    setActor("");
    setFrom("");
    setUntil("");
    setPage(1);
  };
  return (
    <section className="ws-card-clean ws-activity-page">
      <header className="ws-activity-heading">
        <div className="ws-header-title-group">
          <span className="ws-feature-icon ws-tone-blue">
            <Zap size={24} />
          </span>
          <div>
            <h3>Activity</h3>
            <p>
              Feedback, projects and team updates
              {projectId ? " for this project" : " across your workspace"}.
            </p>
          </div>
        </div>
        <div className="ws-activity-dates">
          <label>
            From
            <input
              type="date"
              aria-label="Activity from date"
              value={from}
              max={until || undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <span>→</span>
          <label>
            To
            <input
              type="date"
              aria-label="Activity to date"
              value={until}
              min={from || undefined}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
        </div>
      </header>
      <div className="ws-activity-toolbar">
        <div>
          {categories.map((value) => {
            const Icon = icons[value];
            return (
              <button
                key={value}
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                <Icon size={16} />
                {value}
              </button>
            );
          })}
        </div>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search activity..."
        />
      </div>
      <div className="ws-activity-columns">
        <div className="ws-activity-timeline">
          {[...groups].map(([day, items]) => (
            <section key={day}>
              <h2>
                {day === "Earlier activity"
                  ? day
                  : new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
              </h2>
              {day === "Earlier activity" && (
                <p className="ws-activity-date-note">
                  These records have relative timestamps only and are excluded
                  from date filters.
                </p>
              )}
              {items.map((entry) => {
                const Icon = icons[entry.category];
                const project = projects.find((p) => p.id === entry.projectId);
                return (
                  <article key={entry.id}>
                    <time>
                      {entry.time
                        ? new Date(entry.time).toLocaleTimeString("en-US", {
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : entry.label || "—"}
                    </time>
                    <span
                      className={`ws-event-icon ws-event-${entry.category.toLowerCase()}`}
                    >
                      <Icon size={19} />
                    </span>
                    <div className="ws-event-content">
                      <div className="ws-event-title">
                        {entry.actor && <Avatar name={entry.actor} />}
                        <p>
                          <strong>{entry.actor}</strong> {entry.action}
                        </p>
                      </div>
                      <Link className="ws-event-detail" to={entry.href}>
                        {entry.detail}
                      </Link>
                      <Link
                        className="ws-event-project"
                        to={`/projects/${entry.projectId}`}
                      >
                        <Folder size={12} />
                        {project?.name}
                      </Link>
                    </div>
                    <span
                      className={`ws-event-badge ws-event-${entry.category.toLowerCase()}`}
                    >
                      {entry.category}
                    </span>
                  </article>
                );
              })}
            </section>
          ))}
          {!filtered.length && (
            <div className="ws-empty-clean">
              <Activity size={28} />
              <h3>No matching activity</h3>
              <p>Try another filter or date range.</p>
              <button className="ws-sub-btn" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}
          {totalPages > 1 && (
            <div
              className="ws-table-pagination"
              style={{
                marginTop: 20,
                padding: "12px 16px",
                border: "1px solid var(--ws-line)",
                borderRadius: 8,
                background: "#fff",
              }}
            >
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filtered.length)} of{" "}
                {filtered.length} activities
              </span>
              <div>
                <button
                  type="button"
                  className="ws-sub-btn"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="ws-sub-btn"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
        <aside className="ws-activity-aside">
          <div className="ws-activity-stats">
            {[
              {
                label: "Feedback",
                value: filtered.filter((e) => e.category === "Feedback").length,
                Icon: MessageSquare,
              },
              {
                label: "Resolved feedback",
                value: filtered.filter((e) => e.resolved).length,
                Icon: CheckCircle2,
              },
              {
                label: "Team activity",
                value: filtered.filter((e) => e.category === "Team").length,
                Icon: Users,
              },
              {
                label: "Projects",
                value: filtered.filter((e) => e.category === "Projects").length,
                Icon: Folder,
              },
            ].map(({ label, value, Icon }) => (
              <div key={label}>
                <Icon size={20} />
                <strong>{value}</strong>
                <small>{label}</small>
              </div>
            ))}
          </div>
          <section>
            <h3>Activity Filters</h3>
            {!projectId && (
              <label>
                Project
                <select
                  value={selectedProject}
                  onChange={(e) => {
                    setProject(e.target.value);
                    setActor("");
                  }}
                >
                  <option value="">All Projects</option>
                  {projects.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Member
              <select value={actor} onChange={(e) => setActor(e.target.value)}>
                <option value="">All Members</option>
                {[...new Set(scoped.map((e) => e.actor).filter(Boolean))]
                  .sort()
                  .map((name) => (
                    <option key={name}>{name}</option>
                  ))}
              </select>
            </label>
            <button className="ws-sub-btn" onClick={reset}>
              Reset filters
            </button>
          </section>
          <section>
            <h3>Recent Projects</h3>
            {[...projects]
              .filter((p) => !p.archived && (!projectId || p.id === projectId))
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .slice(0, 5)
              .map((p) => (
                <Link
                  className="ws-activity-recent"
                  to={`/projects/${p.id}`}
                  key={p.id}
                >
                  <Folder size={15} />
                  <span>{p.name}</span>
                  <small>
                    {
                      issues.filter(
                        (i) =>
                          (i.projectId || "proj_demo") === p.id &&
                          i.status !== "done",
                      ).length
                    }
                  </small>
                </Link>
              ))}
          </section>
        </aside>
      </div>
    </section>
  );
}
