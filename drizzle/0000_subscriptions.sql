CREATE TABLE IF NOT EXISTS subscriptions (
  user_id TEXT PRIMARY KEY,
  stripe_customer TEXT NOT NULL,
  stripe_subscription TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('Creator','Professional','Business')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS checkout_attempts (
  user_id TEXT PRIMARY KEY,
  stripe_session TEXT NOT NULL,
  plan TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ai_usage (
 user_id TEXT NOT NULL,
 usage_day TEXT NOT NULL,
 count INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id, usage_day)
);
