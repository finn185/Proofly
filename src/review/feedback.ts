import { isEquivalentReviewPath } from "./previewSession";
import type { Comment, Issue } from "./types";

export type IssuePatch = Partial<Pick<Issue, "title" | "status" | "priority" | "category" | "anchor" | "area" | "elementSelector" | "elementContext" | "editedAt" | "reactions">>;
export type ReplyPatch = Partial<Pick<Comment, "body" | "attachments" | "reactions">>;
export type FeedbackFilter = "all" | "open" | "resolved";

export function isOpenFeedback(issue: Pick<Issue, "status">) { return issue.status !== "done"; }

/** Completed feedback is archived; reveal one only when explicitly inspecting its location. */
export function canvasFeedback(issues: Issue[], pagePath: string, inspectedResolvedId: string | null = null) {
  return issues.filter((issue) => isEquivalentReviewPath(issue.pagePath, pagePath) && (isOpenFeedback(issue) || issue.id === inspectedResolvedId));
}

export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}

export function findFeedback(issues: Issue[], filter: FeedbackFilter, query: string, sort: "newest" | "oldest") {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return issues.filter((issue) => {
    if (filter === "open" && !isOpenFeedback(issue) || filter === "resolved" && isOpenFeedback(issue)) return false;
    const text = normalizeSearch([issue.code, issue.title, issue.author, issue.pagePath, issue.elementContext?.label || "", issue.elementContext?.text || "", issue.elementContext?.breadcrumb || "", issue.elementSelector || "", ...issue.comments.map((reply) => reply.body)].join(" "));
    return words.every((word) => text.includes(word));
  }).sort((a, b) => sort === "newest" ? b.createdAtTimestamp - a.createdAtTimestamp : a.createdAtTimestamp - b.createdAtTimestamp);
}

export function updateFeedback(issues: Issue[], ids: string[], patch: IssuePatch) {
  const targets = new Set(ids);
  let changed = false;
  const next = issues.map((issue) => {
    if (!targets.has(issue.id) || Object.entries(patch).every(([key, value]) => issue[key as keyof Issue] === value)) return issue;
    changed = true;
    return { ...issue, ...patch };
  });
  return changed ? next : issues;
}

export function deleteFeedback(issues: Issue[], ids: string[]) {
  const targets = new Set(ids);
  const next = issues.filter((issue) => !targets.has(issue.id));
  return next.length === issues.length ? issues : next;
}

export function changeReply(issues: Issue[], issueId: string, replyId: string, patch: ReplyPatch | null) {
  let changed = false;
  const next = issues.map((issue) => {
    if (issue.id !== issueId || !issue.comments.some((reply) => reply.id === replyId)) return issue;
    changed = true;
    const comments = patch === null ? issue.comments.filter((reply) => reply.id !== replyId)
      : issue.comments.map((reply) => reply.id === replyId ? { ...reply, ...patch, ...(patch.body !== undefined ? { editedAt: "Just now" } : {}) } : reply);
    return { ...issue, comments };
  });
  return changed ? next : issues;
}
