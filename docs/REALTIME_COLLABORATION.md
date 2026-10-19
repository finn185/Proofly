# Proofly — Cộng tác trực tiếp và giao diện review gọn

> **Cập nhật triển khai 19/10/2026:** Đồng bộ dữ liệu đã lưu, presence theo project, phát hiện xung đột, undo/redo trên server và phục hồi kết nối đã có trong mã nguồn. Xem [REALTIME_SETUP](REALTIME_SETUP.md) để áp dụng migration và biết phạm vi đã triển khai. Live cursor, typing, follow và lease trong thiết kế bên dưới vẫn là backlog; không phải chức năng đã hoàn thành.

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Full Portal](REVIEW_PORTAL_FULL_SPEC.md) · [Versions](VERSIONING.md)

> Thiết kế ngày 17/10/2026, chưa triển khai. Cộng tác trực tiếp là P1 ưu tiên kế tiếp sau core/version, trước Assets. Mục tiêu là nhiều người review cùng lúc với cảm giác cùng làm trên một canvas; không tuyên bố parity với mọi tính năng của Figma. Các quyết định layout dưới đây thay thế full rail 10 tab trước đây.

## 1. Layout hiện hành

Rail Feedback / Versions / Pages thu gọn. Footer chứa Version/Compare và toolbar Select/Comment/Markup/Edit Text. Người tham gia qua avatars ở header; không có presence text ở footer. Chi tiết tại [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md).

## 2. Panel và canvas

Panel là overlay, không đổi viewport của website. Feedback list gọn trước, mở hai cột khi chọn thread; mobile có back. Chỉ một panel quản lý mở. Các mục cộng tác P1 bên dưới là thiết kế tương lai, chưa phải chức năng realtime trong demo.

## 3. Cộng tác P1 — trải nghiệm đầy đủ

| Khả năng | Hành vi UI |
| --- | --- |
| Online presence | Avatar tên/màu nhất quán, online/idle/reconnecting; không giả vờ người đã rời vẫn online |
| Live cursors | Con trỏ tên người trên cùng project/version/page; người ở context khác chỉ xuất hiện trong People |
| Vùng chọn | Outline màu của người khác và nhãn “Lan đang xem”; remote selection không thay local selection |
| Editing indicator | “Minh đang sửa tiêu đề”, trạng thái lease; không nhầm đang chọn với đang sửa |
| Feedback live | Comment/reply/status đã lưu cập nhật giữa các session; typing indicator chỉ là trạng thái tạm, không phát nội dung nháp |
| Làm đồng thời | Khác target có thể tạo proposal/annotation cùng lúc; một target shared edit chỉ một người sửa tại một thời điểm |
| Shared draft | Người tạo bật “Chia sẻ bản nháp” rõ ràng; thành viên có quyền thấy ghost preview và trạng thái chưa gửi |
| Follow collaborator | Bấm avatar → Follow; tới page/version được cấp, theo vị trí xem; nhãn “Following Lan”, nút Stop luôn rõ |
| Reconnect | Mất kết nối có banner; không báo Synced khi chưa nhận server acknowledgment; phục hồi từ snapshot và events |

Con trỏ/selection là overlay, không thực hiện click hoặc điều khiển browser người khác. Follow chỉ điều hướng/scroll qua route được phép, không tự click/form submit; user thao tác cuộn/chọn riêng hoặc bấm Stop sẽ thoát follow. Trước khi follow đổi page/version/viewport cần xử lý local draft; không tự ghi đè công việc đang soạn. Viewport không đổi mặc định; tùy chọn “Match viewport” phải chọn rõ.

## 4. Dữ liệu local, shared draft và saved

1. Private draft vẫn local trong phiên, không tự broadcast text/style/cursor của editor field. Presence chỉ gồm target ID và editing state; không nội dung đang gõ.
2. “Chia sẻ bản nháp” tạo server draft có version/page/target/baseline, visibility và revision. Chỉ gửi dữ liệu do người dùng chủ động chia sẻ; internal draft không gửi cho Guest. UI tách “Shared draft synced” khỏi “Feedback submitted”.
3. Ghost annotation/preview được gắn tên tác giả; không tự sửa DOM trong session người khác. Người nhận bấm “Xem đề xuất của Lan” để preview; vẫn chỉ một proposal preview active. Đóng preview trả về baseline đúng.
4. Tạo issue từ shared draft dùng atomic transaction/idempotency: issue + annotations + proposal + mark draft submitted + durable event. Không duplicate issue khi hai client gửi/retry. Quyền và context được kiểm tra lại ở server.
5. Bản đã gửi giữ luật bất biến proposal P0. P1 không tự cho sửa evidence đã duyệt; muốn thay phải tạo đề xuất mới hoặc version tiếp theo.

## 5. Xung đột khi cùng sửa

- Core cộng tác dùng **lease theo target**, không hứa merge cùng một đoạn chữ từng ký tự. Lease cấp bởi server cho shared draft/target gồm project/version/page/canonical target key, holder, expiry và fencing token. Target key xác lập từ anchor được chuẩn hóa, không tin client tự đặt lock ID tùy ý.
- Thứ hai thấy “Lan đang sửa” và có thể comment hoặc “Tạo đề xuất riêng”. Đề xuất riêng là candidate độc lập, không overwrite draft của Lan và không cộng dồn lên DOM.
- Release/timeout/disconnect thu hồi lease; client cũ có fencing token hết hạn không được lưu đè. Shared edits dùng expected revision/CAS; stale write trả conflict kèm giữ bản local để copy hoặc tạo proposal riêng.
- Undo/redo của tôi chỉ đảo local/draft operations của tôi trong revision hợp lệ, không xóa thao tác hoặc issue của người khác.
- Nếu không xác định chắc hai anchor cùng target, không tự merge; tạo hai candidate và hiển thị conflict khi phát hiện trùng. Hợp nhất CRDT/OT cùng đoạn chữ là nghiên cứu sau, chưa thuộc scope ban đầu.
- Publish version mới/revoke grant làm lease và room scope cũ mất quyền write; draft không tự chuyển version. Nút “Mở V3” rõ ràng; approved V2 không chuyển thành approved V3.

## 6. Scope, geometry và quyền

- Room key gồm project + reviewVersionId + canonical page. Presence khác page/version chỉ có summary người được phép thấy, không lộ path/internal object ngoài scope.
- Cursor mang anchor hoặc normalized viewport/document coordinates + scroll/viewport metadata; receiver resolve vào layout tương thích. Breakpoint khác/anchor không chắc thì hiện participant marker hoặc “Khác viewport”, không vẽ cursor tại vị trí giả. Không auto pan theo cursor trừ khi Follow.
- VIEW được xem presence và nội dung đã cấp; COMMENT/Owner tạo feedback/shared draft; editing shared draft cần quyền explicit trong visibility policy. Invite/role management chỉ Owner/delegated. Display name không chứng minh identity/approval.
- Auth thuộc app backend, không đưa credentials vào frame upstream. SDK chỉ phát context qua checked bridge; host kết nối collaboration service có scope/recheck. WebSocket của collaboration service (nếu chọn) không đồng nghĩa cho phép proxy WebSocket của website đích.
- Presence/typing/cursors dùng TTL, throttle/coalesce, bounded payload và bỏ events cũ; không lưu mọi mouse move vào audit. Durable comment/status/draft events có sequence/id, authorization per recipient, reconnect snapshot + replay/dedup. Snapshot/cursor reconnect phải dùng cùng visibility filter.
- Mất mạng: được tiếp tục private draft nếu live context hợp lệ, nhưng shared writes/leases và Submit bị khóa hoặc báo chưa gửi. Không tự gửi queue cũ nếu version/baseline/grant đổi; yêu cầu resolve conflict trước.

## 7. Thiết kế contract để triển khai

Chưa có runtime: scoped join/leave/heartbeat, presence update, subscribe durable events, lease acquire/renew/release, shared draft create/patch/read/submit. Shared writes có idempotency key, expected revision và fencing token. Room join kiểm tra grant; revoke disconnect và chặn reads/writes ngay theo policy server. Transport được chọn sau spike, không ràng buộc frontend vào broadcast không tin cậy.

Storage P1: shared_review_drafts (project/version/page/target/baseline/owner/visibility/revision/status/payload), collaboration events/outbox cho durable changes, lease store có TTL/fencing. Presence có TTL và không là users/memberships hay audit log. Approval/session/issue permissions hiện có vẫn là nguồn quyền.

## 8. Frame và kiểm thử

Frames: rail 6 tab collapsed; header avatars/People; hai cursors và remote outline; target đang bị edit lock; private vs shared draft; Follow/Stop; reconnect/conflict; current version changed. Không cần hiển thị mọi trạng thái trong cùng screenshot.

T-COLLAB-01..08 trong TEST_PLAN là release gates P1 cho cộng tác; chưa chạy. T-PORTAL-01 tiếp tục kiểm layout core và full rail 6 tab. Assets deferred không là blocker cho cộng tác.
