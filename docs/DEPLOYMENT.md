# Proofly — Deployment & Bolt Feasibility (v4)

[← README](../README.md) · [Architecture](ARCHITECTURE.md) · [Test Plan](TEST_PLAN.md)

## Current prototype runtime

The app includes `server/index.mjs`, `railway.json`, and a Dockerfile for serving the preview gateway on Railway, with the frontend deployable to Cloudflare Pages. Follow [HOST_NODE](HOST_NODE.md) for deployment steps. This transport/runtime implementation does not complete the account, durable data or production isolation contracts below.

## 1. What must be proven

Building a Node/TypeScript project in Bolt doesn't establish its **Publish runtime** supports long-lived proxy routes, streaming/rewrite, outbound egress restrictions, isolated preview subdomains, TLS and app/preview origin isolation. Must run **published** proof-of-concept, not only Bolt editor preview.

## 2. Environments

| Environment | Goal |
| --- | --- |
| Local dev | Unit and integration tests, fake upstream fixtures |
| Published staging | Real public HTTPS gateway, DNS/TLS, egress firewall, SDK handshake, two-route demo |
| Production | Same verified architecture, signed credentials, quotas, logging, backup/rollback |

Deployment is **one architecture**: Host App + Business API + DB/outbox + Probe Worker + Gateway + isolated preview domain + controlled Demo Store. Don't silently substitute source iframe or evidence screenshot on unsupported runtime.

## 3. Initial public demo spike

1. Deploy controlled HTTPS Demo Store (two routes + public assets) with no login or payments.
2. Create a Proofly project by pasting URL **with no domain verification**; API creates project/link immediately, `PROBING`.
3. Gateway validates public DNS/IP, TLS, redirects; fetch HTML/assets, rewrites, injects SDK; Guest opens review link on app and sees live target through isolated preview.
4. Test session TTL, origin `postMessage`, navigation/SPA route support within chosen P0 fixture, pin/DOM selection, and error/disabled/revoked status.
5. Block and test unsafe IP, redirect, SSRF and hostile upstream in controlled fixtures.
6. Only after these pass choose final deploy runtime/stack. If runtime can't do isolation/streaming/network restrictions, mark **NO-GO for that architecture**, don't pretend publish is ready.

## 4. Secrets / DNS / security ops

Environment variables examples (no real keys): `DATABASE_URL`, `AUTH_SECRET`, `PREVIEW_BASE_DOMAIN`, `GATEWAY_INTERNAL_URL`, `PROBE_QUEUE_URL`, `RATE_LIMIT_STORE_URL`, `STORAGE_PRIVATE_BUCKET`, `AUDIT_LOG_SINK`. Never put secrets in browser or forward Proofly credentials to upstream.

Deploy separate-site preview domain with TLS, no shared authentication cookies or admin origin; CSP/sandbox/Permissions-Policy tested; no arbitrary `?url=` proxy. Egress firewall denies internal networks. Rotate secrets/session keys safely and mask all tokens in logs.

## 5. Release checklist

- [ ] Build app primarily with Bolt, validate applicable competition rules and disclose supporting infrastructure accurately.
- [ ] Published URL supports project create 201 before remote site probe, immediate share link and async status refresh.
- [ ] Preview READY on controlled public demo, 2 routes, CSS/JS/assets, SDK Inspect/Comment and persistence.
- [ ] `TEMPORARY_ERROR`, `UNSUPPORTED`, `DISABLED` display honest fail-closed states, never fallback.
- [ ] SSRF, DNS rebinding, redirect, app/preview isolation, session expiry/revoke and approval replay tests PASS.
- [ ] No demo-only hardcoding outside clearly labeled fixtures, no exposed credentials, audit/backup/rollback procedures tested.
- [ ] Restore/disable procedure when abuse detected. Public proxy must not become a general fetch service.

## 6. No unsupported claims

Actual compatibility, Bolt Publish support, account limits, custom domains and benchmark targets remain **not verified** until tested. Public website creator need not prove domain ownership, but must agree to acceptable use and site owner must have a report/takedown mechanism. See [Security Model](SECURITY_MODEL.md).
