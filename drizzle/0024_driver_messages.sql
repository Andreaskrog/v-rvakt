CREATE TABLE driver_messages (
  id TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES driver_accounts(driver_id),
  driver_name TEXT NOT NULL,
  job_id TEXT,
  body TEXT NOT NULL,
  jpeg_base64 TEXT,
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  CHECK (length(body) <= 1500 AND (length(body) > 0 OR jpeg_base64 IS NOT NULL)),
  CHECK (jpeg_base64 IS NULL OR length(jpeg_base64) <= 147000)
);
--> statement-breakpoint
CREATE INDEX driver_messages_created ON driver_messages(created_at DESC);
--> statement-breakpoint
CREATE INDEX driver_messages_driver ON driver_messages(driver_id, created_at DESC);
