# Proofly — User Flows (v4)

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Canonical Create/Share/Review](CREATE_PROJECT_FLOW.md)

## A. Dev / Owner tạo project

1. Sign Up/Login → Dashboard → `New Project`.
2. Nhập **Website URL** `https://...`, tên project được gợi ý và có thể sửa → `Create Project`.
3. Frontend validate cú pháp; server validate URL/HTTPS/public/safety; không yêu cầu domain ownership proof và không fetch website trong request tạo.
4. DB transaction lưu project, connection `PROBING`, review token; trả `201` cùng link share. Hiển thị thành công và nút `Copy Link` **ngay**.
5. Probe chạy theo job an toàn và ghi `READY`, `TEMPORARY_ERROR` hoặc `UNSUPPORTED`.
6. Owner có thể mở thử link, xem status/diagnostics, `Retry` hoặc `Edit URL`; không có mode ảnh/direct iframe.

## B. Customer mở link và review

1. Customer nhận `https://proofly.example/r/{opaqueShareToken}`, không cần tài khoản.
2. Khi `PROBING` → màn hình Preparing. `TEMPORARY_ERROR` → unavailable + hướng dẫn thử lại; `UNSUPPORTED` → nêu tính năng không tương thích. Chỉ `READY` mới được cấp preview session.
3. Review host iframe tới **isolated proxy URL**, SDK load và trao đổi qua checked `postMessage` (nonce/source/origin/version).
4. **Browse:** click/scroll/navigate supported routes. **Inspect:** chọn phần tử; Markup để khoanh/vẽ; Edit text để gõ trực tiếp trên chữ; Style để thử màu/font/spacing; Measure và viewport để kiểm tra bố cục. So sánh Before/After rồi gửi proposal + annotations qua composer ngay trong Inspect. **Comment** là quick pin/rectangle + thread dùng cùng dữ liệu. Authoring cần COMMENT; VIEW được inspect/đo/copy và xem After của issue đã lưu trong scope. Preview không sửa website gốc; xử lý draft khi rời context theo INSPECT_STUDIO.
5. Feedback API xác thực grant, lưu issue/annotation/anchor theo transaction, trả 2xx rồi UI mới báo Saved. Reload → đúng page/issue/pin.

## C. Dev xử lý & Customer duyệt

Dev mở issue đã lưu, đọc text/style diff hoặc bật After trên context còn khớp. “Copy nội dung mới”/copy handoff hỗ trợ sửa source bằng công cụ riêng; xem After không đồng nghĩa đã sửa hay phê duyệt. Proposal conflict vẫn đọc được dữ liệu before/after nhưng không áp lại vào DOM mới.

1. Issue `NEW` → `IN_PROGRESS`, comments/priority/audit.
2. Dev sửa website gốc bằng công cụ riêng và deploy; Proofly live proxy thấy bản đã cập nhật (khi reload, không cam kết cache instant).
3. Dev chuyển `IN_REVIEW` và gửi lời mời Approver **tách khỏi review share link**.
4. Approver có grant hợp lệ xem website live và vấn đề → `Approve` → `DONE`; hoặc `Request Changes` + reason → `REOPENED`.
5. Decision ghi actor/scope/timestamp/version/audit atomically. Tên hiển thị Guest không phải proof cho approval.

## D. Failure paths

| Tình huống | UI/Backend | Review? |
| --- | --- | --- |
| URL thiếu HTTPS, malformed, internal IP | Form error + 4xx, không tạo project và không gửi outbound request | Không |
| URL hợp lệ nhưng upstream timeout | Project + link vẫn có, status `TEMPORARY_ERROR` sau probe | Không, retry |
| Đang kiểm tra | `PROBING`, Copy Link khả dụng, Preparing ở Guest | Chưa |
| Proxy/JS/SDK không tương thích | `UNSUPPORTED` + reason + Edit URL | Không |
| Unsafe redirect/resource | `PROXY_DESTINATION_BLOCKED` / `UNSUPPORTED` | Không |
| Runtime bất ngờ mất kết nối sau READY | 503 + `TEMPORARY_ERROR` theo policy, disable controls | Không cho tạo issue trên context lỗi |
| Share token bị thu hồi/hết hạn | 403/410, không hiển thị content | Không |
| SDK không match pin sau deploy | Mark `ORPHANED`, vẫn mở issue/metadata; không tạo giả anchor | Chỉ với page READY |
| Guest không có approval grant | 403, không đổi issue status | Có VIEW/COMMENT nếu grant valid |
| Gửi comment timeout | Draft chưa được xác nhận, retry cùng Idempotency-Key | Có nếu session valid |

## E. Demo quan trọng nhất

Version scenario bổ sung: V1 tự sẵn sàng sau probe/baseline → khách gửi issue V1 → dev deploy sửa → Owner tạo V2, ghi notes/capture và carry-forward issue chưa xong → publish V2 → khách review V2 bằng grant hợp lệ → invitation khóa V2 + issue revision → quyết định lưu riêng. V1 đọc lịch sử, không nhận feedback/approval mới; current live không giả thành V1. Chi tiết [VERSIONING](VERSIONING.md).

`Create URL → 201 & Copy Link → PROBING → READY → Guest Browse /products → Inspect Add to Cart → Comment → Saved/reload → Owner IN_PROGRESS/IN_REVIEW → Approver Request Changes → Owner sửa → Approver Approve.`

**No fallback:** không hỗ trợ screenshot-upload review, direct iframe URL gốc, proxy chưa READY nhưng vẫn để click/tạo pin.
