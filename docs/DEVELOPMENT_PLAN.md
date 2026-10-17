# Proofly — Development Plan (v4)

[← README](../README.md) · [Canonical Flow](CREATE_PROJECT_FLOW.md) · [Tests](TEST_PLAN.md)

**Core first:** Prove the published Live Reverse Proxy + SDK, then implement URL-first project/share, feedback, approval and polish. No domain ownership verification phase, no screenshot fallback.

## 1. Proposed stack (subject to published spike)

| Layer | Preferred design | Validation needed |
| --- | --- | --- |
| Frontend | React/TypeScript, Tailwind/shadcn, optional Next.js | Bolt build/Publish support |
| Business API | TypeScript/Node or supported server runtime | Transactions, auth, idempotency, queue |
| Gateway | TypeScript Node reverse proxy, streaming & parser-based rewrite | TLS, egress firewall, isolate domain and session host routing |
| Review SDK | Injected TypeScript, DOM APIs/SVG, checked postMessage | Works in target HTML, CSP and sandbox |
| DB/Storage | PostgreSQL with outbox, optional redacted private evidence | Migration, constraints, tenant access |
| Worker | Reliable, revision-bound async probe queue | Can execute outside create request, durable retry |
| Tests | Playwright + unit/integration/security | Published E2E evidence |

## 2. Gates with no misleading progress

### G0 — Deployment feasibility: P0 blocker

- Publish a minimal app and isolated proxy host; controlled HTTPS Demo Store 2 routes.
- Safe GET HTML/assets rewriting, inject SDK, handshake, DOM Inspector, navigation; block SSRF/private URL.
- Prove this is supported on actual deployment. If not: architecture/runtime NO-GO, don't fall back to iframe/screenshot.

### G1 — URL → Project → Link → Probe

- Create dialog: URL required, suggested name; no verification wizard.
- POST transaction project + connection(PROBING) + review link + transactional outbox; 201 without waiting remote network.
- Probe worker idempotent by connection revision, clear statuses READY/TEMPORARY_ERROR/UNSUPPORTED/DISABLED; polling and retry; save link visible at once.
- Change URL invalidates session and re-probes. Slug and token distinct.

### G2 — Guest live review + DOM Inspector

- Guest `/r/:token` displays loading/status, session only when READY; iframe loads proxy origin.
- Browse/Inspect/Comment; selected node, parent/child and breadcrumb; anchors with mutation/scroll/responsive handling.
- G2A: unified Inspect/Comment engine; PIN/RECTANGLE/ELLIPSE/ARROW/PEN/HIGHLIGHT/TEXT_NOTE, draft operations, inline text editor with Vietnamese IME, transactional save/reload.
- G2B: typed style preview, computed styles/box model, distances, responsive viewport and zoom mapping. Capability negotiation and conflict-safe reset, no upstream mutation.
- G2C: Changes, structured text/style operations, shared saved After, original baseline, annotation render basis, copy handoff and role checks. Implement API/schema v6 and pass T-INSPECT-01..16; all three slices are required for expanded P0. See INSPECT_STUDIO, DOM_INSPECTOR and research.

### G3 — Issue lifecycle + authorized Approval

- P0 Version gate: first V1 draft in creation transaction; baseline outbox after READY and auto-publish without extra wizard. Create/publish/current-switch, version grants, carry-forward, history and version-bound approval per VERSIONING; pass T-VERSION-01..08. Phase-specific P1 visual compare does not defer version management.

- Owner dashboard/project/issues; state machine and audit.
- Approval invitation separate from share link, expiring/revocable/replay safe; approve/request changes atomic; role checks backend.

### G4 — Product polish and launch

- Marketing, responsive/error UI, legal/acceptable-use, storage lifecycle, monitoring.
- Published full E2E and security suite; honest disclosures for external infrastructure and competition.

### P1 — Full Review Portal sau core gates

- Ưu tiên mới: spike live collaboration theo REALTIME_COLLABORATION. Lát cắt 1 scoped rooms/presence/cursors/feedback events + reconnect; lát cắt 2 Follow/remote selection; lát cắt 3 opt-in shared drafts, leases/fencing/CAS/submit atomic. Pass T-COLLAB-01..08 trước khi công bố đủ scope.
- Assets library/image replacement P1B bên dưới hoãn, không là release blocker cho cộng tác. Properties contextual, Compare header, Team avatar popover; rail chỉ 6 tab.

- P1A: Pages list/search/health/counts; Activity scoped projection; Team/invites/mentions/assignment/internal notes. Approval vẫn dùng grant P0 riêng.
- P1B: scoped media upload/read/retention, Assets image replacement/fit/position, link/alt typed proposals, references và Compare rounds/evidence.
- P1C: Record video feedback với permission, indicator/stop, local preview/discard, explicit Send và upload retry. Không event/action replay.
- Full 6-tab rail và 11 nhóm frame theo REVIEW_PORTAL_FULL_SPEC. T-PORTAL-01..10 có phase-specific release gates; P1 dữ liệu mới cần API/schema version và tests trước khi enable. Mockup full không chứng minh hoàn thành runtime.

## 3. Codebase reference layout

```text
proofly/
  apps/
    web/                     # landing, auth, dashboard, project create, review & approval
    gateway/                 # live gateway, URL rewriting, isolation, request egress
    demo-store/              # controlled public HTTPS upstream fixture
  packages/
    review-sdk/              # Browse/Inspect/Comment, anchors, injected message bridge
    contracts/               # shared enums and validation schemas (OpenAPI/Zod)
    url-policy/              # URL parser, network restrictions, DNS/connect safeguards
    authorization/           # tenant, share, approver policy
  server/
    business-api/            # project, connection, shares, issues, approval endpoints
    probe-worker/            # reliable async jobs, revision checks
  database/
    migrations/              # projects, connections, outbox, link, sessions, issue, audit
  tests/
    unit/ integration/ e2e/ security/
  docs/
```

## 4. Feature to milestone mapping

| Area | Gate |
| --- | --- |
| Proxy, isolation, URL safety | G0 |
| Create + share + statuses | G1 |
| Guest Browse/Inspect/Comment + anchor persistence | G2 |
| State machine / approval | G3 |
| Dashboard, UX, nonfunctional, published verification | G4 |

## 5. Stop/No-Go conditions

SSRF/private egress, cross-tenant or approval replay, misleading READY, missing session isolation, no published proxy capability or critical test NOT_RUN/FAIL must prevent claim of P0 release. Target unsupported is handled honestly per project; doesn't mean system globally broken.

## 6. Tracking

Use `NOT_STARTED`, `IN_PROGRESS`, `TESTED_LOCALLY`, `PASSED_PUBLISHED`, `BLOCKED`. Do not call docs an implemented feature. Review capability is proven only when preview is live, not when static HTML happens to load once.
