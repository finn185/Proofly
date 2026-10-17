# Proofly — Architecture & Trust Boundaries (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md) · [Gateway](PROXY_ENGINE.md) · [Security](SECURITY_MODEL.md)

## 1. Bounded architecture

```mermaid
flowchart LR
 U[Owner or Guest] --> APP[Proofly Host App\nDashboard + Review Controls]
 APP --> API[Business API\nAuth · Project · Grants · Issues]
 API --> DB[(SQL DB / Object Storage)]
 API --> Q[Reliable Probe Queue]
 Q --> GW[Safe Live Proxy Gateway]
 APP --> FR[Isolated Preview Frame]
 FR --> GW
 GW --> UP[Public HTTPS Website]
 GW --> SDK[Inject Review SDK]
 SDK -- checked postMessage --> APP
```

**Only live proxy:** iframe is a display container for a URL **served by gateway** on a separate-site preview origin; NEVER source URL nor evidence image. Same-domain parent DOM access is not assumed.

## 2. Project creation is independent of network probe

`Owner POST /api/projects` → **sync URL syntax/safety check** → DB transaction creates Project + Connection(PROBING, revision=1) + ReviewLink → `201` immediately → reliable outbox enqueues Probe → `READY | TEMPORARY_ERROR | UNSUPPORTED`.

No DNS TXT, `/.well-known` challenge, installed snippets, ownership form. The link is copyable immediately but live session requires readiness.

## 3. Components / duties

| Component | Responsibility |
| --- | --- |
| Host SPA | Create wizard, dashboard, review controls, feedback UI, approval UI, status polling |
| Business API | Authentication, tenant authz, URL validation, status, project/share grants, issue writes, audit |
| DB + outbox | Atomic create, revisions, job delivery, issues/anchors/invitations/tokens |
| Probe worker | Idempotent gateway compatibility checks, status transitions, bounded retries |
| Gateway | Safe outbound HTTPS fetch and DNS/IP pinning, redirect/method/content checks, rewrite HTML/resources/routes, SDK injection, rate limits |
| Preview origin | Separate registrable site for untrusted proxied code; `no-referrer`, constrained permissions/sandbox |
| Review SDK | Inside proxied document: inspect/select DOM, overlay/anchors, route change events, postMessage handshake |
| Storage | Optional redacted evidence associated with issue; not a review mode |

## 4. Trust boundaries

- Use app origin `https://app.proofly.example` and **separate site** `https://<opaque>.proofly-preview.example` in illustrative diagrams only; DNS/TLS availability is a deployment question.
- Never co-host upstream JS with app authentication domain; the frame communicates only via carefully validated `postMessage` event.source, origin, sessionId, nonce/version and message schema.
- Preview host mapping/session is server-owned; user cannot supply an alternate target via query (`?url=` is forbidden). Share tokens and proxy sessions are credentials/capabilities with TTL, rate limits, rotation and log redaction.
- Owner/Guest role enforcement runs in Business API; Review SDK and upstream page are untrusted.
- Gateway isolated from DB/admin credentials; egress firewall deny internal service/IP ranges; strict HTTPS host/redirect handling; no upstream cookie/password forwarding.

## 5. Operational status truth

Connection only: `PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED | DISABLED`. `READY` is obtained after basic HTML/assets/navigation/SDK probe, not just upstream HTTP success. When a READY session fails, show genuine 503 and mark unhealthy by policy, never show old screenshot as if live.

## 6. Request sequence

See [CREATE_PROJECT_FLOW](CREATE_PROJECT_FLOW.md) for 201/reliable queue/ready-before-session. Owner can share link while PROBING; Guest waits on status page, opens live only when ready. Target edit increments revision, revokes current sessions and triggers fresh probe; stale job result must not mark a changed target READY.

## 7. Platform/runtime uncertainty

Bolt can generate Node/TypeScript applications; this **does not prove** its Publish runtime supports isolated dynamic preview hosts, server streaming, all required headers or outbound proxy semantics. Build a published feasibility spike first. If needed infrastructure cannot deploy under competition rules: state NO-GO rather than substitute direct iframe/screenshot.
