# Proofly — Changelog

## Preview worked only on localhost — 18/10/2026

- Fixed live preview showing "Trang không phản hồi qua gateway" on Bolt.new while working locally: the session's application origin is now taken from the browser `Origin` header (then `appOrigin` in the payload, then `x-forwarded-proto`/`Host`). Sandboxes terminate TLS in front and often omit `x-forwarded-proto`, so a header-derived `http://` origin broke the CSP `frame-ancestors` and every `postMessage` target, leaving the iframe blank until the 25 s timeout.
- Remote sessions (`/__proofly__/s/<id>`) no longer require host equality on preview/status routes — the 40-hex session id is the capability — and the injected bridge posts with target `*` in remote mode while still validating `source`, `sessionId` and `nonce`.
- The client rewrites a remote `previewUrl` onto `window.location.origin` (fixing mixed content and proxy-rewritten hosts) and probes it with `HEAD` before mounting the iframe, so 403/410/502 now surface as a specific message instead of a 25 s timeout.
- Gateway failures now log the real cause to the terminal (`[proofly] preview failed ...`) while the UI keeps its short user-facing sentence.
- Added preview diagnostics: the client probes a remote preview with a same-origin `GET` (`x-proofly-probe: 1`, which keeps the cached document) and reports status/content-type/`frame-ancestors`/`X-Frame-Options`/bridge presence; after a 25 s timeout it calls `GET /api/preview-sessions/<id>?debug=1` and states whether the iframe ever reached the gateway. The terminal prints one `[proofly] document ...` line per document load.
- Reproduced the remote (path-scoped, non-loopback host) flow in headless Chromium against `https://automationexercise.com/` — the page renders and the bridge reports, so the remaining difference is the hosting proxy, not the gateway.
- Fixed the last blocker on Bolt.new: a WebContainer service worker proxies requests into the container with `Host`/`Origin` rewritten to `http://localhost:<port>`, so the session's application origin (and the preview `frame-ancestors`) was `http://localhost:5173` while the page ran on `https://…webcontainer-api.io`, and the iframe was blocked. The page-declared `appOrigin` now wins over every request header; the diagnostic surfaced the exact mismatch (`CSP frame-ancestors="http://localhost:5173" không khớp https://…`).
- Proxy detection now also reads `x-forwarded-for`, `forwarded` and `x-real-ip`, so a proxy that rewrites `Host` to loopback no longer triggers the `localhost` → `127.0.0.1` redirect that would point the browser at its own machine; `sec-fetch-site: same-origin` is accepted for session creation when the browser reports a foreign origin.
- Verified: `vite dev` and `vite preview` both create sessions and serve rewritten HTML with `frame-ancestors` matching a simulated `https://abc.bolt.host` page while the server sees `Host: localhost:<port>` and no `x-forwarded-proto`; local `*.localhost` sessions unchanged; `npm run build` passes. No test cases, test files or test suites were added.

## Run on Bolt.new / StackBlitz — 18/10/2026

- Fixed `npm run build` failing on hosted sandboxes with `Cannot find package 'ipaddr.js' imported from .../vite.config.ts.timestamp-*.mjs`: the Vite config no longer bundles the preview gateway, and the gateway is imported only when the dev/preview server starts.
- Replaced the `ipaddr.js` dependency with `server/ip.mjs`, a `node:net`-only public-address check (IPv4 special-use ranges, IPv6 outside `2000::/3` and special blocks inside it, IPv4-mapped unwrapping). Dependency removed from `package.json`/lockfile.
- A missing gateway runtime package now logs `[proofly] preview gateway disabled` and leaves the app running instead of aborting Vite; `npm install` in that environment restores live preview.
- Added `allowedHosts: true` for dev and preview so generated sandbox hostnames and raw IPs are no longer rejected by Vite's host check.
- Verified: `npm run build` passes with `parse5`/`postcss-value-parser` removed from `node_modules`; dev server boots and warns with `parse5` missing; gateway session creation and `PREVIEW_AVAILABLE` confirmed through a non-localhost `Host` header; 33 IP classification cases checked. No test cases, test files or test suites were added.

## Local reverse proxy preview — 18/10/2026

- Replaced direct upstream iframe embedding with a Node gateway started by Vite dev/preview, scoped expiring sessions and isolated localhost preview hosts.
- Added parsed HTML/CSS/module URL rewriting, a constrained runtime bridge, public HTTPS/DNS/TLS/redirect checks, request limits and read-only transport without upstream credentials.
- Added loading/connection failure/reconnect UI and documented the current local-only deployment scope. Remote Inspect/Comment and production backend remain unimplemented.
- Verified Automation Exercise renders despite upstream framing denial and supports internal Products navigation. Build passed; no test cases/files were added.

## Compact UI + live collaboration — 17/10/2026

- Reduced rail to Tools/Feedback/Changes/Versions/Pages/Activity. Properties is contextual, Compare lives in header, Team opens from avatars; Assets library/replacement deferred.
- Added REALTIME_COLLABORATION: presence, scoped cursors/selections, feedback updates, Follow, opt-in shared drafts, target edit leases/CAS and reconnect. P1 priority before Assets; not same-text CRDT co-editing.
- Added T-COLLAB-01..08 and adjusted layout acceptance. Design contracts only; implementation NOT_RUN.

## Review Versions — 17/10/2026

- Added VERSIONING as a P0 contract: version selector/tab, first V1 initialization, draft/capture/publish/current lifecycle, version grants, carry-forward, comparison and historical view.
- Bound issues/proposals/sessions/approval to reviewVersionId and baseline; stale writes/old invitations fail without rewriting prior decisions. Core rail has five tabs; full portal now ten.
- Updated creation flow, API/schema planning and T-VERSION-01..08. Historical screenshots remain read-only evidence P1; no source rollback. Documentation only, NOT_RUN.

## Full Review Portal prompt coverage — 17/10/2026

- Added REVIEW_PORTAL_FULL_SPEC with a prompt-to-doc audit and full 9-tab design; replaced stale 3-tab descriptions. Properties is separate, border preview added to P0.
- Detailed P1 Pages, Assets/image replacement, Compare/reference/review rounds, Activity, Team, attachments/internal notes and explicit Record video workflow. Recording is not action/session replay.
- Added phase-specific T-PORTAL tests and P1 development/data-contract references. Documentation only; runtime tests NOT_RUN.

## v6 Inspect scope — 17/10/2026

- Researched official Pastel, Ruttl, Marker.io and BugHerd documentation; recorded source dates, limits and product decisions in INSPECT_STUDIO_RESEARCH.
- Added canonical INSPECT_STUDIO UI specification: drawing inside Inspect, on-canvas inline text replacement, typed style preview, measurement, responsive viewport, Before/After, Changes and saved handoff.
- Promoted ellipse/arrow/pen/highlight/text note, basic style preview and viewport to P0. Comment remains a shortcut to the same annotation engine; replaces earlier v5 separation.
- Updated DOM, scope, features, UX, roles/flows, SDK/API, schema, security, development gates and acceptance tests. Existing create/share/live-only architecture is retained.
- Documentation only. Implementation and published behavior remain NOT_RUN; research is not a live competitor benchmark or proof of conversion lift.

## v4.0 — 17/10/2026

**Major UX/architecture revision:** **Enter URL → Create Project → Share Link → Live Review**. Removed **all manual domain ownership proof**. Project/link are saved transactionally before an asynchronous compatibility probe. Live Reverse Proxy remains the only review mode; no screenshot/direct iframe fallback.

### Breaking changes compared with v3

1. Deleted domain verification workflow (DNS TXT/`/.well-known`/verification API/challenge). This must not reappear in UI, backend, schema, docs or tests.
2. Canonical connection enum **`PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED | DISABLED`**. Removed `PENDING_VERIFICATION`, `DOMAIN_NOT_VERIFIED`, `DOMAIN_REVOKED`.
3. `POST /api/projects` returns **201 Project+ReviewLink+PROBING** once DB commit succeeds, independent of remote network. Reliable outbox/worker checks target after transaction.
4. Guest share link can be opened before READY but shows Preparing/Error; only READY receives proxyPreviewUrl and SDK. Link URL and preview capability are different.
5. Updated API/schema, security, UX, tests, architecture, deployment and roadmap. New **`docs/CREATE_PROJECT_FLOW.md`** is the one canonical flow reference.
6. P0 anonymous read-only GET/HEAD public HTTPS websites; no cookie/credential forwarding or side effect operations. SSRF, DNS/connect controls and origin isolation remain mandatory.
7. Active review link can be copied again by authenticated Owner using encrypted-at-rest token and hash-based validation; rotating invalidates previous link.
8. Anchor resolution enum unified to `RESOLVED | AMBIGUOUS | ORPHANED`.
9. Added explicit Test IDs for fast create, async worker, stale revision, early guest link, retry, no-verification and no-fallback.

### Verification statement

All 20 Markdown files have been generated and internally checked for link integrity and removed verification flow terminology. **No code has been executed against an actual proxy deployment, so end-to-end feasibility is still NOT_RUN**.

## v3.0

Previously required domain-ownership verification; replaced by this v4 design.

## UI revision — 18/10/2026

- Version/Compare ở footer; toolbar Select/Comment/Markup/Edit Text; bỏ Style, Measure, Text Note và Record chưa hoạt động.
- Pin dùng chung luồng Comment; thêm đặt pin, composer, tạo issue, chọn đúng page/thread, resolve/reopen và lưu feedback localStorage.
- UI preview ngoài demo không còn tự xưng LIVE DOM READY; history ghi rõ chưa có snapshot.
- REVIEW_UI_CURRENT là nguồn chuẩn UI; thay thế đặc tả Inspect cũ và đánh dấu phần layout đã lỗi thời trong các spec liên quan.
