CREATE TABLE IF NOT EXISTS drift_push_key (
  id TEXT PRIMARY KEY NOT NULL,
  public_key TEXT NOT NULL,
  private_jwk TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS drift_push_devices (
  endpoint TEXT PRIMARY KEY NOT NULL,
  origin TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  tested_at INTEGER
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS drift_push_events (
  id TEXT PRIMARY KEY NOT NULL,
  attempted_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_push_attempt ON drift_push_events(attempted_at);
