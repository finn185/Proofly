# Proofly — Changelog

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
