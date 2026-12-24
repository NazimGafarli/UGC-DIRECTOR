CREATE TABLE IF NOT EXISTS checkout_locks (
  user_id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL,
  expires_epoch INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS checkout_creation_intents (
  user_id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('Creator','Professional','Business')),
  provider_mode TEXT NOT NULL CHECK(provider_mode IN ('test','live')),
  created_epoch INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS stripe_event_receipts (
  event_id TEXT NOT NULL,
  provider_mode TEXT NOT NULL CHECK(provider_mode IN ('test','live')),
  event_type TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(event_id,provider_mode)
);
