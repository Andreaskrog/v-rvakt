CREATE TABLE IF NOT EXISTS drift_owner (username TEXT PRIMARY KEY, email TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, generation TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS drift_sessions (digest TEXT PRIMARY KEY, username TEXT NOT NULL, generation TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_sessions_expiry ON drift_sessions (expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS drift_login_rate (bucket INTEGER NOT NULL, subject TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (bucket,subject));
