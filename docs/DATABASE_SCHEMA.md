# Proofly — Canonical Logical Database Model (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md) · [API](API_SPEC.md)

> Logical schema + invariants; **not** a validated Prisma migration. Pick actual ORM/database on deployment spike. Field names/types can be concretized, but statuses and authorization invariants must survive.

## 1. Canonical enums

- `connection_mode`: only `LIVE_REVERSE_PROXY` (may omit column if no other values).
- `connection_status`: `PROBING | READY | TEMPORARY_ERROR | UNSUPPORTED | DISABLED`.
- `issue_status`: `NEW | IN_PROGRESS | IN_REVIEW | DONE | REOPENED`.
- `annotation_type`: `PIN | RECTANGLE | ELLIPSE | ARROW | PEN | HIGHLIGHT | TEXT_NOTE` (P0 v6).
- `annotation_anchor_kind`: `ELEMENT | PAGE_REGION`; `render_basis`: `ORIGINAL | PROPOSAL`.
- `proposal_operation_type`: `TEXT_REPLACEMENT | STYLE_CHANGE` (P0 v6).
- `anchor_resolution`: `RESOLVED | AMBIGUOUS | ORPHANED`.
- `review_permission`: `VIEW | COMMENT` (approval is a different grant).
- No `PENDING_VERIFICATION`, `DOMAIN_NOT_VERIFIED`, `SCREENSHOT_ONLY`, or `DIRECT_IFRAME`.

## 2. Required entities

| Table | Mandatory fields (logical) | Constraints / purpose |
| --- | --- | --- |
| `users` | id, email, name, auth_provider_id, created_at | Unique email, safe auth implementation |
| `workspaces` | id, owner_id, name | All projects tenant scoped |
| `workspace_members` (P1) | workspace_id, user_id, role | Unique pair, RBAC |
| `projects` | id, workspace_id, owner_id, name, slug, input_url, upstream_origin, entry_path_query, archived_at, created_at, updated_at | Unique `(workspace_id,slug)`; URL storage sanitized, project can exist even when not READY |
| `proxy_connections` | id, project_id, status, revision, sdk_version, probe_result_json, last_probe_at, status_changed_at | Unique one active/project; initial `PROBING`; no `verified_domain` flags |
| `probe_jobs` or `outbox_events` | id, connection_id, revision, type, status, attempts, next_run_at | Reliable/idempotent dispatch after DB commit; stale revision discarded |
| `review_links` | id, project_id, token_hash, token_ciphertext, permission_scope, enabled, expires_at, created_at, rotated_at | Token high entropy; hash for validation, recoverable KMS-encrypted token for owner Copy Link anytime; never log plaintext token; link created in project transaction |
| `guest_sessions` | id, project_id, review_link_id, expiry, revoked_at, display_name nullable | Session scoped to share grant, no approval privilege |
| `proxy_sessions` | id, connection_id, revision, guest_session_id, opaque_host_hash, expires_at, revoked_at | Only READY and matching revision when serving; host mapping server-only |
| `project_pages` | id, project_id, canonical_page_url, pathname, title, last_seen_at | Unique project+canonical route/key; query normalized per policy |
| `issues` | id, project_id, page_id, creator_principal, title, body, status, priority, version, created_at, updated_at | Scope, status state machine, optimistic locking |
| `annotations` | id, issue_id, schema_version, type, anchor_kind, render_basis, proposal_id nullable, geometry_json, style_json, note_text nullable, z_index | Many per issue; geometry discriminated by type, note plain text; PROPOSAL basis references same-issue proposal |
| `anchors` | id, annotation_id, page_url, selector_json, fingerprint_json, viewport_json, offset_json, fallback_geometry_json, resolution_status | JSON schema version; no sensitive input values |
| `comments` | id, issue_id, author_principal, body, created_at, edited_at, visibility | Guest/internal visibility explicit; audit delete/edit |
| `issue_histories` | id, issue_id, from_status, to_status, actor, reason, created_at | Append-only-style history |
| `approval_invitations` | id, issue_id, token_hash, reviewer_scope, expiry, revoked_at, consumed_at | Independent token, scope to issue/version, replay-safe |
| `approval_decisions` | id, invitation_id, issue_id, revision_scope, decision, reason, actor, created_at | Transactional state change + audit, unique single final outcome |
| `audit_logs` | id, workspace_id, project_id, actor, action, object_id, details_json, created_at | No secrets/tokens in payload |
| `evidence` (P1) | id, issue_id, storage_key, capture_at, privacy_status | Not a review mode |

## 3. Create project transaction (must be atomic)

1. Business API validates URL grammar/policy without fetching upstream network.
2. DB transaction inserts `project`, `proxy_connection(status=PROBING,revision=1)`, first `review_link(token_hash)`, initial `review_version(V1,DRAFT,baseline=PENDING)` and `outbox_event(PROBE_REQUESTED,revision=1)`; baseline capture/initial publication follow READY per VERSIONING.
3. Commit once; API returns 201 with project IDs/status and share URL. Store only token hash plus encrypted token ciphertext; authorized Owner may retrieve URL later for Copy Link. Never log plaintext token.
4. Outbox consumer asynchronously probes; result applied only with compare-and-swap `revision` matching current project/connection. If worker crashes, retries safely; no creation rollback from upstream timeout.
5. If requested URL violates policy: reject before transaction; no project, no upstream fetch.

## 4. State & authorization invariants

- Only `READY` may create new `proxy_session`; runtime GET again checks connection revision + status + grant. A stale session becomes invalid after URL edit, project disable or token revoke.
- Project URL update increments `revision`, changes status to `PROBING`, invalidates sessions and enqueues a new job atomically; historical anchors and issues keep original canonical_page_url and do not rewrite history.
- Issue mutation validates project membership/guest grant; Guest cannot view internal-only comments or other projects.
- Approval requires an active `approval_invitation` and atomic compare-and-swap issue state `IN_REVIEW` to `DONE/REOPENED`, with `approval_decision` and `audit_log` in one transaction. Duplicate/replayed token must not create multiple final decisions.
- Slug is presentation, token is capability. Slug changes must not grant access or leak old project.

## 5. Index & retention checklist

Indexes: workspace_id+slug, connection_id+revision, review_links(token_hash), guest_sessions expiry, proxy_sessions opaque host hash and expiry, issues project+status+page, annotations issue, history issue+created_at, invitations token_hash+expiry. Jobs use lock/retry/lease and DLQ; storage lifecycle for deleted projects, evidence and audit documented before production. No mandatory human domain verification.

## 6. Inspect Studio v6 — expanded P0 logical design

Not an implemented migration. Add:

| Table | Fields | Invariants |
| --- | --- | --- |
| `issue_inspect_contexts` | issue_id, schema_version, connection_revision, viewport_json, selected_styles_json, baseline_fingerprint | One optional context per issue; bounded allowlisted style values; historical client-reported context, no form values or DOM dump |
| `issue_proposals` | id, issue_id, target_anchor_id, schema_version, reason, created_by, created_at | One proposal/issue in P0; target is same-issue ELEMENT anchor captured on original page; baseline immutable |
| `proposal_operations` | id, proposal_id, ordinal, operation_type, property nullable, text_node_locator_json nullable, before_value_json, after_value_json | TEXT_REPLACEMENT plain text or STYLE_CHANGE typed values from allowlist; unique property/text target per proposal; bounded operation count |

Creation of issue/annotations/anchors/context/proposal/operations is one idempotent transaction. Insert original anchor, then proposal, then assign any same-issue annotation proposal references before commit; enforce cross-table scope. Authorization follows issue project/page/grant; no independent public proposal access. VIEW can read saved After, COMMENT/Owner can create. Scope reads and retention/deletion to parent issue; add indexes on proposal issue_id and operations proposal_id+ordinal. Changes is a view of scoped issues, not a separate writable duplicate.

No separate approval status: issue lifecycle and invitation revision remain authoritative. Submitted proposals are immutable in P0; editing creates a new issue rather than overwriting historical before/after. Unsubmitted drafts stay in session memory, not Saved records. PAGE_REGION stores viewport/document/page fingerprint and discloses mismatch; no semantic element reattachment claim. Annotation PROPOSAL render basis is applied only with its own proposal, never silently on Before. Schema v1 must be migrated explicitly if any implementation exists; do not guess-convert persisted data. See API_SPEC §9.

## 7. Full Portal P1 data planning

Priority extension: [REALTIME_COLLABORATION §7](REALTIME_COLLABORATION.md) adds shared_review_drafts, durable collaboration events/outbox and TTL/fenced target leases; presence stays ephemeral. Draft visibility inherits scope; submit transaction creates one issue/proposal and marks the draft submitted with idempotency. Existing session-private drafts remain local. Assets library/image replacement is deferred; media attachments remain separate.

Required logical extensions are defined in [REVIEW_PORTAL_FULL_SPEC §12](REVIEW_PORTAL_FULL_SPEC.md): scoped media assets with processing/visibility/retention and reference records; review rounds with optional evidence and issue revision references; page health timestamps; membership invitations and assignments/mentions. Activity is an authorized projection of stored events, not an independent source of truth. Video is a media attachment, not stored click/scroll/action replay. Image/link/alt operations require a new explicit proposal schema version, not reinterpretation of existing text/style JSON. Final DB migrations and runtime API validators remain unimplemented.

## 8. Review Versions — required P0 extension

VERSIONING §8 now defines `review_versions`, `version_pages`, `version_required_issues`, version observations and baseline manifest. Review rounds are these version records, not a second P1 lifecycle. `projects.current_review_version_id` changes only in publish transaction; unique (project_id, ordinal), same-project foreign keys and CAS prevent concurrent duplicate/current versions. First V1 is created before 201, then auto-published after valid capture.

Required additions to existing logical tables: `issues.review_version_id`, optional `issues.source_issue_id`; guest/proxy sessions `review_version_id`; review-link grants authorized version scope; approval invitations/decisions explicit `review_version_id`, baseline digest and observed context/time alongside issue revision. Proposals/annotations/comments/media inherit the owning issue version; version reference must not be inferred from current project at read time. Page observations and evidence include explicit version/viewport/time/coverage.

Published baseline/title/notes immutable; issue events and detected-drift observations append without replacing capture data. Carry-forward creates new issue/proposal/anchor records with lineage and NEW state, never moves originals or copies approval grants. Close/archive retain decisions and historical context. Existing shorter entity table above is augmented by this section; actual migration and constraints remain unimplemented. A migration must map existing issues to an explicit V1 without inventing earlier history.
