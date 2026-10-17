# Proofly — Canonical Create Project → Share Link → Live Review Contract (v4)

[← README](../README.md) · [API](API_SPEC.md) · [Gateway](PROXY_ENGINE.md) · [UI](UX_GUIDELINES.md)

**Đây là nguồn chân lý duy nhất cho hành trình URL-first.** Nếu file khác mâu thuẫn thì phải sửa file đó, không tạo thêm flow.

## 1. User story cụ thể

> Dev #1 hoàn thành website bán giày `https://shoes-demo.example` (minh họa) → mở Proofly → bấm `New Project` → dán URL → đặt tên `ABC Shoes` hoặc dùng tên tự gợi ý → bấm `Create Project` → thấy `Project created` và `Copy Review Link` → gửi `/r/{opaqueToken}` cho Customer #1 → Customer mở link → nếu proxy `READY`, nhìn website live trong Proofly và Browse/Inspect/Comment → Dev xử lý → Approver dùng invitation riêng để duyệt.

Người dùng **không** cần tạo record DNS, thêm mã HTML, cài extension, nhập user/pass website, hoặc upload screenshot để bắt đầu. Domain `*.example` và tên trong ví dụ chỉ minh họa.

## 2. UI: chính xác những gì user thấy

### New Project dialog (P0)

- Trường bắt buộc: `Website URL`, hỗ trợ `https://` public; paste đầy đủ URL kể cả path/query để chọn **entry page**. Server chuẩn hóa origin thành `https://host[:443]`, giữ entry path/query được phép. Không bao giờ lưu fragment làm request server.
- `Project name`: tự gợi ý từ hostname, user sửa được; có thể để trống nếu dùng gợi ý.
- `Project slug`: hệ thống gợi ý từ tên và đảm bảo unique; người dùng sửa ở settings sau. Slug không phải token bảo mật.
- CTA duy nhất: **Create Project**. Không có lựa chọn proxy mode, xác minh sở hữu, screenshot mode.
- Client validation UX; server là nguồn xác thực cuối cùng. Trả lỗi inline khi URL sai/policy blocked; không tạo record giả.

### Sau khi bấm Create

- Database commit project + connection + initial review link trong một transaction.
- Hiển thị **Project created**, review link `https://proofly.example/r/{unguessableToken}`, các hành động `Copy Link`, `Open Review`, `Go to Project` ngay khi 201 thành công.
- Trạng thái review `Checking live website…` khi `PROBING`; cập nhật status bằng polling/event có auth, không khoe `READY` trước khi checks PASS.
- Link có thể sao chép lại từ Project Details bởi Owner hợp lệ; guest thấy `Preparing live review…` hoặc lỗi thực cho tới khi `READY`.
- Nếu probe thất bại không xóa project/link. Owner có `Retry check`, `Edit Website URL` và diagnostics đã lọc. `Retry` rate-limited.

## 3. Status machine duy nhất

| State | Trigger | Owner UI | Guest UI | Live session? |
| --- | --- | --- | --- | --- |
| `PROBING` | Vừa tạo, đổi target, retry | Checking… | Preparing live review… | Không |
| `READY` | Probe PASS (HTML + assets + SDK + nav + inspect) | Ready · Share/Open | Website live, Browse/Inspect/Comment | Có |
| `TEMPORARY_ERROR` | Timeout, DNS lỗi tạm, upstream 5xx, temporary gateway outage | Retry, xem lý do | Temporarily unavailable | Không |
| `UNSUPPORTED` | URL/policy violation sau thay đổi, required JS/API/SDK không tương thích | Explain issue, Edit URL | Website not supported | Không |
| `DISABLED` | Owner archive/delete, admin anti-abuse | Disabled/restore theo quyền | Review unavailable | Không |

Không có state VERIFY/PENDING_VERIFICATION, không fallback. Project tồn tại độc lập với connection readiness. `READY` có thể suy giảm khi runtime lỗi: phiên lỗi trả 503, connection chuyển `TEMPORARY_ERROR` theo health policy; không giữ giao diện hoạt động giả.

## 4. Sequence kỹ thuật chuẩn

```mermaid
sequenceDiagram
  actor Dev as Owner
  participant UI as Proofly App
  participant API as Business API
  participant DB as DB
  participant Queue as Probe Worker
  participant GW as Proxy Gateway
  actor Guest as Client
  Dev->>UI: Paste URL, Create Project
  UI->>API: POST /api/projects
  API->>API: Parse + validate HTTPS public URL (no network side effects)
  API->>DB: transaction Project + Connection(PROBING) + ReviewLink
  DB-->>API: ids + token (show once)
  API->>Queue: Enqueue probe after commit
  API-->>UI: 201 Project + reviewUrl + status PROBING
  UI-->>Dev: Project created / Copy link
  Queue->>GW: Restricted HTTPS probe (project connection)
  GW-->>Queue: HTML/assets/route/SDK compatibility result
  Queue->>DB: READY / TEMPORARY_ERROR / UNSUPPORTED
  Dev->>Guest: Share /r/{token}
  Guest->>UI: Open review URL
  UI->>API: Redeem share grant, GET status
  alt READY
    API->>GW: Create scoped short-lived preview session
    GW-->>UI: Isolated proxy previewUrl
    UI-->>Guest: Live Browse / Inspect / Comment
  else Not READY
    UI-->>Guest: Preparing / Retry later / Unsupported, no fallback
  end
```

### Transaction / async robustness

- Save project/link before network probe. Use **transactional outbox / reliable enqueue + retry** to avoid project stuck `PROBING` on lost background job. Probe idempotent by `(connectionId, revision)`; ignore stale probe result when URL changes.
- Return `201` only after DB commits; never claim link created when write failed.
- `POST /api/projects` supports `Idempotency-Key` to protect against double-click/retry creating duplicates. Unique `(workspace_id, slug)`; share token is random, high-entropy, server stores hash plus KMS-encrypted token for owner copy-link retrieval.
- Project creation request limit; anonymous users cannot operate proxy via project creation.
- If project URL changes: validate policy, bump revision, mark `PROBING`, revoke preview sessions and recheck, **do not silently change already approved issue anchors**. Existing share URL can remain by policy, but will show checking until READY.

## 5. Request policy và khả năng tương thích

- Chỉ HTTPS public; không userinfo, private/reserved IP, localhost, internal hosts, nonstandard ports, unsafe schemes or redirects; enforce at DNS/connect/redirect and egress firewall. Validate canonical host at every hop including resource requests, not merely at project creation.
- **Không có ownership challenge**, nhưng creator đồng ý Terms rằng họ có quyền cần thiết với website; có rate limits, reports, abuse revocation, optional domain denial policy.
- P0 cho anonymous browsing `GET`/`HEAD` trên website đã được proxy; không chuyển tiếp browser cookies, OAuth, private login, password fields, POST or purchases. Chỉ định rõ các control không hỗ trợ thay vì gây giao dịch ngoài ý muốn.
- Third-party resource origins: chỉ hỗ trợ từ allowlist hệ thống an toàn được xây từ probe, từng resource origin đều kiểm tra SSRF/redirect/content; không auto proxy tùy ý trên một domain khác.
- HTML frame vẫn là iframe **chứa proxy URL**, không chứa source URL. Preview trên registrable domain khác App để JS lạ không truy cập auth.
- Không cam kết mọi SPA/script/site hỗ trợ. Không thành công → status chính xác và fail closed, không render screenshot/direct iframe.

## 6. Guest/approver access

- Share URL là opaque token (view/comment), scope project. Server redeem token, tạo short-lived guest review session; rotate/revoke share link không làm lộ token cũ trong log.
- Guest không cần tài khoản; tên hiển thị dùng để ghi feedback, **không đủ để chứng thực approval**.
- Approval luôn dùng invitation/grant riêng (one-time/high entropy token, expiry, scope issue), server transaction và audit.
- Guest không có quyền sửa cấu hình URL/project/connection.

## 7. Review and success criteria (P0)

1. Dev đăng nhập, paste một site HTTPS public do Proofly kiểm soát, bấm Create: 201 và link sẵn **ngay cả khi đang PROBING**.
2. Guest truy cập link khi đang PROBING → thấy Preparing, không blank screen.
3. Probe PASS → Guest refresh/poll, live page có CSS/JS/images, nội bộ navigate 2 pages và SDK heartbeat/Inspect OK.
4. Guest khoanh circle/arrow hoặc sửa chữ ngay trên product heading trong Inspect Studio; comment/đề xuất lưu thành issue. Reload vẫn còn annotations, baseline, text/style diff đúng route/anchor/viewport; xem saved After có kiểm tra context. Comment quick pin/rectangle dùng chung engine. Chi tiết chức năng sau readiness theo [INSPECT_STUDIO](INSPECT_STUDIO.md).
5. Owner fix upstream và reload proxy, yêu cầu approval; approver được cấp riêng chọn Approve/Request Changes, audit đúng.
6. Paste invalid/internal URL → 4xx và không fetch target, không tạo project.
7. Paste safe public URL nhưng target timeout → vẫn lưu project/link, trạng thái `TEMPORARY_ERROR`, Retry hoạt động.
8. Redirect ngoài policy, unsupported app, login/payment flow → trạng thái/feedback rõ, không fallback và không rò cookies.

## 8. P0 Version extension (source: VERSIONING)

Project transaction additionally creates V1 DRAFT with baseline PENDING before returning 201/link. Proxy probe remains asynchronous. On READY, a reliable version capture job records the entry-page baseline and auto-publishes V1; guest preparing/status includes version readiness, live review begins only with version IN_REVIEW + baseline READY. No extra owner step; capture failure retains project/link and offers authorized retry. V2+ is explicitly created/published by Owner. Sessions/feedback/approval carry reviewVersionId and stale-version requests fail; old version history never displays the current website as a saved historical page. See [VERSIONING](VERSIONING.md) and API_SPEC §11 for the extension to the base sequence above.

## 9. Những điều chưa được chứng minh

Đây là **design contract**. Deployment hỗ trợ gateway, URL rewriting, CSP/sandbox, isolated origin, SSRF và Bolt compliance chỉ được xác nhận khi tests pass trên bản Published. Không ghi `LIVE` chỉ vì HTML request trả HTTP 200.
