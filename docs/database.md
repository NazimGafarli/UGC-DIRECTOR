# Data architecture and ownership

| Table | Key | Purpose |
|---|---|---|
| subscriptions | user_id | Verified Stripe customer, subscription and paid tier |
| checkout_attempts | user_id | Reuse or reconcile pending checkout |
| ai_usage | user_id, usage_day | Daily AI request limiter |
| creator_workspaces | user_id | Opt-in metadata snapshot and monotonic revision |
| ai_request_events | user_id, request_id | Monthly server-side AI request accounting |

Production: hosted D1 binding named DB (SQLite-compatible). Development: Node SQLite with a migration history table. The two ordered SQL migrations are source-controlled. A blank database can be initialized by running npm run dev:db; no personal records are required. Keep applied migrations immutable and add new migration files.

Workspace metadata is limited to 512 KB, 100 project briefs/storyboards and 500 performance entries. All queries derive the user from trusted hosting identity rather than a client-supplied owner; writes require matching Origin. Revision 0 initializes, then a compare-and-set revision prevents overwriting a changed snapshot. Cloud delete replaces metadata with an empty snapshot and increments revision so stale writes cannot restore it. Import keeps local projects and metric entries sharing IDs, protecting local clip assignments. Data is account-scoped but still subject to hosting access and retention policy; current backup is not encrypted independently at the application level. Cloud backups contain only explicitly allowed fields. Media, local IDs and provider credentials are excluded. Database export/dump is intentionally not committed.

Preview AI quota records server provider call reservations and their success/failure. Failure and interrupted requests count toward the safety rate limit to cap spend. Paid plan export allocations are not enforced by this ledger; secure cloud job reservations will be added before billing launch.
