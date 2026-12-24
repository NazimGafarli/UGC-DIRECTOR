# Production launch checklist — v0.4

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
