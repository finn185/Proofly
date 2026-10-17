# Proofly — Business HTTP API & Review SDK Contract (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md) · [Schema](DATABASE_SCHEMA.md)

> Design contract. Machine-readable OpenAPI and runtime Zod schemas still require implementation and automated validation.

## 1. Conventions

- HTTPS JSON, auth cookies HttpOnly/Secure for Owner, CSRF protection for unsafe methods; Guest token/session is a scoped grant, not Owner auth.
- Requests support `Idempotency-Key` for creates and irreversible decisions, return trace/requestId (no secrets). Server checks tenant, rate limit, input schemas and ownership/grants.
- Status terminology `PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED | DISABLED` shared among API, UI, DB and tests.
- `reviewUrl` (share) ≠ `proxyPreviewUrl` (ephemeral capability) ≠ upstream origin. Do not expose raw upstream credentials/unsafe callback URLs.

## 2. Endpoints P0

| Method | Endpoint | Auth | Behavior |
| --- | --- | --- | --- |
| `POST` | `/api/projects` | Owner | Validate safe URL; **transaction create project + link + PROBING**; enqueue async probe |
| `GET` | `/api/projects/:id` | Owner | Project info + connection current status |
| `PATCH` | `/api/projects/:id` | Owner | Name/slug; URL change increments revision, invalidates proxy sessions, re-probes |
| `GET` | `/api/projects/:id/connection` | Owner | Status, lastProbe, sanitized error/capabilities |
| `POST` | `/api/projects/:id/connection/probe` | Owner | Rate-limited retry when appropriate; no domain proof |
| `GET` | `/api/projects/:id/review-link` | Owner | Return active URL using encrypted-at-rest token protected by server KMS; owner auth required |
| `POST` | `/api/projects/:id/review-link/rotate` | Owner | Revoke prior link/grants, create new token, return URL |
| `GET` | `/r/:shareToken` | Guest | Host review route, validate token, render status / review portal |
| `POST` | `/api/review-links/:shareToken/session` | Guest | Redeem grant; only READY returns ephemeral `proxyPreviewUrl` |
| `GET` | `/api/review-links/:shareToken/status` | Guest | Minimal status, no owner/internal diagnostics, throttled |
| `GET` | `/api/projects/:id/issues` | Owner/Guest VIEW | List issues with bounded search/page/status; scoped projection per §9 |
| `GET` | `/api/projects/:id/issues/:issueId` | Owner/Guest VIEW | Scoped issue, annotations, context and immutable proposal |
| `GET` | `/api/issues/:issueId/proposal` | Owner/Guest VIEW | Scoped saved proposal for explicit After replay; no authoring right |
| `POST` | `/api/issues` | Guest/Owner | Create issue with annotation+anchor atomically |
| `POST` | `/api/issues/:id/comments` | Guest/Owner | Thread reply according to grant |
| `PATCH` | `/api/issues/:id/status` | Owner/Editor | Enforce state machine; `IN_REVIEW` requires review summary |
| `POST` | `/api/issues/:id/approval-invitations` | Owner/Editor | Generate separate approval grant, expiry, scope |
| `POST` | `/api/approval-invitations/:token/decision` | Authorized approver | Approve or Request Changes, consume token and audit atomically |

**P0 choice:** store token verifier as a hash **and** recoverable encrypted `token_ciphertext` protected by application KMS/key vault. `GET /api/projects/:id/review-link` returns the active URL only to the authorized Owner, enabling **Copy Link anytime**. Do not store plaintext tokens or send them to logs; revoke/rotate invalidates old grant/sessions. Encryption at rest does not remove the need for token hashing and server authorization.

## 3. Create Project examples

Request:

```http
POST /api/projects
Authorization: Owner session
Idempotency-Key: 8a24a2d9-example
Content-Type: application/json

{"name":"ABC Shoes","websiteUrl":"https://shoes-demo.example/products?campaign=review"}
```

Response **201 Created** (target fetch *not* completed yet):

```json
{
  "project": {"id":"proj_01", "name":"ABC Shoes", "slug":"abc-shoes", "websiteUrl":"https://shoes-demo.example/products?campaign=review"},
  "connection": {"status":"PROBING", "revision":1},
  "reviewLink": {"url":"https://proofly.example/r/<opaque-token>", "permissions":["VIEW","COMMENT"]}
}
```

On unsafe/malformed URL return **422** `INVALID_WEBSITE_URL` or `PROXY_DESTINATION_BLOCKED` **before** creating project and **without** fetching target. On DB write failure return 5xx, not fake 201. For public HTTPS URLs with remote timeout after creation, update connection `TEMPORARY_ERROR` asynchronously; project/link remain.

## 4. Connection polling/probe examples

`GET /api/projects/proj_01/connection`:

```json
{"projectId":"proj_01", "revision":1, "status":"READY", "lastProbeAt":"2026-10-17T00:00:00Z", "capabilities":{"browse":true,"inspect":true,"comment":true},"error":null}
```

`POST /api/projects/:id/connection/probe` returns 202 with `PROBING` on accepted retry; 429 if throttled; 409 if another valid probe is already in progress. Status polling should back off and stop when terminal/disabled.

## 5. Guest session

`POST /api/review-links/:shareToken/session` when READY and share grant valid:

```json
{"guestSessionId":"gs_01", "expiresAt":"2026-10-17T01:00:00Z", "proxyPreviewUrl":"https://opaque.proofly-preview.example/", "capabilities":["BROWSE","INSPECT","COMMENT"]}
```

- PROBING → **409** `PROXY_PROBING` (guest sees Preparing).
- TEMPORARY_ERROR → **503** `PROXY_TEMPORARY_ERROR`.
- UNSUPPORTED → **422** `PROXY_UNSUPPORTED`.
- DISABLED → **410** `PROXY_DISABLED`.
- Revoked/expired share token → **403/410** `REVIEW_FORBIDDEN` / `REVIEW_LINK_EXPIRED`.

Host iframe ONLY to `proxyPreviewUrl`, never to `project.websiteUrl`. Preview origin verified in postMessage bridge, not implicitly trusted based on UI rendering.

## 6. Feedback + approval

`POST /api/issues` contains scoped project/session, `canonicalPageUrl`, text comment, `annotations[]` with `type: PIN|RECTANGLE|ELLIPSE|ARROW|PEN|HIGHLIGHT|TEXT_NOTE` and versioned anchor/geometry/viewport. Optional Inspect proposal/context follow §9. Server validates page/session/grant scope and rejects guessed other project IDs. Return 201 with persisted IDs/version. Retry uses idempotency key.

`PATCH /api/issues/:id/status` accepts `IN_PROGRESS`, `IN_REVIEW` (according to transitions). Only a valid decision on separate approval token can finalize `DONE` or `REOPENED` for P0. Decision `REQUEST_CHANGES` requires reason. DB transaction writes decision + history + audit and consumes invitation.

## 7. Review SDK message protocol

All messages contain `protocolVersion`, `proxySessionId`, `nonce`, `seq`, `type`, payload. Types: `HELLO`, `READY`, `MODE_CHANGED`, `ELEMENT_HOVERED`, `ELEMENT_SELECTED`, `ROUTE_CHANGED`, `ANCHOR_RESOLVED`, `ANCHOR_ORPHANED`, `ERROR`. Host commands: `SET_MODE`, `SELECT_PARENT`, `SELECT_CHILD`, `CLEAR_SELECTION`, `NAVIGATE_ALLOWED`, `HEALTH_PING`.

Host validates `event.origin`, `event.source === frame.contentWindow`, expected `proxySessionId`, nonce, schema, bounded size/seq before acting. Preview never gets privileged Owner/Guest auth token, and SDK message cannot authorize issue create.

## 8. Error codes (canonical)

`INVALID_WEBSITE_URL`, `PROXY_DESTINATION_BLOCKED`, `PROXY_PROBING`, `PROXY_TEMPORARY_ERROR`, `PROXY_UNSUPPORTED`, `PROXY_DISABLED`, `UPSTREAM_TIMEOUT`, `UPSTREAM_ERROR`, `REWRITE_UNSUPPORTED`, `UNSUPPORTED_CAPABILITY`, `SDK_HANDSHAKE_FAILED`, `PROXY_SESSION_EXPIRED`, `REVIEW_FORBIDDEN`, `REVIEW_LINK_EXPIRED`, `APPROVAL_FORBIDDEN`, `APPROVAL_INVITE_EXPIRED`, `APPROVAL_CONFLICT`, `INVALID_ANCHOR`, `RATE_LIMITED`.

No domain-verification endpoints/codes. Do not expose internal DNS, stack trace, token or upstream response bodies in generic guest error.

## 9. Inspect Studio v6 — expanded P0 design contract

Design only; runtime schemas/OpenAPI still require implementation. This section supersedes the earlier single TEXT_REPLACEMENT proposal shape. Base session examples above omit optional Inspect fields for brevity. Protocol/schema v2 must be negotiated, never silently interpreted as v1.

### Capabilities & commands

Negotiate `inspectFeatures`: smartSelection, computedStyles, boxModel, measureDistance, copyContext, inlineText, styleProposal, responsiveViewport, savedProposalPreview, plus `annotationTypes` supported by SDK and API. Missing/false disables the action. Capability means technical support, not authorization; authoring also requires COMMENT/Owner, saved After needs scoped read access. Each element can report unsupported despite a session-level capability.

Host commands: SELECT_SIBLING, READ_ELEMENT_DETAILS, MEASURE_ELEMENTS, BEGIN_INLINE_TEXT, COMMIT_INLINE_TEXT_DRAFT, CANCEL_INLINE_TEXT, PREVIEW_STYLE_PROPOSAL, PREVIEW_SAVED_PROPOSAL, RESET_PROPOSAL, SET_ANNOTATION_TOOL, SET_VIEWPORT. Events: ELEMENT_DETAILS, MEASUREMENT_UPDATED, INLINE_TEXT_DRAFT_CHANGED, ANNOTATION_DRAFT_CHANGED, PROPOSAL_PREVIEWED, PROPOSAL_CONFLICT, VIEWPORT_CHANGED. Existing envelope checks remain mandatory. Host keeps draft state in session memory; frame only gets bounded current context, no auth credential. Commit draft is not API Save. Shortcuts/IME and editor behavior follow INSPECT_STUDIO.

### Annotation schema v2

`type`: PIN, RECTANGLE, ELLIPSE, ARROW, PEN, HIGHLIGHT, TEXT_NOTE. `geometry` is a discriminated structure: point / box / two endpoints / polyline points; circle is ELLIPSE with equal width and height. HIGHLIGHT is a translucent region, not a text-range selector. `style` has validated color, stroke width and opacity; TEXT_NOTE has plain text.

Each annotation carries `anchorKind: ELEMENT | PAGE_REGION`, versioned anchor/context, `renderBasis: ORIGINAL | PROPOSAL`. A PROPOSAL-basis annotation belongs to the proposal in the same issue and is visible only while that exact After is applied; ORIGINAL-basis markup is shown with Before. Issues without a proposal accept only ORIGINAL. Never resolve original anchors from a patched DOM. See DOM_INSPECTOR §7 for geometry and page-region mismatch behavior.

### Issue creation extension

Existing project/session/page/comment/annotations fields remain. Optional fields:

```json
{
  "inspectContext": {
    "schemaVersion": 2,
    "connectionRevision": 1,
    "viewport": {"width": 1440, "height": 900, "dpr": 1},
    "selectedStyles": {"fontSize": "24px", "color": "rgb(23, 23, 23)"},
    "baselineFingerprint": "opaque-fingerprint"
  },
  "proposal": {
    "schemaVersion": 2,
    "targetAnchorIndex": 0,
    "operations": [
      {"type": "TEXT_REPLACEMENT", "before": "Everyday essentials.", "after": "Your everyday sneakers."},
      {"type": "STYLE_CHANGE", "property": "color", "before": {"type": "COLOR", "r": 23, "g": 23, "b": 23, "a": 1}, "after": {"type": "COLOR", "r": 49, "g": 46, "b": 129, "a": 1}}
    ],
    "reason": "Make the heading clearer."
  }
}
```

`targetAnchorIndex` references one submitted ELEMENT annotation anchor captured on the original page; an edit without drawing receives an implicit PIN anchor. One proposal target per issue in P0; all operations share its baseline. Markup-only issues need no proposal. Multiple text changes to the same text node/property in a draft are coalesced into one original-before/final-after operation. The text target context includes a validated text-node locator within the selected element; it is client-reported data, not server proof of DOM.

Style allowlist is INSPECT_STUDIO §5. Use property-specific typed validators: bounded RGBA, finite CSS-pixel lengths, unitless numeric values when applicable, enums for alignment/weight, and parsed font names from the available-font selection. No arbitrary CSS string, URL/import, HTML, JS or global selector. Original computed values that cannot be represented may be displayed but are not preview-editable in P0. Font source selection is not permission to fetch remote fonts.

Proposed server ceilings: decoded request 256 KiB; 50 annotations/issue; 2,048 points/PEN and 8,192 points total; 32 operations/proposal; 10,000 characters per before/after text and 2,000 per note. Coordinate values must be finite and within documented schema bounds; outside-element geometry is allowed within those bounds. Client shares these limits and reports them before submit. Treat all payload values as untrusted; render text safely and apply styles only through property validators.

Server checks active COMMENT/Owner permission, current READY session, connection revision, same project/page, anchor reference integrity, type capability, payload size and schema. Stale revision returns 409 INSPECT_CONTEXT_CONFLICT; malformed proposal 422 INVALID_PROPOSAL; malformed geometry INVALID_ANNOTATION; oversized payload 413 PAYLOAD_TOO_LARGE. Baseline fingerprint/styles are client context, not trusted source evidence or identity. Runtime baseline comparison is repeated in SDK before After; no claim the server can attest website DOM from the submitted values.

Save issue + all annotations + anchors + inspect context + proposal + operations in one idempotent transaction. Return 201 with IDs/version only after commit. The same idempotency key with different payload is a conflict, not a second issue. Read responses contain authorized original/proposed data after reload. All kinds appear in one Changes list backed by issues, not a second independently mutable record.

### Read and replay

`GET /api/projects/:id/issues` and `GET /api/projects/:id/issues/:issueId` permit Owner or a valid scoped VIEW session. Guest projection excludes owner/internal data; filters/pagination are bounded. `GET /api/issues/:issueId/proposal` returns the immutable proposal/context only after scoped issue-read checks. Requests never authorize by a guessed ID alone.

PREVIEW_SAVED_PROPOSAL uses only a proposal read through that authorized flow, then checks live route/revision, resolved original anchor, baseline text/style and viewport. Apply at most one proposal, label After, reset before browsing or replacing it. Context mismatch preserves readable historical diff but disallows patching. VIEW readers may replay saved After; they cannot author or submit. No upstream mutation endpoint, auto-DONE or approval from preview/save. P0 submitted proposals are immutable; edits create a new issue rather than replacing evidence reviewed under an old invitation.

New error codes above supplement §8. Offline drafts stay in host memory only; cannot display Saved or promise restoration after reload.

## 10. Full Portal P1 contracts to implement

[REVIEW_PORTAL_FULL_SPEC §12](REVIEW_PORTAL_FULL_SPEC.md) defines required extension operations for page listing, scoped assets/upload-finalize-read-revoke, image/link/alt proposal types, review rounds, activity projections and team management. These are planned contracts, not existing endpoints. Finalize versioned schemas, permission tests and storage lifecycle before enabling corresponding tabs. Record video uses explicit user-authorized capture and media attachment flow, not an event-replay API. P0 style validation now also covers typed border-width/style/color from INSPECT_STUDIO §5; reject negative/nonfinite width, unsupported enums and arbitrary CSS. Existing issue, session and approval boundaries remain authoritative.

## 11. Review Versions P0 extension

Collaboration P1 extension is specified in [REALTIME_COLLABORATION §7](REALTIME_COLLABORATION.md): scoped room join/presence/events, server target leases with fencing tokens, revisioned shared drafts and atomic draft-submit. Define transport/runtime schemas after spike; no existing endpoint implied. Private drafts are not automatically published; persisted events and presence have distinct delivery/retention. Reconnect/compare/version transitions recheck grants. App collaboration transport does not permit upstream WebSocket proxying.

[VERSIONING §8](VERSIONING.md) defines planned version list/read/create/edit/capture/publish/carry-forward/close/archive/compare endpoints. This P0 extension supersedes treating review rounds solely as P1. No runtime implementation is implied.

Project creation transaction now includes V1 DRAFT; response 201 adds `reviewVersion: {id, ordinal: 1, state: "DRAFT", baselineStatus: "PENDING"}` alongside immediate link/PROBING. Baseline capture follows proxy READY via reliable jobs, then auto-publishes V1. Status response includes version readiness; session is issued only when connection READY and current version IN_REVIEW/baseline READY. No additional owner wizard. Capture failure keeps project/link and returns version preparing/error with retry, not fabricated live availability.

Review sessions and issue/proposal mutation requests carry `reviewVersionId`; server validates grant, current version, allowed state, project/page/baseline context and session binding. List/read filters by authorized version; history read does not issue live sessions under an old label. Stale version writes return 409 VERSION_CONFLICT. `?version=` never authorizes access. A generic link resolves current at redeem; publish cannot silently retarget an existing session.

Approval invitations and decisions bind reviewVersionId, issue revision, baseline digest and relevant observed page context/time; detected drift or unverifiable context conflicts. Publish-new atomically closes prior open version and revokes pending old invitations; prior decisions remain immutable. Approval-read/grant paths must include version scope. Add VERSION_READ_ONLY, VERSION_FORBIDDEN, VERSION_BASELINE_NOT_READY, VERSION_BASELINE_CHANGED to errors. Review Versions schema changes must be version-negotiated explicitly; existing shorter examples above show only base fields, not a full post-extension response.
