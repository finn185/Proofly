# Proofly — Security, Privacy & Abuse Model (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md) · [Gateway](PROXY_ENGINE.md)

## 1. Threat model essentials

Threat actors: malicious project creator with arbitrary URLs, hostile upstream JS, forged Guest/Approver, abusive share links, network attackers and cross-tenant leakage. Trust boundaries: App↔Business API↔DB, Gateway↔external HTTPS, isolated preview frame↔host postMessage, browser↔upload/evidence.

**Remove domain-ownership verification as a step entirely.** Do not remove automatic URL restrictions, outbound network enforcement or reporting of abuse. A Terms checkbox is a contractual assertion of permission, **not a security defense** and cannot replace SSRF controls.

## 2. SSRF / restricted egress (critical)

- Only parse through one canonical URL parser and a strict policy. Reject malformed URL, ambiguous authority, userinfo, non-HTTPS, nonstandard port, IP literal, internal/local/reserved/metadata hosts, invalid IDNA and credentialed URLs.
- Every gateway request: strict target origin binding to project connection (not user query), resolve DNS A/AAAA; reject all private/reserved/loopback/link-local/multicast/metadata IPs; **connect to validated address** with correct TLS SNI/cert hostname; protect against DNS rebinding/check-time–connect-time disagreement.
- Revalidate each redirect, asset request, retry and DNS transition. Prohibit egress to private network **at infrastructure firewall layer**. Redirect hops/bytes/time/response decompression/concurrency bounded.
- Per-owner/project/guest/IP limits for create/probe/fetch/asset/capture. Rate-limited Retry, quotas, suspicious traffic detection, abuse-report takedown/admin DISABLED.
- No public arbitrary fetch endpoint, open proxy or externally selected resource host.

## 3. Isolated origin + browser security

- Preview content runs on **separate registrable site**, never app/auth domain or subdomain with shared cookies; if using iframe, src is proxyPreviewUrl only, not upstream original.
- CSP frame restrictions/sandbox/Permissions-Policy/referrer policy and TLS verified on deployed hosts. Guard top navigation, popups, downloads and forms. Do not weaken all CSP to make any website work; unsupported is acceptable.
- `postMessage` validates `origin`, `event.source`, `nonce`, session, version, schema and payload limits; `targetOrigin` explicit. All app mutation/authorization via server check; SDK not trusted.

## 4. Secrets / sensitive information

- No target login, upstream cookies, authorization headers, input values, payment, session scraping at P0. Never forward Proofly cookies/tokens to upstream. Scrub URL query secrets as possible, logs, user-agent and metadata; redact/error reason before displaying.
- Share token and approval token are random, high-entropy, store hashes for validation and encrypted token ciphertext for owner-only Copy Link; revoke/rotate/expire. Default VIEW/COMMENT link; no approval permission by identity/name alone.
- Evidence screenshots (optional P1) must redact before storage/exports, enforce consent/retention and cannot be used as review fallback.
- Tenant authorization and object storage scoped to project; audit immutable-style append-only for approvals.

## 5. Operational abuse handling

Creator acknowledges right to use the target site; website operator must have accessible takedown/report channel. Operator can block destinations and disable projects. No guarantee public URLs are universally permitted, compatible or lawful for every use. Monitoring/logging should not retain full sensitive upstream responses.

## 6. Required security tests

See [TEST_PLAN](TEST_PLAN.md): block localhost, RFC1918/IPv6 ULA, metadata IP, DNS rebinding, SSRF redirect, unsafe resources, cross-site cookies, message spoofing, cross-tenant reads/writes, approval token replay, open-proxy attempts, too-large compressed responses, denial-of-service. Any critical FAIL -> NO-GO.

## Inspect Studio v6

Collaboration P1: authorize project/version/page room joins and every durable event/read/write; recipient-filter internal content, reconnect snapshots and counts. Presence is untrusted/throttled/TTL, not auth. Shared drafts require explicit sharing, CAS and fenced edit leases; revoke/version publish blocks old writes. Never proxy upstream credentials or infer permissions from cursor identity. App collaboration transport is independent of the upstream website networking policy. See REALTIME_COLLABORATION.

Inline text/style proposals are local preview operations plus issue data, never upstream writes. Plain text editor buffers, note text and stored before/after are untrusted; no innerHTML, raw SVG/path, arbitrary CSS/JS, URL/import or selector-wide mutation. Style changes require property-specific parsers/limits. No input/password/form-value capture; an SDK context claim cannot attest source correctness or identity.

Authoring/submit requires COMMENT/Owner; VIEW may read and explicitly preview an already accessible saved proposal. Host validates scoped API read before saved replay, and SDK checks original baseline/route/revision before patching. Preview capability does not authorize backend writes. Dynamic DOM replacement causes conflict and conditional rollback, not forced restoration over newer website content. All annotation geometry, points, text and request sizes are bounded per API_SPEC §9. Grant revocation/session loss blocks tools and further reads/writes; never labels an unsent draft Saved.
