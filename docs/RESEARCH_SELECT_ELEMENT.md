# Proofly — Nghiên cứu Kỹ thuật: Cơ chế Select Element & Ứng dụng Toàn diện

[← README](../README.md) · [DOM Inspector Spec](DOM_INSPECTOR.md) · [Inspect Studio Research](INSPECT_STUDIO_RESEARCH.md) · [Anchoring Research](RESEARCH_WEBSITE_CHANGES_AND_ANCHORING.md)

> **Mục tiêu nghiên cứu:** Phân tích nguyên lý hoạt động của tính năng **Select Element** (chọn trực tiếp thành phần trên giao diện web) và phương án ứng dụng vào hệ sinh thái Review/QA của Proofly, bao gồm: Ghim bình luận thông minh (Element Anchoring), Sửa giao diện bằng AI (Edit with AI), Trình kiểm tra giao diện (Inspect Studio) và Báo lỗi kỹ thuật tự động (Bug Report).

---

## 1. Tổng quan: Sự khác biệt giữa Ghim tọa độ và Chọn phần tử

| Tiêu chí | Coordinate Pinning (Ghim tọa độ pixel) | Semantic Element Selection (Chọn phần tử DOM) |
| :--- | :--- | :--- |
| **Bản chất dữ liệu** | Lưu điểm số học cố định `(x: 450px, y: 320px)`. | Lưu đối tượng DOM cùng cấu trúc phân cấp và metadata đa tầng. |
| **Khi co giãn màn hình (Responsive)** | **Bị trôi / Lệch hoàn toàn:** Chuyển từ Desktop sang Mobile, pin rơi vào khoảng trắng hoặc đè nhầm phần tử khác. | **Tự động co dãn & di chuyển theo:** Pin gắn chặt với thẻ DOM dù thẻ đó co lại hay nhảy hàng. |
| **Khi website thay đổi nội dung** | **Dễ sai lệch:** Chèn thêm banner phía trên, thêm chữ làm rớt dòng $\rightarrow$ tọa độ cũ không còn phản ánh đúng nội dung. | **Khả năng tự hồi phục (Re-anchoring):** Tìm lại đúng thẻ thông qua TextQuote, Stable ID, CSS Path và vai trò thẻ. |
| **Ngữ cảnh kỹ thuật** | Không có thông tin gì ngoài điểm click. | Cung cấp toàn bộ HTML, CSS selector, Computed styles, Box model để gửi cho AI hoặc lập trình viên. |

---

## 2. Select Element hoạt động như thế nào ở tầng Core Web?

Quá trình từ lúc người dùng di chuyển con trỏ chuột đến khi một phần tử được chọn diễn ra qua 5 giai đoạn:

```
[1. Pointer Move] ──> [2. Hit-testing: elementsFromPoint] ──> [3. Smart Selection Heuristics]
                                                                        │
[5. Emit Metadata & PostMessage] <── [4. Capturing Click Intercept] <──┘
```

### 2.1. Hit-testing & Pointer Event
- Khi người dùng rê chuột qua giao diện, hệ thống lắng nghe sự kiện `pointermove` hoặc `pointerover`.
- Thay vì chỉ dựa vào `event.target` (thường trúng các thẻ text node, thẻ `<i>` icon nhỏ lẻ bên trong), hệ thống sử dụng:
  ```javascript
  const elements = document.elementsFromPoint(clientX, clientY);
  ```
  API này trả về danh sách toàn bộ các phần tử xếp chồng tại tọa độ chuột theo thứ tự z-index từ nông đến sâu.

### 2.2. Thuật toán Smart Selection (Chọn vùng có ý nghĩa)
Nếu người dùng click vào chữ bên trong một nút bấm `<button><span class="icon">🛒</span> <span>Mua ngay</span></button>`, người dùng và AI luôn muốn tác động lên **cả nút bấm** `<button>`, chứ không chỉ riêng thẻ `<span>`.
- **Bộ lọc loại trừ:** Bỏ qua các overlay của Proofly, các phần tử vô hình (`display: none`, `visibility: hidden`), các container toàn màn hình (`body`, `html`, `#root`, `main`).
- **Duyệt ngược phả hệ (DOM Ancestry Heuristics):**
  - Tìm interactive components: `button`, `a`, `input`, `select`.
  - Tìm semantic layout blocks: `article`, `section`, `header`, `nav`, `footer`, hoặc container có `role`, `display: flex/grid/block`.
  - Cho phép người dùng dùng phím `ArrowUp` để chọn phần tử cha (Ancestor) và `ArrowDown` để chọn phần tử con (Descendant).

### 2.3. Bọc khung Highlight trực quan (Visual Bounding Box)
- Lấy kích thước và tọa độ theo thời gian thực: `const rect = element.getBoundingClientRect()`.
- Hiển thị khung viền highlight (Ghost overlay / Outline) với:
  - Đường viền nổi bật (ví dụ viền Indigo `#6366f1` độ dày 2px).
  - Huy hiệu (Badge) thể hiện thông tin: `tag.class` và kích thước `width × height` (ví dụ: `button.btn-primary • 160 × 44`).
- Tối ưu hóa hiệu năng render bằng `requestAnimationFrame` để duy trì tốc độ 60fps khi rê chuột.

### 2.4. Chặn tương tác gốc (Event Interception ở Capturing Phase)
Khi đang ở chế độ **Inspect / Select**, việc nhấp chuột không được kích hoạt hành vi mặc định của website (như chuyển hướng thẻ `<a>` hoặc submit `<form>`):
```javascript
// Đăng ký ở capturing phase (useCapture = true)
document.addEventListener('click', (event) => {
  if (isInspectorActive) {
    event.preventDefault();
    event.stopImmediatePropagation();
    handleSelectElement(event.target);
  }
}, true);
```

### 2.5. Theo dõi vị trí thời gian thực (Realtime Geometry Tracking)
Phần tử giao diện liên tục dịch chuyển do:
- Người dùng cuộn trang (`scroll`).
- Co giãn cửa sổ trình duyệt (`resize`).
- Rerender của SPA / React / Vue (`ResizeObserver`, `MutationObserver`).
Khung chọn và các ghim bình luận gắn với phần tử phải liên tục cập nhật tọa độ thông qua `getBoundingClientRect()` để luôn dính chặt vào mục tiêu.

---

## 3. Cấu trúc Dữ liệu Đa Tín Hiệu (Multi-Signal Element Fingerprint)

Để đảm bảo thông tin phần tử không bị vô hiệu hóa khi website cập nhật code (như Tailwind đổi hash class, chèn thêm thẻ wrapper), Proofly số hóa phần tử thành **Anchor Schema đa tầng**:

```json
{
  "schemaVersion": 1,
  "canonicalPageUrl": "https://staging.example.org/products",
  "route": "/products",
  "element": {
    "tag": "BUTTON",
    "role": "button",
    "stableId": "checkout-cta",
    "classes": ["btn", "btn-primary", "buy-now"],
    "cssPath": "main > section.product-card:nth-of-type(1) > button.buy-now",
    "xpath": "/html/body/main/section[1]/button",
    "textQuote": {
      "exact": "Thêm vào giỏ hàng",
      "prefix": "Giá: 500.000đ ",
      "suffix": " Miễn phí vận chuyển"
    },
    "attributes": {
      "data-testid": "add-to-cart-button",
      "type": "submit"
    }
  },
  "geometry": {
    "rect": { "x": 392, "y": 180, "width": 180, "height": 44 },
    "relativeOffset": { "x": 0.45, "y": 0.52 },
    "viewport": { "width": 1440, "height": 900, "dpr": 1 }
  },
  "computedStyles": {
    "backgroundColor": "rgb(37, 99, 235)",
    "color": "rgb(255, 255, 255)",
    "fontSize": "16px",
    "fontFamily": "Inter, sans-serif",
    "padding": "12px 24px",
    "borderRadius": "8px"
  }
}
```

### Thuật toán Re-Anchoring (Tự động phục hồi liên kết)
Khi mở lại một phiên review cũ hoặc khi website triển khai phiên bản mới:
1. **Pass 1 — Stable Identifiers:** Dò tìm theo `id`, `data-testid`, `name`. Nếu trùng khớp và duy nhất $\rightarrow$ Match thành công (`RESOLVED`, độ tin cậy 1.0).
2. **Pass 2 — TextQuoteSelector:** Dò tìm theo chuỗi văn bản kết hợp ngữ cảnh trước (`prefix`) và sau (`suffix`) theo chuẩn W3C Web Annotation. Kể cả khi thẻ đổi từ `<div>` sang `<button>`, vẫn tìm đúng vị trí chữ.
3. **Pass 3 — Structural Path:** Dò theo phân cấp DOM (`cssPath`, `xpath`).
4. **Pass 4 — Geometry & Layout Scoring:** So sánh vị trí tương đối và thẻ cha mẹ lân cận.
5. **Trạng thái phân giải kết quả:**
   - `RESOLVED`: Tìm thấy đúng 1 ứng viên tin cậy cao.
   - `AMBIGUOUS`: Tìm thấy nhiều ứng viên giống hệt nhau (ví dụ các card sản phẩm lặp lại trong danh sách) $\rightarrow$ Đề xuất người dùng xác nhận lại.
   - `ORPHANED`: Phần tử đã bị xóa hoàn toàn khỏi giao diện $\rightarrow$ Đánh dấu pin mồ côi kèm thông báo rõ ràng, không ghim bừa vào phần tử khác.

---

## 4. Ứng dụng Thực chiến vào Hệ thống Proofly

Kết hợp Select Element mở ra 5 chức năng then chốt cho Proofly:

```mermaid
graph TD
    Select[Click Select Element] --> CoreActions{Chức năng tương tác}
    
    CoreActions --> Comment[1. Ghim Bình luận bám phần tử]
    Comment --> CommentDetail[Pin di chuyển mượt mà theo scroll/responsive, không bị lệch]
    
    CoreActions --> EditAI[2. Sửa giao diện bằng AI]
    EditAI --> AIDetail[Tự động đóng gói HTML + CSS + Lời nhắc gửi cho AI]
    
    CoreActions --> Inspect[3. Inspect Studio]
    Inspect --> InspectDetail[Xem Box Model, Typography, Color Palette, Measure khoảng cách]
    
    CoreActions --> BugReport[4. Báo lỗi Kỹ thuật 1-Click]
    BugReport --> BugDetail[Tự thu thập XPath, CSS selector, Bounding Box, Console logs]
    
    CoreActions --> VisualEdit[5. In-Place Text Editing]
    VisualEdit --> VisualDetail[Double-click sửa headline trực tiếp tạo Change Proposal]
```

### 4.1. Ghim bình luận thông minh (Element-Anchored Comment)
- **Vấn đề giải quyết:** Tránh tình trạng pin bình luận bị trôi khi đổi viewport (Desktop $\leftrightarrow$ Mobile) hoặc khi website có accordion/dropdown đóng mở.
- **Cơ chế:** Pin bình luận được neo vào DOM Node. Khi trang web render lại, hệ thống tính lại tọa độ của node và render pin chính xác trên góc của phần tử đó.

### 4.2. Chỉnh sửa giao diện bằng AI (Edit with AI - Context-Aware Prompting)
- **Vấn đề giải quyết:** Thay vì người dùng phải viết prompt mơ hồ: *"Sửa cái nút xanh ở giữa trang..."*, AI thường sửa nhầm class hoặc không biết style hiện tại.
- **Cơ chế Proofly:**
  1. Người dùng click chọn phần tử.
  2. Proofly tự động trích xuất:
     - Outer HTML của phần tử và cấp cha liền kề.
     - Computed CSS hiện tại (màu, font, padding, flex/grid).
     - Unique CSS Selector.
  3. Đóng gói thành prompt chuẩn kỹ thuật:
     ```markdown
     [Context Phần tử được chọn]
     - Selector: `header.hero-section > div.cta-box > button.btn-signup`
     - HTML hiện tại: `<button class="btn-signup px-6 py-3 bg-blue-600 text-white rounded-lg">Đăng ký ngay</button>`
     - Computed Styles: { "background-color": "rgb(37, 99, 235)", "border-radius": "8px", "font-size": "16px" }
     
     [Yêu cầu từ người dùng]
     "Đổi nút này sang màu cam rực rỡ, bo góc tròn kiểu pill và thêm icon mũi tên."
     ```
  4. AI sinh ra đoạn code chính xác tuyệt đối mà không cần đoán mò.

### 4.3. Inspect Studio (DevTools thu nhỏ cho Designer, PM & Khách hàng)
- Cung cấp thanh thông tin thân thiện (Side Panel / Floating Popover):
  - **Typography:** Tên font, độ đậm (weight), cỡ chữ (size), chiều cao dòng (line-height).
  - **Box Model trực quan:** Margin (cam), Border (vàng), Padding (xanh lá), Content (xanh dương).
  - **Màu sắc (Colors):** Bảng mã màu HEX/RGB có nút Copy 1-click.
  - **Đo khoảng cách (Measure Distance):** Giữ phím Alt để đo khoảng cách từ phần tử đang chọn tới các phần tử xung quanh như trong Figma.

### 4.4. Báo lỗi Kỹ thuật Tự Động (One-Click Diagnostic Bug Report)
- Khi QA/Khách hàng click chọn một phần tử bị lỗi layout hoặc hiển thị sai:
  - Tự động thu thập: XPath, CSS Path, Bounding Box, Responsive Viewport, Browser/OS info.
  - Tự động trích xuất các Console Log và Network Request lỗi gần nhất mà Proofly Gateway ghi nhận.
  - Đóng gói thành một Issue kỹ thuật chuẩn, sẵn sàng đẩy sang GitHub Issues / Jira / Linear.

### 4.5. Chỉnh sửa văn bản trực tiếp (In-Place Copy Editing)
- Khi click chọn các phần tử văn bản (`<h1>`, `<p>`, `<span>`, `<a>`):
  - Cho phép kích hoạt `contenteditable="true"` cục bộ.
  - Người dùng gõ thử nội dung mới (headline, slogan) để xem trước trực tiếp trên giao diện live.
  - Lưu lại thành một **Change Draft** (Bản thảo thay đổi) so sánh Before / After để trình duyệt hoặc export sang PR.

---

## 5. Kiến trúc Tích hợp vào Proofly (Technical Blueprint)

Proofly hoạt động theo mô hình **Live Reverse Proxy trên Origin Biệt lập** (`server/gateway.mjs`), trang web bên ngoài được nhúng vào trong `<iframe>`. Do chính sách Same-Origin Policy, cửa sổ cha Proofly React Host không thể truy cập trực tiếp DOM bên trong iframe.

**Giải pháp:** Module Select Element phải nằm trực tiếp trong file SDK được inject vào trang proxy: `server/bridge.mjs`.

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng
    participant Host as Proofly React Host (App.tsx / ToolPalette)
    participant Bridge as Proxy SDK Bridge (server/bridge.mjs)
    participant DOM as Live DOM trong Iframe

    User->>Host: Chọn công cụ Select / Inspect (Phím V)
    Host->>Bridge: postMessage({ type: 'SET_MODE', mode: 'INSPECT' })
    Bridge->>DOM: Đăng ký pointerover & capturing click listener
    User->>DOM: Di chuột qua nút bấm <button>
    DOM->>Bridge: pointerover event
    Bridge->>DOM: Vẽ highlight outline & badge kích thước
    User->>DOM: Click vào nút bấm
    DOM->>Bridge: Capturing click (preventDefault & stopPropagation)
    Bridge->>Bridge: Trích xuất Metadata (CSS Path, TextQuote, Styles, Rect)
    Bridge->>Host: postMessage({ type: 'ELEMENT_SELECTED', payload: elementData })
    Host->>Host: Hiển thị Action Bar ngữ cảnh (Comment / Edit with AI / Inspect / Bug)
```

---

## 6. Thách thức Kỹ thuật & Giải pháp Phòng ngừa

| Thách thức kỹ thuật | Nguy cơ | Giải pháp cho Proofly |
| :--- | :--- | :--- |
| **Iframe Pointer Isolation** | Click bên trong iframe không nổi bọt (bubble) ra ngoài parent window. | Dùng giao thức `postMessage` có kiểm tra `sessionId`, `nonce` và `appOrigin` chuẩn hóa. |
| **CSS Class sinh ngẫu nhiên** | Tailwind/CSS Modules đổi mã hash class sau mỗi lần build code. | Thuật toán Multi-signal: Đặt trọng số cao cho thẻ (`tag`), thuộc tính ổn định (`data-*`), `role`, và nội dung chữ (`textQuote`). |
| **Z-index và Stacking Context** | Menu popup hoặc sticky header có `z-index: 999999` che mất khung highlight. | Khung highlight được vẽ bằng CSS outline trực tiếp trên phần tử hoặc inject overlay vào root của preview. |
| **SVG & Canvas Elements** | Con trỏ click vào một đường path SVG hoặc một biểu đồ Canvas. | Với SVG: duyệt ngược lên thẻ `<svg>` cha. Với Canvas: chuyển sang chế độ fallback pixel relative coordinate. |
| **Hiệu năng khi cuộn trang** | Cuộn trang nhanh làm khung highlight bị giật (jank/lag). | Throttle vị trí bằng `requestAnimationFrame`, tạm ẩn highlight khi đang cuộn nhanh và render lại khi dừng cuộn. |

---

## 7. Lộ trình Triển khai Đề xuất (Roadmap)

- **Giai đoạn 1 (Core SDK Selector):**
  - Bổ sung module DOM Inspector vào `server/bridge.mjs`.
  - Triển khai hover highlight và click capturing.
  - Gửi thông điệp `ELEMENT_SELECTED` kèm metadata cơ bản qua `postMessage`.
- **Giai đoạn 2 (Contextual UI & Pin Anchoring):**
  - Bắt thông điệp tại `src/review/ProxyPreview.tsx` và `src/App.tsx`.
  - Hiển thị thanh công cụ nổi (Action Bar: Comment, Inspect, AI).
  - Nâng cấp schema của `Issue` và `Annotation` để hỗ trợ `elementAnchor`.
- **Giai đoạn 3 (AI Prompt Generator & Inspect Studio):**
  - Xây dựng module trích xuất HTML snippet + Computed CSS đóng gói thành Prompt cho AI Coding Assistant.
  - Xây dựng giao diện Inspect Panel (Box Model, Typography, Color Palette).
  - Hoàn thiện thuật toán Re-anchoring phục hồi vị trí bình luận khi website cập nhật.
