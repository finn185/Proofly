# Proofly — Inspect Studio: đặc tả UI/UX v6

[← README](../README.md) · [Nghiên cứu](INSPECT_STUDIO_RESEARCH.md) · [DOM & anchors](DOM_INSPECTOR.md) · [Scope](PRODUCT_SCOPE.md)

> Cập nhật 17/10/2026. Đây là đặc tả, chưa triển khai. Thay thế thiết kế Inspect v5 chỉ xem thông số và chuyển công cụ vẽ sang Comment. Tài liệu này là nguồn chuẩn cho chức năng/interaction Inspect; CREATE_PROJECT_FLOW vẫn là nguồn chuẩn tạo project/share/live readiness.

## 1. Vai trò sản phẩm

Khách có thể **khoanh vấn đề, sửa chữ ngay tại vị trí trên website, thử giao diện và gửi đề xuất rõ ràng cho dev**. Designer có công cụ đo/style; dev nhận nguyên bản, bản đề xuất, anchor, viewport và thread. Người dùng không cần biết HTML để gửi feedback.

| Chế độ | Việc người dùng làm |
| --- | --- |
| Browse | Tương tác với website theo các khả năng được hỗ trợ |
| Inspect | Chọn, vẽ, sửa thử chữ/style, đo và so sánh; gửi feedback ngay trong studio |
| Comment | Lối tắt đặt pin/khung và đọc/trả lời thread; cùng dữ liệu với Inspect |

Inspect là mode cha. Mỗi lúc chỉ một tool bắt pointer: `SELECT`, `MARKUP`, `EDIT_TEXT`, `STYLE`, `MEASURE`; `CHANGES` là panel xem dữ liệu. Công cụ vẽ **có ngay trong Inspect**, không bắt người dùng chuyển tab để khoanh.

## 2. Bộ chức năng P0 mới — phải có trong bản đầu

| Nhóm | Thao tác/UI | Kết quả |
| --- | --- | --- |
| Select | Hover, click khóa, cha/con/anh em, breadcrumb, chọn nhanh khối semantic | Chọn button, card, section; nhãn dễ hiểu, tag/class thu gọn |
| Khoanh & vẽ | Pin, rectangle, ellipse/circle, arrow, pen, highlight vùng, text note | Đánh dấu ngay trên website live; circle là ellipse khóa tỷ lệ |
| Sửa annotation | Chọn, kéo, resize shape, sửa đầu mũi tên, đổi màu/độ dày/opacity, duplicate, delete, undo/redo; ẩn/hiện annotations | Tất cả là lớp overlay, không làm thay đổi layout website |
| Edit text trực tiếp | Chọn chữ → Edit text hoặc double-click bằng tool Edit text → caret ngay trên canvas → gõ/thay nội dung | Chữ và xuống dòng trong bản xem thử cập nhật; không bắt nhập thay thế trong sidebar |
| Style preview | Màu chữ/nền, font đang có, font size/weight, line height, text align, padding/margin/gap, bo góc | Điều chỉnh bằng control có kiểu; thấy kết quả trên phần tử, từng property có reset |
| Measure & details | Khoảng cách hai phần tử, box model, kích thước, typography, computed colors/border/layout, copy từng giá trị | CSS px; phân biệt computed style và kích thước render |
| Responsive | Desktop/tablet/mobile preset, custom width, kéo resize canvas, fit-to-area | Thử bố cục; mỗi feedback lưu viewport và có “Mở ở kích thước gốc” |
| Before / After | Toggle trên canvas, diff chữ/style trong sidebar, reset một proposal | Hiểu chính xác đã đề xuất thay đổi gì; không gọi đây là lịch sử deployment |
| Changes | Danh sách draft và đề xuất đã gửi, lọc theo loại/trang/trạng thái; click để mở đúng issue | Lưu/reload được; không tự áp tất cả đề xuất lên website khi mở trang |
| Handoff | Comment/lý do, title/priority tùy policy, copy nội dung mới hoặc tóm tắt before/after + route/viewport | Dev có thể sửa bằng công cụ riêng; gửi vẫn theo issue lifecycle và quyền hiện có |

### Toolbar

Full UI có **6 tab dọc: Tools · Feedback · Changes · Versions · Pages · Activity**. Bốn tab đầu P0, Pages/Activity P1. Properties mở theo selection; Compare trên header; People qua avatars; Assets hoãn. [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md) chốt layout và cộng tác live P1. Mọi panel là overlay; rail icon + nhãn ngắn đọc ngang, có overflow, không co website.

Bấm Tools mở palette nổi gọn: **Select · Markup · Edit text · Style · Measure**. Chọn tool thì palette thu lại, giữ chip tool đang active và nút mở lại; Markup có popover Pin/Rectangle/Circle/Arrow/Pen/Highlight/Note. Toolbar ngữ cảnh hiện cạnh selection khi cần; undo/redo ở topbar gọn. Circle/rectangle có size handles; pin chỉ kéo vị trí; pen/highlight dùng selection bounding box.

Không dùng hai icon “T” giống nhau: **Edit text** thay nội dung website trong bản thử; **Text note** tạo ghi chú overlay.

## 3. Luồng khoanh vấn đề

1. Chọn Inspect → Markup → Circle; kéo quanh giá sản phẩm.
2. Shape có handles; đổi màu/độ dày, thêm arrow hoặc note nếu cần.
3. Nhấn “Thêm góp ý”; composer mở ngay ở sidebar, giữ mode Inspect. Nhiều shape cùng một vấn đề có thể thuộc một issue.
4. Nhập “Giá này phải là 990.000đ”, gửi. Chỉ sau server 201 mới hiện Saved và số issue.
5. Người khác mở issue thấy shape và thread ở đúng trang. Mỗi shape có anchor riêng; nếu vùng không có một anchor DOM đáng tin thì dùng page-region context có nhãn giới hạn, không tự gắn vào node tùy tiện.

## 4. Luồng replace text trực tiếp trên web

1. Chọn heading/đoạn chữ/button label/link label → **Edit text**. Link/button không được kích hoạt trong lúc sửa.
2. Hiện caret/editor tại chính vị trí chữ, giữ font/size/width để người dùng thấy line wrap. Có thể chọn một phần hoặc thay toàn bộ nội dung trong text node được hỗ trợ.
3. Gõ tiếng Việt, paste plain text, undo/redo. Khi đang gõ, phím tắt vẽ không chạy; Enter theo kiểu single/multiline, không tự gửi feedback; Ctrl/Cmd+Enter chốt thay đổi cục bộ sau composition.
4. Toolbar nhỏ **Giữ thay đổi · Hủy**. “Giữ thay đổi” chỉ đưa vào draft; sidebar ghi Before/After, “Chưa gửi”. Escape hủy editor hiện tại, không xóa draft đã chốt.
5. Tiếp tục đổi style cùng phần tử nếu cần. **Gửi đề xuất** mở composer ngắn và lưu một issue với các text/style operation cùng một target/baseline. Sau thành công, người có quyền xem issue có thể bật After để xem bản thử.

P0 hỗ trợ text node trực tiếp và leaf node được chọn rõ ràng, giữ markup con khi không đụng tới nó. Không thay `innerHTML` hoặc gộp text xuyên nhiều node. Vùng nhiều định dạng/rich text, upstream contenteditable, form inputs, passwords, canvas text và closed shadow DOM phải báo giới hạn; cho chọn node con hoặc viết góp ý, không giả vờ đã sửa.

Đây là editing tại chỗ trên bản live review. Website gốc và source/CMS không tự thay đổi. UI dùng nhãn **“Bản đề xuất”**, CTA **“Gửi đề xuất”**; không dùng “Publish website”.

## 5. Style & responsive

- P0 chỉ allowlist: `color`, `background-color`, `font-family` từ font sẵn có, `font-size`, `font-weight`, `line-height`, `text-align`, bốn cạnh `padding`/`margin`, `gap`, `border-radius`, `border-width`, `border-style`, `border-color`. Border width không âm, style là enum, màu có kiểu. Giá trị có giới hạn; không arbitrary CSS, URL/import, JS, font tải thêm hay global selector.
- Không kéo thả reorder DOM/section trong P0. “Kéo” trong vẽ di chuyển annotation; margin/padding dùng control. Reorder là nghiên cứu P1 vì layout/framework phức tạp.
- Viewport là CSS width thực của preview iframe, zoom/fit chỉ thay tỷ lệ hiển thị. Không giả lập UA, touch, DPR hoặc trình duyệt thiết bị thật.
- Trước khi đổi width, chốt/hủy inline editor và reset preview đang áp dụng. Giữ draft kèm viewport gốc; muốn áp lại ở width khác phải chọn rõ và ghi context, không giả định cùng breakpoint.
- “Mở ở kích thước gốc” thực hiện trong cùng route hợp lệ, hỏi giữ/hủy draft nếu cần, resize rồi resolve anchor; không đủ tin cậy thì hiển thị context cũ.

## 6. Draft, Changes và Before/After

Every issue/proposal/session has reviewVersionId per [VERSIONING](VERSIONING.md). Topbar version selection + Versions panel are P0. Switching versions resolves drafts and resets local patches; older versions are read-only context/evidence. Current website cannot be replayed as an old version. Before/After is proposal comparison within one version, distinct from V1/V2 comparison.

- Draft đang soạn nằm trong bộ nhớ phiên, không hứa sống qua reload. Có cảnh báo rời trang; app navigation có Keep in session/Discard/Cancel. Browser reload chỉ có cảnh báo native khi khả dụng; muốn chắc chắn giữ phải gửi thành công trước.
- Đề xuất đã gửi lưu bền vững cùng issue. P0 một issue có một target proposal, nhiều operation text/style và nhiều annotation trên cùng trang. Nhiều target tạo các issue riêng; batch changeset nhiều target là P1.
- Before là baseline trước khi thử; After là bản thử riêng của một proposal. Chỉ áp một proposal mỗi lần; muốn chuyển phải reset bản trước để không cộng dồn thay đổi vô tình.
- Markup lưu `renderBasis`: vẽ trên Before thì gắn ORIGINAL; vẽ trên After thì gắn đúng PROPOSAL cùng issue. Chỉ hiện shape ở basis tương ứng; UI báo số annotation đang ẩn khi toggle. Không resolve anchor gốc từ DOM đã bị preview thay đổi.
- Mở issue không tự áp After. Người có VIEW và quyền xem issue được xem After đã lưu; tạo/sửa/gửi proposal hoặc annotation cần COMMENT hoặc quyền Owner tương đương.
- Trước khi áp After, kiểm tra route, connection revision, resolved anchor, text/style baseline. Nếu trang đã đổi thì báo conflict; vẫn xem diff dữ liệu đã lưu, không ghi đè DOM hiện tại.
- `Saved` nghĩa là feedback đã lưu, không phải dev đã sửa hoặc khách đã duyệt. `DONE` vẫn yêu cầu approval hợp lệ. P0 proposal đã gửi bất biến; bản thay thế là issue mới tham chiếu vấn đề cũ.
- Server xác thực scope/grant/schema, nhưng dữ liệu SDK là client-reported context, không là bằng chứng đáng tin về source hoặc identity.

## 7. UI để thiết kế trước

**Canvas-first, panel bật/tắt:** website dùng toàn bộ vùng ngang dưới topbar. Tabs/palette/panel là overlay của app host; mở/đóng không đổi width iframe, không làm đổi breakpoint hoặc reflow website. Chỉ control viewport mới đổi CSS width. Không dùng sidebar cố định 360px hay hai cột hai bên.

- Rail khoảng 48px, target tối thiểu 44px; icon + nhãn ngắn đọc ngang, accessible name/tooltip và aria-expanded. Active background indigo nhạt, divider giữa Tools / Feedback-Changes / Versions-Pages-Activity; badge chưa đọc khác chỉ báo draft. Xem REALTIME_COLLABORATION §2.
- Tools là palette nhỏ; Properties và các tab nội dung mở panel 320–360px, bounded theo màn hình. Tối đa một panel lớn mở; đổi tab giữ draft/selection. Nút X hoặc bấm lại tab để thu gọn, không xóa dữ liệu.
- Panel không có backdrop làm tối toàn website, chỉ nhận pointer trong footprint của nó. Có thể chuyển panel sang cạnh đối diện nếu che phần tử đang sửa. Overlay có che tạm phần nội dung phía dưới; thu gọn/đổi cạnh để xem phần đó, không hứa panel mở mà vẫn thấy toàn bộ pixel.
- Chọn phần tử chỉ hiện toolbar mini sát selection, không tự bật bảng Properties lớn. Style mở Properties overlay khi người dùng yêu cầu; Feedback/composer mở khi click pin hoặc “Gửi đề xuất”. Inline edit hoạt động với panel đóng.
- Escape ưu tiên xử lý editor/popover đang active theo luật draft rồi mới đóng panel; focus quay về trigger. Panel dạng non-modal trên desktop; không trap focus hoặc bắt click ngoài làm mất draft. Khi đang gõ không chạy shortcut tool.
- Màn hình nhỏ: thay nhãn dọc bằng dock icon và bottom sheet theo yêu cầu; sheet phủ lên canvas, không đổi viewport đã chọn. Có collapse/X; không mở đồng thời Tools và sheet.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Proofly · Studio Shoes · /products · Live  Browse [Inspect] Comment   │
│ Desktop ▾ 1440px              Before | After              Undo Redo  │
├──────────────────────────────────────────────────────────────────────┤
│                  WEBSITE LIVE — FULL WIDTH                     Tools│
│                                                                    │
│     [Your everyday sneakers.|]                             Feedback│
│          Giữ thay đổi · Hủy                                        │
│                                                            Changes │
│                  ○ 990.000đ  ← note                                │
│                                                                    │
│                  Các tab còn lại: Versions · Pages · Activity      │
│                  Compare + People ở header; Style tại selection   │
└──────────────────────────────────────────────────────────────────────┘
```

Frame ưu tiên:

1. Inspect mặc định: full-width website, chỉ các edge tabs thu gọn; gợi ý “Chọn phần tử hoặc khoanh vùng cần sửa”.
2. Tools toggle mở palette Markup; circle + arrow đang chọn, handles và popover màu/độ dày.
3. Inline text đang gõ trên website, caret + floating actions, mọi panel lớn đóng; diff có thể mở qua Changes.
4. Style preview với Properties overlay mở, Before/After; cùng viewport như frame đóng panel.
5. Measure hai phần tử + box model.
6. Mobile viewport + issue lưu ở width đó.
7. Changes hoặc Feedback overlay mở (mỗi biến thể chỉ một panel), draft/saved + composer/thread/readonly After; có collapse và đổi cạnh.
8. Conflict, orphaned, save error, session expired, unsupported target và view-only.

Desktop-first; touch chọn tool rồi chạm, không dựa hoàn toàn vào hover/double-click. Panel có thể thu gọn; tooltip có tên/phím tắt, keyboard focus rõ. Thông tin kỹ thuật thu gọn, CTA theo công việc của khách. UI production chỉ hiện capability đã chạy; mockup có thể thiết kế toàn bộ scope và ghi rõ P0/P1 trong file thiết kế.

## 8. Tính năng P1 để mở rộng giá trị

Luồng chi tiết cho tất cả tính năng trong prompt, bao gồm Pages/Activity/Team và Record video, nằm tại [Full Review Portal](REVIEW_PORTAL_FULL_SPEC.md), §7–12. Đây là scope chính thức có phân kỳ, không chỉ là gợi ý trong prompt.

| Tính năng | Trải nghiệm | Điều kiện trước khi triển khai |
| --- | --- | --- |
| Replace image | Chọn ảnh, đưa ảnh thay thế vào preview, chỉnh fit/position và so sánh | Upload private có scope, validate loại/dung lượng, asset an toàn; không URL fetch tùy ý |
| Link / alt suggestions | Đề xuất sửa href/alt dưới dạng before/after | Không tự navigate hoặc fetch link do khách nhập; source vẫn do dev sửa |
| Reference overlay | Chồng ảnh thiết kế tham chiếu lên live page, điều chỉnh opacity/alignment | Ảnh chỉ tham chiếu trên live page; không thành screenshot review fallback |
| Review rounds | Đối chiếu đề xuất và lần sửa, giữ context phiên trước | Không gọi reload website là version snapshot; cần revision/evidence rõ |
| Video feedback | Người dùng chủ động ghi thao tác và lời giải thích cho lỗi động | Consent mic/screen, thời lượng/dung lượng, preview/xóa trước gửi; không session replay ngầm |
| Team collaboration | Mentions, assignee, nội bộ, notification; gói thay đổi nhiều target | Quyền team/visibility và version conflict riêng |
| Visual checks | Contrast có thể tính, thiếu accessible name, overflow; biến finding thành feedback | Nêu giới hạn với background phức tạp; không tuyên bố audit đầy đủ |
| Advanced layout | So sánh hai phần tử, đề xuất di chuyển/reorder block | Spike framework/layout và rollback trước khi hứa thao tác drag/drop |

## 9. Khả năng triển khai và nghiệm thu

Không thêm endpoint sửa upstream. SDK chạy trong proxy frame, điều phối editor/overlay với host qua checked bridge. Mọi tool cần session READY và capability thực; node khó có lỗi cục bộ rõ ràng, không mặc định tất cả website hỗ trợ.

Các test `T-INSPECT-01..16` trong TEST_PLAN là gate P0 mở rộng. Triển khai theo ba lát cắt: (A) khoanh/vẽ + inline text + save/reload; (B) style/measure/responsive; (C) Changes, shared After, conflicts/handoff. Chỉ khi cả ba đạt mới gọi Inspect P0 hoàn chỉnh.
