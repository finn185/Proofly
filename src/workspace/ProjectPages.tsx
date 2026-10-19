import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CircleAlert,
  ExternalLink,
  FileText,
  MessageSquare,
} from "lucide-react";
import type { Issue } from "@/review/types";
import { dateLabel, type Project } from "./store";
import { Badge, MetricCard, SearchField } from "./WorkspaceUI";
import ProjectThumbnail from "./ProjectThumbnail";

export function projectRoutes(issues: Issue[]) {
  return [
    ...new Set([
      ...issues.map((issue) => issue.pagePath).filter(Boolean),
      "/",
      "/pricing",
      "/features",
      "/about",
      "/contact",
    ]),
  ];
}

export function ProjectPagesTab({
  project,
  issues,
}: {
  project: Project;
  issues: Issue[];
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("issues");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  useEffect(() => {
    setPage(1);
  }, [search, sort]);

  const pages = projectRoutes(issues).map((path) => {
    const feedback = issues
      .filter((issue) => issue.pagePath === path)
      .sort((a, b) => b.createdAtTimestamp - a.createdAtTimestamp);
    return {
      path,
      title: path === "/" ? "Homepage" : path.slice(1).replace(/[-/]/g, " "),
      feedback,
      open: feedback.filter((issue) => issue.status !== "done").length,
    };
  });

  const filteredPages = pages
    .filter((p) =>
      `${p.path} ${p.title}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "path"
        ? a.path.localeCompare(b.path)
        : sort === "feedback"
          ? b.feedback.length - a.feedback.length
          : sort === "recent"
            ? (b.feedback[0]?.createdAtTimestamp || 0) -
              (a.feedback[0]?.createdAtTimestamp || 0)
            : b.open - a.open,
    );
  const totalPages = Math.max(1, Math.ceil(filteredPages.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedPages = filteredPages.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="ws-audited-pages">
      <div className="ws-metrics-row">
        <MetricCard
          icon={<FileText size={26} />}
          label="Pages audited"
          value={pages.length}
          detail="Pages in this project's review workspace"
        />
        <MetricCard
          icon={<MessageSquare size={26} />}
          tone="purple"
          label="Total feedback items"
          value={issues.length}
          detail="Across all pages on this project"
        />
        <MetricCard
          icon={<CircleAlert size={26} />}
          tone="red"
          label="Pages with open issues"
          value={pages.filter((page) => page.open).length}
          detail="Pages with unresolved feedback"
        />
      </div>
      <div className="ws-table-card">
        <div className="ws-table-toolbar">
          <SearchField
            placeholder="Search pages..."
            value={search}
            onChange={setSearch}
          />
          <select
            aria-label="Sort pages"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="issues">Sort by: Most issues</option>
            <option value="feedback">Sort by: Most feedback</option>
            <option value="path">Sort by: Page</option>
            <option value="recent">Sort by: Last activity</option>
          </select>
        </div>
        <div className="ws-table-scroll">
          <table className="ws-reference-table ws-pages-reference">
            <thead>
              <tr>
                <th>Page</th>
                <th>Preview</th>
                <th>Feedback</th>
                <th>Open Issues</th>
                <th>Resolved</th>
                <th>Last Activity</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedPages.map((page) => (
                <tr key={page.path}>
                  <td>
                    <strong>{page.path}</strong>
                    <small>{page.title}</small>
                  </td>
                  <td>
                    <div className="ws-page-preview" title="Project preview">
                      <ProjectThumbnail project={project} linked={false} />
                    </div>
                  </td>
                  <td>
                    <span className="ws-person">
                      <MessageSquare size={16} />
                      {page.feedback.length}
                    </span>
                  </td>
                  <td>
                    <Badge value={String(page.open)} />
                  </td>
                  <td>
                    <span className="ws-resolved-count">
                      {page.feedback.length - page.open}
                    </span>
                  </td>
                  <td>
                    {page.feedback[0] ? (
                      <>
                        {dateLabel(page.feedback[0].createdAtTimestamp)}
                        <small>by {page.feedback[0].author}</small>
                      </>
                    ) : (
                      <span className="ws-muted">No feedback yet</span>
                    )}
                  </td>
                  <td>
                    <div className="ws-page-actions">
                      <Link
                        className="ws-sub-btn"
                        to={`/projects/${project.id}?tab=issues&page=${encodeURIComponent(page.path)}`}
                      >
                        View Feedback
                      </Link>
                      {project.token && (
                        <Link
                          className="ws-icon-button"
                          aria-label={`Review ${page.path}`}
                          to={`/r/${project.token}${page.feedback[0] ? `?issueId=${encodeURIComponent(page.feedback[0].id)}` : ""}`}
                        >
                          <ExternalLink size={15} />
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filteredPages.length && (
            <p className="ws-table-empty">No pages match your search.</p>
          )}
        </div>
        {totalPages > 1 && (
          <div className="ws-table-pagination">
            <span>
              Showing {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, filteredPages.length)} of{" "}
              {filteredPages.length} pages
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
    </div>
  );
}
