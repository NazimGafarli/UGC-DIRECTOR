# UGC Director Studio — v0.9.3
An original product-video studio for creators, affiliate marketers and small teams. This repository contains the hosted Worker, browser application, data migrations, local development database and file-bucket adapter, offline MP4 encoder, campaign planner, private media library, test suite and CI setup.

## Run and verify

Requirements: Node.js 24+; FFmpeg, FFprobe and a DejaVu Sans Bold (or configured) font for the offline encoder and its integration test.

```sh
npm run build
npm test
npm run dev
```

The default preview works without a database or API credentials. To exercise persistent local application data:

```sh
npm run dev:db
```

Open the localhost URL printed by the server. SQLite is created at `.data/ugc-director.sqlite`; ordered SQL migrations in `drizzle/` are applied automatically. Selected media files are stored locally in `.data/media/` in this dev-only mode. This local development mode uses a synthetic account, binds only to loopback, and must never be used as a public production authentication system. The hosted application uses its platform's authenticated account identity and D1 `DB` binding.

## Features implemented

* Product profiles with verified product facts, optional URL and locally stored photo.
* Editable storyboards, scripts, directions, overlays and scene order; local templates and optional OpenAI text-based AI planning.
* Camera recording, teleprompter, frame guidance, scene imports, local clip review and basic technical checks.
* Scene trimming, framing adjustments, text settings, optional watermark, audio toggle, browser-local export, downloadable originals and scene-text SRT.
* Project history/search/filter/duplicate/delete, a brand kit, manual performance log and CSV export, plus device controls.
* Explicit cloud metadata backup/import/deletion, account isolation and revision-based conflict prevention. Recordings, product photos, rendered videos and media references remain on the device.
* Private cloud media library with explicit opt-in uploads, account-checked downloads, deletion, storage quotas and reusable scene clips.
* Campaign publishing kit: editable title, caption, hashtags, alternate hooks, scheduled date, review checklist and status.
* Monthly server-side preview AI request ledger and daily safety limit (100 per UTC month, 15 per UTC day; temporary preview limits, not paid-plan entitlements).
* Checkout concurrency lock, durable idempotency intents, price and account ownership validation, signed payment-event verification and billing portal foundations. Real billing is disabled until configured and tested.
* Separate offline H.264 MP4 encoding utility for local clips and reproducible output.

## Database

`drizzle/0000_subscriptions.sql` creates subscription, checkout attempt and daily AI usage records. `drizzle/0001_workspace.sql` adds account-owned metadata snapshots and monthly AI request events. `drizzle/0002_media_library.sql` adds media records, and `drizzle/0003_billing_safety.sql` adds checkout safety and webhook receipt tables. See [database notes](docs/database.md). Actual customer data, private source footage, database files and keys are excluded from Git. The code and migrations recreate an empty database; the existing hosted D1 database is maintained separately.

## Offline MP4 utility

Create a local JSON manifest next to your own clips:

```json
{"clips":[{"path":"scene1.mp4","trimStart":0,"trimEnd":5,"overlay":"Product demonstration"}],"settings":{"resolution":720,"fit":"contain","audio":true,"position":"bottom","overlay":true}}
```

Run `node tools/render/render.mjs manifest.json finished.mp4`. This processes local MP4/MOV/WebM/MKV video, trims, normalizes aspect ratio and encodes H.264/AAC. It preserves source audio if selected and otherwise generates silence. It does not fetch URLs, provide music, or overwrite existing outputs. This is an offline developer utility, **not** a cloud render API or deployed public service.

## Billing and AI

Confirmed monthly USD prices: **Free $0, Creator $29.99, Professional $49.99, Business $89.99**. Runtime secrets are set securely in hosting, never committed. See `.env.example` for names.

The optional OpenAI Responses API plans from verified text only. URL/photo extraction, automatic speech transcription and semantic clip analysis are not connected. Preview AI request quotas are separate from paid video allocations. Stripe is disabled unless explicitly enabled and all Stripe configuration is valid; no real money is being collected by the preview.

**Do not enable live billing** until real test-mode checkout and renewal/cancellation reconciliation, an externally accessible signed webhook endpoint, payment race and failure recovery testing, plan-specific server-enforced video credits, production identity and storage policy, privacy, tax, support and refund handling have been reviewed. Browser capture/export still needs real mobile and desktop end-to-end QA.

See [release checklist](docs/release.md) for remaining work.

### v0.5: production tools
Cloud renders include authenticated durable jobs, private library inputs, render history, and server-side monthly credits. See [render worker deployment](docs/render-worker.md). Caption Studio manually edits and exports SRT/VTT; optional photo analysis and speech transcription are gated by model configuration and explicit consent. No real provider or external renderer is activated by this release.


### v0.6: launch hardening
The private studio now supports direct cloud-render submission, idempotent media uploads, render recovery after lost responses, per-account device workspaces, onboarding, and CSV-based performance insights. The external services remain gated. See [launch activation](docs/launch-activation.md) and [Render blueprint](render.yaml).

### v0.7: polished creator workspace
The original animated studio has 6 editable creative templates, 12 in-context tool guides, a 5-step walkthrough, saved production checklist, command search, shortcuts, notifications, project favorites, real project pipeline counts, accessible dialogs, mobile navigation, file-drop zones, dark/light appearance, and reduced-motion controls. These work without paid providers. UI preferences and activity stay in the appropriate account's device namespace; the production status panel reflects configured connections.

### v0.8: provider activation and launch guardrails
Sandbox and live Stripe subscriptions, checkout reservations, locks and intents now use separate tables. This protects live acquisition from stale sandbox records. The read-only release check also verifies actual database/storage connectivity, webhook configuration, and a recent renderer heartbeat, while requiring live mode and the explicit acquisition gate. The private preview is still gated; no live payment or model credentials are included.


### v0.9: Creative Lab and client-ready briefs
- Create up to three editable hook variants from an original storyboard. Every variant retains the same product details, body scene scripts, and reusable local body clip references, clears the original opening clip, and starts without any prior export or publishing state.
- The original and variants remain ordinary editable projects. If filmed later, original body clips can be reused explicitly without overwriting the alternative opening. A hook-test project requires all planned scenes before browser/cloud export. The Creative Lab compares creator-reported figures only, and flags edited or replaced footage/settings as stale.
- Save reporting date ranges, views, link clicks, orders, commission and cost. A highest observed link-click rate is displayed only for at least two valid variants with matching reporting dates/platform/body and at least 1,000 views each; this minimum is a descriptive threshold, not statistical significance. A test summary and production brief can be downloaded without any external service.
- Metadata backups preserve experiment information but not local media; after restoring on another device, results may be marked stale until reviewed against the correct recordings. No automatic analytics, automatic posting, simulated audience, or guarantee of conversion is provided.
- The Creative Lab is available in preview. Future paid-plan differentiation needs creator beta validation, unit economics and production service activation; existing confirmed prices are unchanged.

### v0.9.1: deployment and live launch checks
The hosted Worker reports the exact build version and verifies all required schema tables and migration columns as well as database and object storage connectivity. New live checkout is paused if those checks fail, even if an operator has entered live credentials and the renderer heartbeat is current. A successful health response still does not prove third-party provider output or settlement.

### v0.9.2: hosted schema probe compatibility
Schema verification uses a guaranteed sentinel row with a read-only batch fallback, preserving fail-closed behavior across hosted D1 and local SQLite. No migration history was changed.

### v0.9.3: launch reliability
The release health probe includes the AI quota table. Signed checkout events arriving before local checkout reservation completes are retried instead of being permanently acknowledged. The shipped Worker is exercised with 20 concurrent synthetic accounts, duplicate submissions, unique render leases, private downloads, credit recovery, and a real two-clip vertical 1080p H.264 export. These tests use local SQLite and filesystem storage; payment/provider traffic is mocked rather than billed.
