# Proofly — Live Reverse Proxy Engine Contract (v4)

[← README](../README.md) · [Canonical Flow](CREATE_PROJECT_FLOW.md) · [Security](SECURITY_MODEL.md)

## 1. Absolute boundaries

- **Only mode:** live reverse proxy. No direct iframe source URL; no screenshot review/fallback.
- **Zero domain ownership verification:** User pastes public HTTPS URL and creates project immediately. **Network trust checks are mandatory and automatic**, not DNS TXT, HTML proof file, account login or installed script.
- Never implement an unrestricted `/api/proxy?url=...`; proxy requests resolve via `projectId + server-owned connection revision + short-lived session` mapping.
- P0 never forwards credentials, upstream cookies, POST/payment actions or login flows. Anonymous public GET/HEAD only.

## 2. Creation / lifecycle

1. Server checks URL syntax/canonicalization **without fetching** website inside create request: HTTPS, public FQDN, allowed port, no username/password, no IP literals/private/loopback/metadata/internal host, no ambiguous encodings. Only syntactically safe public HTTPS is eligible to create.
2. Transaction creates project, `proxy_connection(status=PROBING)`, `review_link` and outbox job. `201` returns instantly with opaque link, even before upstream reachable. Save the initial entry path/query separately from canonical origin.
3. Background probe opens constrained HTTPS connection. Before each request it revalidates DNS A/AAAA and the actual connecting IP; pins approved resolved address while preserving hostname SNI/TLS validation. Redirects/resource origins checked again. Firewall denies internal egress even if app bug occurs.
4. Pass mandatory capability checks → `READY`. Transient 5xx/DNS/timeout → `TEMPORARY_ERROR`; unsafe/incompatible/unsupported → `UNSUPPORTED`. Job stale for connection revision → ignore.
5. Guest redeems share grant. Only READY leads to short-lived `proxy_session`, isolated preview URL and injected SDK. Other states show status/error, no alternate rendering.

## 3. URL & asset handling

| Subject | Required handling |
| --- | --- |
| HTML | Fetch over HTTPS; cap response bytes/time; parse structurally, not regex-only; inject versioned SDK into eligible text/html |
| Relative URLs | Resolve against actual upstream document/base, then rewrite to gateway route without leaving preview origin |
| Links/forms | Internal GET links/navigation via gateway; block external navigation/unsafe side-effect actions unless explicitly approved safe navigation policy |
| CSS | Rewrite `url()` and `@import` safely when needed, otherwise enforce resource policy |
| JS / SPA | Intercept supported navigation (`history.pushState`, popstate, route events); dynamic fetch/worker/websocket origins audited/controlled; unsupported if required behavior cannot work |
| Assets | Images/fonts/scripts fetched only from bounded approved public HTTPS resource origins after checks; no arbitrary external host egress |
| HTTP headers | Restrict unsafe header forwarding, content encodings/types, redirects, caching, upstream cookies and authentication headers |
| Sandbox | Isolated preview site + CSP/sandbox; upstream JS never runs on Proofly app auth origin |
| User actions | No payments, POST/PUT/PATCH/DELETE, account login, credential collection or uploads through P0 proxy |
| Service workers | Disabled/not supported P0; mark unsupported when required for basic render |

Do not claim every third-party script, CSP, OAuth, WebSocket, streaming SPA, service worker or anti-bot-protected site can function. If mandatory capability absent, mark UNSUPPORTED and explain.

## 4. Preview contract

- `POST /api/review-links/{token}/session` checks share scope and `connection.status == READY` and issues short-lived opaque preview mapping. Never let browser choose arbitrary upstream URL.
- Host iframe loads `proxyPreviewUrl` on distinct registrable site. Preview domain/host config should not permit JS to access app cookies or localStorage. Validate SDK `HELLO`/`READY` origin + event.source + session/nonce/version; distinguish SDK READY event from connection READY status.
- `Content-Security-Policy` + sandbox reviewed together: target code compatibility and isolation require tradeoff; never simply strip all CSP/XFO and advertise universal bypass. Restrict frame-ancestors to host, navigation, popup and permissions; do not casually enable allow-same-origin+allow-scripts for app-same-origin frames.
- SDK can provide Inspect/Comment only after authorized host-session handshake. Browser-supplied metadata is advisory and never grants access.

## 5. Response behavior/error taxonomy

| Error | Meaning | Connection result |
| --- | --- | --- |
| `INVALID_WEBSITE_URL` | Format/scheme/userinfo/port invalid at create | 422, no project |
| `PROXY_DESTINATION_BLOCKED` | Internal IP/unsafe redirect/disallowed resource/egress | 422 at create or `UNSUPPORTED` after probe |
| `PROXY_PROBING` | Async check incomplete | 409/202 status, guest Preparing |
| `UPSTREAM_TIMEOUT` | Temporary network failure | `TEMPORARY_ERROR` |
| `UPSTREAM_ERROR` | DNS/TLS/upstream 5xx, assess retry policy | `TEMPORARY_ERROR` or `UNSUPPORTED` if permanent |
| `REWRITE_UNSUPPORTED` | Required dynamic URLs/resources cannot be rewritten safely | `UNSUPPORTED` |
| `SDK_HANDSHAKE_FAILED` | Injected SDK/bridge unusable | `UNSUPPORTED` |
| `UNSUPPORTED_CAPABILITY` | Auth/payment/post/SW/ws/requisite app behavior outside supported profile | `UNSUPPORTED` |
| `PROXY_SESSION_EXPIRED` | Specific guest preview expired/revoked | No session, connection may stay READY |
| `PROXY_DISABLED` | project archived/admin disabled | `DISABLED` |
| `RATE_LIMITED` | Excess request/creation/probe | 429 |

Never expose internal DNS/address/stack trace/token/credential in guest error UI. A project may exist while live connection fails.

## 6. Compatibility fixture P0

Use controlled public HTTPS demo with two routes, CSS/JS/images/fonts, responsive button/card, anchor, internal navigation and explicit static read-only actions. Test URL with path/query, safe redirected URL, unsupported SPA, slow upstream, DNS/redirect blocking, share rotation. Pass only when **published** Gateway renders through proxy AND SDK Inspect and Comment work.

## 7. Security and operational invariants

TLS hostname validation, DNS-to-connect pinning, redirect revalidation, no private egress, limits on size/decompression/time/concurrency/rate, signed/opaque sessions, preview origin separation, filtered logs, abusive domain revocation. No domain ownership challenge required, but **Terms acknowledgment** and operator abuse/takedown mechanism mandatory for public SaaS. See [Security](SECURITY_MODEL.md).
