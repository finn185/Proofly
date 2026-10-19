# Client review access

`/r/:token` uses `src/pages/SharedReviewPage.tsx`. Loading, private review,
missing/invalid/disabled links, archived projects, denied access, expired sessions,
offline, timeout, rate limiting, service failures, and incomplete project setup all
use the standalone client review screen. `/r` and malformed nested review URLs use
the same screen. Workspace navigation is never mounted for these states.

Only the current, exact share token grants entry. Project IDs and previous tokens
do not grant access. Missing projects stay unavailable even when cached locally.
Changing links or accounts resets access before rendering review content. Access
is rechecked every 30 seconds while visible and when the tab regains focus or the
connection returns. Sign-in preserves the full path, query, and fragment.

The client portal keeps review tools but does not expose project creation,
project switching, or changes to the reviewed website URL.

## Database rollout

Apply `supabase/migrations/20261019120000_review_link_access.sql` to the existing
Supabase database after the core schema and recursion-fix migrations. It adds
`resolve_review_link` and enforces private project membership on project data and
review records. Do not rerun the old core migrations on an existing database:
they contain destructive table recreation.

The resolver returns only a status for denied/private/disabled links. Project
data is returned only after authorization. An invited email grants access only
when the invitation has no conflicting user ID. Workspace membership must belong
to the project's workspace.

Until this migration is applied, the frontend uses fresh existing-schema queries
only when the RPC is absent (`PGRST202`). It still checks the exact token and
project/workspace membership, and never grants access from local storage.
This compatibility path is a UI gate, not database protection: the old permissive
RLS policies remain until the migration is applied. Authentication, permission,
and network failures never trigger the compatibility fallback.

The current project schema has no share-link expiration date. Disabled/rotated
tokens are reported as disabled, and unknown links as unavailable; the client
does not invent an expiration state. Preview-session expiration is handled by
the existing preview reconnection flow.
