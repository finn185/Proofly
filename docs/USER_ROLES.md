# Proofly — Roles, Grants & Permissions (v4)

[← README](../README.md) · [Flow](CREATE_PROJECT_FLOW.md)

## 1. Roles (P0/P1)

| Operation | Owner | Editor P1 | Viewer P1 | Guest via review link | Approver via invite |
| --- | --- | --- | --- | --- | --- |
| Create project with HTTPS URL | Yes | Delegated only | No | No | No |
| See status / retry connection | Yes | Delegated only | Read only | Minimal guest status | Minimal relevant status |
| Change project URL / rotate link | Yes | Delegated only | No | No | No |
| Browse/Inspect on READY site | Yes | Scoped | Scoped | `VIEW` grant | Scoped invitation |
| View saved proposal After / annotations | Scoped issue read | Scoped issue read | Scoped issue read | `VIEW` + issue access | Scoped invitation + issue access |
| Draw / inline-edit / style-preview / submit proposal | Yes | Scoped | No by default | `COMMENT` grant | Only if explicitly allowed |
| Create issue/comment | Yes | Scoped | No by default | `COMMENT` grant | Only if explicitly allowed |
| Change issue state / assignment | Yes | Scoped | No | No | No |
| Issue Approve/Request Changes | Only when issued separate approver grant | Only with separate grant | Only with separate grant | **No from share link alone** | Yes, scoped active grant |
| Read internal notes, cross-project data | Own workspace only | Scoped | Scoped/read | No | No |
| Archive/delete project | Yes | No by default | No | No | No |

## 2. Share links

Version permissions follow [VERSIONING §7](VERSIONING.md): Owner manages create/publish/close/archive/carry-forward; Editor needs explicit delegation. Guest/Viewer read only versions granted, COMMENT only current IN_REVIEW, and history is not unlocked by a query parameter. Version selector/counts are server-filtered. Approval needs separate invitation bound to reviewVersionId + issue revision + baseline; membership never substitutes. New published version revokes pending old-version invitations, preserving old decisions.

- Creation of project automatically creates default `VIEW + COMMENT` review link; opaque random token with server-stored hash plus encrypted token ciphertext for Owner re-copy, revocable, optional expiry, no username or password required for guest.
- Link is copyable immediately and later by authenticated Owner even if proxy `PROBING`; guest gets informative status until ready. Link does not convey Owner auth, project edit permission or approval permission.
- Anonymous Guest enters display name before posting; two Guests using same name remain different principals. Guest identity/grant is never trusted solely because name matches invited approver.
- Revocation/rotation invalidates sessions, no continued access via prior token/preview URL.

## 3. Approval security

Inspect Studio v6 shares issue grants. VIEW may explicitly render saved After of an accessible issue, but cannot author/submit changes. Preview commands cannot grant backend mutation privileges. Saving a proposal, viewing After or keeping a local draft never authorizes approval or modifies the upstream website.

Owner issues a dedicated `approval_invitation` for a specified issue and revision; link has separate random/hashed token, TTL, optional one-time use and explicit identity/challenge policy. Server validates invite, issue state, revision and replay protection before committing final decision. Invite must not be embedded in generic public review link.

## 4. Site URL policy is not manual verification

Owner does **not** prove domain ownership through DNS/TXT/file/script. System validates syntactic/safe HTTPS URL automatically and enforces public egress restrictions on every request; creator must acknowledge they have rights to review site and abuse reports can disable access. Such creator assertion is not equivalent to verified owner identity.

## 5. Implementation invariants

Live collaboration per REALTIME_COLLABORATION: VIEW sees authorized presence/feedback; COMMENT can author authorized shared drafts; People role/invite controls require Owner/delegation. Cursor/display name never proves identity. Internal draft/event content must be filtered per recipient including reconnect snapshots. Follow does not expand version/page grants. Shared-target write requires current lease/fencing token + expected draft revision; private drafts are not broadcast. Version publish/revoke removes old-scope write rights.

No admin rights based on the `projectId`, `slug`, `url` or SDK-provided data alone. Every mutation uses server-side project membership or guest/approval grant. Short-lived proxy sessions re-check READY, revision and disabled state. Approval event is transaction + audit, never just a UI status update.
