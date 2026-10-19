import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { mapDbProject, type Project } from "@/workspace/store";

export type ReviewBlockReason = "invalid_link" | "not_found" | "revoked" | "archived" | "auth_required" | "forbidden" | "session_expired" | "offline" | "timeout" | "rate_limited" | "unavailable" | "invalid_project";
export type ReviewAccess = { status: "allowed"; project: Project } | { status: ReviewBlockReason };

const blockReasons: ReviewBlockReason[] = ["invalid_link", "not_found", "revoked", "archived", "auth_required", "forbidden"];
export const isReviewToken = (token: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(token);

function requestFailure(status: number, user: User | null): ReviewAccess {
  if (!navigator.onLine) return { status: "offline" };
  if (status === 401) return { status: user ? "session_expired" : "auth_required" };
  if (status === 403) return { status: user ? "forbidden" : "auth_required" };
  if (status === 429) return { status: "rate_limited" };
  return { status: "unavailable" };
}

function allowProject(row: Record<string, unknown>, token: string): ReviewAccess {
  // Never let a stale response, project ID, or a previous token grant access.
  if (row.token !== token) return { status: "revoked" };
  if (row.archived) return { status: "archived" };
  if (typeof row.id !== "string" || typeof row.name !== "string" || typeof row.website_url !== "string") return { status: "invalid_project" };
  try {
    const url = new URL(row.website_url);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return { status: "invalid_project" };
  } catch {
    return { status: "invalid_project" };
  }
  return { status: "allowed", project: mapDbProject(row) };
}

export const DEMO_REVIEW_PROJECT: Project = {
  id: "63dc4c4d-501e-45c0-82c7-119cffd4fef7",
  name: "Studio Shoes E-commerce (Live Demo)",
  slug: "studio-shoes-demo",
  websiteUrl: "https://studio-shoes.com",
  isCustom: false,
  token: "demo",
  archived: false,
  isPrivate: false,
  status: "READY",
  createdAt: 1710000000000,
  updatedAt: 1710000000000,
  previewImageUrl: "/assets/proofly/proofly-product-feedback-showcase.png",
};

/** Resolve against the server every time; workspace/local storage is never an access grant. */
export async function resolveReviewAccess(token: string, user: User | null, signal: AbortSignal): Promise<ReviewAccess> {
  if (!isReviewToken(token)) return { status: "invalid_link" };
  if (token === "demo") return { status: "allowed", project: DEMO_REVIEW_PROJECT };
  if (!navigator.onLine) return { status: "offline" };

  const rpc = await supabase.rpc("resolve_review_link", { review_token: token }).abortSignal(signal);
  if (!rpc.error) {
    const result = rpc.data;
    if (result?.status === "allowed" && result.project && typeof result.project === "object") return allowProject(result.project, token);
    if (blockReasons.includes(result?.status)) return { status: result.status as ReviewBlockReason };
    return { status: "unavailable" };
  }
  // Compatibility with installations that have not applied the review-access migration yet.
  // Only a missing RPC permits this path. Authentication/network failures must fail closed.
  if (rpc.error.code !== "PGRST202") return requestFailure(rpc.status, user);

  const lookup = await supabase.from("projects").select("*").eq("token", token).abortSignal(signal).maybeSingle();
  if (lookup.error) return requestFailure(lookup.status, user);
  if (!lookup.data) {
    const escapedToken = token.replace(/_/g, "\\_");
    const previous = await supabase.from("projects").select("check_message")
      .ilike("check_message", `%"${escapedToken}"%`).abortSignal(signal);
    if (previous.error) return requestFailure(previous.status, user);
    const revoked = previous.data?.some((row) => {
      try {
        const envelope = JSON.parse(row.check_message || "null");
        return Array.isArray(envelope?.previousTokens) && envelope.previousTokens.includes(token);
      } catch { return false; }
    });
    return { status: revoked ? "revoked" : "not_found" };
  }

  const project = mapDbProject(lookup.data);
  if (project.isPrivate) {
    if (!user) return { status: "auth_required" };
    if (project.ownerId !== user.id) {
      const member = await supabase.from("project_members").select("user_id, email, status")
        .eq("project_id", project.id).abortSignal(signal);
      if (member.error) return requestFailure(member.status, user);
      const invited = member.data?.some((item) =>
        ["active", "invited"].includes(item.status) &&
        (item.user_id === user.id || (!item.user_id && !!user.email && item.email?.toLowerCase() === user.email.toLowerCase())));
      if (!invited) {
        if (!lookup.data.workspace_id) return { status: "forbidden" };
        const workspace = await supabase.from("workspace_members").select("id")
          .eq("workspace_id", lookup.data.workspace_id).eq("user_id", user.id).limit(1).abortSignal(signal);
        if (workspace.error) return requestFailure(workspace.status, user);
        if (!workspace.data?.length) {
          const owner = await supabase.from("workspaces").select("id")
            .eq("id", lookup.data.workspace_id).eq("owner_id", user.id).abortSignal(signal).maybeSingle();
          if (owner.error) return requestFailure(owner.status, user);
          if (!owner.data) return { status: "forbidden" };
        }
      }
    }
  }
  return allowProject(lookup.data, token);
}
