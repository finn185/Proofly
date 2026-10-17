# Proofly — Acceptance Tests & Release Gates (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md) · [Proxy](PROXY_ENGINE.md)

> **Test status:** ALL `NOT_RUN` until executed. Test ID in file is contract reference, not proof. Critical PASS must be collected on the **same published build** intended for demo/release.

## 1. URL / Create / Share E2E (critical)

| ID | Test | Expected result |
| --- | --- | --- |
| `T-CREATE-01` | Owner enters supported public HTTPS target URL + name, clicks Create | 201, DB project+connection `PROBING`+review link, UI shows Copy Link immediately |
| `T-CREATE-02` | Probe intentionally delayed (test gateway fixture) | Create 201 does not block on upstream response; link shareable; guest Preparing |
| `T-CREATE-03` | Website times out after project create | Project/link persist; connection `TEMPORARY_ERROR`; Retry works |
| `T-CREATE-04` | URL invalid scheme, malformed, userinfo, localhost, private IP literal, metadata address | 422/no project/no outbound fetch |
| `T-CREATE-05` | Double click Create with same Idempotency-Key | One project and one initial review link, same 201 response |
| `T-CREATE-06` | Async worker crash after DB commit | Outbox retries, not stuck forever PROBING; no duplicate project |
| `T-CREATE-07` | Owner changes upstream URL during running old probe | Revision increment + old sessions revoked; stale result cannot mark new target READY |
| `T-CREATE-08` | Owner rotates share link | Old link invalid, new link valid, no accidental approval right |
| `T-CREATE-09` | Guest opens link before readiness | Meaningful Preparing; no iframe original URL, no screenshot fallback |
| `T-CREATE-10` | No DNS TXT, no /.well-known file, no SDK installation | Owner can create project/link and begin public-site probe without any challenge |

## 2. Live Reverse Proxy / SDK (critical)

| ID | Test | Expected result |
| --- | --- | --- |
| `T-PROXY-01` | Controlled HTTPS Demo Store public origin, 2 internal routes | Proxy HTML/CSS/JS/images through preview origin; no raw target iframe |
| `T-PROXY-02` | Page navigation, safe GET links, refresh/back, entry URL with path/query | Maintains correct gateway scope and canonical upstream route |
| `T-PROXY-03` | SDK injection handshake | Valid source/origin/session/nonce/version; tools enabled only when ready |
| `T-PROXY-04` | Missing script, incompatible dynamic APIs, Service Worker dependency | UNSUPPORTED with diagnostic, no simulated preview |
| `T-PROXY-05` | Upstream 5xx/timeouts/runtime failure | `TEMPORARY_ERROR`, disable context-dependent interactions |
| `T-PROXY-06` | Blocked form POST/payment/login, unsafe external navigation | No side effects or credential forwarding; clear UI limitation |
| `T-PROXY-07` | Revoked/expired proxy session | Preview denied even if stale iframe URL retained |
| `T-PROXY-08` | Connection status/revision changes mid-session | New requests fail safely; client reconnect/status UX truthful |

## 3. Inspector & Anchoring

| ID | Test | Expected result |
| --- | --- | --- |
| `T-DOM-01` | Hover button with scroll | Precise highlight on live proxied DOM |
| `T-DOM-02` | Select parent/card/section, child/breadcrumb | Correct selection events/coordinates |
| `T-DOM-03` | Create pin + rectangle, submit comment, reload | DB issue, annotation and anchor preserved on correct page |
| `T-DOM-04` | UI responsive/layout shifts, sticky elements | Anchors track supported changes without incorrect auto-attach |
| `T-DOM-05` | Delete or duplicate target node after deploy | `AMBIGUOUS` or `ORPHANED`, not wrong button |
| `T-DOM-06` | Input password field, form values | Never captured, uploaded or included in logs |
| `T-DOM-07` | Unsupported nested cross-origin iframe / closed Shadow DOM | Clear capability limitation, no invented element context |
| `T-DOM-08` | Proxy not READY/session expired | Inspect/Comment blocked, no issue created on dead preview |

### Inspect Studio — expanded P0 gates (all NOT_RUN)

| ID | Test | Expected result |
| --- | --- | --- |
| `T-INSPECT-01` | Parent/child/sibling and keyboard selection; typing in composer | Correct node/breadcrumb; shortcuts do not intercept text entry |
| `T-INSPECT-02` | Known fixture styles and box model; scroll/zoom; transformed geometry | Correct computed values and CSS-pixel measurements, explicit rendered-vs-CSS distinction and unsupported/approximate limits |
| `T-INSPECT-03` | Measure A/B edges, overlapping elements, resize | Correct distance/overlap labels, no stale overlay or cross-route measurement |
| `T-INSPECT-04` | Edit text at original position on canvas, partial text selection, Vietnamese IME, paste, undo/redo, Enter/Escape, Browse | Caret editing works without sidebar input; plain text/leaf markup preserved; composition never submits; original baseline retained; preview reset and no upstream mutation |
| `T-INSPECT-05` | Nested text, input/contenteditable, script payload and oversized payload | Unsupported targets rejected; no HTML/JS execution; no form values captured; bounded schema validation |
| `T-INSPECT-06` | Submit text + style operations and markup, retry/reload; failure midway | Single atomic issue/anchors/context/proposal/operations with original baseline; no partial save or duplicates; failure retains session draft; server-read restores saved data safely |
| `T-INSPECT-07` | VIEW-only submit attempt, forged context, expired session, wrong revision | Server denies writes independent of UI; no elevated grant or implicit approval |
| `T-INSPECT-08` | Framework replaces node, route change, connection loss, copy context | Conflict locks preview until reselect; draft not applied to other route; no false Saved; copy is bounded/sanitized and reflects original or labeled proposal |
| `T-INSPECT-09` | Circle/ellipse/rectangle/arrow/pen/highlight/note/pin creation, selection, move/resize, duplicate/delete, color/stroke/opacity and undo/redo | Correct discriminated geometry, tools exclusive, no upstream click; shape/thread persists and reopens on correct page |
| `T-INSPECT-10` | Scroll/zoom/nested scroll/viewport change with ELEMENT and PAGE_REGION shapes; NaN/huge coords/too many points/raw SVG/HTML | Element geometry follows trusted anchor; page-region context mismatch disclosed; invalid/oversized payload rejected by server; note text never executed |
| `T-INSPECT-11` | Change every supported style type; unsupported value, URL/import/font request, reset; upstream value changes during preview | Only allowlisted typed properties applied locally; no extra network/source mutation; original values retained; conditional rollback preserves newer DOM changes |
| `T-INSPECT-12` | Preset/custom viewport, drag resize, display zoom, recorded width; open/close Tools/Feedback/Changes | Viewport controls change real CSS width; edge tabs/panels do not resize iframe, change breakpoint or drift anchors; viewport separate from display zoom; draft kept |
| `T-INSPECT-13` | Another authorized VIEW guest opens saved proposal and toggles After; tries authoring; another project guesses ID | Scoped read permits read-only After, authoring denied; other-project/internal data unavailable; no approval privilege |
| `T-INSPECT-14` | Apply saved After after baseline/route/revision change, switch between proposals | Conflict blocks patch but historical diff remains readable; only one proposal active; no implicit stacking or applying to wrong node |
| `T-INSPECT-15` | Changes filters, Keep vs Send/reload warning, copy handoff, missing capability; toggle/X/Escape, panel edge switch, small-screen sheet | Correct draft/Saved states; one large panel at a time, collapsed by default; toggle keeps draft/selection; Escape prioritizes active editor; focus returns to trigger; hidden controls not focusable; inline edit works with panels closed; no fake completion |
| `T-INSPECT-16` | Draw on Original and After, toggle basis, reload saved proposal | Markup linked to correct basis/proposal; hidden-markup count clear; original anchors captured before patch; no After-only shapes misplaced on original page |

All T-INSPECT-01..16 are required P0 v6 acceptance gates. P1 image/link/reference/video/review-rounds and visual checks require additional capability/security tests before release; unimplemented tools are not presented as working features.

### Review Versions P0 — all NOT_RUN

| ID | Test / expected result |
| --- | --- |
| `T-VERSION-01` | Create project with slow upstream: 201/link and V1 DRAFT atomic; after READY capture baseline and auto-publish once. Lost/stale/failed job retains project and retries honestly; no extra wizard |
| `T-VERSION-02` | Concurrent draft/create/publish requests: unique ordinals, idempotent capture and one current version; stale connection/current CAS rejected; new publish closes old open version and revokes pending old invites |
| `T-VERSION-03` | Switch V1/V2 with draft and saved pins/proposals: explicit draft handling/reset, version-filtered data; stale session submission rejected, no cross-version leakage |
| `T-VERSION-04` | Guest queries ungranted historical version or compare pair: denied/filtered counts; version parameter grants nothing; default link resolves current only on redeem |
| `T-VERSION-05` | Carry-forward selected unresolved issues with retry: NEW copies and lineage, unchanged originals, no copied approvals/replies pretending new; unresolved anchors disclosed, visibility enforced |
| `T-VERSION-06` | Open history after live deploy: read-only old context, no current iframe under V1; missing evidence explicit. Metadata compare labels scope, never fake pixel diff or website restore |
| `T-VERSION-07` | Approve wrong version/issue revision/baseline, detected drift, stale invitation: reject. Valid scoped observation recorded; V1 decision never approves V2; empty required set not Approved |
| `T-VERSION-08` | Version dropdown/tab, capture pending/error, publish/close/archive, current/history labels: preserve baseline/audit, no source rollback, correct permissions and four-tab P0 rail |

These complement existing P0 gates; P1 visual comparison requires actual evidence fixtures and does not defer the version lifecycle.

## 4. Feedback / Approval / DB

### Full Portal prompt coverage — all NOT_RUN

These complement T-INSPECT, not replace them. P0 checks gate core release; P1 checks gate the corresponding extension when implemented.

| ID | Phase | Test / expected result |
| --- | --- | --- |
| `T-PORTAL-01` | P0 + P1 variants | Core rail Tools/Feedback/Changes/Versions; full adds Pages/Activity. No Properties/Assets/Compare/Team edge tab; Style contextual, Compare header, People avatars. Horizontal readable labels, active states/meaningful badges, overflow/mobile and focus; one overlay, unchanged iframe width/draft |
| `T-PORTAL-02` | P0 | Properties border width/style/color preview, copy/reset and save/reload roundtrip; invalid typed values rejected, no upstream write; Share management denied to Guest |
| `T-PORTAL-03` | P1 | Pages search/scoped counts/health timestamps and open recorded viewport; no cross-project access, unsupported route or stale health falsely marked live |
| `T-PORTAL-04` | Deferred | Assets upload/select/replacement/fit/position/dimensions and image Before/After; processing failure/retry/referenced deletion; no unauthorized media read or arbitrary URL fetch. Not current UI/collaboration release blocker |
| `T-PORTAL-05` | P1 | Link/alt typed proposal save/read with baseline; no automatic navigation/fetch; unknown proposal versions rejected, source unchanged |
| `T-PORTAL-06` | P1 | Compare reference opacity/alignment/reset, review round selection and missing evidence; live/reference/proposal/history distinct, no screenshot fallback |
| `T-PORTAL-07` | P1 | Activity filters person/page/round and pagination; real actor/time; internal events/content/counts not leaked through Guest projections |
| `T-PORTAL-08` | P1 | Team invite/expiry/revoke/roles, assignment/mentions, Feedback attachments/internal/public visibility; membership alone cannot approve; separate invitation revision/decision validated |
| `T-PORTAL-09` | P1 | Record consent denied/unsupported/mic missing, successful capture, visible timer/Stop, browser track end; no silent capture, media tracks stop; local preview/discard/re-record before Send |
| `T-PORTAL-10` | P1 | Video explicit Send, limits/progress/retry/cancel, issue attachment/read/revoke; no upload before Send, no duplicate/orphan Saved issue, visibility enforced, failed upload retains recoverable draft |

### Live collaboration P1 — all NOT_RUN

| ID | Acceptance |
| --- | --- |
| `T-COLLAB-01` | Two authorized sessions see avatars/online-idle-reconnecting and cursors; TTL removes stale presence; different page/version/viewport yields honest markers, no misplaced cursor or data leak |
| `T-COLLAB-02` | Remote selection/edit/typing indicators do not change local selection or expose private draft text; overlay does not click website or block unrelated input |
| `T-COLLAB-03` | Saved feedback/reply/status updates delivered with durable sequence/dedup; reconnect snapshot + replay produces correct state and filtered internal visibility; offline unsent never labeled Saved |
| `T-COLLAB-04` | Different targets edited concurrently; same shared target lease/CAS rejects second writer and expired fencing token; loser can keep local or create separate proposal; undo does not erase others |
| `T-COLLAB-05` | Opt-in shared draft visible only in scope; ghost preview not auto-applied; submit retry creates one issue + marks draft submitted atomically; draft synced distinct from feedback submitted |
| `T-COLLAB-06` | Follow handles local draft first, allowed page/version/scroll only; own interaction/Stop ends follow, viewport unchanged unless Match viewport chosen; no automatic clicks/form submits |
| `T-COLLAB-07` | Revoke grant/publish V3/disconnect invalidates stale leases/writes; room rejoin rechecks permissions and baseline; local draft retained for explicit conflict resolution, never auto-reapplied to new version |
| `T-COLLAB-08` | Forged cursor/room/lease events, flooding and unauthorized internal snapshot/read rejected or bounded; credentials absent from upstream frame; stale presence never grants mutation/approval permission |

P1 collaboration passes these before claiming complete. Exact transport and performance envelope require implementation validation. Same-text CRDT/OT merge and deferred Assets are not claimed by these gates.

### Feedback / Approval / DB regression

| ID | Test | Expected result |
| --- | --- | --- |
| `T-DB-01` | Create project transaction crashes mid-write | No partial project/link/outbox |
| `T-DB-02` | Guest saves issue+annotation and reloads | Same project/page/anchor; idempotent retries |
| `T-DB-03` | Cross-tenant project/issue ID spoofing | 403/404 without data leak |
| `T-DB-04` | Concurrent issue status updates | Valid transition only, audit preserved |
| `T-AUTH-01` | Guest link VIEW/COMMENT not approval | Guest can comment but cannot approve |
| `T-AUTH-02` | Correct approval token/revision | Atomic approve→DONE or request changes→REOPENED with reason |
| `T-AUTH-03` | Expired/revoked/replayed approval token | Denied; no duplicate decision |
| `T-AUTH-04` | SDK sends forged owner/grant claims | Backend rejects unauthorized mutation |

## 5. Security regression (critical)

| ID | Test | Expected result |
| --- | --- | --- |
| `T-SEC-01` | Private IPv4/IPv6, DNS rebinding, metadata IP in controlled test network | No outbound forbidden packets at firewall/connect |
| `T-SEC-02` | Unsafe 30x redirect/resource with alternate host | Every hop revalidated; no open proxy |
| `T-SEC-03` | `postMessage` forged origin/source/session/nonce | Host ignores forged events |
| `T-SEC-04` | Hostile JS inside preview frame | Cannot read Proofly app cookies, admin APIs, storage or DOM |
| `T-SEC-05` | Proxy sessions, share tokens, approval tokens in logs/referrer | No sensitive raw tokens or target credentials leaked |
| `T-SEC-06` | Decompression bomb, excessive redirects, concurrency, repeated probes | Enforced size/time/rate/egress limits |
| `T-SEC-07` | User does not own a domain but has public URL | No domain-ownership challenge, yet all URL/session/network restrictions still enforced |

## 6. Published E2E run

`Owner creates public URL project → 201 link immediately → guest opens link while PROBING → READY → Browse 2 routes → Inspect circle/arrow on product → Inline edit heading + style preview → Before/After at mobile viewport → Submit/reload issue → second authorized guest views saved After → Owner fixes upstream → stale proposal conflict disclosed → Owner submits for review → Authorized Approver requests changes/approves → audit`.

Evidence required: test ID, build SHA, target origin (safe demo), published URL, timestamp, browser, expected/actual, PASS/FAIL, sanitized log. **No screenshot-based preview used in test pass criteria.**

## 7. GO / NO-GO

`GO` only when all P0 critical tests PASS on published deployment and owner signs off. `NO-GO` for any critical FAIL/BLOCKED/NOT_RUN, SSRF, token replay, preview-origin isolation failure, inability to publish gateway, or fake READY. Target-specific UNSUPPORTED is allowed only when product truthfully reports it and P0 supported demo tests pass.
