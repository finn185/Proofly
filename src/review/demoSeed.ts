import type { Annotation, Issue, ReviewVersion, TextEdit } from "./types";
import type { Project, ProjectMember } from "@/workspace/store";

export const DEMO_PROJECT_ID = "63dc4c4d-501e-45c0-82c7-119cffd4fef7";
export const DEMO_VERSION_V1_ID = "a1000000-0000-4000-8000-000000000001";
export const DEMO_VERSION_V2_ID = "a2000000-0000-4000-8000-000000000002";

export const DEMO_SALEOR_PROJECT: Project = {
  id: DEMO_PROJECT_ID,
  name: "Saleor Storefront (Interactive Demo)",
  slug: "saleor-storefront-demo",
  websiteUrl: "https://storefront.saleor.io/",
  isCustom: false,
  token: "demo",
  archived: false,
  isPrivate: false,
  status: "READY",
  createdAt: 1710000000000,
  updatedAt: 1710000000000,
  previewImageUrl: "/assets/proofly/proofly-product-feedback-showcase.png",
};

export const DEMO_SEED_VERSIONS: ReviewVersion[] = [
  {
    id: DEMO_VERSION_V2_ID,
    ordinal: 2,
    title: "Pre-launch QA & Copy Polish",
    notes: "Final conversion optimization, hero copy updates, and product grid pricing checks on Saleor Storefront.",
    state: "in-review",
    createdBy: "Sarah Chen",
    createdAt: "Today, 10:15 AM",
    isCurrent: true,
    revision: 2,
    baselineStatus: "READY",
    capturedAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
    websiteUrl: "https://storefront.saleor.io/",
    pageScope: ["/", "/en/default", "/en/default/products"],
    connectionChanged: false,
  },
  {
    id: DEMO_VERSION_V1_ID,
    ordinal: 1,
    title: "Initial Storefront Layout",
    notes: "First staging deployment of the headless e-commerce storefront.",
    state: "closed",
    createdBy: "Alex Rivera",
    createdAt: "2 days ago",
    isCurrent: false,
    revision: 1,
    baselineStatus: "READY",
    capturedAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
    websiteUrl: "https://storefront.saleor.io/",
    pageScope: ["/", "/en/default"],
    connectionChanged: false,
  },
];

export const DEMO_SEED_MEMBERS: ProjectMember[] = [
  {
    id: "demo-member-sarah",
    projectId: DEMO_PROJECT_ID,
    userId: "demo-user-sarah",
    name: "Sarah Chen",
    email: "sarah@designstudio.io",
    role: "owner",
    status: "active",
    avatarColor: "#ec4899",
    joinedAt: "2 days ago",
  },
  {
    id: "demo-member-alex",
    projectId: DEMO_PROJECT_ID,
    userId: "demo-user-alex",
    name: "Alex Rivera",
    email: "alex@saleor-partner.dev",
    role: "admin",
    status: "active",
    avatarColor: "#087BFF",
    joinedAt: "2 days ago",
  },
  {
    id: "demo-member-minh",
    projectId: DEMO_PROJECT_ID,
    userId: "demo-user-minh",
    name: "Minh Le (Client)",
    email: "minh@brandclient.com",
    role: "client",
    status: "active",
    avatarColor: "#10b981",
    joinedAt: "Yesterday",
  },
];

const now = Date.now();

export const DEMO_SEED_DB_ISSUES: any[] = [
  {
    id: "d1000000-0000-4000-8000-000000000001",
    project_id: DEMO_PROJECT_ID,
    version_id: DEMO_VERSION_V2_ID,
    code: "#1",
    title: "Update hero headline & make primary CTA stand out more for seasonal campaign",
    description: "Let's emphasize our new collection in the main hero section so first-time visitors convert faster.",
    page_path: "/",
    status: "in-progress",
    priority: "high",
    category: "content",
    type: "Question",
    author: "Minh Le (Client)",
    created_at: new Date(now - 3600_000 * 4).toISOString(),
    updated_at: new Date(now - 3600_000 * 2).toISOString(),
    anchor_data: { x: 28, y: 26, viewportWidth: 1440, documentHeight: 2200 },
    tags: ["Conversion", "Hero"],
    client_device_info: {
      browser: "Chrome 130",
      os: "macOS",
      viewport: "1440×900",
      reactions: { "👍": ["Sarah Chen", "Alex Rivera"] },
      reactionActors: { "👍": { "demo-user-sarah": "Sarah Chen", "demo-user-alex": "Alex Rivera" } },
    },
    comments: [
      {
        id: "c1000000-0000-4000-8000-000000000001",
        issue_id: "d1000000-0000-4000-8000-000000000001",
        author: "Sarah Chen",
        author_role: "owner",
        body: "Great call! I've drafted a live copy proposal using the Text Edit tool (press T). Check the Changes tab on the right to preview it!",
        created_at: new Date(now - 3600_000 * 3).toISOString(),
        attachments: [],
      },
      {
        id: "c1000000-0000-4000-8000-000000000002",
        issue_id: "d1000000-0000-4000-8000-000000000001",
        author: "Alex Rivera",
        author_role: "admin",
        body: "Ready to push to production as soon as you sign off on the copy.",
        created_at: new Date(now - 3600_000 * 1.5).toISOString(),
        attachments: [],
      },
    ],
  },
  {
    id: "d1000000-0000-4000-8000-000000000002",
    project_id: DEMO_PROJECT_ID,
    version_id: DEMO_VERSION_V2_ID,
    code: "#2",
    title: "Product card hover shadow & price alignment on featured grid",
    description: "Ensure product titles and currency formatting stay aligned on smaller desktop viewports.",
    page_path: "/",
    status: "new",
    priority: "medium",
    category: "style",
    type: "Bug",
    author: "Sarah Chen",
    created_at: new Date(now - 3600_000 * 2).toISOString(),
    updated_at: new Date(now - 3600_000 * 2).toISOString(),
    anchor_data: { x: 64, y: 54, viewportWidth: 1440, documentHeight: 2200 },
    area_data: { x: 52, y: 44, w: 22, h: 18, kind: "rectangle", color: "#087BFF" },
    tags: ["UI Polish", "Product Grid"],
    client_device_info: {
      browser: "Chrome 130",
      os: "macOS",
      viewport: "1440×900",
      reactions: { "🎯": ["Minh Le (Client)"] },
      reactionActors: { "🎯": { "demo-user-minh": "Minh Le (Client)" } },
    },
    comments: [
      {
        id: "c1000000-0000-4000-8000-000000000003",
        issue_id: "d1000000-0000-4000-8000-000000000002",
        author: "Minh Le (Client)",
        author_role: "client",
        body: "Love how easy it is to highlight the exact product card here. Let's keep the subtle border on hover!",
        created_at: new Date(now - 3600_000 * 1).toISOString(),
        attachments: [],
      },
    ],
  },
  {
    id: "d1000000-0000-4000-8000-000000000003",
    project_id: DEMO_PROJECT_ID,
    version_id: DEMO_VERSION_V2_ID,
    code: "#3",
    title: "Top navigation spacing & search bar responsiveness verified",
    description: "Header navigation links and cart counter alignment checked across Desktop, Tablet, and Mobile presets.",
    page_path: "/",
    status: "done",
    priority: "low",
    category: "layout",
    type: "Bug",
    author: "Alex Rivera",
    created_at: new Date(now - 3600_000 * 8).toISOString(),
    updated_at: new Date(now - 3600_000 * 5).toISOString(),
    anchor_data: { x: 78, y: 6, viewportWidth: 1440, documentHeight: 2200 },
    tags: ["Header", "Responsive"],
    client_device_info: {
      browser: "Safari 17",
      os: "macOS",
      viewport: "1440×900",
    },
    comments: [],
  },
];

export const DEMO_SEED_MARKUPS: Annotation[] = [];

export const DEMO_SEED_TEXT_EDITS: TextEdit[] = [];

export const DEMO_SEED_ISSUES: Issue[] = [];
