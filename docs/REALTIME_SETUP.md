# Realtime collaboration setup

The review canvas now persists feedback, replies, pin positions, markups, and saved text edits. Workspace lists subscribe to project, membership, issue, and reply changes. Presence uses a private, project-scoped channel. Database reads remain subject to RLS; client broadcasts are not accepted as saved data.

## Apply the database change

Apply `supabase/migrations/20261019160000_realtime_collaboration.sql` to the Supabase database used by `VITE_SUPABASE_URL`, using the Supabase SQL editor or your database deployment connection. It depends on the existing core schema and `20261019120000_review_link_access.sql` access helpers.

Apply this new migration only to an existing installation. Do not replay the old core-schema/reset files: those files drop existing tables. The new migration adds two tables, guarded mutation functions, reply-update permission under the existing review-access policy, private presence policies, and the Realtime publication entries. It does not reset existing project data.

Deploy the frontend and preview gateway together because the text-edit bridge and host now exchange saved text proposals. No service-role credential belongs in frontend environment variables. This repository currently provides only the public frontend Supabase credentials; production migration deployment requires database administration access.

## Saved changes and concurrent editing

- Every review mutation is acknowledged by the database before it enters history. Feedback plus its initial attachment reply are saved in one transaction.
- Updates compare only the edited fields against their starting values. Independent edits coexist. An outdated edit of the same field fails without replacing the newer value. Text and reply editors retain the unsaved draft.
- Undo/redo sends inverse operations with the same conflict checks. It does not replace the whole issue list. Deleting an issue checks for newly added replies and rolls back the batch on conflict.
- Standalone markups are saved after a gesture finishes. Their gesture baseline is retained so a remote change during dragging is not silently overwritten.
- Website text edits are saved on blur or when leaving text-edit mode. Escape cancels. Proposals are scoped by project, version, page, and selector, and replay only against matching original text. They modify the review preview, not the upstream website. Concurrent keystrokes are not merged.
- Reactions update one reviewer atomically while retaining other reactions, device information, and file attachments. Authenticated reviewer IDs distinguish identical display names; guests get a per-tab identity.
- Reconnect, focus, and returning online reload authoritative snapshots. Reads are serialized and invalidated when newer updates arrive. A visible-tab refresh every ten seconds also recovers missed events. Offline writes fail visibly instead of being shown as saved.
- Draft comment text stays local. Shared live cursors, typing indicators, follow mode, and edit leases remain separate work described in `REALTIME_COLLABORATION.md`.

## Verification performed locally

Type checking, the production build, gateway JavaScript syntax, and the migration on isolated PostgreSQL were checked. The database functions were exercised in rolled-back transactions, including field updates, attachments with reactions, markup/text persistence, and rejection of stale writes. No test files or suites were added.

The isolated database validates SQL and RLS behavior, not Supabase's hosted WebSocket service. Two authenticated browser sessions against the deployed Supabase project still require verification after applying the migration.

References: [Supabase Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) and [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization).
