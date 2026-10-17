# Proofly — Cộng tác trực tiếp và giao diện review gọn

[← README](../README.md) · [Full Portal](REVIEW_PORTAL_FULL_SPEC.md) · [Versions](VERSIONING.md)

> Thiết kế ngày 17/10/2026, chưa triển khai. Cộng tác trực tiếp là P1 ưu tiên kế tiếp sau core/version, trước Assets. Mục tiêu là nhiều người review cùng lúc với cảm giác cùng làm trên một canvas; không tuyên bố parity với mọi tính năng của Figma. Các quyết định layout dưới đây thay thế full rail 10 tab trước đây.

## 1. Bố cục được chốt

**Sáu tab dọc:** Tools / Feedback / Changes / Versions / Pages / Activity. P0 có bốn tab đầu; Pages/Activity P1. Team chuyển lên avatar stack ở header. Không có tab Properties, Assets hoặc Compare.

- **Tools:** chọn/vẽ/sửa chữ/đo; chọn Style mở popover Properties bên cạnh phần tử, có “Chi tiết” khi cần. Giữ chức năng style, bỏ tab riêng. Popover tránh che caret/selection và có thể kéo/đổi cạnh.
- **Feedback:** vấn đề và hội thoại; badge số chưa đọc được server tính trong scope, không tự tăng bằng presence events.
- **Changes:** draft và đề xuất trước/sau; chấm nhỏ báo draft chưa gửi, badge không nhập nhằng với feedback chưa đọc.
- **Versions:** V1/V2/V3, notes và lịch sử; header selector đổi version nhanh.
- **Pages:** chuyển trang; route hiện tại luôn có trên header ngay cả khi tab chưa triển khai.
- **Activity:** các sự kiện đã lưu; cursor/hover không làm ngập timeline.
- **Compare trên header:** nút Compare ▾ có “Before / After” cho proposal được chọn và “V1 / V2” cho phiên bản. Chọn cặp trong popover rồi mở vùng so sánh theo yêu cầu, Close quay về canvas. Không tạo tab riêng, không tự mở đồng thời nhiều panel. Evidence nâng cao vẫn chỉ bật khi có dữ liệu.
- **Assets hoãn:** không có tab hoặc nút giả trong UI hiện tại. Replace image/library/reference upload là backlog; ảnh đính kèm/video evidence trong feedback là khả năng độc lập, không đòi một asset library đầy đủ.
- **Người tham gia:** header hiển thị tối đa 4 avatar + “+N”, số online và Share. Bấm mở popover “People” gồm ai đang ở trang/version nào, Follow và quyền nếu actor có quyền quản lý. Invite/roles nằm tại đây, không có Team tab.

## 2. Thiết kế thanh dọc

- Gắn nổi sát mép phải, không chiếm chiều rộng iframe; nền trắng, border nhẹ, shadow mỏng, góc bo 12px. Sáu nhóm có khoảng cách rõ, không xếp mười nhãn dài.
- Rail thu gọn rộng khoảng 48px, icon outline đồng bộ, nhãn ngắn đọc ngang dưới icon bằng cỡ chữ dễ đọc. Không xoay chữ dài 90 độ; tooltip và accessible name đầy đủ. Target tối thiểu 44px.
- Active tab có nền indigo nhạt và vạch nhấn cạnh, badge rõ nghĩa. Tách Tools khỏi nhóm làm việc Feedback/Changes và nhóm điều hướng Versions/Pages/Activity bằng divider nhẹ.
- Mở panel overlay 320–360px có title, close và action chính; chỉ một panel lớn tại một thời điểm. Không backdrop che website; mở/đóng không đổi breakpoint/viewport hoặc xóa draft.
- Nếu thiếu chiều cao, dùng More cho Activity/Pages, giữ bốn tab cốt lõi; mobile dùng dock icon + bottom sheet. Hover không phải cách duy nhất mở control.
- Toolbar inline ngắn: Edit text · Style · Comment; Measure trong Tools. Người mới chỉ cần chọn vùng rồi thao tác, không phải hiểu DOM inspector.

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
