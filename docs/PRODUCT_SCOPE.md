# Proofly — Product Scope P0/P1/P2 (v6 Inspect revision)

> **UI cập nhật 18/10/2026:** [REVIEW_UI_CURRENT](REVIEW_UI_CURRENT.md) là nguồn chuẩn về layout và hành vi frontend. Các phần thiết kế cũ bên dưới chỉ giữ làm tham chiếu/backlog: không còn rail 6 tab, Tools panel, Style/Measure/Text Note hoặc Version/Compare trên header. Toolbar hiện có Select/Comment/Markup/Edit Text ở footer; rail chỉ Feedback/Versions/Pages. Contract backend và bảo mật không thay đổi.

[← README](../README.md) · [Canonical Flow](CREATE_PROJECT_FLOW.md)

## P0 — Must-have (live-only)

| ID | Capability | Must-pass acceptance |
| --- | --- | --- |
| P0-01 | Owner auth/workspace | Register/login/logout; server tenant boundaries |
| P0-02 | **Create Project URL-first** | Valid public HTTPS → 201 project/link + `PROBING` ngay; invalid/unsafe URL → 4xx/no outbound fetch |
| P0-03 | **Share Link ngay** | Copy `/r/{token}` từ màn success; có thể mở khi PROBING, guest được thông báo Preparing |
| P0-04 | Safe async connection probe | `PROBING/READY/TEMPORARY_ERROR/UNSUPPORTED/DISABLED`; reliable job, retry, revision race safe |
| P0-05 | Live Reverse Proxy Gateway | HTML/CSS/JS/assets/internal navigation hoạt động trên controlled demo qua gateway, 2 pages |
| P0-06 | Isolated preview & injected SDK | HTTPS separated-site host, origin checked handshake, no main-app credentials to upstream |
| P0-07 | Browse / Inspect Studio / Comment | Inspect includes circle/rectangle/arrow/pen/highlight/note, inline text editing on canvas, typed style preview, measurement, responsive viewport, before/after and saved Changes; Comment shares engine. Contract: INSPECT_STUDIO + T-INSPECT-01..16 |
| P0-08 | Feedback persistent | Guest VIEW/COMMENT grant, issue + annotations + anchors persist/reload by page |
| P0-09 | Issue lifecycle | `NEW → IN_PROGRESS → IN_REVIEW → DONE`, `REOPENED` với lý do |
| P0-10 | Client approval secure | Separate invitation/grant; only authorized approver can sign-off; server audit |
| P0-11 | Workspace UI/Settings | Dashboard, project detail, change URL triggers reprobe, rotate/revoke share link |
| P0-12 | Security | SSRF + redirect/DNS/IP enforcement, origin isolation, request/method policy, abuse throttling |
| P0-13 | Published E2E | Create→share→live→comment→approval tested on published URL, no fake data |
| P0-14 | Honest unsupported | Failed proxy locks review, descriptive error and retry/edit URL; **no fallback** |
| P0-15 | Review Versions | V1 initialization, create/publish/close/history, version-scoped feedback/proposals/approval, carry-forward, metadata comparison; T-VERSION-01..08, VERSIONING.md |

### P0 conventions

- Full annotation: `PIN`, `RECTANGLE`, `ELLIPSE`, `ARROW`, `PEN`, `HIGHLIGHT`, `TEXT_NOTE`; select/move/resize/duplicate/delete, color/stroke/opacity, undo/redo draft. ELEMENT anchors multi-signal; ambiguity is disclosed; PAGE_REGION requires matching context.
- Inline text/style editing is a local proposal on live preview. Save issue + annotations + original/proposed operations atomically; authorized readers can explicitly view saved After. Does not write source/CMS or approve fixes. See [Inspect Studio](INSPECT_STUDIO.md).
- Site entry may contain safe path/query, preserve routing via proxied origin; website original remains separate.
- No manual domain verification, no DNS challenge or script-install. **Không** bỏ SSRF/TLS/session/security.
- P0: public HTTPS anonymous GET/HEAD content; no login/auth cookies/form POST/payment/checkout; targets needing these may be UNSUPPORTED.
- Screenshots optional issue evidence only, never render as review surface.

## P1 — Polish (not blockers for P0)

Review version management is now P0 per [VERSIONING](VERSIONING.md); references to review rounds below concern advanced historical evidence/visual comparison, not deferral of version lifecycle. Versions is the fifth P0 edge tab.

Image replacement preview with scoped upload, link/alt proposals, design reference overlay on live page, explicit video feedback, review rounds/historical evidence, multi-target changesets, limited visual checks, advanced layout/reorder exploration; team invites, Kanban, activity feed, attachments, notifications, AI summarization with review, better SPA/API support on selected safe origins. Markup, inline text, basic style preview, viewport and saved proposal handoff are P0 v6 per [Inspect Studio](INSPECT_STUDIO.md); do not defer them under the former v4/v5 scope.

Layout hiện hành: rail Tools/Feedback/Changes/Versions P0 + Pages/Activity P1; Properties contextual và Compare header giữ chức năng. People/Team ở avatar stack. Assets library/image replacement hoãn khỏi UI hiện tại, giữ backlog. P1 ưu tiên live collaboration trước Assets: presence/cursors/selections, realtime feedback, Follow và shared drafts với target lease/reconnect theo [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md). Collaboration transport thuộc app, không mở upstream WebSocket policy. Version P0 và video-feedback/action-replay distinction giữ nguyên.

## P2 — Later/research

More complex authenticated flows after explicit threat modeling/consent and independent architecture change; WebSocket/service workers, automation QA, session replay with consent, integrations GitHub/Jira/Linear, subscription billing, advanced analytics. None change Live Reverse Proxy only without new ADR.

## Out of scope

Ownership verification wizard; screenshot-only review; direct iframe original target; upload image as backup UI; unrestricted open proxy; internal/localhost/non-HTTPS URLs; automatically submitting forms/checkout; claiming 100% compatible, 100% DOM reattachment, or 100% screenshot fidelity; AI edits upstream source.

## Definition of Done

All critical tests in [TEST_PLAN.md](TEST_PLAN.md) PASS against **published** URL. No claim of completed feature based only on docs/mockup. Any gateway SSRF, tenant leak, approval replay, or unsupported runtime = NO-GO. See [DEPLOYMENT.md](DEPLOYMENT.md).
