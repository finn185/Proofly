# Proofly — Nghiên cứu trải nghiệm Inspect (17/10/2026)

[← README](../README.md) · [Đặc tả UI/UX mới](INSPECT_STUDIO.md) · [DOM & anchors](DOM_INSPECTOR.md)

## 1. Phạm vi nghiên cứu

Đọc tài liệu công khai chính thức của Pastel, Ruttl, Marker.io và BugHerd. Chưa dùng tài khoản để kiểm thử sản phẩm hoặc xác minh chất lượng triển khai, độ tương thích, giá hay conversion. Các phát biểu dưới đây phản ánh tài liệu của hãng tại ngày đọc; không phải kết quả benchmark. Phần đề xuất Proofly là quyết định thiết kế riêng.

## 2. Những trải nghiệm đã có trên thị trường

| Nguồn chính thức | Điều tài liệu mô tả | Bài học cho Proofly |
| --- | --- | --- |
| [Pastel — Editing Text in a Canvas](https://help.usepastel.com/en/articles/5063677-editing-text-in-a-canvas) | Chọn chữ trên trang để đề xuất sửa, lưu như comment; xem Before/After, copy nội dung mới và trao đổi trong thread | Inline edit phải đi cùng lưu đề xuất, diff và bàn giao; chỉ thêm một ô nhập ở sidebar là chưa đủ |
| [Pastel — Responsive View](https://help.usepastel.com/en/articles/3670170-responsive-view) | Preset/custom width, kéo resize; comment nhớ kích thước màn hình để mở lại đúng ngữ cảnh | Đưa viewport và “Mở ở kích thước gốc” vào feedback, không chỉ trang trí icon điện thoại |
| [Ruttl — Inline Text Editing](https://www.ruttl.com/blog/text-formatting) và [Edit Websites](https://www.ruttl.com/blog/edit-websites-without-coding) | Bài giới thiệu inline editing có toolbar định dạng; hướng dẫn hiện tại mô tả click phần tử để đổi chữ, font/size/màu và thay ảnh trên bản hiển thị | Sửa chữ trực tiếp và thử style là baseline tham khảo phù hợp cho designer/marketing. Bài inline editing từ 2021, hướng dẫn đang hiển thị ngày 09/08/2026; chưa kiểm thử trực tiếp |
| [Marker.io — Annotation tools](https://marker.io/blog/new-annotation-tools) và [Working in Marker.io](https://help.marker.io/en/articles/17253843-working-in-marker-io) | Bài công bố công cụ nêu rectangle, oval, arrow, pen, text, màu, undo/redo; hướng dẫn workflow mô tả annotate screenshot | Học cách tổ chức toolbar. Proofly tự thiết kế overlay trên DOM live; nguồn này không chứng minh Marker.io có cùng cơ chế live overlay. Bài công cụ từ 2018 là tham khảo lịch sử |
| [BugHerd — Guest feedback](https://support.bugherd.com/en/articles/11424323-invited-to-give-website-feedback-with-bugherd-let-s-get-started) | Feedback tại vị trí, toàn trang và video; video yêu cầu cấp quyền mic/screen | Feedback còn cần diễn tả lỗi hành vi. Video là nhánh tiếp theo có thao tác ghi rõ ràng, không mặc định ghi phiên |

## 3. Quyết định cho Proofly

**Inspect là studio đánh dấu và đề xuất thay đổi trực tiếp trên website.** Giữ Browse để tương tác website; Comment là lối tắt pin + hội thoại. Inspect cung cấp Select, Markup, Edit text, Style, Measure và Changes trong cùng canvas. Dùng chung issue/annotation engine với Comment, không có hai bản dữ liệu khác nhau.

Ưu tiên P0 mới: khoanh tròn/khung, mũi tên, pen, highlight, note; inline replace text có tiếng Việt; preview style cơ bản; viewport; before/after và danh sách đề xuất lưu được. Đưa các công cụ này vào bản đầu theo yêu cầu sản phẩm mới, không tiếp tục xếp ellipse/arrow/pen ở P1.

P1: thay ảnh trong bản thử, đề xuất đổi link/alt, reference overlay từ ảnh thiết kế, video feedback, review vòng sửa, nhiều thay đổi trong một gói, kiểm tra trực quan có giới hạn. Mỗi nhóm phải gắn với một việc người dùng cần làm; không thêm “AI” chung chung chỉ để tăng số nút.

Thông điệp đề xuất: **“Khoanh đúng chỗ. Sửa thử ngay trên web. Gửi thay đổi rõ ràng cho dev.”** Đây là định vị cần kiểm chứng, không tự nhận độc quyền tính năng.

## 4. Cơ sở kỹ thuật cho inline edit

- [MDN contenteditable](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/contenteditable) mô tả khả năng chỉnh nội dung và chế độ plain text. Không vì vậy mà bật contenteditable trên toàn trang hoặc ghi innerHTML từ người dùng.
- [MDN InputEvent.isComposing](https://developer.mozilla.org/en-US/docs/Web/API/InputEvent/isComposing) phân biệt input trong phiên composition; test gõ tiếng Việt, IME, paste, undo và Enter là bắt buộc.
- Thiết kế Proofly: editor tại đúng vị trí chữ trên canvas, buffer plain text do SDK quản lý, preview giới hạn trên text node hợp lệ. Cần thử với DOM động/framework trước khi xác nhận tương thích. Style chỉ nhận giá trị có kiểu trong allowlist; không có arbitrary CSS/JS.
- “Thẳng trên web” nghĩa là thao tác tại vị trí nội dung trong live review và thấy layout thay đổi; việc ghi source/CMS/deploy của website gốc cần tích hợp riêng, không được ngầm hứa từ URL công khai.

## 5. Cách kiểm chứng giá trị trước khi mở rộng tiếp

Pilot đề xuất với 5–8 người gồm khách không chuyên, designer và dev; đây là kế hoạch, chưa có dữ liệu kết quả. Cho họ khoanh giá bị sai, sửa tiêu đề trực tiếp, đổi màu nút, báo lỗi ở viewport mobile, rồi yêu cầu dev đọc và giải thích thay đổi cần làm.

Theo dõi thời gian tới feedback đầu tiên, tỷ lệ hoàn thành không cần hướng dẫn, số lần hỏi lại và khả năng dev tái hiện đúng viewport/vị trí. So sánh tác vụ tương đương giữa pin/comment cơ bản và Inspect mới. Chỉ mở rộng mạnh tính năng khi có bằng chứng giảm công sức review; số công cụ không tự chứng minh tăng khách hàng.
