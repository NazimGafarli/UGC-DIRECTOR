-- Account-scoped metadata. Never store raw video, camera footage, or credentials here.
CREATE TABLE IF NOT EXISTS creator_workspaces (
  user_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
  metadata_json TEXT NOT NULL CHECK(length(metadata_json) <= 524288),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ai_request_events (
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  usage_month TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('reserved','succeeded','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, request_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ai_request_events_user_month ON ai_request_events(user_id, usage_month);
