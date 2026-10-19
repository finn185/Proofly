import { useEffect, useState } from "react";
import type { CommentAttachment, Issue, IssueStatus } from "@/review/types";
import { PREVIEW_API, previewAncestors, readPreviewResponse } from "@/review/previewSession";

export const LIVE_STATES = ["PROBING", "READY", "TEMPORARY_ERROR", "UNSUPPORTED"] as const;
export type LiveState = typeof LIVE_STATES[number];
export const ISSUE_STATES = ["new", "in-progress", "in-review", "done"] as const;
export const issueLabel: Record<string, string> = { new: "NEW", "in-progress": "IN_PROGRESS", "in-review": "IN_REVIEW", done: "DONE", reopened: "NEW" };
export interface Project {
  id: string; name: string; slug: string; websiteUrl: string; isCustom: boolean;
  status: LiveState; token: string | null; archived: boolean; createdAt: number; updatedAt: number;
  checkedAt?: number; checkMessage?: string;
  previewImageUrl?: string;
  pinned?: boolean;
}
const KEY = "proofly-projects-v2";
const FEEDBACK = "proofly-feedback-v2";
const EVENT = "proofly-workspace-change";

const now = Date.now();
const seed: Project[] = [
  {
    id: "proj_demo",
    name: "Glo Landing Page",
    slug: "glo-landing-page",
    websiteUrl: "https://glo-demo.com",
    isCustom: false,
    status: "READY",
    token: "8f3K9nQ2",
    archived: false,
    createdAt: now - 86400000 * 2,
    updatedAt: now - 7200000,
    checkedAt: now - 7200000,
    checkMessage: "Your website is ready for live review.",
  },
  {
    id: "proj_healthi",
    name: "Healthi",
    slug: "healthi",
    websiteUrl: "https://healthi-demo.com",
    isCustom: true,
    status: "PROBING",
    token: "9f4L1aZ3",
    archived: false,
    createdAt: now - 86400000,
    updatedAt: now - 600000,
    checkedAt: now - 600000,
    checkMessage: "Checking if your website supports live review...",
  },
  {
    id: "proj_techstore",
    name: "TechStore",
    slug: "techstore",
    websiteUrl: "https://techstore-demo.com",
    isCustom: true,
    status: "TEMPORARY_ERROR",
    token: "4b7M2kX9",
    archived: false,
    createdAt: now - 86400000 * 3,
    updatedAt: now - 86400000,
    checkedAt: now - 86400000,
    checkMessage: "Connection timed out reaching upstream server. Please retry.",
  },
  {
    id: "proj_furni",
    name: "Furni",
    slug: "furni",
    websiteUrl: "https://furni-demo.com",
    isCustom: true,
    status: "UNSUPPORTED",
    token: "7c1N5pQ8",
    archived: false,
    createdAt: now - 86400000 * 4,
    updatedAt: now - 86400000 * 3,
    checkedAt: now - 86400000 * 3,
    checkMessage: "Upstream security policy restricts live frame injection.",
  },
  {
    id: "proj_novu",
    name: "Novu Mobile App",
    slug: "novu-mobile-app",
    websiteUrl: "https://novu-app-demo.com",
    isCustom: false,
    status: "READY",
    token: "3e9K1wL7",
    archived: false,
    createdAt: now - 86400000 * 5,
    updatedAt: now - 86400000 * 2,
    checkedAt: now - 86400000 * 2,
    checkMessage: "Your website is ready for live review.",
  },
  {
    id: "proj_ecofood",
    name: "EcoFood Delivery",
    slug: "ecofood-delivery",
    websiteUrl: "https://ecofood-organic.com",
    isCustom: true,
    status: "PROBING",
    token: "5d8R4tY2",
    archived: false,
    createdAt: now - 86400000 * 6,
    updatedAt: now - 86400000 * 3,
    checkedAt: now - 86400000 * 3,
    checkMessage: "Checking reverse proxy connection...",
  },
  {
    id: "proj_apex",
    name: "Apex SaaS Platform",
    slug: "apex-saas-platform",
    websiteUrl: "https://apex-platform.io",
    isCustom: false,
    status: "READY",
    token: "2a7P9mK4",
    archived: false,
    createdAt: now - 86400000 * 7,
    updatedAt: now - 86400000 * 4,
    checkedAt: now - 86400000 * 4,
    checkMessage: "Your website is ready for live review.",
  },
  {
    id: "proj_zenith",
    name: "Zenith Studio",
    slug: "zenith-studio",
    websiteUrl: "https://zenith-design.agency",
    isCustom: false,
    status: "READY",
    token: "6c2N8vB1",
    archived: false,
    createdAt: now - 86400000 * 8,
    updatedAt: now - 86400000 * 5,
    checkedAt: now - 86400000 * 5,
    checkMessage: "Your website is ready for live review.",
  },
];

const seedIssues: Issue[] = [
  // Glo Landing Page (12 issues: 5 New, 3 In Progress, 2 In Review, 2 Done)
  {
    id: "glo-1", projectId: "proj_demo", versionId: "v1", code: "#1", title: "Hero headline text needs improvement", pagePath: "/",
    description: "Khách hàng muốn tiêu đề chính của trang chủ cần ấn tượng hơn, làm nổi bật giá trị cốt lõi và tỷ lệ chuyển đổi thay vì câu chữ chung chung.",
    elementSelector: "section.hero > h1.hero-title",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "macOS Sonoma", viewport: "1440 × 900" },
    anchor: { x: 420, y: 180, viewportWidth: 1440 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Copywriting", "Hero", "A/B Test"],
    devNotes: "Đã viết 3 tiêu đề thử nghiệm A/B, chuẩn bị review với khách hàng vào sáng mai.",
    status: "new", priority: "high", category: "text", type: "Question", subStatus: "Hero Section Fix", author: "Sarah Chen", createdAt: "30m ago",
    createdAtTimestamp: now - 1800000,
    comments: [
      { id: "c1", author: "Sarah Chen", authorRole: "guest", body: "Let's make this headline punchier and focus on benefits.", createdAt: "30m ago" },
      { id: "c2", author: "Tuấn", authorRole: "owner", body: "Drafting 3 alternative copy variations now.", createdAt: "15m ago" }
    ]
  },
  {
    id: "glo-2", projectId: "proj_demo", versionId: "v1", code: "#2", title: "Button should be primary style", pagePath: "/",
    description: "Nút CTA 'Get Started' trên banner đang dùng viền xám mờ nhạt, cần đổi sang style Solid Brand Blue để thu hút người dùng bấm vào.",
    elementSelector: "a.cta-btn.btn-outline",
    clientDeviceInfo: { browser: "Edge 123.0", os: "Windows 11", viewport: "1440 × 900" },
    anchor: { x: 580, y: 320, viewportWidth: 1440 },
    assignee: { id: "mem_2", name: "Sarah Chen", avatarColor: "#7C3AED" },
    tags: ["UI/UX", "CTA", "Design System"],
    devNotes: "Đang sửa class trong Tailwind sang bg-brand-blue hover:bg-brand-dark.",
    status: "in-progress", priority: "medium", category: "style", type: "Incident", subStatus: "Hero Section Fix", author: "Alex Morgan", createdAt: "2h ago",
    createdAtTimestamp: now - 7200000,
    comments: [
      { id: "c3", author: "Alex Morgan", authorRole: "guest", body: "The secondary button doesn't stand out enough next to the dark hero background.", createdAt: "2h ago" }
    ]
  },
  {
    id: "glo-3", projectId: "proj_demo", versionId: "v1", code: "#3", title: "Spacing is not consistent on mobile", pagePath: "/features",
    description: "Khi xem trên màn hình iPhone, padding của thẻ tính năng bị tràn mép ngoài 12px, chữ bị ép sát viền màn hình làm giao diện khó đọc.",
    elementSelector: ".features-grid > .feature-card:first-child",
    clientDeviceInfo: { browser: "Mobile Safari 17.2", os: "iOS 17", viewport: "390 × 844" },
    anchor: { x: 195, y: 540, viewportWidth: 390 },
    assignee: { id: "mem_3", name: "Alex Morgan", avatarColor: "#10B981" },
    tags: ["Mobile", "CSS", "Responsive"],
    devNotes: "Đã thêm class px-4 container responsive, chờ Sarah duyệt lại trên thiết bị thật.",
    status: "in-review", priority: "high", category: "style", type: "Question", subStatus: "Mobile Layout Collapse", author: "Sarah Chen", createdAt: "1d ago",
    createdAtTimestamp: now - 86400000,
    comments: [
      { id: "c4", author: "Sarah Chen", authorRole: "guest", body: "Check the 375px viewport, grid margin collapses.", createdAt: "1d ago" },
      { id: "c5", author: "Tuấn", authorRole: "owner", body: "Applied responsive px-4 tokens. Ready to review.", createdAt: "4h ago" },
      { id: "c6", author: "Sarah Chen", authorRole: "guest", body: "Looks much better on iPhone 15.", createdAt: "2h ago" },
      { id: "c7", author: "Tuấn", authorRole: "owner", body: "Closing loop.", createdAt: "1h ago" }
    ]
  },
  {
    id: "glo-4", projectId: "proj_demo", versionId: "v1", code: "#4", title: "Update this image", pagePath: "/about",
    description: "Hình ảnh nhóm đội ngũ ở trang Giới thiệu bị mờ và bể hạt khi xem trên màn hình Retina, cần thay ảnh sắc nét độ phân giải cao chuẩn WebP.",
    elementSelector: ".team-showcase img.hero-team",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "Windows 11", viewport: "1440 × 900" },
    anchor: { x: 720, y: 460, viewportWidth: 1440 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Assets", "Retina", "WebP"],
    devNotes: "Đã nén WebP 2x và thay thế file trong public/assets/.",
    status: "done", priority: "low", category: "content", type: "Problem", subStatus: "Asset Replacement", author: "Alex Morgan", createdAt: "2d ago",
    createdAtTimestamp: now - 86400000 * 2,
    comments: [
      { id: "c8", author: "Alex Morgan", authorRole: "guest", body: "Need high-resolution team photo asset.", createdAt: "2d ago" },
      { id: "c9", author: "Tuấn", authorRole: "owner", body: "Replaced asset with WebP 2x.", createdAt: "1d ago" }
    ]
  },
  {
    id: "glo-5", projectId: "proj_demo", versionId: "v1", code: "#5", title: "Change color to match brand", pagePath: "/pricing",
    description: "Màu sắc thẻ bảng giá đang bị lệch tông so với quy chuẩn thiết kế nhận diện thương hiệu của Glo.",
    elementSelector: ".pricing-card.is-popular",
    clientDeviceInfo: { browser: "Firefox 125.0", os: "macOS Sonoma", viewport: "1440 × 900" },
    anchor: { x: 620, y: 380, viewportWidth: 1440 },
    assignee: { id: "mem_2", name: "Sarah Chen", avatarColor: "#7C3AED" },
    tags: ["Brand", "Theme", "Pricing"],
    devNotes: "Đã cập nhật mã màu #087BFF theo đúng guidelines.",
    status: "new", priority: "medium", category: "style", type: "Problem", subStatus: "General Feedback", author: "Sarah Chen", createdAt: "2d ago",
    createdAtTimestamp: now - 86400000 * 2,
    comments: [{ id: "c10", author: "Sarah Chen", authorRole: "guest", body: "Check brand guidelines page 14 for the exact cyan accent code.", createdAt: "2d ago" }]
  },
  {
    id: "glo-6", projectId: "proj_demo", versionId: "v1", code: "#6", title: "Add testimonial video modal", pagePath: "/",
    description: "Khách hàng muốn bổ sung một popup xem video phản hồi của đối tác khách hàng trên trang đích.",
    elementSelector: "section.testimonials > .video-trigger",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "macOS Sonoma", viewport: "1440 × 900" },
    anchor: { x: 800, y: 700, viewportWidth: 1440 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Feature", "Video", "Modal"],
    devNotes: "Tích hợp YouTube modal lazy load để không ảnh hưởng PageSpeed.",
    status: "new", priority: "medium", category: "layout", type: "Bug", subStatus: "Feature Enhancement", author: "Alex Morgan", createdAt: "3d ago",
    createdAtTimestamp: now - 86400000 * 3,
    comments: [{ id: "c11", author: "Alex Morgan", authorRole: "guest", body: "Client requested an embed for customer case study.", createdAt: "3d ago" }]
  },
  {
    id: "glo-7", projectId: "proj_demo", versionId: "v1", code: "#7", title: "Footer privacy policy link broken", pagePath: "/",
    description: "Đường dẫn Chính sách bảo mật ở chân trang đang dẫn tới trang 404 Not Found.",
    elementSelector: "footer a[href*='privacy']",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "Windows 11", viewport: "1440 × 900" },
    anchor: { x: 300, y: 1200, viewportWidth: 1440 },
    assignee: { id: "mem_3", name: "Alex Morgan", avatarColor: "#10B981" },
    tags: ["Bug", "SEO", "Footer"],
    devNotes: "Sửa href thành /privacy thay vì /privacy-terms.",
    status: "new", priority: "low", category: "content", type: "Bug", subStatus: "General Feedback", author: "Sarah Chen", createdAt: "3d ago",
    createdAtTimestamp: now - 86400000 * 3,
    comments: [{ id: "c12", author: "Sarah Chen", authorRole: "guest", body: "Links to /privacy-terms which 404s.", createdAt: "3d ago" }]
  },
  {
    id: "glo-8", projectId: "proj_demo", versionId: "v1", code: "#8", title: "Fix typography scale on tablet", pagePath: "/features",
    description: "Cỡ chữ tiêu đề phụ trên iPad (820px) quá to khiến dòng chữ bị gãy thành 4 hàng.",
    elementSelector: "h2.features-headline",
    clientDeviceInfo: { browser: "Safari", os: "iPadOS 17", viewport: "820 × 1180" },
    anchor: { x: 410, y: 280, viewportWidth: 820 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Typography", "Tablet"],
    devNotes: "Chỉnh text-4xl md:text-3xl lg:text-5xl.",
    status: "new", priority: "medium", category: "style", type: "Problem", subStatus: "Hero Section Fix", author: "Tuấn", createdAt: "4d ago",
    createdAtTimestamp: now - 86400000 * 4,
    comments: []
  },
  {
    id: "glo-9", projectId: "proj_demo", versionId: "v1", code: "#9", title: "Add currency selector dropdown", pagePath: "/pricing",
    description: "Thêm nút chuyển đổi tiền tệ giữa USD ($) và VND (đ) trên trang thanh toán bảng giá.",
    elementSelector: ".pricing-header .currency-switch",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "macOS Sonoma", viewport: "1440 × 900" },
    anchor: { x: 920, y: 140, viewportWidth: 1440 },
    assignee: { id: "mem_2", name: "Sarah Chen", avatarColor: "#7C3AED" },
    tags: ["Billing", "i18n", "Pricing"],
    devNotes: "Đã làm currency context, tự động quy đổi tỷ giá.",
    status: "in-progress", priority: "high", category: "layout", type: "Incident", subStatus: "Payment Currency Toggle", author: "Sarah Chen", createdAt: "4d ago",
    createdAtTimestamp: now - 86400000 * 4,
    comments: [{ id: "c13", author: "Sarah Chen", authorRole: "guest", body: "Need USD and EUR toggle.", createdAt: "4d ago" }]
  },
  {
    id: "glo-10", projectId: "proj_demo", versionId: "v1", code: "#10", title: "Optimize hero LCP load time", pagePath: "/",
    description: "Chỉ số LCP đang đạt 3.8s do ảnh bìa lớn chưa nén, cần tối ưu dưới 2.0s để đạt Core Web Vitals.",
    elementSelector: "img.hero-cover-image",
    clientDeviceInfo: { browser: "Lighthouse Audit", os: "Server", viewport: "1440 × 900" },
    anchor: { x: 720, y: 250, viewportWidth: 1440 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Performance", "CoreWebVitals", "Speed"],
    devNotes: "Preloaded hero font and compressed poster image.",
    status: "in-progress", priority: "high", category: "style", type: "Incident", subStatus: "Hero Section Fix", author: "Tuấn", createdAt: "5d ago",
    createdAtTimestamp: now - 86400000 * 5,
    comments: [{ id: "c14", author: "Tuấn", authorRole: "owner", body: "Preloaded hero font and compressed poster image.", createdAt: "5d ago" }]
  },
  {
    id: "glo-11", projectId: "proj_demo", versionId: "v1", code: "#11", title: "Contact form validation error state", pagePath: "/contact",
    description: "Form liên hệ khi nhập sai định dạng email chưa hiện thông báo lỗi rõ ràng cho người dùng.",
    elementSelector: "form.contact-form input[name='email']",
    clientDeviceInfo: { browser: "Chrome 124.0", os: "Windows 11", viewport: "1440 × 900" },
    anchor: { x: 450, y: 400, viewportWidth: 1440 },
    assignee: { id: "mem_3", name: "Alex Morgan", avatarColor: "#10B981" },
    tags: ["Forms", "Validation", "UX"],
    devNotes: "Thêm border đỏ và helper text 'Vui lòng nhập đúng định dạng email'.",
    status: "in-review", priority: "medium", category: "layout", type: "Question", subStatus: "Mobile Layout Collapse", author: "Alex Morgan", createdAt: "5d ago",
    createdAtTimestamp: now - 86400000 * 5,
    comments: [{ id: "c15", author: "Alex Morgan", authorRole: "guest", body: "Please check the red outline when email format is invalid.", createdAt: "5d ago" }]
  },
  {
    id: "glo-12", projectId: "proj_demo", versionId: "v1", code: "#12", title: "Favicon and meta tags updated", pagePath: "/",
    description: "Cập nhật favicon biểu tượng chính thức và thẻ OpenGraph khi chia sẻ link lên Facebook, Zalo.",
    elementSelector: "head > link[rel='icon']",
    clientDeviceInfo: { browser: "System", os: "All", viewport: "1440 × 900" },
    anchor: { x: 50, y: 50, viewportWidth: 1440 },
    assignee: { id: "mem_1", name: "Anh Tuấn", avatarColor: "#087BFF" },
    tags: ["Metadata", "Social", "Favicon"],
    devNotes: "OG tags and favicon SVG verified.",
    status: "done", priority: "low", category: "text", type: "Bug", subStatus: "Asset Replacement", author: "Tuấn", createdAt: "6d ago",
    createdAtTimestamp: now - 86400000 * 6,
    comments: [{ id: "c16", author: "Tuấn", authorRole: "owner", body: "OG tags and favicon SVG verified.", createdAt: "6d ago" }]
  },

  // Healthi (5 issues: 2 New, 1 In Progress, 1 In Review, 1 Done)
  { id: "h-1", projectId: "proj_healthi", versionId: "v1", code: "#1", title: "Nutrition label contrast too low", pagePath: "/product", status: "new", priority: "high", category: "style", type: "Incident", subStatus: "General Feedback", author: "Santi Carloza", createdAt: "10m ago", createdAtTimestamp: now - 600000, comments: [] },
  { id: "h-2", projectId: "proj_healthi", versionId: "v1", code: "#2", title: "Check ingredients list spacing", pagePath: "/product", status: "new", priority: "high", category: "style", type: "Problem", subStatus: "General Feedback", author: "Oliver Grant", createdAt: "20m ago", createdAtTimestamp: now - 1200000, comments: [] },
  { id: "h-3", projectId: "proj_healthi", versionId: "v1", code: "#3", title: "Add subscribe & save banner", pagePath: "/pricing", status: "in-progress", priority: "high", category: "layout", type: "Bug", subStatus: "Payment Currency Toggle", author: "Sarah Chen", createdAt: "1h ago", createdAtTimestamp: now - 3600000, comments: [] },
  { id: "h-4", projectId: "proj_healthi", versionId: "v1", code: "#4", title: "Doctor endorsement quotes review", pagePath: "/about", status: "in-review", priority: "medium", category: "text", type: "Problem", subStatus: "Asset Replacement", author: "Kevin Vance", createdAt: "3h ago", createdAtTimestamp: now - 10800000, comments: [] },
  { id: "h-5", projectId: "proj_healthi", versionId: "v1", code: "#5", title: "SSL certificate configured", pagePath: "/", status: "done", priority: "high", category: "content", type: "Bug", subStatus: "Hero Section Fix", author: "Tuấn Lê", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },

  // TechStore (3 issues: 1 New, 1 In Progress, 0 In Review, 1 Done)
  { id: "ts-1", projectId: "proj_techstore", versionId: "v1", code: "#1", title: "Headphones specs table formatting", pagePath: "/headphones-pro", status: "new", priority: "medium", category: "style", type: "Problem", subStatus: "General Feedback", author: "Felix Wilder", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },
  { id: "ts-2", projectId: "proj_techstore", versionId: "v1", code: "#2", title: "Warranty FAQ accordion issue", pagePath: "/support", status: "in-progress", priority: "high", category: "layout", type: "Bug", subStatus: "Mobile Layout Collapse", author: "Emma Stone", createdAt: "1d ago", createdAtTimestamp: now - 86400000, comments: [] },
  { id: "ts-3", projectId: "proj_techstore", versionId: "v1", code: "#3", title: "Return policy page updated", pagePath: "/returns", status: "done", priority: "low", category: "text", type: "Question", subStatus: "Asset Replacement", author: "Tuấn Lê", createdAt: "2d ago", createdAtTimestamp: now - 86400000 * 2, comments: [] },

  // Furni (4 issues: 0 New, 1 In Progress, 2 In Review, 1 Done)
  { id: "fn-1", projectId: "proj_furni", versionId: "v1", code: "#1", title: "Fabric swatch picker hover animation", pagePath: "/living-room", status: "in-progress", priority: "medium", category: "style", type: "Incident", subStatus: "General Feedback", author: "Alex Morgan", createdAt: "3d ago", createdAtTimestamp: now - 86400000 * 3, comments: [] },
  { id: "fn-2", projectId: "proj_furni", versionId: "v1", code: "#2", title: "Room planner 3D iframe review", pagePath: "/planner", status: "in-review", priority: "high", category: "layout", type: "Problem", subStatus: "Hero Section Fix", author: "Felix Wilder", createdAt: "3d ago", createdAtTimestamp: now - 86400000 * 3, comments: [] },
  { id: "fn-3", projectId: "proj_furni", versionId: "v1", code: "#3", title: "Delivery schedule calculator", pagePath: "/checkout", status: "in-review", priority: "high", category: "layout", type: "Bug", subStatus: "Payment Currency Toggle", author: "Sarah Chen", createdAt: "4d ago", createdAtTimestamp: now - 86400000 * 4, comments: [] },
  { id: "fn-4", projectId: "proj_furni", code: "#4", versionId: "v1", title: "High-res catalog download link", pagePath: "/catalog", status: "done", priority: "low", category: "content", type: "Question", subStatus: "Asset Replacement", author: "Tuấn Lê", createdAt: "5d ago", createdAtTimestamp: now - 86400000 * 5, comments: [] },
];

export function projects(): Project[] {
  try { const data = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Array.isArray(data) && data.length > 0 ? data : seed; } catch { return seed; }
}
export function feedback(): Issue[] {
  try { const data = JSON.parse(localStorage.getItem(FEEDBACK) ?? "null"); return Array.isArray(data) && data.length > 0 ? data : seedIssues; } catch { return seedIssues; }
}
function save(items: Project[]) { localStorage.setItem(KEY, JSON.stringify(items)); window.dispatchEvent(new Event(EVENT)); }
export function updateProject(id: string, patch: Partial<Project>) {
  save(projects().map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
}
export function toggleProjectPin(id: string) {
  save(projects().map(p => p.id === id ? { ...p, pinned: !p.pinned } : p));
}
export function slugify(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "project"; }
export function websiteUrl(value: string) {
  const url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port || !host.includes(".") || /[\s]/.test(value) || /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) || /^[\d.]+$/.test(host) || host.includes(":")) throw new Error("Enter a public HTTPS website URL, without credentials or custom ports.");
  url.hash = "";
  return url.href;
}
export function createProject(input: { name: string; websiteUrl: string; slug?: string; isCustom: boolean }) {
  const url = websiteUrl(input.websiteUrl);
  const all = projects();
  const base = slugify(input.slug || input.name);
  let slug = base;
  let n = 2;
  while (all.some(p => p.slug === slug)) slug = `${base}-${n++}`;
  const p: Project = { ...input, websiteUrl: url, id: `proj_${crypto.randomUUID()}`, slug, token: crypto.randomUUID().replace(/-/g, ""), status: input.isCustom ? "PROBING" : "READY", archived: false, createdAt: Date.now(), updatedAt: Date.now() };
  save([...all, p]);
  return p;
}
export function deleteProject(id: string) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().filter(i => (i.projectId ?? "proj_demo") !== id)));
  const annotations = JSON.parse(localStorage.getItem("proofly-annotations-v1") ?? "[]");
  if (Array.isArray(annotations)) localStorage.setItem("proofly-annotations-v1", JSON.stringify(annotations.filter(a => typeof a.scope !== "string" || !a.scope.startsWith(`${id}:`))));
  const headlines = JSON.parse(localStorage.getItem("proofly-headlines-v1") ?? "{}");
  localStorage.setItem("proofly-headlines-v1", JSON.stringify(Object.fromEntries(Object.entries(headlines).filter(([key]) => !key.startsWith(`${id}:`)))));
  const current = JSON.parse(localStorage.getItem("proofly-current-project-v1") ?? "null");
  if (current?.id === id) localStorage.removeItem("proofly-current-project-v1");
  save(projects().filter(p => p.id !== id));
}
export function setIssueStatus(id: string, status: IssueStatus) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().map(i => i.id === id ? { ...i, status } : i)));
  window.dispatchEvent(new Event(EVENT));
}

export function updateIssue(id: string, updates: Partial<Issue>) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().map(i => i.id === id ? { ...i, ...updates, editedAt: "Just now" } : i)));
  window.dispatchEvent(new Event(EVENT));
}

export function addIssueComment(
  issueId: string,
  comment: {
    author: string;
    authorRole: "owner" | "guest" | "approver";
    body: string;
    attachments?: CommentAttachment[];
  }
) {
  const newComment = {
    id: `c_${Date.now()}`,
    author: comment.author,
    authorRole: comment.authorRole,
    body: comment.body,
    attachments: comment.attachments || [],
    createdAt: "Just now",
  };
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().map(i => {
    if (i.id !== issueId) return i;
    return {
      ...i,
      comments: [...(i.comments || []), newComment],
      editedAt: "Just now",
    };
  })));
  window.dispatchEvent(new Event(EVENT));
  return newComment;
}

export function deleteIssue(id: string) {
  localStorage.setItem(FEEDBACK, JSON.stringify(feedback().filter(i => i.id !== id)));
  window.dispatchEvent(new Event(EVENT));
}
export interface ProjectMember {
  id: string;
  projectId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "reviewer" | "client" | "approver";
  status: "active" | "invited";
  avatarColor: string;
  joinedAt: string;
}

const MEMBERS_KEY = "proofly-members-v2";

const seedMembers: ProjectMember[] = [
  {
    id: "mem_1",
    projectId: "proj_demo",
    name: "Anh Tuấn",
    email: "tuan@proofly.dev",
    role: "owner",
    status: "active",
    avatarColor: "#087BFF",
    joinedAt: "1 month ago",
  },
  {
    id: "mem_2",
    projectId: "proj_demo",
    name: "Sarah Chen",
    email: "sarah.chen@glo-demo.com",
    role: "reviewer",
    status: "active",
    avatarColor: "#7C3AED",
    joinedAt: "2 weeks ago",
  },
  {
    id: "mem_3",
    projectId: "proj_demo",
    name: "Alex Morgan",
    email: "alex@designstudio.io",
    role: "reviewer",
    status: "active",
    avatarColor: "#10B981",
    joinedAt: "5 days ago",
  },
  {
    id: "mem_4",
    projectId: "proj_demo",
    name: "Kevin Vance",
    email: "kevin.vance@client.com",
    role: "client",
    status: "invited",
    avatarColor: "#F59E0B",
    joinedAt: "Just now",
  },
];

export function members(): ProjectMember[] {
  try {
    const data = JSON.parse(localStorage.getItem(MEMBERS_KEY) ?? "null");
    return Array.isArray(data) && data.length > 0 ? data : seedMembers;
  } catch {
    return seedMembers;
  }
}

export function saveMembers(items: ProjectMember[]) {
  localStorage.setItem(MEMBERS_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export function projectMembers(projectId: string): ProjectMember[] {
  return members().filter((m) => m.projectId === projectId);
}

export function addProjectMember(member: Omit<ProjectMember, "id" | "joinedAt">) {
  const all = members();
  const newMember: ProjectMember = {
    ...member,
    id: `mem_${Date.now()}`,
    joinedAt: "Just now",
  };
  saveMembers([...all, newMember]);
  return newMember;
}

export function removeProjectMember(memberId: string) {
  saveMembers(members().filter((m) => m.id !== memberId));
}

export function updateProjectMemberRole(memberId: string, role: ProjectMember["role"]) {
  saveMembers(
    members().map((m) => (m.id === memberId ? { ...m, role } : m))
  );
}

export function useWorkspace() {
  const [value, setValue] = useState(() => ({
    projects: projects(),
    issues: feedback(),
    members: members(),
  }));
  useEffect(() => {
    const refresh = () =>
      setValue({
        projects: projects(),
        issues: feedback(),
        members: members(),
      });
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return value;
}
export const projectIssues = (items: Issue[], id: string) => items.filter(i => (i.projectId ?? "proj_demo") === id);
export const shareUrl = (p: Project) => p.token ? `${window.location.origin}/r/${p.token}` : "";
export const dateLabel = (value: number) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(value);

const running = new Set<string>();
async function probe(p: Project) {
  const key = `${p.id}:${p.websiteUrl}`;
  if (running.has(key)) return;
  running.add(key);
  let session = "";
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  const complete = (status: LiveState, checkMessage: string) => {
    if (projects().some(x => x.id === p.id && x.websiteUrl === p.websiteUrl && x.status === "PROBING")) updateProject(p.id, { status, checkMessage, checkedAt: Date.now() });
  };
  try {
    if (!p.isCustom) { complete("READY", "Sample website is ready for review."); return; }
    const created = await readPreviewResponse(await fetch(PREVIEW_API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: p.id, websiteUrl: p.websiteUrl, appOrigin: location.origin, ancestorOrigins: previewAncestors() }), signal: controller.signal }));
    if (!/^[a-f0-9]{40}$/.test(created.id)) throw new Error("Invalid response from the preview gateway.");
    session = created.id;
    while (!controller.signal.aborted) {
      const data = await readPreviewResponse(await fetch(`${PREVIEW_API}/${session}`, { signal: controller.signal, cache: "no-store" }));
      if (data.status === "PREVIEW_AVAILABLE") { complete("READY", "Your website supports live review."); return; }
      if (data.status !== "PROBING") { complete(/UNSUPPORTED|BLOCKED/.test(data.status) ? "UNSUPPORTED" : "TEMPORARY_ERROR", data.error?.message || "This website could not be checked. Please retry."); return; }
      await new Promise(resolve => window.setTimeout(resolve, 1000));
    }
  } catch (error) { complete("TEMPORARY_ERROR", controller.signal.aborted ? "The check timed out. Please retry." : error instanceof Error ? error.message : "Could not connect to the preview gateway."); }
  finally { clearTimeout(timeout); running.delete(key); if (session) void fetch(`${PREVIEW_API}/${session}`, { method: "DELETE" }).catch(() => {}); }
}
export function useProjectProbes(items: Project[]) {
  useEffect(() => { items.filter(p => p.status === "PROBING" && !p.archived).forEach(p => void probe(p)); }, [items]);
}
