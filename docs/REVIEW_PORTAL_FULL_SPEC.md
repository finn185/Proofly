# Proofly — Full Review Portal: chức năng từ prompt UI

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Inspect Studio](INSPECT_STUDIO.md) · [Scope](PRODUCT_SCOPE.md) · [Tests](TEST_PLAN.md)

> Đối chiếu và bổ sung ngày 17/10/2026. Đây là đặc tả sản phẩm, chưa phải chức năng đã chạy. P0 = bản đầu; P1 = bản mở rộng đã lên phạm vi. Prompt full UI thể hiện đích P0 + P1; không tự chuyển toàn bộ P1 thành chức năng đã triển khai. Tài liệu này là nguồn chuẩn cho cấu trúc 6 tab; INSPECT_STUDIO giữ chi tiết công cụ và thao tác canvas.

## 1. Kết quả đối chiếu

**Layout mới nhất:** [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md) chốt rail 6 tab, Properties contextual, Compare header, People qua avatars; Assets deferred. Các phần dưới giữ chức năng có ích nhưng không còn yêu cầu tab riêng cho mỗi chức năng. Cộng tác live là P1 ưu tiên kế tiếp, trước Assets.

| Nhóm trong prompt | Trước lần cập nhật này | Bổ sung/chốt trong tài liệu |
| --- | --- | --- |
| Topbar, live canvas, responsive, inline edit, markup | Đã chi tiết P0 | Giữ; làm rõ Share theo quyền và các trạng thái |
| 6 tab toggle | Chưa đồng bộ; spec vẫn có 3 tab | Chốt Tools, Feedback, Changes, Versions, Pages, Activity |
| Properties | Tab riêng quá chiếm chỗ | Bỏ tab; Style mở popover tại selection, giữ typed preview P0 |
| Feedback / Changes | Đã có P0; mentions/internal/attachments rải rác P1 | Gom đủ search/filter, threads, drafts, handoff và quyền |
| Pages | Chỉ mô tả ngắn P1 | Search/list/count/status, mở page và viewport gốc |
| Assets | Đã mô tả library/replace image P1 | Hoãn, không tab/nút trong UI hiện tại; giữ backlog để làm sau |
| Compare | Tab riêng không cần thiết | Header Compare dropdown: Before/After hoặc V1/V2; advanced evidence theo capability |
| Activity / Team | Có định hướng P1 | Timeline/filter, invitations/roles/assignees và pending approvals |
| Record video feedback | Có ý tưởng P1, chưa có flow đầy đủ | Record → chọn nguồn/quyền → ghi → Stop → xem/xóa → Upload → gắn issue |

## 2. Layout và topbar

**Version P0:** [VERSIONING](VERSIONING.md) bổ sung chức năng riêng tạo V1/V2/V3, baseline/feedback/approval scope, carry-forward, history và compare. Mô tả “review rounds” bên dưới nay dùng reviewVersionId; không tạo một hệ version thứ hai. UI có Versions tab và selector version trên topbar; current/history phải được ghi rõ.

- Website live full-width dưới topbar gọn; mọi panel là overlay, không resize iframe/reflow khi bật/tắt. Mặc định thu gọn, một panel lớn mỗi lúc; giữ draft/selection, đổi cạnh nếu che phần tử, keyboard focus/Escape đúng ngữ cảnh. Màn nhỏ dùng dock + bottom sheet.
- Full design có **6 edge tabs**: Tools, Feedback, Changes, Versions, Pages, Activity. Rail cuộn dọc/More khi thiếu chiều cao; không ép 6 nhãn vào vùng quá nhỏ. Frame full desktop có thể hiển thị đủ 6 tab thu gọn.
- P0 rail Tools/Feedback/Changes/Versions; Pages/Activity thêm ở P1. Properties tại selection, Compare trên header, People/Team qua avatar stack. Assets deferred; real-time collaboration P1 ưu tiên trước Assets. Production chỉ hiện capability và quyền phù hợp.
- Topbar: logo, project, **V2 — Client revisions ▾**, Current/History, route, Live/loading/error, Browse/Inspect/Comment, refresh, viewport/zoom, Before/After, undo/redo, Share, avatar. New version theo quyền; nhóm ít dùng vào overflow.
- Share: Owner quản lý/copy link và quyền theo contract; Guest chỉ thấy hành động được cấp, không quản lý invite/rotate/expiry. Avatar Guest không đòi tài khoản. Refresh/route change giải quyết draft trước; không hứa bản nháp sống qua reload.

## 3. Tools (P0; Record là P1)

- Select, parent/child/sibling, breadcrumb; Markup gồm PIN/RECTANGLE/ELLIPSE/ARROW/PEN/HIGHLIGHT/TEXT_NOTE. Move/resize, duplicate/delete, color/stroke/opacity, undo/redo, hide/show theo INSPECT_STUDIO.
- Edit text tại chỗ trên website, caret, paste plain text, tiếng Việt/IME, Keep/Cancel, Before/After; không bắt nhập trong sidebar.
- Style mở Properties; Measure hiển thị dimensions, box model và khoảng cách. Tooltip phân biệt Edit text và Text note.
- P1 thêm action **Record video feedback** theo §11. Không đặt tên Record actions vì không lưu chuỗi thao tác để tự chạy lại.

## 4. Properties contextual — không có tab riêng

- Tên/tag/class, kích thước render, computed style, box model, copy từng giá trị; không có selection thì hướng dẫn chọn.
- P0 preview font đang có, size/weight/line-height/alignment; text/background color; padding/margin/gap; border width/style/color và radius. Reset từng property hoặc toàn proposal; ghi baseline và typed operations. Border style chỉ chọn enum, màu có kiểu, width hữu hạn không âm; không arbitrary CSS.
- P1 image fit/position dùng chung proposal với Assets; link href/alt có before/after. Link đề xuất là dữ liệu không tự fetch/navigate; áp preview href không được tạo quyền mở đích ngoài policy.
- Disable control không tương thích và nêu lý do; không nói Saved khi mới preview. Không đổi source/CMS/upstream.

## 5. Feedback (P0, cộng tác mở rộng P1)

- P0: issue list/search, lọc page/status/category/priority; pin mở đúng thread, metadata route/viewport, nội dung, replies, composer. Priority/category theo project policy; server giới hạn quyền thay status.
- P1: attachments, mentions, assignee, public/internal notes. “Public” ở đây là người có quyền review project, không có nghĩa công khai Internet. Internal chỉ member được phép; Guest không thấy cả nội dung, count hoặc preview rò rỉ.
- Mentions chỉ gợi ý người trong scope; chưa triển khai notifications thì không báo đã thông báo. Attachment upload lỗi không làm mất comment; chuyển internal/public cần quyền và xác nhận phạm vi hiển thị.
- Empty/loading/save failed/retry, orphaned anchor, unauthorized và session expired đều có UI. Gửi cần COMMENT/Owner; VIEW vẫn có thể đọc phần được phép.

## 6. Changes (P0)

- Draft/Submitted là trạng thái lưu cục bộ/server; In Progress/In Review/Done/Reopened lấy từ issue lifecycle. Không tạo state machine thứ hai cho cùng issue.
- Lọc loại/trang/trạng thái, xem original/proposed text và style diff; explicit preview từng proposal, reset preview, discard draft, submit với lý do. Proposal đã gửi bất biến P0; sửa bằng issue thay thế, không ghi đè bằng chứng.
- Copy replacement text và handoff summary chứa route, viewport, target, before/after, reason; không tuyên bố CSS gợi ý là source file chính xác.
- Context mismatch giữ diff lịch sử nhưng không ép After vào DOM mới. Draft session chưa gửi không sống chắc qua reload.

## 7. Pages (P1)

- List/search các trang đã được ghi nhận trong project; pathname/title, số feedback theo scope và health có timestamp. Không tự nhận đã crawl toàn website.
- Click mở route qua cùng proxy/session policy. Route thiếu/mất kết nối hiện lỗi; không đổi project target tùy ý hoặc cho nhập URL để mở proxy ngoài scope.
- “Open at recorded viewport” từ issue: xử lý draft, mở đúng page, resize rồi resolve anchor. Count/filter phải tôn trọng visibility và quyền project.
- Health unknown/stale khác READY; dữ liệu cached không là bằng chứng trang đang live.

## 8. Assets — deferred backlog, không đưa vào UI hiện tại

- Scoped asset library: upload/select replacement image hoặc reference attachment; hiển thị tên, thumbnail, loại, byte size, pixel dimensions, tiến trình và trạng thái xử lý.
- Replace image trên phần tử IMG được hỗ trợ; thử object-fit/object-position, Original/Proposed; giữ anchor, original asset context và replacement asset ID. Background image/srcset/picture phức tạp chỉ enable sau compatibility test.
- Đề xuất được gắn issue, không upload đè lên website gốc. Reference files gắn issue/round và inherit visibility. Kiểm tra nội dung file/giới hạn dung lượng; không arbitrary external URL fetching.
- Asset chưa sẵn sàng không được ghi Saved reference; upload có retry/cancel. Xóa asset đang được dùng phải báo references và tuân retention, không phá evidence âm thầm. User chỉ đọc asset có scope hợp lệ.

## 9. Compare — dropdown trên header, không có tab riêng

- **Proposal:** dùng đúng engine Before/After của Changes, không hai bản diff khác nhau.
- **Design reference:** chọn ảnh tham chiếu, adjust opacity/scale/alignment/reset trên live page. Nhãn Reference rõ ràng; đây không phải nội dung website hiện tại hoặc fallback khi proxy lỗi.
- **Review round:** chọn vòng review có ID/time/author, issue scope và evidence snapshot nếu đã capture. Vòng review không đồng nghĩa có snapshot toàn site; thiếu evidence báo unavailable, không tạo lịch sử giả bằng trang live hiện tại.
- Current live, local proposal, uploaded reference và historical evidence phải có nhãn khác nhau. Nếu live unavailable, chỉ đọc metadata/evidence cũ; không tạo review mới trên ảnh.

## 10. Activity và Team (P1 UI; approval an toàn đã P0)

Team nằm trong People popover mở từ avatar stack trên header, không có edge tab. Presence/cursors/remote selections/follow/shared drafts/conflicts theo [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md); room grants không phải membership hay approval grants.

**Activity:** timeline feedback/replies/proposals/status/decisions, actor + timestamp, filter person/page/review round; pagination, empty/error. Feed là projection của events đã lưu; không suy ra history từ UI state. Redact/internal visibility trước khi count/filter/serialize cho Guest. Audit approval P0 vẫn lưu ngay cả khi chưa có tab Activity.

**Team:** danh sách avatar/name/role/invitation status, invite/revoke, project access, assignee và review participants; chỉ role được phép mới quản lý. Pending/expired/revoked invites có trạng thái thực, không giả định email đã gửi.

Approval requests hiển thị issue/revision, người được mời và trạng thái. Owner tạo/revoke lời mời; chỉ approver có grant riêng mới thấy và dùng Approve/Request Changes. Request Changes bắt buộc lý do; decision có actor/time/revision. Team membership hoặc cùng tên hiển thị không tạo quyền approval. Không có project-wide “Approve all” từ generic review link.

## 11. Record video feedback (P1)

1. User bấm **Record video feedback** trong Tools; chọn ghi màn hình/tab và tùy chọn microphone. Giải thích nguồn đang chọn, chỉ bắt đầu sau quyền browser/user.
2. Hiện recording indicator, timer và Stop luôn tìm được; người dùng thao tác website để tái hiện lỗi. Đóng palette không được giấu trạng thái đang ghi.
3. Stop hoặc browser ngừng sharing thì kết thúc stream, tắt mic; mở local preview có Play, Discard/Record again, thêm mô tả và Send. Video chỉ upload khi người dùng bấm Send.
4. Upload và xử lý file có progress/retry/cancel; tạo attachment gắn issue/page/viewport + visibility sau thành công. Không báo Saved khi file chưa sẵn sàng; retry idempotent không tạo issue/video trùng.
5. Denied permission, unsupported browser, missing microphone, track ended, upload failed/limit reached đều có thông báo và lựa chọn comment thường. Hạn mức duration/bytes lấy từ capability backend, hiển thị trước khi ghi và enforce khi ghi/upload; không hard-code con số quảng cáo trong mockup.
6. Người xem có quyền đọc issue mới được play/download clip; quyền internal được giữ; asset revoke/delete/retention theo project. Không hứa auto-redact nội dung riêng tư: người ghi xem lại rồi quyết định gửi.

Đây là **video recording chủ động**, không phải click/scroll event log, automated action replay hay always-on session recording. Session replay chỉ là hướng P2 riêng, không có trong phạm vi prompt này.

## 12. Dữ liệu và triển khai P1

Các extension sau cần schema/API/validation khi triển khai; không làm thay đổi payload P0 hiện hành một cách ngầm định:

- Project pages: title/canonical route, scoped counts và health timestamps; read/list có pagination và policy.
- Media assets: project, owner principal, purpose, MIME/size/dimensions/duration, storage key, processing state, visibility, references, expiry/deletion. Có upload-init/finalize/read/revoke; không dùng public bucket URL như quyền truy cập.
- Image/link/alt proposals: version mới với original/proposed typed values + asset ID/target anchor; reader cũ phải từ chối unsupported operation rõ ràng.
- Review rounds: ID/project/scope/creator/time, issue revisions và optional evidence references. Evidence không phải live preview.
- Membership/invitations, assignment/mention và internal comments theo USER_ROLES; Activity đọc event projection, filter server-side.
- Approval dùng invitation/decision contract hiện tại, không tạo quyền mới qua tab Team.

## 13. Frame đầy đủ và kiểm chứng

Thêm frame Versions dropdown/timeline, New version, capture pending/error, publish, carry-forward, comparison, historical no-evidence, drift và stale approval theo VERSIONING §9. T-VERSION-01..08 là gate P0 bổ sung.

Thiết kế variants: rail 6 tab; Tools/markup; contextual Style + inline edit; Feedback; Changes; Versions; Pages; header Compare; Activity; header People/cursors/Follow; shared draft/lock/reconnect; Record flow. Assets/replacement hoãn. Mỗi frame chỉ mở panel liên quan, website không bị co ngang. Nhãn rail đọc ngang dưới icon, không xoay chữ dài; chi tiết visual tại REALTIME_COLLABORATION §2.

Traceability nghiệm thu: T-PORTAL-01..10 trong TEST_PLAN. Tất cả NOT_RUN tới khi thực thi; P1 tests là gate cho feature release tương ứng, không phải bằng chứng feature đã hoạt động hoặc blocker cho P0 chưa có P1.
