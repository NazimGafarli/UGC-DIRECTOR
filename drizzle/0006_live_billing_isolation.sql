-- Existing payment tables belong to the sandbox. Live checkout must never attempt
-- to retrieve a sandbox customer, subscription or idempotency intent with live keys.
CREATE TABLE IF NOT EXISTS live_subscriptions (
  user_id TEXT PRIMARY KEY,
  stripe_customer TEXT NOT NULL,
  stripe_subscription TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('Creator','Professional','Business')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS live_checkout_attempts (
  user_id TEXT PRIMARY KEY,
  stripe_session TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('Creator','Professional','Business')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS live_checkout_locks (
  user_id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL,
  expires_epoch INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS live_checkout_creation_intents (
  user_id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('Creator','Professional','Business')),
  provider_mode TEXT NOT NULL CHECK(provider_mode = 'live'),
  created_epoch INTEGER NOT NULL
);
