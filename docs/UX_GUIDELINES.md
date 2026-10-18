# Proofly — UX & Screen Guidelines (v4)

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Canonical Flow](CREATE_PROJECT_FLOW.md)

## 1. UX principles

**Three steps:** **Paste URL → Create Project → Share Link → Live Review**. No technical setup wizard, domain verification, screenshot switch or fake green READY. Owner should not need to know what DNS/CSP/SDK is to get a link.

## 2. Sitemap

| Screen | Route sample | Job-to-be-done |
| --- | --- | --- |
| Marketing | `/`, `/features`, `/how-it-works`, `/login`, `/register` | Explain + onboard |
| Dashboard | `/dashboard` | Projects/issues |
| New Project | `/projects/new` or dialog | URL, optional name → Create |
| Project Success | `/projects/:id/created` | **Copy link immediately**, status `PROBING`/`READY` |
| Project Details | `/projects/:id` | Website URL, status badge, Copy/Retry/Edit URL, Issues |
| Review Portal | `/r/:shareToken` | Guest live Browse/Inspect/Comment once READY |
| Issue detail | `/projects/:id/issues/:issueId` | Metadata, anchor, comments, lifecycle |
| Approval | `/approval/:invitationToken` | Review scoped fix and decide |
| Settings | `/projects/:id/settings` | Rename, change URL, rotate link, archive |

## 3. New Project design

- Single input `Website URL` (example `https://example.com`), optional `Project name` with auto-suggest after paste; no slug complexity by default.
- CTA `Create Project` once; disable while saving, retain input on 422/5xx; no success banner until API 201 DB commit.
- No step `Verify website`, no DNS TXT instructions, no manual "Choose Preview Method", no prompts to install SDK.

### Project created

Success header `Your project is ready to share` with copyable `/r/{opaqueToken}` and button `Open Review`; below status component `Checking if your website supports live review…` when PROBING. Copy Link available immediately. Owner can Copy Link later from Project Details using authorized API; do not pretend slug itself is an access token. Rotating regenerates/revokes the old link.

## 4. Review host layout

Header giữ project/modes/viewport/URL/People/Share. Version và Compare ở footer trái; footer giữa là Select/Comment/Markup/Edit Text. Rail phải có Feedback/Versions/Pages và nút thu gọn. Không Tools panel, Style, Measure, Text Note hoặc Record Video.

Comment mở chế độ đặt pin; click website để viết góp ý, gửi mới tạo issue. Feedback mở list gọn, chọn issue mới mở hai cột; reply/resolve/reopen dùng cùng dữ liệu với pin. Markup Pin là shortcut Comment; các shape có nút góp ý ở selection. Xem [luồng và giới hạn hiện hành](REVIEW_UI_CURRENT.md).

Production preview phải qua isolated proxy và SDK handshake; source demo hiện chưa có gateway, custom URL chỉ xem và không hiển thị READY giả.

## 5. Status + error UX (no fallback)

| Status or error | Owner | Guest |
| --- | --- | --- |
| `PROBING` | Checking live website… / Copy link / Retry disabled during active probe | Preparing live review… |
| `READY` | Ready / Open Review / Share | Live preview toolbar enabled after SDK handshake |
| `TEMPORARY_ERROR` | Cannot reach website right now / Retry | Temporarily unavailable; try again later |
| `UNSUPPORTED` | Unsupported site or resource; detail / Edit URL | This website can't be reviewed live in Proofly |
| `DISABLED` | Review disabled / restore if permitted | Review unavailable |
| `INVALID_WEBSITE_URL` | Inline field error before saving | N/A |
| `PROXY_DESTINATION_BLOCKED` | Invalid/unsafe URL or resource; no network fetch | Not supported |
| `PROXY_SESSION_EXPIRED` | Offer Refresh session if grant valid | Reload to reconnect |
| `REVIEW_LINK_EXPIRED` | Rotate link | Link expired, ask owner |
| `SDK_HANDSHAKE_FAILED` | Retry probe/debug | Live review unavailable |

No "Upload screenshot" as alternative; no iframe of upstream. When live frame fails unexpectedly, disable new context-dependent feedback actions and don't show an outdated page as live.

## 6. Accessibility / responsive / honest progress

Keyboard focus, ARIA labels, proper contrast, screen reader status for Loading/Saved/Failed. Review portal desktop-first, responsive sidebar. Distinguish `project created`, `proxy connection READY`, and `guest SDK READY`; success of one is not proof of others. Do not hide errors or fake issue persistence. Guest error messages must not reveal internal target IP/DNS or secrets.
