CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  usage_month TEXT NOT NULL,
  plan TEXT NOT NULL CHECK(plan IN ('Free','Creator','Professional','Business')),
  manifest_json TEXT NOT NULL CHECK(length(manifest_json)<=16000),
  state TEXT NOT NULL CHECK(state IN ('queued','running','succeeded','failed','canceled')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count>=0),
  lease_id TEXT,
  lease_expires INTEGER,
  output_id TEXT,
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id,request_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS render_jobs_owner_month ON render_jobs(user_id,usage_month,state);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS render_jobs_queue ON render_jobs(state,lease_expires,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS render_worker_activity (
  name TEXT PRIMARY KEY NOT NULL,
  last_seen INTEGER NOT NULL
);
