# Proofly — Product & Engineering Specification v4.0

**Review visually. Fix confidently. Approve faster.**  
**Product promise:** **Enter URL → Create Project → Share Link → Live Review** (không DNS TXT, không chèn script, không xác minh domain thủ công).

> **Trạng thái tài liệu:** thiết kế/contract, chưa phải bằng chứng sản phẩm hoạt động. Để go-live phải chạy test trên URL đã publish. V4 thay thế v3; không tự động xác nhận mọi website tương thích.

## Frontend hiện hành

Xem [REVIEW_UI_CURRENT](docs/REVIEW_UI_CURRENT.md) để biết toolbar, luồng comment và giới hạn đã triển khai. Chạy `npm install` rồi `npm run dev`; mở URL **http://127.0.0.1:port** được in ra; kiểm tra bằng `npm run build`. Frontend Studio Shoes lưu feedback trên trình duyệt. URL HTTPS bên ngoài hiển thị qua **Node reverse proxy gateway cục bộ**, không nhúng trực tiếp web gốc. `npm run preview` cũng khởi động gateway; static hosting chỉ có `dist/` không đủ. Chưa có backend tài khoản/persistence/realtime; công cụ review web ngoài hiện chạy ở mức prototype local. Xem [PROXY_IMPLEMENTATION](docs/PROXY_IMPLEMENTATION.md) để biết cách chạy, phạm vi đã làm và yêu cầu khi deploy. Version/Compare ở footer; toolbar Select/Comment/Markup/Edit Text; rail Feedback/Versions/Pages. Tài liệu UI hiện hành thay thế các layout cũ trong các spec sản phẩm bên dưới.

Website ngoài demo đã mở các công cụ/panel ở mức UI/UX, với lớp ghim/vùng góp ý/hình vẽ và phản hồi lưu local theo dự án. Thanh trạng thái preview đã được bỏ. Chỉnh DOM văn bản trực tiếp vẫn chỉ có trên demo.

**Chạy trên Bolt:** sau khi cập nhật source, chạy `npm install`, dừng tiến trình Vite cũ rồi chạy lại `npm run dev`. Gateway cần khởi động lại để nhận thay đổi trong `server/`; hot reload giao diện không đủ. Bản xem trước khai báo cả origin ứng dụng lẫn các iframe cha của Bolt để trình duyệt cho phép nhúng. `dist/` là đầu ra build, không lưu trong source; chạy `npm run build` để tạo lại. Bolt Publish chỉ phục vụ file tĩnh vẫn cần một backend gateway riêng.

**Chạy bản online có gateway:** Backend gateway chạy trên Railway (`Dockerfile` hoặc `npm start`), frontend chạy trên Cloudflare Pages (với biến `VITE_GATEWAY_URL` trỏ về Railway). Xem [hướng dẫn triển khai từng bước](docs/HOST_NODE.md).

## Một luồng trải nghiệm duy nhất

1. Owner đã đăng nhập bấm **New Project** và nhập một URL `https://...`; tên project có thể tự gợi ý từ hostname và được sửa.
2. Client kiểm tra cú pháp; server xác thực URL theo chính sách an toàn, ghi `projects`, `connections(status=PROBING)` và tạo **review link** ngẫu nhiên trong cùng transaction; trả về ngay. **Không gọi đến website trước khi lưu project**.
3. UI hiển thị Project created + **Copy Review Link**. Việc probe kỹ thuật được kích hoạt tự động và không cản tạo/copy link. Link là lối vào review, **không phải bằng chứng proxy đã READY**.
4. Probe của gateway tải website công khai qua policy egress an toàn, rewrite resource/route, inject SDK và kiểm tra handshake. PASS → `READY`; lỗi tạm thời → `TEMPORARY_ERROR`; không tương thích/rủi ro → `UNSUPPORTED`.
5. Client mở `/r/{shareToken}`. Khi `READY`, Proofly cấp short-lived session và hiển thị **live website đã proxy trên origin biệt lập**, có Browse/Inspect/Comment. Khi chưa READY: loading/retry/error trung thực; **không screenshot/direct iframe fallback**.
6. Client gửi pin/annotation/feedback; owner xử lý issue; người có approval grant riêng mới được Approve hoặc Request Changes.

Sơ đồ chi tiết, status/state machine, mẫu API và bảng lỗi xem **[CREATE_PROJECT_FLOW.md](docs/CREATE_PROJECT_FLOW.md)**. Đây là chuẩn ưu tiên nếu mô tả ngắn ở bất kỳ file nào gây hiểu nhầm.

## Quyết định bất biến

- **Live Reverse Proxy only.** Frame HTML chỉ tải **proxy URL** trên origin tách biệt. Không bao giờ nhúng URL website gốc hoặc render screenshot như website.
- **Zero domain-verification friction:** Không challenge DNS, không file `/.well-known`, không yêu cầu owner cài extension/script. **Vẫn bắt buộc** URL/SSRF/TLS/content/session checks, rate limiting và abuse control.
- **Public HTTPS only tại P0**, anonymous read-only browsing với GET/HEAD. Không proxy login/private-site, thanh toán, form POST/các thao tác có side effect hay truyền cookie website gốc; những website cần chúng có thể không tương thích.
- Không có cam kết mọi website có thể được proxy; `UNSUPPORTED` là kết quả được phép.
- Approval ≠ review link: cần lời mời duyệt riêng, có quyền và audit.
- Ảnh (nếu capture được) chỉ là **evidence gắn với issue**, không là mode/fallback review.

## Mục lục (20 file Markdown)

| File | Vai trò |
| --- | --- |
| [DECISIONS.md](DECISIONS.md) | Những quyết định không được tự thay đổi |
| [OVERVIEW.md](docs/OVERVIEW.md) | Sản phẩm, đối tượng, giá trị |
| [FEATURES.md](docs/FEATURES.md) | Danh mục tính năng F01–F20 |
| [PRODUCT_SCOPE.md](docs/PRODUCT_SCOPE.md) | P0 / P1 / P2, Definition of Done |
| [CREATE_PROJECT_FLOW.md](docs/CREATE_PROJECT_FLOW.md) | **Nguồn chân lý** Create → Share → Live Review |
| [USER_FLOWS.md](docs/USER_FLOWS.md) | Hành trình Owner / Guest / Approver và lỗi |
| [USER_ROLES.md](docs/USER_ROLES.md) | Quyền người dùng, grant, share token |
| [UX_GUIDELINES.md](docs/UX_GUIDELINES.md) | Sitemap, loading/error/empty states, modes |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Trust boundaries, components, sequence |
| [PROXY_ENGINE.md](docs/PROXY_ENGINE.md) | Gateway, request policies, URL rewrite, SDK |
| [SECURITY_MODEL.md](docs/SECURITY_MODEL.md) | SSRF, session, origin isolation và abuse |
| [VERSIONING.md](docs/VERSIONING.md) | **Versions P0:** V1/V2/V3, baseline, feedback theo phiên bản, carry-forward, compare và approval |
| [VERSIONING_IMPLEMENTATION.md](docs/VERSIONING_IMPLEMENTATION.md) | Code Version, thứ tự ba migration chạy thủ công và cấu hình worker backend |
| [REALTIME_COLLABORATION.md](docs/REALTIME_COLLABORATION.md) | **Cộng tác P1:** People/cursors/follow/shared drafts; layout theo REVIEW_UI_CURRENT |
| [REVIEW_PORTAL_FULL_SPEC.md](docs/REVIEW_PORTAL_FULL_SPEC.md) | Full Review Portal, chức năng và phân kỳ; Assets hoãn |
| [INSPECT_STUDIO.md](docs/INSPECT_STUDIO.md) | **Inspect hiện hành:** toolbar footer, markup, comment và sửa headline |
| [INSPECT_STUDIO_RESEARCH.md](docs/INSPECT_STUDIO_RESEARCH.md) | Nghiên cứu Pastel/Ruttl/Marker.io/BugHerd và quyết định sản phẩm |
| [DOM_INSPECTOR.md](docs/DOM_INSPECTOR.md) | SDK editor, geometry, element selection, anchors |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Logical schema, constraints, transaction |
| [API_SPEC.md](docs/API_SPEC.md) | Request/response, lỗi và trạng thái |
| [RESEARCH_WEBSITE_CHANGES_AND_ANCHORING.md](docs/RESEARCH_WEBSITE_CHANGES_AND_ANCHORING.md) | Cơ sở nghiên cứu và giới hạn |
| [DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Technical spike → phát triển theo gates |
| [TEST_PLAN.md](docs/TEST_PLAN.md) | E2E, compatibility, security, release gates |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Published feasibility, deployment và rollback |
| [CHANGELOG.md](CHANGELOG.md) | Thay đổi từ v3 sang v4 |

## Bắt đầu triển khai

Đọc theo thứ tự: `DECISIONS` → `CREATE_PROJECT_FLOW` → `PROXY_ENGINE` → `ARCHITECTURE` → `API_SPEC`/`DATABASE_SCHEMA` → `DEVELOPMENT_PLAN` → `TEST_PLAN`. Đầu tiên phải chứng minh gateway chạy trên môi trường deploy dự kiến; không mặc định môi trường phát triển Bolt đồng nghĩa có server proxy khi Publish.
