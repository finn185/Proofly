# Reverse proxy preview — current implementation

Updated 18/10/2026. This describes the implemented prototype preview gateway, including a single-process Node runtime. The complete hosted product contract in PROXY_ENGINE and ARCHITECTURE is still a roadmap.

## Run

Use Node.js 22 or newer, then `npm install` and `npm run dev`. Open the printed **http://127.0.0.1:port** URL. `localhost:port` redirects there so untrusted preview code runs on a different site.

Browser storage is scoped to the application origin. Existing demo feedback saved under `localhost` or a different port is not automatically migrated to `127.0.0.1`; the old storage is not deleted.

For a built preview, run `npm run build` followed by `npm run preview`. Both Vite commands start the Node gateway automatically. The gateway listens only on loopback, chooses an available port and serves each short-lived session at `http://<random-session>.localhost:<gateway-port>`; Chromium browsers resolve these localhost subdomains to loopback.

For deployment, run `npm run build` then `npm start`. `server/index.mjs` serves `dist/`, the session API and preview paths on one HTTP listener, without Vite. It binds `PORT` (default 3000), exposes `/healthz`, prevents missing API/assets from falling through to HTML, and confines static files to `dist/`. Set `PROOFLY_PUBLIC_ORIGIN` to the actual public HTTPS origin; Render can supply it automatically through `RENDER_EXTERNAL_URL`. Production startup fails if neither is set. The configured origin is enforced when creating sessions. Run one process/instance while sessions remain in memory. See [HOST_NODE](HOST_NODE.md) for Render and Docker setup.

The reported `finn185-proofly-impo-ava2.bolt.host` deployment was checked directly: both `/` and `/api/preview-sessions` returned the same frontend HTML with HTTP 200. It has no deployed gateway route. Starting Vite in the Bolt editor does not attach a Node process to that published URL. The production UI now explains this separately from a missing development gateway.

## Hosted sandboxes (Bolt.new / StackBlitz)

After updating the source, run `npm install`, stop the old Vite process, then run `npm run dev` again. Gateway modules are imported when the server starts; frontend hot reload does not reload that server-side module graph. `npm run build` and `npm run preview` provide the built version with the same gateway. Generated `dist/` files are excluded from source control.

Vite loads the gateway lazily from `server/vite-plugin.mjs`. Hosted requests use session-prefixed URLs (`/__proofly__/s/<id>/…`) on the application host because random localhost subdomains are not reachable through Bolt. The page declares its actual `appOrigin`; proxy headers can contain only an internal localhost address.

The create request also sends `ancestorOrigins`. On Chromium this includes the complete chain from `location.ancestorOrigins`; browsers without that API use the embedding page's referrer when available. The gateway accepts only exact HTTP(S) origins, bounds the list, and builds `frame-ancestors` from the app plus these ancestors. [CSP checks every ancestor](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors), so allowing only the application host blocks the preview inside Bolt even with an HTTP 200 response. If a browser hides intermediate ancestors, open the application in its own tab.

Remote frames keep `sandbox="allow-scripts"` and therefore an opaque origin; they are never given same-origin access to Proofly. CSP resource URLs are restricted to the session path. Credential-free CORS and CORP headers on preview responses allow modules, fonts and GET fetches from that opaque origin. Session APIs do not receive those CORS headers. Bridge messages validate the parent/iframe source, exact origin, session ID and nonce. Only messages sent **to** the opaque frame need `targetOrigin: "*"`; messages back to the app target its declared origin.

The bridge strips the session prefix before resolving upstream relative URLs and reporting review page paths. Host-requested navigation adds the prefix exactly once. External resource routes cannot be used as navigation destinations. The loading overlay clears on `LOADED`, not on geometry or an `ALIVE` heartbeat; a ping can recover a missed initial load message.

### Diagnostics

Before mounting a remote iframe, the client probes its HTML and checks its content type, bridge, framing headers and every known ancestor. This probe neither consumes cached HTML nor counts as an iframe document request. The bridge must answer within 25 seconds; after `HELLO`, document parsing has a separate 60-second deadline for slow scripts. A timeout triggers a bounded status request; detailed diagnostics go to the developer console while the UI provides a short recovery action. Old diagnostics are ignored after recovery, retry or unmount.

The terminal logs document loads and upstream failures. A missing gateway API means the server is not running, its dependencies are missing, or the host is serving only static files. Run `npm install` and restart Vite. Static hosting of `dist/` cannot execute the Node gateway.

Create a project using a public HTTPS URL, for example **https://automationexercise.com/**. Each mounted preview owns its session; opening another tab or a development remount does not revoke sibling sessions. Cleanup revokes only the session owned by that component. Sessions live in memory for 20 minutes and do not survive a server restart.

The client automatically creates a replacement session on expiry or `PROXY_SESSION_EXPIRED` (HTTP 410), preserving the current page path. It checks status on iframe load, window focus and every 30 seconds, so a still-running bridge cannot hide a lost server session. Automatic recovery is limited to two attempts per minute; persistent failures show an actionable error and manual retry resets the limit. Host mismatches return a separate 403 error rather than pretending a session expired. An expired document link renders a short recovery page; API and resource requests still return structured errors. Open the Proofly application URL to start a fresh session, not a bookmarked `/__proofly__/s/<id>/…` link.

## Implemented behavior

- HTML parsing and rewriting of resource URLs, internal links, srcset, base URLs, inline styles, CSS `url()`/`@import`, JS static imports and literal dynamic imports, and import maps.
- Public HTTP resource references are upgraded to HTTPS. There is no HTTP upstream fallback.
- Main website paths and query strings are preserved. Full page navigation and supported history/fetch/XHR/dynamic resource assignments stay inside the session.
- Subresource origins are discovered by server-side rewriting, bounded to 32 origins per session. The browser cannot choose a new destination using a query parameter. Unknown runtime-only resource origins are blocked.
- Session-specific preview origin, explicit parent origin/source/session/nonce/message validation, a preview CSP and sandbox that disallow forms, popups, nested frames, workers and top navigation. The gateway replaces upstream framing/CSP policies with its restricted preview policy; it does not forward upstream cookies or authorization.
- HTTPS hostname/certificate validation, public hostname/IP checks, rejection of non-public DNS results, DNS-to-connect address pinning on each hop, restricted redirects, GET/HEAD only, request/concurrency limits, 20-second upstream deadline, and 12 MB limits on both compressed and decompressed responses.
- External links and unsupported methods fail closed. No direct website iframe or screenshot fallback. Common account/cart/payment mutation routes are blocked; GET-only transport is not a guarantee that arbitrary websites implement GET without side effects.
- Review controls and panels are enabled for external websites at the UI/UX prototype level. The host renders local pin/area/markup overlays above the preview and stores feedback/replies separately for each project. These overlays use document coordinates and track iframe window scrolling, document dimensions and page navigation via validated bridge messages. Saved document heights preserve vertical pixel positions when content is appended below. Wheel input over review overlays is forwarded to the preview; selecting feedback can navigate to its page and scroll the iframe to its pin. These are document anchors, not remote DOM element anchors. The text-edit control is selectable, while direct DOM text editing remains implemented only on Studio Shoes. The preview status/action bar has been removed; loading and error/retry UI remain. The full Inspect SDK, server persistence and product `READY` probe remain unimplemented; the local session uses `PREVIEW_AVAILABLE` to distinguish preview availability.

## Limits and deployment

This gateway supports local development, hosted development sandboxes and a single-process Node deployment. It has no server account authentication or tenant authorization and is not the complete production product. Static hosting of `dist/` alone cannot run the gateway.

A public deployment still needs authenticated project/session APIs, durable storage/reliable probe jobs, a separate preview domain with TLS and per-session hosts, network egress firewall, operator abuse controls and deployed compatibility validation. Do not expose or tunnel the current local endpoints publicly as a production proxy.

On native Node, DNS failure and TLS/connection failure are now terminal; they cannot switch to an unpinned `fetch` request. The browser-backed fetch fallback is limited to WebContainers where the native DNS API is unavailable.

Login, purchases, form submissions, upstream cookies, WebSocket, Service Worker, nested frames, some dynamic imports/URL constructions and anti-bot challenges are not supported. Runtime-created cross-origin resources that are absent from parsed HTML/CSS/JS may be blocked. In hosted mode, sandboxed storage is unavailable and SPA routers that read `location.pathname` directly see the session prefix; those sites may render their own error page despite a working bridge. A successful handshake confirms document loading, not complete website compatibility. There is no direct-iframe fallback.

## Verification on 18/10/2026

`npm run build` passed. Manual browser checks confirmed that Automation Exercise, whose upstream response sets `X-Frame-Options: DENY`, renders through the gateway with its styles/images and navigates from Home to Products. Both dev and built preview started their gateways. Direct HTTP checks confirmed CSS/JS/image responses, HEAD behavior, rejection of private DNS/IP and credentialed URLs, rejection of cross-origin creation and POST preview requests, scoped resource rejection, and session revocation. No test cases, test files or test suites were added.

For the hosted-preview fix, a local nested-frame reproduction first produced the reported HTTP 200 / silent-bridge error and a browser `frame-ancestors` violation. With the fix, the same nesting loaded successfully. Built hosted-mode preview loaded Automation Exercise with 44 images and eight stylesheets, then navigated to Products and reported `/products` without the session prefix. ES modules loaded through the opaque sandbox without CORS failures; Vite's own website still hit the SPA/storage limits described above. Build/typecheck and server syntax checks passed. The actual user's Bolt WebContainer was not accessed, so this is local browser verification of the hosting behavior, not a published Bolt acceptance check.

For session recovery, manual HTTP checks reproduced a first session returning 410 immediately after creating a second session for the same project. After the fix, both remained valid and deleting one left the other intact. Two browser tabs loaded concurrently; revoking a session automatically replaced it without affecting its sibling. Restarting the built-preview gateway also triggered recovery without reloading the app. A subsequent renewal preserved a navigated `/contact_us` route. Expired document requests returned HTML with a return link, while API requests retained their 410 JSON response. Build/typecheck and gateway syntax checks passed; no test files or suites were added.

For the standalone runtime, `npm start` served the app, health endpoint, session create/status routes and rewritten HTML from one port. Browser verification loaded Automation Exercise's Test Cases page through that runtime. Missing API/assets returned JSON 404, encoded path traversal was rejected, and a mismatched application origin returned 403. Native DNS failure returned `UPSTREAM_ERROR` instead of falling back to browser fetch. Docker is not installed in the verification environment, and no Render deployment has been created, so container and public-host acceptance checks remain pending.


## Document-coordinate review

- Rectangles, circles, arrows, pen strokes, highlights, pins, linked areas and comment drafts share the same document plane. The plane is clipped to the iframe viewport and translated by both scroll axes.
- Scroll/resize messages are validated and coalesced with requestAnimationFrame. Only changed geometry updates React. Controls and popovers are repositioned after iframe scrolling.
- Document-height metadata is persisted with drawings/pins/drafts and carried through conversion, move, resize and undo/redo. Small area thresholds use pixels; percentages are not rounded on long pages.
- Full navigation hides overlays until the new page loads. Path + query (and hash-router paths) scope feedback and drawings. Ordinary fragment links share the same page.
- Legacy external records have no saved scroll offset; their viewport coordinates are interpreted at the top of the page. Their original DOM target cannot be reconstructed reliably.
- Remaining limits: element anchoring for nested scroll containers, fixed/sticky elements, virtualized content and layout reflow is not implemented. Vertical positions remain document pixels; resizing across responsive breakpoints does not resolve the original DOM element. This update is not completion of the full Inspect SDK or production collaboration/backend.
