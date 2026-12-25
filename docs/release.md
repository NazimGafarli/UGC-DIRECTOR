# Production launch checklist — v0.8

## Verified application foundations

- [x] Worker bundle, dashboard, logo and API routes
- [x] Product brief and editable storyboard with fact-based templates
- [x] Camera/import and browser clip review/edit interfaces; continued device QA needed
- [x] Offline H.264 MP4 encoding inspected by FFprobe
- [x] Account-scoped workspace database, allowlist, revision safety and AI preview quota
- [x] Private media library API, R2 binding, local bucket test adapter, ownership and quota checks
- [x] Campaign publishing kit, disclosure drafts, review checklist and schedule
- [x] Stripe checkout safety and signed webhook foundations tested with simulated provider
- [x] GitHub source and reproducible test configuration

## Required before accepting live customer payments

- [ ] Public production hosting/access policy and independent customer authentication; owner-only site remains private.
- [ ] Connect real OpenAI service in test environment; inspect output quality and provider spend. Product URL/image analysis, automatic speech transcription and AI performance recommendations.
- [ ] Real hosted media round-trip QA, full content inspection, retention/cleanup, monitoring and load testing; private account download path already implemented.
- [ ] Cloud render queue and isolated FFmpeg worker deployment; end-to-end cloud job retries and enforce paid video credits on cloud jobs. The offline utility is not the cloud processor.
- [ ] Real Stripe test-mode checkout, renewal, cancellation, refunds, failed payment, secure externally reachable webhook, and stuck-intent reconciliation. Hosted billing stays disabled. See Stripe's [webhook documentation](https://docs.stripe.com/webhooks).
- [ ] Production plan entitlements, annual pricing if requested, taxes, refund/support and chargeback procedures.
- [ ] Thorough browser/mobile QA with authorized footage, accessibility and application security review, privacy policy, backups, reliability and monitoring.
- [ ] Validate real creator usage and conversions with a controlled beta and product demo before scaling marketing.

Verification is evidence-based, not a percentage guarantee or a launch approval. Local automated test success does not establish live-provider or high-volume reliability. GitHub Actions may remain blocked by the account payment authorization warning.

## v0.5 — additional implemented foundations
- [x] Durable D1 render queue, leases, worker authentication, retry/cancel/credit enforcement and actual FFmpeg end-to-end local tests.
- [x] Browser cloud-render composition and history controls (requires connected worker to submit).
- [x] Editable timestamped caption drafts and SRT/WebVTT output.
- [x] Opt-in image observation and timed transcription API adapters with media validation, shared usage cap and simulated provider tests.
- [ ] Configure real model services, deploy renderer, e2e test the live pipeline, test billing, production auth, safety, telemetry and load before release.

MVP workstream estimate: foundational implementation versus live production readiness. The implementation is not a launch approval.


## v0.6 — reliability and customer workflow
- [x] Account-isolated browser metadata, captions and IndexedDB video storage; explicit legacy import preserves earlier preview data.
- [x] Project-to-cloud MP4 submission with ordered source clips, upload idempotency, automatic reuse and credit reconciliation.
- [x] Render completion is idempotent even when the original success response is lost; stale queue jobs release reserved credits; interrupted uploads can be cleaned without deleting ready assets.
- [x] Onboarding page and platform sign-in/sign-out links; native hosted identity is retained.
- [x] Live subscription acquisition gate checks explicit launch flag, webhook configuration, AI modes and recent worker heartbeat. Existing billing-management routes remain independently available.
- [x] Performance CSV import and transparent per-channel recommendations from actual input metrics.
- [x] Render deployment blueprint and read-only release configuration checker.
- [ ] **External activation:** real OpenAI model access, Stripe account and test mode, persistent FFmpeg worker host and public customer-access approval. See [launch activation](launch-activation.md).

Do not describe this release as fully production-ready. The private preview is configured to fail closed rather than take payment for inactive services.

## v0.7 — creator experience
- [x] Original dark/light cinematic workspace, colorful motion, responsive drawer/collapsible sidebar, focus and reduced-motion support.
- [x] Six editable creative formats, five-step walkthrough, eleven contextual guides and seven-item pre-publish checklist.
- [x] Search across tools and local projects, favorites and real progress metrics; fast actions, notifications and clear save/loading status.
- [x] Explicit service connection status and account-scoped UI preferences; private upload consent and launch billing gate remain intact.
- [x] Browser smoke-tested desktop walkthrough, checklist, template fields, command search, notification and theme interactions.
- [ ] Real mobile capture/export, complete accessibility and external-provider end-to-end QA remain launch prerequisites.

## v0.8 — provider activation hardening
- [x] Verified actual host-to-private-site worker authentication and queue check with a one-shot local runner. Empty queue returned idle; incorrect token rejected. Temporary worker disabled when test completed. This does not establish a continuous remote deployment or live render from customer footage.
- [x] Segregated test and live Stripe payment tables without deleting sandbox records; regression tests verify live confirmation, isolation and paused acquisition when the heartbeat expires.
- [x] Added observable heartbeat, webhook readiness, billing mode and live checkout gate to read-only diagnostics.
- [x] GitHub workflow manual run, bounded runtime and cancellation of redundant branch runs. Existing startup failure had no started jobs; GitHub refused retry. Account billing must be resolved by owner.
- [ ] Authorize and configure OpenAI and Stripe accounts, provision always-on compute with approved spend, verify customer auth and reachable Stripe webhook, and complete real production smoke tests.


## v0.9 verification and creator beta
- Exercise original storyboard creation, body clip reuse with independent trim state, hook creation, new opening capture, complete-scene export guard, manual metric logging, and report/brief download.
- Verify creation with zero provider credentials and that original clips and exports remain intact. Test editing the body and replacing any footage after recording results; stale results must not rank.
- Verify mobile layouts and real-device camera, playback, and download. Use two customer testers with the same campaign for honest qualitative feedback; measure time to first finished video and repeat usage instead of promising revenue.
- Preserve the existing private/workspace audience and do not activate live billing until external service requirements are met.

## v0.9.4 — video workflow and upload recovery
- [x] Device recording replacement requires consent; failed inspection leaves the previous scene assignment intact.
- [x] Upload controls do not start a second import while a take is recording; the same local file can be selected again after an error.
- [x] Normalize supported MIME types, including known extensions when a browser provides no MIME type; the server independently verifies media signatures and quotas.
- [x] Private uploads carry stable idempotency references, reconcile a lost response with the library, retry once for transient failures, and prevent duplicates or retries after permanent rejection.
- [x] Freeze edit controls during local and cloud render submissions, preventing changed settings from being mistaken for the finished output.
- [x] Five focused upload-recovery tests; 66 total local automated tests (build and real isolated FFmpeg queue included).
- [ ] Hosted browser media round-trip and real physical-camera device QA remain launch-gate requirements. Hosted AI, Stripe, and persistent cloud rendering must be activated and verified before accepting payments.
