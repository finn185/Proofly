# Proofly — Feature Catalog F01–F20 (v4)

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Scope](PRODUCT_SCOPE.md)

**Contract bắt buộc:** Tất cả website review = `LIVE_REVERSE_PROXY`; screenshot chỉ là evidence; unsupported không fallback. P0 hỗ trợ website HTTPS công khai tương thích, **không xác minh sở hữu domain**; tạo project/link được ngay, còn khả năng review phụ thuộc trạng thái proxy READY.

## F01 · Marketing (P0)

Trang chủ có hero, lợi ích, hành trình URL → Create → Share → Live Review → Approve, demo preview thật, FAQs, login/signup, legal. Pricing là định hướng, không hiển thị checkout giả. Không dùng testimonial/logo khách hàng hư cấu. CTA đi vào tạo tài khoản hoặc demo thực.

## F02 · Authentication (P0)

Owner email/password login/register/reset/logout; session HttpOnly, secure; guest không cần account để comment nếu được grant. Toàn bộ scope tenant/workspace xác thực trên server. P1 OAuth, invites team.

## F03 · Dashboard (P0)

Projects + issue counts theo state, pending reviews, recent activity lấy từ DB thật, search/sort, empty state; mở đúng project và issue. P1 filters nâng cao/analytics.

## F04 · URL-first Create Project & Share Link (P0)

1. Owner paste URL HTTPS public, hệ thống gợi ý Project name/slug, bấm **Create Project**; không DNS TXT, verification file, installed script.
2. Business API validate syntax/safety **không fetch website đồng bộ**, DB transaction tạo Project + Connection `PROBING` + Share Link + Outbox.
3. UI hiển thị **Project created / Copy Link ngay** sau 201. Khách có thể mở link trong lúc `PROBING` và thấy màn chuẩn bị.
4. Worker chạy safe Live Proxy probe; `READY` chỉ khi HTML/assets/navigation/SDK kiểm tra đạt; lỗi tạm `TEMPORARY_ERROR`, lỗi tương thích `UNSUPPORTED`, disabled `DISABLED`.
5. URL thay đổi → revision++, invalidate sessions, re-probe. Link guest không phải approval grant; owner có Retry/Rotate.

Từng bước/response chuẩn tại [CREATE_PROJECT_FLOW.md](CREATE_PROJECT_FLOW.md). Không chấp nhận arbitrary URL proxy, localhost/private network hoặc trang đăng nhập/thanh toán nằm ngoài phạm vi P0.

## F05 · Client Review Portal (P0)

Topbar gọn có domain/page/breadcrumb, modes, refresh/viewport, connection health, version selector, Compare và avatar stack/Share theo quyền. Rail 6 tab Tools/Feedback/Changes/Versions/Pages/Activity; bốn tab đầu P0. Properties là contextual popover, Assets deferred, không Team/Compare tab. Overlay không resize preview. Thiết kế visual và realtime P1 theo [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md).

## F06 · Live Reverse Proxy Engine (P0)

- Gateway nhận project-scoped requests, xác thực connection scope và kiểm tra DNS/IP/network, method/path allowlist và auth grant.
- Proxy HTML + CSS/JS/ảnh/font thuộc origin của project và các resource origin được hệ thống cho phép, rewrite internal routes/links; chèn Review SDK vào document HTML đã qua proxy.
- Assets/resource origin phụ chỉ dùng nếu policy kỹ thuật cho phép và kiểm tra tự động; không tự proxy mọi host.
- Trang chạy trong isolated preview; SDK kết nối host bằng `postMessage` đã kiểm tra source/origin/session.
- SPA dynamic routing, JS absolute URLs, WebSockets, cookie-auth không được bảo đảm; probe phải báo capability chính xác.
- P0 demo tự kiểm soát gồm HTML/CSS/JS/routes mà probe được. Điều kiện unsupported → fail closed.

## F07 · Inspect Studio & Smart Selection (P0, P1)

P0 v6: một studio gồm Select, Markup, Edit text, Style, Measure, Changes. Smart selection/breadcrumb; computed styles/box model; đo khoảng cách; khoanh/vẽ; gõ sửa chữ **ngay tại vị trí trên canvas**; preview font/màu/spacing theo allowlist; responsive viewport; Before/After và danh sách đề xuất đã lưu. Gửi cùng issue, anchor, baseline và viewport; người có quyền đọc được xem saved After rõ ràng. Preview không sửa website gốc.

P1: replace image, link/alt proposals, reference overlay, video, review rounds, multi-target changesets, kiểm tra trực quan và layout nâng cao. [INSPECT_STUDIO](INSPECT_STUDIO.md) là đặc tả UI; [nghiên cứu](INSPECT_STUDIO_RESEARCH.md) có nguồn đối chiếu. Đây là scope thiết kế, chưa triển khai.

## F08 · Visual Annotation (P0, P1)

P0: `PIN`, `RECTANGLE`, `ELLIPSE`, `ARROW`, `PEN`, `HIGHLIGHT`, `TEXT_NOTE`; color/stroke/opacity, select/move/resize/duplicate/delete, undo/redo nháp; page/element hoặc page-region context rõ ràng. Markup ở Inspect; Comment là lối tắt cùng engine. P1 redact evidence/attachments. **Không** tạo ảnh làm review surface thay live page.

## F09 · Feedback & Threads (P0)

Guest nhập tên hiển thị và comment, optional category/priority theo policy, gửi issue/annotations atomically/idempotently; đợi server confirm mới báo thành công. Reply threads, update own comments theo grant. Internal notes P1 không hiển thị cho Guest.

## F10 · Smart Context (P0)

Lưu canonical upstream page URL, route, viewport px, DPR, browser/OS khi có, selected element tag/selector/box, timestamp, schema version. Không lưu passwords, form values, auth headers, cookies hay bí mật. P1 screenshot **evidence**/video & network error redacted (không mode review).

## F11 · Issue Management (P0)

States: `NEW`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `REOPENED`. Owner thay priority, assignee khi có team; comments, history, filters. `DONE` chỉ từ approval hợp lệ (hoặc quy tắc riêng được xác nhận và công khai; P0 mặc định yêu cầu approval). Reopened phải trả lời reason. Kanban P1.

## F12 · Client Approval (P0)

Owner/Developer được phép tạo invitation riêng cho issue/version; token ngẫu nhiên được hash, hạn dùng, revoke và giới hạn scope. Authorized Reviewer có invitation/grant hợp lệ → Approve hoặc Request Changes. Server transaction chuyển trạng thái + ghi ApprovalDecision/audit. Guest share URL không tự được phép duyệt.

## F13 · Pages / Navigation (P0/P1)

P0: lưu `canonical_page_url` và route đúng khi SDK phát navigation; issues không trộn trang. P1 danh sách pages, counts, health, page snapshots/evidence (không screenshot review).

P1 Pages tab có search/path/title, scoped counts, health timestamps và mở lại viewport của issue; không coi list là crawl toàn site. Chi tiết FULL_SPEC §7.

## F14 · Workspace / Teams (P1)

Invite email; owner/admin/editor/viewer roles, memberships và server-side RBAC; revoke access/token; assignee, mentions, internal-only discussions.

## F15 · Notifications / Activity (P1)

In-app notifications for new issue, reply, in-review, decision; audit immutable-like append-only log cho P0 approval/critical changes. Email optional opt-in. Không hiển thị fake sent/received.

## F16 · Settings (P0)

Project name/description/slug, target website URL và allowed routes, public review grants, revoke, archive/delete with confirmation, profile security. Đổi upstream URL yêu cầu validate safety + invalidate sessions + re-probe; slug đổi không được tự làm rò nội dung private.

## F17 · Demo Store (P0)

Controlled HTTPS public demo site, ít nhất `/`, `/products`, button/card/section, link navigation và trạng thái JS mẫu; qua **cùng gateway thực** như project khác. Không dùng ảnh/screenshot để giả thành website. Guest tạo issue thật trên demo scoped có expiry/rate limit.

## F18 · AI/Integration/Analytics (P1/P2)

AI draft task/priority/acceptance; human approval; GitHub/Jira/Linear, QA scanner, accessibility, billing và metrics về sau. Không chạy AI-generated site edits tự động.

## F19 · Anchoring / Historical Evidence (P0/P1)

P0: multi-signal anchor (stable IDs, structural path, fingerprint, intra-element fraction, viewport/page) với `RESOLVED|AMBIGUOUS|ORPHANED`, re-resolve khi DOM/layout thay đổi; nếu không tìm được thì sidebar hiển thị **metadata/evidence lịch sử của issue** (không phải chế độ review khác). P1 capture screenshot attached to issue; **không thay live review**.

## F20 · Security / Compatibility / Release (P0)

Automatic URL safety policy, connection probe, per-project isolated preview origin, CSP policy, SSRF safe networking, no Proofly auth cookies upstream, request bounds, no open proxy, API RBAC/CSRF, signed/expiring session. Unsupported state visible, not disguised. Release based on published E2E + security tests.

## F21 · Review Versions (P0; visual evidence compare P1)

Topbar V1/V2/V3 selector + Versions tab; create/name/notes/baseline/publish, version-scoped issues/proposals/approval, explicit carry-forward, metadata comparison, read-only history and archive. No implicit source rollback or current website masquerading as V1. [VERSIONING](VERSIONING.md) defines lifecycle, first-V1 auto flow, role grants and T-VERSION-01..08. This replaces the earlier vague P1 review-round description.

## Traceability

Live collaboration F22 (P1 ưu tiên): avatars/presence, cursors và selection theo page/version; typing indicator, feedback updates; opt-in shared drafts; Follow/Stop; target edit leases/CAS chống ghi đè; reconnect. Không tự sync DOM patch/private draft hoặc hứa simultaneous character merge. People trên header chứa participants/invites/roles. Xem REALTIME_COLLABORATION và T-COLLAB-01..08. Assets library/replacement lùi sau ưu tiên này.

Full prompt coverage: [REVIEW_PORTAL_FULL_SPEC](REVIEW_PORTAL_FULL_SPEC.md) mô tả riêng Properties (kể cả typed border preview), Assets/replacement/fit, Compare/reference/rounds, Activity/filter, Team/invites/approval và Record video chủ động. Video có consent/record/stop/local preview/discard/send/upload-error; không phải session replay. Những nhóm P1 là scope thiết kế được yêu cầu, chưa triển khai; T-PORTAL-01..10 là acceptance cho từng nhóm.

| User activity | Feature IDs | Contract / tests |
| --- | --- | --- |
| Tạo project/link ngay → async probe | F02,F04,F06,F20 | `API_SPEC`, `PROXY_ENGINE`, T-PROXY-01.. |
| Browse website live | F05,F06,F13 | T-E2E-01, T-PROXY-02 |
| Quét khối DOM | F07,F19 | T-DOM-01.. |
| Comment/pin lưu lại | F08,F09,F10 | T-E2E-02, T-DB-01 |
| Resolve/review/approve | F11,F12,F15 | T-E2E-03, T-AUTH-01.. |
| Unsupported = no fallback | F05,F06,F20 | T-PROXY-06, T-E2E-04 |
