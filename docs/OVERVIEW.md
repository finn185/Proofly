# Proofly — Product Overview (v4)

[← README](../README.md) · [Canonical create/share/review flow](CREATE_PROJECT_FLOW.md)

## 1. Proofly là gì?

Proofly là SaaS **Live Website Review, DOM Inspection & Client Approval** cho freelancer/agency/developer và khách hàng. Vấn đề: feedback website phân tán qua Zalo, email, screenshots; khó chỉ đúng chỗ và khó xác định khách đã duyệt hay chưa.

**Tagline:** *Review visually. Fix confidently. Approve faster.*

**Một câu:** `Paste HTTPS URL → Create Project → Copy & Share Review Link → Client Live Review (Browse/Inspect/Comment) → Fix → Approve`.

### Trải nghiệm điển hình

Dev #1 làm website A (shop giày); nhập URL đang chạy vào Proofly; tạo project và sao chép link ngay. Proxy kiểm tra tương thích tự động (không xác minh domain). Khách mở link → review website **đang chạy** qua gateway → Inspect button, Comment, gửi issue. Dev sửa website A rồi yêu cầu khách được mời duyệt. Client Approve hoặc Request Changes; lịch sử được lưu lại.

## 2. Lợi ích cạnh tranh dự kiến

- Zero-install URL-first: không thêm script, extension, DNS TXT hay verification file.
- Website live (không phải ảnh tĩnh); Inspect Studio cho khoanh/vẽ, sửa chữ tại chỗ, thử style, đo và xem responsive; đề xuất lưu Before/After + anchor + viewport để dev bàn giao. Chi tiết [Inspect Studio](INSPECT_STUDIO.md), trạng thái vẫn là thiết kế chưa triển khai.
- Quy trình issue và approval tách quyền rõ ràng.
- Pin không tự gắn sai khi layout đổi: `ORPHANED` nếu không đủ tin cậy.

Đây là định hướng sản phẩm, không tự tuyên bố khác biệt hoàn toàn với mọi đối thủ.

## 3. Người dùng và khu vực UI

| Role | Nhu cầu | UI |
| --- | --- | --- |
| Owner / freelancer | Tạo project, share, xử lý phản hồi | Workspace, Dashboard, Project, Issues, Settings |
| Guest client | Review URL live, comment không cần đăng nhập | `/r/{shareToken}`, Browse/Inspect/Comment |
| Approver | Duyệt kết quả sửa theo lời mời riêng | Approval invitation + live review context |
| Team editor/viewer (P1) | Phân công, theo dõi, trao đổi | Member management, activity |

Marketing gồm Landing, Features, How It Works, Sign Up/Login, Legal. Pricing chỉ mô tả điều đang hỗ trợ thật.

## 4. Điều kiện vận hành

P0 chỉ chấp nhận public HTTPS anonymous pages được proxy an toàn; lỗi liên quan auth/checkout/WebSocket/Service Worker hoặc dynamic URLs có thể khiến site không tương thích. `Create Project` vẫn thành công khi site tạm không truy cập được nhưng link chưa hiển thị live cho đến khi kết nối READY. **Không có screenshot/direct iframe review fallback.** Optional screenshot evidence chỉ đính kèm issue.

**Không có domain-ownership verification.** Có kiểm tra tự động URL, TLS, DNS/IP, redirect/egress, session và abuse. Người tạo phải có quyền phù hợp để review nội dung.

## 5. Tiêu chí thành công

Một Owner tạo project bằng URL, lấy link ngay, Guest xem website thực qua Proxy, Inspect/Comment và lưu issue sau reload, Owner cập nhật issue, Approver cấp riêng duyệt. Không truy cập chéo tenant, không SSRF, không báo thành công giả. Chi tiết ở [Product Scope](PRODUCT_SCOPE.md) và [Test Plan](TEST_PLAN.md).
