# Production launch checklist

## Verified in the v0.3 test suite

- [x] Worker bundle, homepage, logo and API routes
- [x] Exact plan prices and checkout session ownership validation
- [x] Local storyboard and analytics calculations
- [x] D1-compatible migration and persistent account-scoped workspace API
- [x] Metadata allowlist, revision conflict and stale-deletion protection
- [x] Monthly preview AI usage isolation and limit
- [x] Offline H.264 MP4 output inspected by FFprobe
- [x] CI definition and reproducible local setup

## Required before accepting live customer payments

- [ ] External public production hosting and independent multi-tenant account authentication; owner-only site remains private for now.
- [ ] Connect real OpenAI service in test environment; inspect output quality and provider spend.
- [ ] Secure object storage, file validation, signed upload/download, deletion and per-account quotas.
- [ ] Cloud render queue and isolated FFmpeg workers; integration with upload lifecycle, retries, idempotency and server-side video credits. The offline utility is not a cloud handler.
- [ ] Stripe test-mode checkout, idempotency and duplicate-payment recovery, production webhook authentication/event replay and lifecycle tests, cancel/renew/change-plan/failed-payment handling. Stripe's [webhook documentation](https://docs.stripe.com/webhooks) requires an accessible endpoint; owner-private Sites are not a verified webhook destination.
- [ ] Subscription entitlements, annual pricing if requested, taxes, refund/support and chargeback policies.
- [ ] Browser and mobile QA with actual user-authorized footage, accessibility, security review, load tests, uptime monitoring and backups.
- [ ] Validate real creator interest and conversions with a controlled beta and product demo before scaling marketing.
