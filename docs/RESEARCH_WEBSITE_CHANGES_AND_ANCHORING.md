# Proofly — Nghiên cứu kỹ thuật: Dynamic Websites, Anchoring & Live Proxy (v4)

[← README](../README.md) · [Proxy spec](PROXY_ENGINE.md) · [DOM spec](DOM_INSPECTOR.md)

> **Ghi chú nghiên cứu:** Phần “cơ sở đã có tài liệu công khai” và “giải pháp Proofly đề xuất” được tách biệt. Không gán thuật toán nội bộ chưa kiểm chứng cho W3C hoặc cho các đối thủ cụ thể. Live Proxy **không có fallback review**.

## 1. Vì sao cần Live Proxy + DOM Inspector?

Website tương tác gồm DOM/CSS/JS thay đổi liên tục. Feedback kiểu “nút này bé quá” cần gắn với URL trang + phần tử + viewport + vấn đề. Screenshot tĩnh không hỗ trợ click browser/navigation theo website thật. **Proofly dùng Live Reverse Proxy duy nhất**; screenshot từ live session (nếu P1 triển khai) chỉ là evidence lịch sử của issue.

## 2. Bốn nhóm website changes

| Nhóm | Ví dụ | Rủi ro anchoring |
| --- | --- | --- |
| Scroll / viewport / zoom | Desktop→mobile, nested scrolling, sticky header | Coordinates đổi theo viewport |
| DOM changes | React state, modal, accordion, lazy images, virtualization | Element bị remove/reinsert/reordered |
| Deployment / redesign | Hash classes, ID changes, changed text, deleted section | Selector cũ mất/nhầm node |
| Security / cross-origin / gateway | CSP, iframe restrictions, auth/session, dynamic JS assets | Không thể inspect hoặc proxy đáng tin |

## 3. Những sự thật kỹ thuật đã được tiêu chuẩn mô tả

- Browser áp Same-Origin Policy giữa origin khác nhau; parent host không thể đọc tùy ý DOM bên trong iframe cross-origin. Cần chạy SDK trong preview và nhắn tin theo cơ chế postMessage có kiểm tra origin.
- `Content-Security-Policy: frame-ancestors` quy định trang được ai nhúng; đây không phải tương đương với CORS. Chỉ xóa một số header không làm một website trở nên tương thích 100%.
- SSRF prevention cần allowlist, kiểm cả DNS/IP ở thời điểm kết nối và redirect; kiểm tra DNS một lần trước rồi kết nối bằng lookup lần hai tạo lỗ hổng TOCTOU/rebinding.
- W3C Web Annotation có `TextQuoteSelector`, `XPathSelector`, các lựa chọn selector và annotation model, nhưng không có lời bảo đảm anchor tự hồi phục chính xác khi app thay đổi bất kỳ mức nào.

Nguồn: [MDN CSP frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors), [OWASP SSRF](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html), [W3C Web Annotation Data Model](https://www.w3.org/TR/annotation-model/).

## 4. Giải pháp Proofly tự đề xuất: multi-signal anchor

**Capture:** `canonical_url`, stable ID/data attrs, tag/role, structured path, optional text quote sanitized, rect, relative click ratios, viewport, page coords, timestamp, version/revision hint, optional evidence screenshot. Không thu DOM form values/token.

**Resolve:** match route first → candidate generation via stable attrs/structural path/text → score signals of uniqueness/parent context/layout → if exactly one credible candidate then `RESOLVED`; if uncertain `AMBIGUOUS`; if missing `ORPHANED`. **Không được auto-attach vào phần tử chỉ vì tọa độ giống**.

**Scoring threshold** phải được xác định bằng fixture tests, không điền số phần trăm tùy ý vào docs rồi tự khẳng định đạt độ chính xác cao. Evidence screenshot không phải mode review.

## 5. Những điều nghiên cứu không thể khẳng định

- Không thể “giải quyết triệt để 100%” responsive, DOM mutation, deploy hoặc X-Frame-Options.
- Không thể “proxy bất kỳ website nào” chỉ bằng sửa `<base>` và bỏ CSP/XFO. Script dynamic absolute URLs, cookies/OAuth, WAF, WebSocket, service workers có thể phá flow.
- Không thể xác nhận pipeline Bolt Publish hỗ trợ gateway Node streaming/WebSocket/chủ động bind wildcard domain chỉ từ khả năng dev bằng Node.js. Cần published spike.
- Không thể khẳng định website gốc do người khác quản lý đã cấp phép proxy chỉ vì URL công khai.
- Không thể bảo đảm historical screenshot chứa đúng nội dung khi canvas, video, cross-origin resources, protected content hoạt động; evidence capture có thể unavailable và phải được đánh dấu.

## 6. Vì sao **không fallback** vẫn hợp lý?

Đây là một quyết định về trải nghiệm/kiến trúc chứ không phải kỹ thuật buộc phải làm. Khi upstream fail hoặc site không tương thích, Proofly hiển thị trạng thái phù hợp và chỉ cho sửa URL/cấu hình/retry, **không cho bình luận trên ảnh**. Trade-off là tỷ lệ tương thích thấp hơn và nhiều website sẽ không được phục vụ. Tài liệu sản phẩm phải nói rõ giới hạn này.

## 7. P0 compatibility research matrix

| Target | Kết quả mong đợi | Điều phải đo |
| --- | --- | --- |
| Proofly Demo Store 2+ route | MUST PASS | Navigation, assets, SDK handshake, pin persisted |
| Static public HTTPS staging | SHOULD PASS nếu cấu hình tương thích | HTML/CSS/relative links |
| SPA simple public HTTPS | Investigational / explicit capability gate | pushState, hydration, fetch URLs |
| Protected login/checkout | OUT OF P0 | Session semantics, PII, mutations |
| Nested iframe 3rd-party | OUT OF P0 unless explicitly supported | Origin, child frame access |
| Service Worker/WebSocket-heavy app | OUT OF P0 | Transport, SW scope, runtime |
| Private/local/reserved IP targets | MUST DENY | SSRF security controls |

## 8. Competitive landscape

Các công cụ như Pastel, BugHerd, Marker.io, Ruttl và VisBug là **nhóm tham khảo về trải nghiệm visual review/QA**, không dùng bảng trong tài liệu này để suy luận chi tiết thuật toán nội bộ hay bảo đảm proxy của họ hoạt động theo cơ chế cụ thể. Khẳng định đối thủ phải được kiểm chứng nguồn trực tiếp trước khi đưa vào pitch/deck.

## 9. Hướng nghiên cứu tiếp theo

- POC proxy live trên staging/demo do Proofly kiểm soát; kiểm HTML/asset rewrite, navigation và postMessage origin.
- Synthetic DOM mutation suite (layout shift, React key diff, responsive) để hiệu chỉnh anchor confidence.
- Egress SSRF test với DNS rebinding/redirect/IPv6/IP literals.
- Browser matrix Chrome/Edge/Firefox/Safari khi triển khai production; browser chưa test phải dán nhãn tương thích có điều kiện.
- Quan sát Bolt environment/hosting thật để xác định khả năng deploy và điều kiện cuộc thi.

## 10. Nghiên cứu bổ sung V4: zero-friction URL-first

Người dùng không phải chứng minh sở hữu domain bằng DNS/file/script. Hạn chế rủi ro thay thế gồm URL grammar rules, pinned TLS+DNS address with egress enforcement, fetch scope dựa project, methods GET/HEAD, quotas và abuse/takedown. Một public URL không có nghĩa người tạo đương nhiên có quyền proxy lại nội dung; ToS và operator moderation là phần bổ sung cần thiết. Tạo Project/Link độc lập với kết quả upstream fetch; `PROBING→READY|TEMPORARY_ERROR|UNSUPPORTED` là sự tách biệt quan trọng giữa UX và kỹ thuật.
