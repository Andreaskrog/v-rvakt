CREATE TABLE driver_accounts (
  driver_id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('pending','active','revoked')),
  salt TEXT,
  verifier TEXT,
  generation TEXT NOT NULL,
  activation_digest TEXT UNIQUE,
  activation_expires INTEGER,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE driver_sessions (
  digest TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES driver_accounts(driver_id),
  generation TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX driver_sessions_expiry ON driver_sessions(expires);
--> statement-breakpoint
CREATE INDEX driver_sessions_driver ON driver_sessions(driver_id);
--> statement-breakpoint
CREATE TABLE driver_login_rate (
  bucket INTEGER NOT NULL,
  subject TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, subject)
);
