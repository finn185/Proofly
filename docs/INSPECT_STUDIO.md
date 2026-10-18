# Proofly — Inspect Studio hiện hành

[← README](../README.md) · [UI và hành vi hiện hành](REVIEW_UI_CURRENT.md) · [DOM & anchors](DOM_INSPECTOR.md)

Cập nhật 18/10/2026, thay thế đặc tả UI v6. Phạm vi production chưa triển khai không được trình bày như chức năng đang chạy.

## Các công cụ

| Công cụ | Hành vi |
| --- | --- |
| Select | Chọn annotation để di chuyển, resize, xóa hoặc mở góp ý |
| Comment | Đặt pin, nhập nội dung và tạo issue; đọc/trả lời qua Feedback |
| Markup | Popover Pin / Rectangle / Circle / Arrow / Pen / Highlight; Pin vào cùng luồng Comment |
| Edit Text | Sửa trực tiếp headline demo, Keep / Cancel |

Toolbar nổi ở footer, không Tools panel. Không Style, Measure, Record Video hay Text Note. Edit Text sửa nội dung có sẵn; nội dung góp ý thuộc thread.

## Khoanh và góp ý

Vẽ vùng → chọn annotation → nút Góp ý vùng đã chọn → composer → gửi → mở thread. Hiện lưu anchor tại tâm vùng; geometry của hình vẽ vẫn cục bộ và chưa là evidence đã lưu. Hủy composer không tạo issue; Delete xóa hình đang chọn, không xóa issue đã gửi.

## Context và phiên bản

Version/Compare ở footer; rail có Feedback/Versions/Pages. Draft tạo issue phân theo project/version/page trong bộ nhớ. History chỉ xem; website demo không phải snapshot lịch sử. Anchor phần trăm chưa đảm bảo re-anchor khi layout đổi. Xem REVIEW_UI_CURRENT để biết giới hạn lưu local và phạm vi chưa triển khai.

## Bước tiếp theo của production

Giữ contract proposal/anchor/quyền của DOM_INSPECTOR, VERSIONING và API_SPEC: lưu geometry cùng issue, DOM multi-signal anchors, baseline trước/sau, quyền server và durable storage. Không tự áp thay đổi lên website nguồn. Style/Measure/video không thuộc toolbar hiện hành; chỉ xem xét lại khi có yêu cầu sản phẩm mới.
