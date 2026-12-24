# Data architecture and ownership

| Table | Key | Purpose |
|---|---|---|
| subscriptions | user_id | Verified Stripe customer, subscription and tier |
| checkout_attempts | user_id | Reuse or reconcile pending checkout |
| ai_usage | user_id, usage_day | Daily AI request limiter |
| creator_workspaces | user_id | Opt-in metadata snapshot and monotonic revision |
| ai_request_events | user_id, request_id | Monthly server-side AI request accounting |
| media_assets | id, user_id in ownership queries | Media metadata, quota and lifecycle reservation |
| checkout_locks | user_id | Short-lived checkout concurrency mutex |
| checkout_creation_intents | user_id | Stable provider idempotency key before creating a session |
| stripe_event_receipts | event_id, provider_mode | Replay protection for authenticated webhook events |

Production: hosted SQLite-compatible D1 binding DB and private R2 binding BUCKET. Development: Node SQLite with a migration history table and local mock bucket under .data/media. Four ordered SQL migrations are source-controlled. A blank database can be initialized by running npm run dev:db. Keep applied migrations immutable and add new files.

## Workspace and campaign data

Workspace metadata is limited to 512 KB, 100 project briefs/storyboards and 500 performance entries. Project publishing kits, scheduled dates, status and checklist are included. All queries derive the user from trusted hosting identity rather than a client-supplied owner; writes require matching Origin. Revision 0 initializes, then compare-and-set prevents overwriting a changed snapshot. Cloud delete clears metadata and advances its revision. Import keeps local projects and metric entries sharing IDs, protecting local clip assignments. Media bytes, local IDs and provider credentials are excluded from metadata backups.

## Media storage

Media upload is opt-in and separate from workspace metadata backup. Account-owned metadata is reserved transactionally before writing R2, including pending files, to enforce temporary preview limits: 100 MB total, 100 files, 25 MB per video and 10 MB per image. Content type allowlist and magic-byte checks reject mismatched types, but are not a complete malware or codec validation pipeline. There is no public object URL. Downloads are user-authorized by DB lookup; single byte ranges are supported. Interrupted rows reserve quota until retry/cleanup; deleting a file disables access before deleting storage. A pending upload can be reclaimed after 10 minutes. The dashboard does not automatically attach or upload private footage. Users import a cloud clip into a scene explicitly.

Actual customer data, media and database contents are not committed. Application-level encryption, retention policy, lifecycle cleanup of orphans, security assessment, and load testing remain release items.

## Billing / AI safety

Preview AI quota records server-provider reservations and success/failure; failed requests count toward the safety cap. Paid video export entitlements are not enforced by this ledger. Checkout creates a per-account concurrency lock and persists a provider idempotency key before requesting a session; attempt and intent cleanup are committed as a batch. After ambiguous provider results, the same key and plan are retried. Stale or conflicting intents require manual reconciliation. Signed webhook events are accepted only when configured; webhook checkout reconciliation retrieves current provider state and requires an account-owned checkout attempt. Idempotent receipts contain no raw event contents. Subscription access is verified using fresh provider state. Live and test credentials, user records, and payment details are never committed; billing is disabled pending real Stripe integration tests.

v0.5 migration 0004 adds render_jobs (account-scoped manifest, idempotency reference, plan and month, job state, worker lease and output reference) and render_worker_activity (recent authorized worker heartbeat). Successful and active jobs enforce monthly allowance; failed/canceled jobs do not consume a credit.


v0.6 migration 0005 adds nullable media upload idempotency references and content digests; a scoped unique index prevents duplicate media uploads on concurrent retries. Completed render jobs remember the final worker lease to reconcile a lost success response without another output or credit. Existing rows remain valid.
