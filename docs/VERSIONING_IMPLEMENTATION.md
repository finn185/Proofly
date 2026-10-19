# Version review — code and manual rollout

Updated 19 October 2026. The implementation uses Supabase RPCs and row policies, the existing Node gateway, and the review workspace. The production database has **not** been migrated by this change. Runtime/end-to-end verification is deferred at the owner's request.

## Apply the database changes manually

On the existing Proofly database, apply these **three new files in order**, each as its own transaction:

1. `supabase/migrations/20261019180000_review_version_lifecycle.sql`
2. `supabase/migrations/20261019181000_version_review_grants.sql`
3. `supabase/migrations/20261019182000_version_observations_approvals.sql`

Prerequisites are the current core schema, RLS recursion fix, review-link access functions, and `20261019160000_realtime_collaboration.sql`. These three additions do not drop the existing project/feedback tables. Do not rerun the old core-schema reset or the duplicate historical migration files to install this feature.

The first migration assigns existing unversioned feedback/proposals and the old `v1` text edits/markups to each project's real V1 UUID. Existing reviewed routes are included in the legacy baseline scope. It queues initial baseline capture for existing open milestones. Old decisions remain stored; legacy pending invitations without a version baseline/revision are expired because their scope cannot be proved.

## Configure the backend worker

Set these variables **on the Node gateway server**:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
```

Keep the service role key out of frontend hosting/build variables and never prefix it with `VITE_`. The frontend continues to use `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the same database.

The worker starts with `npm start`. Local `npm run dev` and `npm run preview` also load the worker through the gateway plugin and can read the server variables from the local ignored `.env`. A static `dist/` deployment alone does not process captures. If the key is missing, the UI remains in Preparing/Pending; it does not fabricate a successful baseline.

Jobs live in the database, with leases, bounded requests and retry scheduling. Multiple gateway replicas can claim separate jobs. Interrupted work becomes available after its lease expires. Capture failures retry up to three completed attempts; owners can use Retry capture after addressing the cause.

## Implemented behavior

- Creating a project atomically creates V1 Draft, the entry-page record and its capture job. The worker validates the safe gateway rewrite, captures the baseline, records connection readiness and auto-publishes V1 once.
- Owners of the project or its workspace create V2+ drafts with a title, notes and up to 20 known project routes. Visiting a route through the live preview registers it for an owner; the server validates each selected route again during capture.
- Draft edits use a revision check. Page-scope changes invalidate the draft baseline and reschedule capture. Publishing requires a ready baseline and the same project connection revision, atomically closes the former current review, switches current, expires pending invitations and writes an audit event. Changing a URL away and back still advances its revision.
- Close and archive preserve feedback, baseline and decisions. Closed/archived versions cannot receive review writes. Direct REST writes, reactions, replies, attachments and undo/redo go through the same database lifecycle guards.
- Feedback, markups and text edits use real version IDs. Switching versions remounts the live preview, clears selection/undo context and retains unsent comments in their original context; reply drafts are scoped in tab storage. New publications never silently switch another reviewer's current context.
- Carry forward copies selected open feedback into a draft with source lineage and New status, without copying replies, approval or stale coordinates. Retry is idempotent. The original thread remains accessible according to its grant, and Place new pin lets reviewers anchor the copied feedback after publication.
- Compare shows notes, page scopes, capture times, feedback/status counts, explicit feedback lineage and saved text proposals. Historical views show baseline context and missing-screenshot messaging without loading the current website as an old version.
- Guest sessions pin a version. A `version` query parameter grants nothing. Generic links redeem current; owners can explicitly generate a history grant. Project privacy, token rotation, session expiry and revoked grants remain enforced on reads. Presence rooms are version-specific; guest history data refreshes through the authorized polling path.
- Required feedback and approval links are version-scoped. The reviewer signs in with the invited email; no email is sent automatically. Private-project reviewers also need project access. Each invitation binds the issue revision and baseline digest; a changed issue, connection or current version invalidates it. Decisions require a fresh matching server observation and retain that observation. An empty required set never shows Approved, and pending/rejected decisions prevent an approved aggregate.

## Capture coverage and honest limits

A baseline stores SHA-256 fingerprints of each selected HTML response and up to eight same-origin script/stylesheet resources found in that response. Resource URLs and fingerprints, observation time and coverage are stored with the page. Capture uses the gateway's DNS/IP validation, redirect policy, response-size limit and request timeouts. It does not execute upstream scripts or save an executable website.

After publication, the worker periodically observes current versions without overwriting their baselines. The UI displays a drift warning or an unknown state. Check now requests another observation. Approval needs a matching observation less than two minutes old. A match applies only to the recorded server-response/resource coverage; it cannot freeze an external website or prove all browser/device/dynamic states.

Screenshot/video evidence, pixel diffs, deployment rollback, and replayable website archives remain outside this P0 implementation. Historical feedback can still be read without screenshots.

## Implementation entry points

- `src/review/useVersions.ts`: version loading, grants and lifecycle RPC calls.
- `src/review/VersionsPanel.tsx`: creation, editing, publishing, carry-forward, links and lifecycle actions.
- `src/review/VersionHistoryView.tsx` and `CompareDialog.tsx`: historical context and comparison.
- `src/review/VersionApprovalControls.tsx` and `ApprovalRequest.tsx`: required feedback, invite links and reviewer decisions.
- `server/version-worker.mjs`: safe capture and observation worker.
- The three migrations above: transaction boundaries, ownership, RLS, durable jobs, lineage and approval invariants.

No test files or test suites were added. TypeScript and Node source syntax checks passed during implementation. These static checks do not verify database functions or live browser behavior. The final migration set and runtime flows are to be run manually later, as requested.
