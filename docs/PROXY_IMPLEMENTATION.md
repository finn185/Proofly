# Reverse proxy preview — current implementation

Updated 18/10/2026. This describes the implemented local preview gateway. The complete hosted product contract in PROXY_ENGINE and ARCHITECTURE is still a roadmap.

## Run

Use Node.js 22 or newer, then `npm install` and `npm run dev`. Open the printed **http://127.0.0.1:port** URL. `localhost:port` redirects there so untrusted preview code runs on a different site.

Browser storage is scoped to the application origin. Existing demo feedback saved under `localhost` or a different port is not automatically migrated to `127.0.0.1`; the old storage is not deleted.

For a built preview, run `npm run build` followed by `npm run preview`. Both Vite commands start the Node gateway automatically. The gateway listens only on loopback, chooses an available port and serves each short-lived session at `http://<random-session>.localhost:<gateway-port>`; Chromium browsers resolve these localhost subdomains to loopback.

## Hosted sandboxes (Bolt.new / StackBlitz)

`vite.config.ts` imports `server/vite-plugin.mjs` from disk at runtime instead of bundling it, and that plugin imports `gateway.mjs` only when the dev/preview server starts. `vite build` therefore no longer depends on the gateway's runtime packages (`parse5`, `postcss`, `postcss-value-parser`, `parse-srcset`, `es-module-lexer`), which are frequently not installed yet in a sandbox whose `node_modules` predates them. If a package is still missing at server start, the gateway logs `[proofly] preview gateway disabled: ...` and the app keeps serving; run `npm install` in that environment to restore live preview.

`server.allowedHosts`/`preview.allowedHosts` are `true` so the app is reachable through the generated sandbox hostname or a raw IP instead of only `localhost`. Hosted runs are detected through `x-forwarded-host`, `x-forwarded-proto`, `x-forwarded-for`, `forwarded`, `x-real-ip`, `process.versions.webcontainer`, `BOLT` or `STACKBLITZ`; those runs use path-prefixed preview origins (`/__proofly__/s/<id>`) because per-session subdomains and loopback listening are unavailable inside WebContainers. Any proxy signal also suppresses the `localhost` → `127.0.0.1` redirect, which would otherwise send the browser to its own machine when a proxy rewrites `Host` to loopback.

The session's application origin is declared by the page (`appOrigin` in the create payload), falling back to the browser `Origin` header and then to `x-forwarded-proto`/`Host`. Inside a WebContainer the service worker proxies requests into the container with `Host` and `Origin` rewritten to `http://localhost:<port>`, so **no request header carries the public origin**; only the page knows it. Using a header-derived origin made the preview CSP `frame-ancestors` point at `http://localhost:5173` while the page ran on `https://…webcontainer-api.io`, which blocks the iframe exactly like "the website never answered". The client also rewrites a remote `previewUrl` onto `window.location.origin` and probes it before mounting the iframe, so gateway errors (403/410/502) and CSP mismatches surface immediately. In remote mode the 40-hex session id is the capability, so the preview and status routes skip the host equality check that local sessions keep; the injected bridge posts with target `*` for the same reason and still validates `source`, `sessionId` and `nonce`.

### Diagnosing a silent preview

A remote preview is same-origin with the app, so before mounting the iframe the client fetches the preview URL itself (`x-proofly-probe: 1`, which does not consume the cached document) and reports the status, content type, `frame-ancestors`, `X-Frame-Options` and whether the bridge is present. If it still times out after 25 s, the client calls `GET /api/preview-sessions/<id>?debug=1`, which returns the recorded entry-document requests (`method`, `url`, `host`, `status`), and appends one of two verdicts: the iframe never reached the gateway (hosting proxy blocks the path) or it did and the document itself did not run. The terminal prints one `[proofly] document GET <url> host=... -> <status>` line per document load, plus `[proofly] preview failed ...` with the real upstream cause.

Public address validation is implemented in `server/ip.mjs` with `node:net` only (IPv4 special-use ranges plus IPv6 outside `2000::/3` and special blocks inside it, with IPv4-mapped addresses unwrapped). The former `ipaddr.js` dependency was removed so the gateway has no third-party package that can be missing at config load.

Create a project using a public HTTPS URL, for example **https://automationexercise.com/**. The browser no longer embeds the original website. It requests a scoped preview session from the application, waits for the upstream HTML to be fetched and rewritten, then embeds the gateway URL. The loading screen clears only after the injected bridge reports that the document loaded. Reconnect creates a new session; expiry or loss of the bridge shows an error. Sessions live in memory for 20 minutes and do not survive a server restart.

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

This gateway is intentionally **local only**, because Proofly currently has no server account authentication or tenant authorization. Session creation rejects non-loopback app hosts and cross-site requests. Static hosting of `dist/` alone cannot run the gateway.

A public deployment still needs authenticated project/session APIs, durable storage/reliable probe jobs, a separate preview domain with TLS and per-session hosts, network egress firewall, operator abuse controls and deployed compatibility validation. Do not expose or tunnel the current local endpoints publicly as a production proxy.

Login, purchases, form submissions, upstream cookies, WebSocket, Service Worker, nested frames, some dynamic imports/URL constructions and anti-bot challenges are not supported. Runtime-created cross-origin resources that are absent from parsed HTML/CSS/JS may be blocked. Some SPA sites depend on their original origin or authentication and will remain incompatible. The UI reports errors instead of switching back to direct embedding.

## Verification on 18/10/2026

`npm run build` passed. Manual browser checks confirmed that Automation Exercise, whose upstream response sets `X-Frame-Options: DENY`, renders through the gateway with its styles/images and navigates from Home to Products. Both dev and built preview started their gateways. Direct HTTP checks confirmed CSS/JS/image responses, HEAD behavior, rejection of private DNS/IP and credentialed URLs, rejection of cross-origin creation and POST preview requests, scoped resource rejection, and session revocation. No test cases, test files or test suites were added.


## Document-coordinate review

- Rectangles, circles, arrows, pen strokes, highlights, pins, linked areas and comment drafts share the same document plane. The plane is clipped to the iframe viewport and translated by both scroll axes.
- Scroll/resize messages are validated and coalesced with requestAnimationFrame. Only changed geometry updates React. Controls and popovers are repositioned after iframe scrolling.
- Document-height metadata is persisted with drawings/pins/drafts and carried through conversion, move, resize and undo/redo. Small area thresholds use pixels; percentages are not rounded on long pages.
- Full navigation hides overlays until the new page loads. Path + query (and hash-router paths) scope feedback and drawings. Ordinary fragment links share the same page.
- Legacy external records have no saved scroll offset; their viewport coordinates are interpreted at the top of the page. Their original DOM target cannot be reconstructed reliably.
- Remaining limits: element anchoring for nested scroll containers, fixed/sticky elements, virtualized content and layout reflow is not implemented. Vertical positions remain document pixels; resizing across responsive breakpoints does not resolve the original DOM element. This update is not completion of the full Inspect SDK or production collaboration/backend.
