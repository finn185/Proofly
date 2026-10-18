# Proofly — Review UI và hành vi hiện hành

Cập nhật 18/10/2026. Nguồn chuẩn cho frontend hiện tại. Các contract backend, quyền và proxy trong CREATE_PROJECT_FLOW/API_SPEC vẫn giữ nguyên.

## Bố cục và thao tác

- Header: dự án, Duyệt web / Kiểm tra / Góp ý, viewport, URL, hoàn tác/làm lại, thành viên và chia sẻ.
- Footer: phiên bản, So sánh và bốn công cụ Chọn, Góp ý, Vẽ đánh dấu, Sửa văn bản. Markup có Pin, Chữ nhật, Hình tròn, Mũi tên, Bút vẽ và Tô sáng.
- Rail: Feedback, Versions, Pages, nút 52px và icon 22px kèm nhãn tiếng Việt luôn hiện. Chọn công cụ giữ nguyên panel và hội thoại. Desktop dành cùng một khoảng cho mọi panel; mobile dùng panel phủ trong viewport.
- Tạo dự án kiểm tra URL/tên; URL HTTPS công khai mở qua gateway Reverse Proxy cục bộ. Đã bỏ thanh trạng thái website/nút kết nối lại/web gốc trên canvas và thông báo yêu cầu quay về Studio Shoes. Công cụ, phím tắt và panel được mở cho website ngoài demo; ghim/vùng góp ý, hình vẽ và phản hồi chạy local, tách theo dự án. Nút Sửa văn bản có thể chọn trong prototype; chỉnh trực tiếp DOM văn bản vẫn chỉ có trên demo. Loading/lỗi và nút Thử lại khi lỗi vẫn hoạt động. Xem [PROXY_IMPLEMENTATION](PROXY_IMPLEMENTATION.md).

## Kích thước website và đồng bộ lớp đánh dấu

- Viewport là kích thước logic của trang: Desktop 1440px, Tablet 820px, Mobile 390px hoặc kích thước tùy chỉnh. Mở panel và resize cửa sổ chỉ thay đổi tỷ lệ fit, không thay đổi kích thước logic của website.
- `ReviewSurface` thu phóng cùng một document chứa website, pin, vùng góp ý và toàn bộ điểm vector. Tọa độ/chiều rộng/chiều cao đã lưu không bị viết lại khi mở/đóng panel. Chiều cao cuộn của khung tính theo tỷ lệ thật, không để khoảng trắng do document chưa scale.
- Responsive của website mẫu dùng container query theo viewport đã chọn; chọn Mobile trên màn hình desktop vẫn dùng bố cục Mobile. Các breakpoint của chrome ứng dụng không làm website thay bố cục.
- Nhập tọa độ chuột qua bounds đã thu phóng; render vector theo kích thước logic. Thay tỷ lệ fit giữa gesture hủy thao tác tạm để tránh ghi tọa độ sai.
- Composer luôn nằm trong portal ngoài document được thu phóng, giữ cỡ chữ/kích thước dễ nhập và được đặt lại theo vị trí pin thực trên màn hình. Mở/đóng panel hoặc cuộn không làm mất bản nháp.

## Góp ý và phản hồi

1. Chọn Góp ý, phím C/3, nút + Góp ý hoặc Góp ý trang này để tạo bằng bàn phím. Composer hỗ trợ Ctrl/Cmd+Enter; nội dung trắng không gửi, gửi liên tiếp không tạo bản sao.
2. Góp ý được gắn version/page, mã tăng dần không tái sử dụng sau xóa/reload, viewport và vị trí gốc. Click viền/nhãn khung hoặc nét vector chỉ chọn đối tượng để chỉnh sửa, không mở panel và không đổi hội thoại đang đọc. Trạng thái chọn trên canvas tách riêng khỏi hội thoại.
3. Hover/focus pin hiển thị thẻ xem trước. Chỉ nút **Mở góp ý** trong thẻ mở đúng hội thoại mà không tắt công cụ; click phần nội dung thẻ không mở. Chạm/click pin hoặc Tab/Enter cho phép xem thẻ trước khi quyết định mở. Esc và click ra ngoài đóng thẻ xem trước. Danh sách Feedback và các lệnh chỉnh sửa rõ ràng vẫn cho mở trực tiếp theo mục đích tương ứng.
4. Mỗi dòng luôn có menu chỉnh sửa, hoàn thành/mở lại, sao chép nội dung và xóa. Hội thoại có nút thao tác trực tiếp; pin/vùng được chọn có thao tác nhanh. Xóa cả góp ý và phản hồi/ảnh liên quan, có hoàn tác.
5. Tìm theo mã, tác giả, đường dẫn, nội dung góp ý/phản hồi, hỗ trợ tiếng Việt không dấu. Lọc Tất cả/Đang mở/Hoàn thành, sắp mới/cũ; trạng thái rỗng có hướng dẫn phù hợp.
6. Chế độ Chọn cho phép chọn từng dòng hoặc tất cả kết quả đang lọc, hoàn thành/mở lại/xóa nhiều mục trong một lần hoàn tác. Ctrl/Cmd+A chọn các kết quả khi đang ở chế độ này; Delete xóa lựa chọn; Esc thoát chế độ chọn trước khi đóng panel.
7. Sửa góp ý và phản hồi ngay trong hội thoại: Lưu, Hủy, Ctrl/Cmd+Enter, Esc. Trạng thái và ưu tiên thay đổi được; badge, pin và bộ đếm cập nhật cùng dữ liệu.
8. Reply hỗ trợ text/ảnh, sửa/xóa, emoji và chèn @tên (chưa gửi thông báo mention). Tối đa 3 ảnh, 4 MB/ảnh; xem ảnh lớn, tải ảnh, đóng/Esc và focus trở lại ảnh nguồn. Chặn reply trắng và gửi trùng.
9. Phiên bản lịch sử chỉ xem. Website mẫu không phải snapshot website lịch sử; giao diện ghi rõ giới hạn này. Feedback website ngoài demo lưu trong scope dự án riêng, không trộn với dữ liệu demo.
10. Feedback mặc định lọc **Đang mở**. Hoàn thành một hoặc nhiều góp ý (menu, nút nhanh, dropdown hoặc redo) ẩn ngay pin/khung/vector, bỏ lựa chọn của góp ý đã xong và trở về danh sách Đang mở. Bộ đếm trên thanh quản lý và trang chỉ tính góp ý chưa hoàn thành. Dữ liệu, phản hồi và ảnh vẫn giữ trong **Đã xong**/**Tất cả**; mở lại hoặc undo phục hồi hiển thị. Khi chủ động mở một hội thoại đã xong từ lịch sử, chỉ vị trí đó được xem tạm trên canvas; quay lại danh sách hoặc đóng panel thì ẩn lại.

## Hình vẽ, vùng góp ý và lịch sử thao tác

- Vẽ, chọn, di chuyển, đổi màu, resize và xóa hình. Bút vẽ giữ cả nét ngang và nét khép kín; bỏ cử chỉ quá nhỏ do click nhầm. Vị trí cập nhật tối đa một lần mỗi animation frame; chỉ ghi một action sau khi thả chuột. Viền vùng góp ý không chặn nét vẽ khi công cụ Markup đang hoạt động.
- Công cụ Vẽ luôn tạo nét/hình mới, kể cả bắt đầu trên hình cũ hoặc trong nhiều lớp tô sáng lồng nhau. Dùng Chọn (V) để di chuyển/resize. Chọn ở điểm chồng nhau ưu tiên nét thật rồi hình nhỏ bên trong; Alt+click lần lượt chọn các hình trùng vị trí. Click hoặc thả kéo không tự đổi sang hình khác.
- Thanh thao tác hình vẽ nằm trong vùng canvas đang nhìn thấy, không bị cắt khi chọn hình nhỏ sát mép. Tay nắm chọn tách khỏi lớp tô màu; hình ngoài được chọn không đổi thứ tự tô để che hình bên trong. Ẩn controls trong lúc vẽ/kéo.
- Chuyển hình thành góp ý giữ loại hình, tọa độ, điểm vector và màu trong issue. Hủy composer phục hồi hình gốc; gửi chuyển hình thành góp ý trong một action để hoàn tác không sinh hình trùng.
- Hình vẽ và vùng góp ý có tay nắm góc với vùng bắt chuột 20px, không kế thừa pointer-events:none. Kéo và resize bằng bàn phím theo đúng góc, bước 1px hoặc Shift 10px; giới hạn trong document. Shift khi kéo giữ vùng vuông theo pixel. Resize cập nhật cả pin và điểm vector liên quan; popup pin ẩn trong lúc kéo.
- Bấm nền canvas hoặc phần trống xung quanh website bỏ khung chọn, tay nắm và toolbar của đối tượng. Bấm control của đối tượng hoặc panel không mất lựa chọn; bỏ chọn trên canvas không đóng hội thoại hay mất reply draft.
- Bấm nội dung website trong iframe cũng bỏ chọn hình/vùng góp ý qua bridge đã kiểm tra origin, source và phiên; sự kiện không truyền trực tiếp từ iframe sang trang cha. Không xóa hình hoặc đổi công cụ đang dùng.
- Lịch sử chung tối đa 50 action cho góp ý, phản hồi, thao tác hàng loạt, hình vẽ, pin/vùng, headline và viewport. Header hoặc Ctrl/Cmd+Z/Shift+Z/Y hoàn tác/làm lại. Phím tắt không cướp thao tác soạn văn bản. Sau thao tác mới, nhánh redo được xóa.
- Delete/Backspace trên canvas chỉ xóa đối tượng thực sự đang được chọn; vẽ/chọn hình không khiến Delete xóa hội thoại cũ. Sau khi bấm nền bỏ chọn, Delete không xóa góp ý trong hội thoại đang mở.

## Toast

- Xếp tối đa 3 toast chồng lớp ở góc trái phía trên footer: mới nhất phía trước, toast cũ thu nhỏ và lùi lên phía sau. Hover hoặc focus cả cụm để bung danh sách; rời cụm thu lại. Mỗi thao tác của người dùng tạo một toast riêng dù nội dung giống nhau. Chỉ lỗi hệ thống có dedupeKey rõ ràng mới được gộp; có nút đóng riêng.
- Toast tự tìm vùng trống quanh composer góp ý, thẻ xem trước pin, thanh thao tác hình vẽ, panel và footer, giữ khoảng cách 12px. Đo lại khi mở/đóng, cuộn, resize hoặc thay đổi kích thước các hộp. Trên màn hình nhỏ, toast thường chuyển lên phía trên composer để không che nội dung và nút gửi.
- Composer ở màn hình tới 760px chừa vùng footer thay vì che thanh công cụ; giới hạn chiều cao theo khoảng trống dưới header và có thể cuộn nội dung trên màn hình thấp.
- Khi bung stack trong vùng trống thấp, danh sách thông báo có thể cuộn riêng. Nếu không đủ chỗ cho một card, toast chờ và tạm dừng đồng hồ; hiển thị lại với thời gian còn lại khi có chỗ, không phủ lên hộp đang thao tác.
- Thông tin tự tắt sau 4 giây; lỗi/thao tác có hoàn tác sau 7 giây. Mỗi toast có đồng hồ riêng, cập nhật ứng dụng hoặc thêm toast không reset thời gian của toast cũ.
- Hover/focus cụm toast hoặc tab trình duyệt bị ẩn tạm dừng thời gian của cả cụm. Khi tiếp tục chỉ chạy thời gian còn lại, không bắt đầu lại cả chu kỳ. Toast bị che không nhận Tab/click khi thu gọn.
- Chỉ action mới nhất hiện Hoàn tác. Action tiếp theo, undo hoặc redo vô hiệu hóa nút cũ để tránh tác động sai thao tác. Lịch sử vẫn truy cập qua header/phím tắt sau khi toast tự đóng.

## Esc, focus và bản nháp

- Một Esc chỉ xử lý một lớp: menu/popover; dialog xem ảnh/so sánh/tạo dự án; gesture; editor; composer mới; lựa chọn nhiều dòng; panel; selection; cuối cùng về công cụ Chọn.
- Esc đóng Feedback, hội thoại, Versions, Pages ngay khi focus trong ô nhập. Đóng panel giữ thread và reply draft; đổi công cụ không đóng panel.
- Esc/X ẩn composer và giữ draft theo project/version/page; chọn Góp ý mở lại. Hủy mới bỏ draft. Đổi Select/Markup/Text vẫn giữ composer.
- Reply draft và filter giữ khi đổi thread/đóng mở panel trong cùng project/version. Reload hoặc đổi project/version mất reply draft chưa gửi; draft mới chưa gửi cũng chỉ nằm trong bộ nhớ.
- Esc hủy gesture dang dở, không lưu tọa độ tạm. Bỏ qua keyup, key repeat và IME. Focus trở về nút/ô nhập tương ứng; tooltip không nuốt lần Esc kế tiếp.

## Lưu dữ liệu và so sánh

- Góp ý, phản hồi/ảnh, trạng thái, hình vẽ, headline và dự án gần nhất lưu localStorage; báo lỗi storage/quota. Chỉ ghi khi dữ liệu đổi, có debounce. Reload không tự gộp/xóa các góp ý có nội dung giống nhau.
- So sánh góp ý theo hai phiên bản có bộ chọn version, số lượng mở/hoàn thành, danh sách và đường dẫn tới thread. Tab Trước/Sau hiển thị các đề xuất mẫu và thay đổi headline cục bộ. Không phải pixel diff hoặc snapshot website.
- Anchor hiện là phần trăm document + viewport gốc, chưa phải DOM multi-signal anchor; thay layout có thể lệch. Production cần resolve anchor/orphaned theo DOM_INSPECTOR.

## Kiểm tra và giới hạn

- Kiểm tra tự động hiện có: `npm run typecheck`, `npm run build`; không tạo test case/file/suite theo quy tắc dự án.
- Kiểm tra trực tiếp trình duyệt: tạo/sửa/xóa góp ý và phản hồi, ảnh, ưu tiên/trạng thái, bulk delete/undo, tìm không dấu, chuyển công cụ giữ thread, Delete chỉ xóa hình đang chọn, chuyển hình thành issue, kéo resize và Esc theo lớp.
- Chạy typecheck và production build; kiểm tra responsive và lưu sau reload trước khi chốt.

Phạm vi hiện tại là frontend review lưu trong trình duyệt. Chưa có backend/auth/grants, proxy SDK, realtime, notification, upload service, ảnh chụp theo phiên bản, version publishing hoặc diff engine. Thành viên/chia sẻ chưa cấp quyền hoặc đồng bộ với server; không mô tả các phần này là hoàn tất production.


## Đồng bộ cuộn website ngoài — 18/10/2026

- Overlay dùng chiều rộng/cao document và dịch ngược scrollX/scrollY của iframe; wheel trên lớp vẽ/góp ý vẫn cuộn website.
- Lưu chiều cao document tại thời điểm tạo/sửa, giữ tọa độ dọc khi nội dung phía dưới tải thêm. Chuyển hình thành góp ý giữ độ chính xác, không làm tròn phần trăm và không đẩy pin xuống tối thiểu 4% trang.
- Gesture đang thực hiện bị hủy khi hệ tọa độ đổi; không lưu nét kéo theo bounds cũ. Toolbar theo đối tượng và ẩn khi đối tượng ra khỏi khung nhìn.
- Góp ý/hình/bản nháp tách theo path + query; bấm Xem trên web định vị lại kể cả cùng một góp ý đang mở.
- Đây là document anchor; nested scroll, fixed/sticky, virtualized list và thay layout responsive cần DOM anchor riêng. Không tuyên bố đã hoàn thành mọi chức năng Proofly.
