# Proofly — Locked Product & Engineering Decisions (v4)

> Không thay đổi các quyết định trong file này nếu chưa cập nhật toàn bộ docs và test; trạng thái là **proposed, not implemented**.

| ID | Quyết định | Hệ quả bắt buộc |
| --- | --- | --- |
| ADR-001 | LIVE REVERSE PROXY ONLY | Không direct iframe website gốc, không screenshot review hoặc extension/script fallback |
| ADR-002 | **URL-first, không xác minh sở hữu domain** | Owner nhập HTTPS URL → server kiểm tra an toàn → tạo project/link ngay; không DNS TXT, well-known challenge, cài SDK |
| ADR-003 | Tạo project/link tách khỏi proxy readiness | Tạo project **không cần fetch website thành công**; status bắt đầu `PROBING`; link chỉ mở live content khi `READY` |
| ADR-004 | `PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED | DISABLED` | Cùng enums ở DB/API/UI/tests; không còn trạng thái chờ xác minh domain |
| ADR-005 | `READY` phải dựa vào compatibility probe và runtime SDK test | Không đánh đồng HTTP 200 với khả năng review tương tác |
| ADR-006 | Isolated **separate-site** preview origin | Upstream JS không được chạm admin cookies/storage/API của Proofly |
| ADR-007 | SDK inject bên trong proxied HTML, giao tiếp qua strict postMessage | Host không truy cập trực tiếp DOM của cross-origin preview |
| ADR-008 | Anonymous Public HTTPS read-only P0 | Không forward user/cookie/credential upstream, không POST/checkout/login/payment qua proxy; block URL/route độc hại |
| ADR-009 | Review link token ngẫu nhiên, riêng với approval invitation | Có VIEW/COMMENT grant; không suy ra quyền approve từ link review/name guest |
| ADR-010 | Connection scope cố định theo project + target origin | Không `?url=` tùy ý, không open proxy, không tự theo external host |
| ADR-011 | Ảnh chỉ là optional issue evidence | Không là màn hình review, không có screenshot fallback |
| ADR-012 | Pin multi-signal DOM anchor | Không match được hoặc mơ hồ → `ORPHANED`, vẫn lưu context, không gắn sai |
| ADR-013 | Issue states `NEW → IN_PROGRESS → IN_REVIEW → DONE`, nhánh `REOPENED` | Chuyển trạng thái được server kiểm tra và audit |
| ADR-014 | Project/URL thay đổi cần re-probe, invalidates sessions | Share token có thể giữ ổn định nếu policy vẫn cho phép; revision tăng, chỉ mở khi `READY` |
| ADR-015 | Core được xây chủ yếu trên Bolt (mục tiêu cuộc thi), proxy runtime cần chạy thử thật | Nếu published deployment không hỗ trợ, ghi `NO-GO` thay vì giả lập |
| ADR-016 | Inspect Studio v6 là bộ markup + inline text/style proposal trên live DOM | P0 circle/arrow/pen/highlight/note, caret tại chỗ, responsive, Before/After và saved Changes; Comment dùng cùng engine; không sửa upstream |
| ADR-017 | Proposal là feedback có baseline và quyền theo issue | VIEW xem saved After, COMMENT author; apply từng proposal có context match; atomic persistence, conflict-safe reset, không tự approval |

## Core invariants

- Review Versions is P0 per VERSIONING: immutable published baseline, version-scoped issues/proposals/approval, explicit current switch and history read-only. reviewVersionId is distinct from connection/issue/schema revisions. No source rollback or fake live historical website.

- `POST /api/projects` không chờ remote website phản hồi để lưu project. URL lỗi **cú pháp hoặc policy** → không tạo. URL hợp lệ/an toàn nhưng upstream chậm/lỗi → vẫn tạo, `PROBING`/`TEMPORARY_ERROR`.
- `review_link` có thể chia sẻ ngay nhưng chỉ tạo `proxy_session` khi project `READY` và guest grant valid.
- `proxy_session` có scope project, approved origin, TTL ngắn và bị chặn khi project bị disable hoặc target URL thay đổi.
- Mọi upstream fetch phải qua kiểm tra DNS/IP, redirect, TLS, method và network egress; không nhận target URL do guest tùy biến.
- Parent chỉ iframe tới **proxy origin** và chỉ tin bridge messages khi origin/source/session/nonce/schema đúng.
- Guest feedback ghi DB theo project + canonical page URL; một response API thành công mới được đánh dấu Saved.
- Không có `SCREENSHOT_ONLY`, `DIRECT_IFRAME`, `DOMAIN_NOT_VERIFIED`, `PENDING_VERIFICATION`, `DOMAIN_REVOKED` trong contract v4.

## Các vấn đề chưa thể tự tuyên bố đã giải quyết

- Bolt Publish có hỗ trợ gateway streaming, routing/custom host và egress cần thiết không? **Phải thử trên Published URL.**
- Mức tương thích với website có CSP, SPA, third-party APIs, fonts, auth, Service Workers, WebSockets phụ thuộc target. **Không hứa 100%.**
- Screenshot evidence có thể tạo an toàn không? Không ảnh hưởng Live Review availability.
- Pháp lý/ToS của website đích: người dùng phải có quyền review, hệ thống cần abuse/takedown process; không yêu cầu bước challenge nhưng không có nghĩa được phép sử dụng trái phép.

## ADR-018 — UI review hiện hành (18/10/2026)

Layout và phạm vi tool của ADR-016 được thay thế bởi [REVIEW_UI_CURRENT](docs/REVIEW_UI_CURRENT.md): footer Select/Comment/Markup/Edit Text, Version/Compare ở footer, rail Feedback/Versions/Pages. Không Style/Measure/Text Note/Record. Pin thuộc luồng tạo issue. Backend/proxy/security contracts giữ nguyên; localStorage demo không phải server persistence, hình vẽ và headline chưa là proposal đã lưu.
