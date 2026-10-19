# Proofly — Versions: quản lý phiên bản review

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Full Portal](REVIEW_PORTAL_FULL_SPEC.md) · [API](API_SPEC.md) · [Schema](DATABASE_SCHEMA.md)

> Đặc tả bổ sung ngày 17/10/2026. Code P0 được bổ sung ngày 19/10/2026 bằng Supabase RPC + Node worker; xem [VERSIONING_IMPLEMENTATION](VERSIONING_IMPLEMENTATION.md) để chạy ba migration thủ công và cấu hình backend. Chưa áp dụng migration lên production; kiểm thử runtime được để lại theo yêu cầu. **Version là chức năng P0 riêng**, không chỉ một filter Activity hoặc mục Compare P1. Lưu ảnh evidence và so sánh ảnh nâng cao vẫn P1.

## 1. Version là gì?

Version là một mốc bàn giao để review, ví dụ **V1 — Initial design**, **V2 — Client revisions**, **V3 — Final review**. Mỗi version có người tạo, thời gian, ghi chú thay đổi, phạm vi trang, baseline và feedback/đề xuất/approval riêng. Website đang live không tự trở thành bản lưu lịch sử chỉ vì được đặt tên V1.

Phân biệt:

| Khái niệm | Vai trò |
| --- | --- |
| Review version | Mốc bàn giao nhìn thấy trên UI; định danh `reviewVersionId` |
| Connection revision | Thay đổi URL/cấu hình kết nối và phiên proxy; không phải V1/V2 |
| Issue revision | Optimistic locking và nội dung đang được duyệt của một issue |
| Proposal Before/After | Bản gốc và đề xuất cục bộ trong một version; không tự tạo V2 |
| Evidence / baseline | Dữ liệu được quan sát/lưu ở thời điểm cụ thể, có phạm vi; không phải bản sao chạy được của toàn website |

## 2. UI bắt buộc

- Topbar có **V2 — Client revisions ▾**, badge **Current / History**, trạng thái review, action **New version** theo quyền.
- Edge tab riêng **Versions**, đứng sau Changes; mở timeline/list V1/V2/V3, title, creator/time, notes, page scope, counts và kết quả duyệt trong phạm vi được phép.
- Actions: mở version, tạo draft, sửa tên/notes khi draft, publish để review, copy version link, chọn version để so sánh, carry forward issues, close/archive theo quyền.
- Chuyển version là đổi context rõ ràng: xử lý draft trước, reset local preview, lọc lại feedback/pins/Changes/Pages/Assets/Activity theo version. Không tự đổi context đang gõ khi người khác publish V3.
- History có banner “Phiên bản lịch sử”; chỉ xem context, diffs và evidence đã lưu. Không hiển thị website hiện tại dưới nhãn V1. Nếu thiếu evidence: “Không có bản chụp cho trang này”, vẫn đọc feedback/metadata.
- Full portal có **6 tab**: Tools, Feedback, Changes, Versions, Pages, Activity. Properties contextual, Compare header, People qua avatars; Assets hoãn. Rooms/leases theo version; publish mới chặn old-room writes và không tự áp draft vào V3. Chỉ một overlay mở, không resize website.

## 3. Chức năng và phân kỳ

| Chức năng | Scope | Hành vi |
| --- | --- | --- |
| Tạo version | P0 | Tăng số V tự động, tên/notes, creator/time; không tái dùng số đã archive |
| Baseline version | P0 | Đóng băng manifest trang + context/fingerprint quan sát theo capture job; có capture time/coverage/failure |
| Publish / current | P0 | Owner publish draft baseline READY; một current version/project; đổi current nguyên tử và audit |
| Feedback theo version | P0 | Issue, annotation, proposal, attachments và approval có version scope; không trộn pins giữa V1/V2 |
| Carry forward | P0 | Chọn issue chưa xong ở V1 để tạo issue mới ở V2, giữ source link; không chuyển hay sửa lịch sử V1 |
| So sánh V1/V2 | P0 | So sánh notes, page scope, issue counts/status và proposal dữ liệu theo cặp liên kết; không tuyên bố visual pixel diff |
| So sánh ảnh / reference | P1 | Side-by-side/overlay evidence đúng page/viewport/capture time khi cả hai bên có dữ liệu; Compare là nơi hiển thị |
| Link version | P0 | Copy link gắn version, luôn kiểm tra grant; không đổi quyền bằng query param |
| Duyệt đúng phiên bản | P0 | Invitation khóa version + issue revision + baseline; V1 đã duyệt không làm V2 được duyệt |
| Đóng / archive | P0 | Giữ audit/context; không xóa evidence hoặc quyết định âm thầm, không rollback source |
| Lưu website chạy được / restore deployment | Ngoài scope hiện tại | Cần cơ chế lưu trữ hoặc tích hợp deployment riêng; không có nút “Restore website” giả |

## 4. Lifecycle

`DRAFT → IN_REVIEW → CLOSED → ARCHIVED`. Draft bỏ dở có thể archive. `baseline_status`: `PENDING / CAPTURING / READY / FAILED`, riêng với connection status. “Approved” là kết quả duyệt, không tự gán khi close.

1. Project creation transaction tạo **V1 DRAFT** và link ngay, không đợi website. Khi proxy READY, job đáng tin cậy chụp baseline cho entry page và publish V1 tự động. Guest thấy Preparing cho tới khi cả connection và version review sẵn sàng; Owner không cần thêm wizard. Nếu baseline lỗi, giữ project/link và cho Retry có quyền.
2. V2 trở đi: Owner chọn New version, ghi notes, chọn scope trang đã được xác nhận trong project, tạo baseline mới. Không freeze toàn bộ site ngoài phạm vi manifest. V1 vẫn current trong khi chuẩn bị V2.
3. Publish V2 yêu cầu DRAFT + baseline READY + connection revision khớp. Transaction đặt V2 IN_REVIEW/current, close V1 nếu còn mở và thu hồi pending approval invites cũ. Closed version còn đọc được theo quyền; Guest đang ở V1 nhận banner version mới, không âm thầm chuyển.
4. Title/notes/manifest/baseline của version đã publish bất biến. Feedback có thể tiến triển trong current IN_REVIEW; lịch sử issue append events. Bản cũ không nhận context-dependent feedback mới hoặc approval; ghi chú lịch sử chỉ bổ sung bởi Owner qua action có audit riêng nếu được triển khai.
5. Close current không có nghĩa Approved. Bản Closed không nhận review writes; tạo version mới để tiếp tục. Không archive current trước khi close. Tạo V3 mới dựa notes/scope V1 không restore/deploy website V1.

Capture job phải idempotent theo version/connection revision, không publish kết quả stale; nếu URL thay đổi thì baseline cần capture lại trên version mới/draft hợp lệ, không rewrite version đã publish. UI tách “Checking connection” và “Preparing version”.

## 5. Website live và lịch sử trung thực

- P0 manifest lưu canonical routes, viewport/context, server-observed response/asset fingerprints khi khả thi và thời điểm quan sát. Fingerprint SDK vẫn là client-reported context. READY baseline xác nhận đã lưu đủ scope đã định nghĩa, không bảo đảm mọi dynamic state của website đã freeze.
- Mở current live luôn có nhãn “Live now”. Baseline của version là mốc; drift phát hiện được sẽ hiện “Website changed since V2”. Unknown/không xác minh được không hiển thị Verified. Owner tạo version mới sau deploy hoặc review lại scope theo policy, không ghi đè baseline.
- Approval kiểm tra current version/issue revision/baseline, observation còn hợp lệ và không có detected drift theo scope issue. Drift hoặc context không xác minh được trả conflict và yêu cầu tạo version/review lại. Không tuyên bố giao dịch DB khóa được website bên ngoài; quyết định lưu rõ thời điểm/scope observation.
- Evidence screenshot/video chỉ là chứng cứ read-only của lịch sử. Historical view không có tạo pin mới, sửa text/style hay live controls trên ảnh; không thay đổi nguyên tắc live-proxy-only review.
- Một URL deployment cũ ổn định có thể được review trong project/scope được kiểm tra riêng; không tự dùng version query để vượt origin policy.

## 6. Carry forward và compare

- Owner chọn các issue chưa xong; hệ thống tạo bản mới trong draft V2 với `source_issue_id`, source version và trạng thái NEW. Không copy approval/token, không mặc định reapply proposal vào DOM V2.
- Nội dung, proposal và annotations gốc giữ nguyên ở V1. Bản V2 có provenance, anchor chờ re-resolve; chỉ khi baseline/page/viewport hợp lệ mới gắn pin. Không khớp thì ORPHANED và cần chọn lại trên live page mới.
- Không copy các replies như thể được viết ở V2; hiển thị link về thread nguồn theo quyền. Nguồn internal chỉ clone vào cùng visibility nếu actor có quyền. Idempotent carry-forward tránh trùng khi retry.
- Compare P0 luôn ghi rõ A/B, scope và dữ liệu thiếu. Matched issues dựa source lineage, không đoán bằng title. Hai ảnh evidence khác viewport/capture coverage có cảnh báo; không gọi thay đổi số issue là visual diff.

## 7. Permissions, links và approval

- Owner tạo/publish/close/archive/carry forward. Editor P1 chỉ khi delegated; Viewer/Guest không có quyền quản trị version.
- Generic `/r/{token}` giải quyết current version tại lúc redeem; session giữ `reviewVersionId`. URL version-specific thêm `?version={id}` nhưng phải có version nằm trong grant. Guest mặc định chỉ được đọc version được cấp lúc redeem; Owner cấp history rõ ràng. Không để version selector/counts tiết lộ bản khác không được cấp.
- Publish mới làm context cũ read-only, server từ chối writes stale bằng 409 VERSION_CONFLICT. Người dùng chuyển rõ ràng và redeem session mới nếu grant cho phép; không dùng lại draft/anchor mà không kiểm tra.
- Approval invitation gồm project/version/issue/issue revision/baseline digest và reviewer grant. Publish phiên bản mới thu hồi lời mời cũ đang pending; quyết định V1 đã lưu không bị xóa hoặc chuyển sang V2.
- Badge “Approved” chỉ là aggregate của tập required issues đã chốt trong scope review: tất cả quyết định hợp lệ là Approve và không còn drift đã phát hiện. Empty set không tự Approved. Thêm required issue hoặc issue revision đổi làm aggregate Needs review; invitation theo issue bị ảnh hưởng phải tạo lại. Không có nút duyệt toàn site từ generic Guest link.

## 8. API và dữ liệu thiết kế

Các route dưới đây là thiết kế REST tham chiếu. Code hiện tại dùng các RPC tương ứng trong [VERSIONING_IMPLEMENTATION](VERSIONING_IMPLEMENTATION.md), không đăng ký các route REST này:

| Action | Route | Quyền / invariant |
| --- | --- | --- |
| List/read | GET /api/projects/:id/versions; GET /api/projects/:id/versions/:versionId | Scoped read, filter version visibility server-side |
| Create draft | POST /api/projects/:id/versions | Owner/delegated, idempotency, unique ordinal |
| Edit draft | PATCH /api/projects/:id/versions/:versionId | Optimistic locking, DRAFT only |
| Capture/retry | POST .../versions/:versionId/baseline | DRAFT, bounded safe capture, queue/outbox |
| Publish | POST .../versions/:versionId/publish | Expected current/version revision + baseline READY; atomic switch |
| Carry forward | POST .../versions/:versionId/carry-forward | Same-project source scope, idempotent cloning |
| Close/archive | POST .../versions/:versionId/close or /archive | Allowed transition, audit, no destructive history rewrite |
| Compare | GET /api/projects/:id/version-comparison?from=...&to=... | Read grant for BOTH versions; scoped diff |

Errors: VERSION_CONFLICT, VERSION_READ_ONLY, VERSION_FORBIDDEN, VERSION_BASELINE_NOT_READY, VERSION_BASELINE_CHANGED. Version/session/current checks apply to issue creation, proposal submission, media attachment, status transitions and approval. P1 API extensions must carry the same version scope.

Logical records: `review_versions` (id/project/ordinal/title/notes/state/baseline_status/manifest_digest/connection_revision/creator/time/published_at/closed_at), `version_pages` (version/page/route/viewport/observation/fingerprint/coverage), `version_required_issues` (version/issue/expected_revision), version-bound observations/evidence. Add `projects.current_review_version_id`; `issues.review_version_id` and optional `source_issue_id`; sessions/approval invitations/decisions carry explicit version/baseline scope. No cascade deletion of approvals on archive. Index/constraint ownership must prevent cross-project IDs in these relations.

First V1 belongs in project/link/outbox transaction. Published baseline immutable; operational flags (e.g. drift) and capture observations append separately. Issue concurrency revision, connection revision and schemaVersion keep their existing meanings; none substitute for reviewVersionId. Any migration of existing issues must map explicitly to V1, not silently fabricate historical versions.

## 9. Acceptance

T-VERSION-01..08 in TEST_PLAN are required P0 version gates; all NOT_RUN. P1 visual evidence compare is tested separately with actual capture data. UI frames: version dropdown/timeline, New version form, capture pending/error, publish notes, carry-forward selection, V1/V2 comparison, history without evidence, drift warning, stale invitation and approved scope summary.
