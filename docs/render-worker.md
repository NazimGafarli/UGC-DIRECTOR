# Background MP4 rendering (v0.5)
The app stores input/output files in private R2 and maintains render state in D1.
The renderer is a separate trusted service, not a process inside Sites. It claims a leased job, downloads only authorized input assets, processes them with FFmpeg, and uploads an H.264 MP4 result. Local tests exercise this entire flow. The production worker is not connected yet.

## Setup (operator)
1. Build from the repository root: `docker build -f tools/render/container/Dockerfile -t ugc-renderer .`.
2. Provision a persistent container host with FFmpeg-compatible CPU/memory limits, ephemeral temp storage, outbound access to the application, monitoring and restart supervision. Do not deploy with customer traffic until load and security checks pass.
3. Generate a strong random service token. Put it in the hosting secret store as RENDER_WORKER_TOKEN on both application and renderer. Configure the worker's RENDER_API_ORIGIN to the exact app origin and, for restricted Sites access, SITES_SERVICE_TOKEN through the service secret mechanism. Never commit them.
4. On the application set RENDER_WORKER_ENABLED=true only when the authorized service is ready. Worker heartbeat expires after 120 seconds; the UI rejects new jobs when unavailable. Confirm /api/health and cloud render status, upload a permitted synthetic sample, render and verify output, cancellation, retry, storage quota and credit accounting.
5. Run the container continuously. For operator diagnostics use `node tools/render/runner.mjs --once` with the same environment.

## Credit rules
Limits per UTC month: Free 1, Creator 20, Professional 60, Business 120 (proposed Business allocation, pending approval). The API verifies the plan, never trusts a client plan, reserves credits atomically, and allows at most 3 active jobs per account. Completed jobs consume one monthly credit; cancellation, terminal errors and exhausted leases release it. Failed jobs can be retried as a new request. Idempotency prevents duplicate charges on a repeated submission. The browser export remains available independently in the preview; paid entitlement policy and storage limits still need launch validation.

## Operational limits
1–8 library clips per job, 720p/1080p vertical output, output size up to 25 MB, preview account storage cap 100 MB. Input bytes and output are account-scoped, protected by a job lease. Temporary files are cleaned after work. Plan caps, worker capacity, retention, storage cost, public auth and billing must be validated before launch.
