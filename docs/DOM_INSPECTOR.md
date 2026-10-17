# Proofly — Inspect Studio, Block Selection & Anchoring (v6)

[← README](../README.md) · [Architecture](ARCHITECTURE.md)

## 1. Quyết định

DOM Inspector chạy **bên trong SDK inject vào HTML proxy**, không chạy từ React parent trực tiếp. `iframe` hiện nội dung proxy trên isolated-origin, `postMessage` gửi selected node/context qua bridge; parent không được vi phạm same-origin access.

No screenshot-only review. `evidence` chỉ hỗ trợ xem issue lịch sử, không là canvas tạo phản hồi thay thế.

## 2. Modes và event

| Mode | Event/browser behavior | Status |
| --- | --- | --- |
| BROWSE | Website nhận input/scroll/navigation được phép, không overlay bắt click | SDK READY |
| INSPECT | Select, Markup, Edit text tại chỗ, Style, Measure; Changes/Before-After theo INSPECT_STUDIO | SDK READY + feature capability; authoring cần COMMENT |
| COMMENT | SDK/annotation layer bắt pointer để pin/rectangle + composer, không click upstream | SDK READY + COMMENT grant |

Mode transitions tạo `MODE_CHANGED`, select tạo `ELEMENT_SELECTED`, navigation tạo `ROUTE_CHANGED`, select lost tạo `ANCHOR_ORPHANED`.

## 3. Smart block selection P0

1. Lấy pointer coords trong iframe viewport, `document.elementsFromPoint(x,y)` rồi loại Proofly overlay, hidden, inert, zero bounds, non-element relevant.
2. Lấy target node gần nhất hợp lý; dựa DOM ancestry tới `button`, `a`, `input` (không đọc value), `article`, `section`, `nav`, `header`, `footer`, semantic role; hỗ trợ fallback sang closest rendered block `display:block/flex/grid`.
3. Highlight từ `getBoundingClientRect` (client viewport coords), label tag/role/stable attrs; khi scroll/resize/mutation thì throttle cập nhật rect.
4. Click chốt node; `ArrowUp` chọn parent hữu ích; `ArrowDown` chọn child được gợi ý; breadcrumbs cho chọn ancestor; có `Escape` cancel.
5. Block khó: nested scroll, sticky/fixed, transforms, iframes nested, shadow DOM (open/closed) phải được test/đánh dấu capability; closed ShadowRoot cross-domain không thể truy cập mặc định.
6. Không dựa hoàn toàn vào `data-testid` hay React internals; selector phải có fingerprint và confidence.

## 4. Anchor data chuẩn

```json
{
  "schemaVersion": 1,
  "canonicalPageUrl": "https://staging.example.org/products",
  "route": "/products",
  "element": {
    "tag": "BUTTON",
    "role": "button",
    "stableId": "buy-button",
    "cssPath": "main > section.product > button.buy",
    "xpath": "/html/body/main/section/button",
    "textQuote": {"exact":"Add to cart","prefix":"","suffix":""},
    "fingerprintHash": "<redacted-example>"
  },
  "relativeOffset": {"x":0.45,"y":0.52},
  "rect": {"x":392,"y":180,"width":180,"height":44},
  "viewport": {"width":1440,"height":900,"dpr":1},
  "documentPosition": {"x":473,"y":202},
  "resolution": {"status":"RESOLVED","confidence":0.95}
}
```

`textQuote` chỉ lưu nếu người dùng thật sự chọn đoạn chữ phù hợp và chính sách privacy cho phép. W3C cung cấp TextQuoteSelector, nhưng **multi-signal scoring của Proofly là thuật toán tự thiết kế**, không phải một tính năng được W3C bảo chứng. [W3C Web Annotation](https://www.w3.org/TR/annotation-model/).

## 5. Anchor resolve algorithm

| Step | Thực hiện | Điều kiện |
| --- | --- | --- |
| 1 | Match canonical route/version fingerprint | Wrong route không resolve |
| 2 | Find stable `id`/data attribute với uniqueness và tag/role consistency | Candidate valid |
| 3 | Fallback structural CSS/XPath + normalized text/nearby context | Multiple candidates scoring |
| 4 | Check bounding rect/intra-element normalized offset + ancestor context | Confidence threshold & margin |
| 5 | If one credible match, attach; if ambiguous → `AMBIGUOUS`; if none → `ORPHANED` | **Không tự gắn sai** |

Cần `RESOLVED / AMBIGUOUS / ORPHANED` logical states. P0 UX hiển thị ambiguous giống orphan với giải thích và đề xuất reselect thủ công trên **live proxy**. Dữ liệu tọa độ tuyệt đối chỉ dùng context, không coi là chứng cứ phần tử không thay đổi.

## 6. Realtime geometry

- `MutationObserver` cho DOM changes, `ResizeObserver` cho bounding rect layout, `scroll` listener đúng container, `window.resize`, async image loads (throttle/debounce để tránh DoS).
- Sticky/fixed/transform phải tính theo render viewport, pointer event viewport + scroll; `devicePixelRatio` và zoom không được cộng hai lần.
- Khi sang responsive khác breakpoint, chỉ hiển thị pin có anchor vẫn resolve đáng tin; nếu không, UI cảnh báo mismatch/Orphaned.
- Route pushState/popstate được SDK track trong vùng hỗ trợ; page identity dựa **canonical upstream URL**, không phải `/r/token` hoặc proxy host.

## 7. Annotation geometry / persistence

P0 types: `PIN`, `RECTANGLE`, `ELLIPSE`, `ARROW`, `PEN`, `HIGHLIGHT`, `TEXT_NOTE`. Tools nằm trong Inspect; Comment dùng chung engine với quick pin/rectangle. Circle dùng ELLIPSE khóa tỷ lệ, highlight là vùng trong suốt (không hứa text-range reflow).

Geometry schema v2: PIN là point; RECTANGLE/ELLIPSE/HIGHLIGHT là box; ARROW là hai endpoints; PEN là polyline points; TEXT_NOTE là box + plain text. Coordinates normalized theo reference element box; lưu bounds/viewport/DPR gốc và style có kiểu. Cho phần shape vượt element, dùng finite bounded coordinates ngoài 0..1 thay vì clip sai; server có giới hạn size/count/point-count. Không raw SVG/path/HTML/CSS. Move/resize/duplicate/delete, style và undo/redo là local draft commands; save cùng issue atomically/idempotently.

Mỗi shape có `anchorKind: ELEMENT | PAGE_REGION`. ELEMENT re-resolve bằng multi-signal anchor. PAGE_REGION lưu route + viewport + document geometry + page fingerprint; chỉ hiển thị ở context tương thích, khác layout/viewport thì báo context mismatch/ORPHANED thay vì tự scale như semantic anchor. Circle/arrow/pen đi theo scroll/zoom khi anchor hợp lệ. Screenshot evidence/redaction là P1; không có screenshot review fallback.

## 8. Acceptance tests

- `T-DOM-01`: hover button highlight đúng bounding rect khi scroll.
- `T-DOM-02`: parent/child breadcrumb select section/card/button chính xác.
- `T-DOM-03`: save pin/rect, refresh page, issue đúng route và node.
- `T-DOM-04`: change viewport/scroll/zoom, layout shift/sticky không bị drift trong profile đã hỗ trợ.
- `T-DOM-05`: upstream đổi DOM làm node không còn/không unique → AMBIGUOUS/ORPHANED; không nhảy sang button khác.
- `T-DOM-06`: SDK không thu value password/sensitive inputs.
- `T-DOM-07`: cross-origin nested iframe/closed shadow DOM unsupported rõ, không tự đoán.
- `T-DOM-08`: không thể dùng inspector khi proxy session không READY.

## 9. V4 URL-first constraint

DOM Inspector không tham gia tạo Project hoặc kiểm tra domain ownership. Inspector chỉ chạy trong SDK của session Live Proxy hợp lệ sau `READY` và handshake; share link có thể được tạo/copy khi `PROBING` nhưng không được hiển thị Inspector cho tới khi actual live page đã chạy. No screenshot or direct upstream iframe fallback.

## 10. Inspect Studio v6 — đặc tả mở rộng

[INSPECT_STUDIO.md](INSPECT_STUDIO.md) là nguồn chuẩn cho UI/UX và phân kỳ Inspect mới; [nghiên cứu đối chiếu](INSPECT_STUDIO_RESEARCH.md) ghi nguồn và giới hạn. Các phần v5 đặt drawing tools chỉ ở Comment hoặc chỉ cho sửa text qua sidebar đã được thay thế.

P0 bao gồm markup đầy đủ (pin, rectangle, ellipse/circle, arrow, pen, highlight vùng, text note), inline replace text trên canvas, preview style theo allowlist, đo/style details, responsive viewport, before/after, Changes và bàn giao. Comment giữ lối tắt tới cùng engine/persistence.

## 11. SDK editor, preview và geometry

- Editor tại chỗ do SDK quản lý: caret, selection, plain-text buffer, paste, composition và undo. Có thể dùng editor overlay khớp vị trí/font/width; khi chốt local draft, preview trên text node hợp lệ. Không bật contenteditable toàn trang hoặc dùng innerHTML từ payload. Enter lúc IME đang composition không chốt/gửi. Nguồn nền tảng: [MDN contenteditable](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/contenteditable), [MDN isComposing](https://developer.mozilla.org/en-US/docs/Web/API/InputEvent/isComposing).
- Cho phép leaf/direct text node xác định được; không flatten nested markup. Không sửa input/password, upstream contenteditable, canvas text hoặc closed shadow DOM. Capture baseline trước mọi preview; không đọc form values.
- Hover/selection outline, draft annotation và proposal preview là lớp riêng. Mỗi lúc một tool bắt pointer; chặn kích hoạt link/button khi đang chọn/sửa/vẽ, Browse trả về hành vi được phép sau reset preview.
- State draft do host giữ trong phiên để không mất khi iframe re-render; không hứa giữ sau reload. Proposal đã submit lưu ở server. Bridge luôn validate origin/source/session/nonce/schema; không đưa credential vào frame.
- Temporary text/style patch cần lưu giá trị gốc và dọn sạch trên reset/mode switch/navigation. Nếu framework thay node hoặc giá trị nền đổi trong lúc preview, dừng patch và báo conflict; chỉ rollback khi node/value vẫn khớp patch do SDK sở hữu, không ghi đè cập nhật upstream.
- Apply saved After cần quyền đọc issue, route/revision và baseline match; VIEW được xem, COMMENT mới được author. Server kiểm tra quyền độc lập. Text/style context từ client không phải bằng chứng source; copy/dev handoff chỉ là đề xuất.
- Viewport CSS px và display zoom tách biệt; annotation normalized theo anchor. Box đo transformed dùng bounding rect và nhãn giới hạn. Mất READY khóa tương tác, giữ draft, không biến ảnh cũ thành website live.

## 12. Tiêu chí nghiệm thu mở rộng

T-INSPECT-01..16 trong [Test Plan](TEST_PLAN.md) là gate P0 v6, đều NOT_RUN cho tới khi thực thi. Capability cho từng tool/element phải được kiểm tra; mockup không là tính năng đã chạy. Các test P1 bổ sung khi bắt đầu triển khai tương ứng.
