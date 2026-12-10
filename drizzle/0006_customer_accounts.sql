CREATE TABLE IF NOT EXISTS customer_accounts (id TEXT PRIMARY KEY, username TEXT UNIQUE, salt TEXT, verifier TEXT, recovery_digest TEXT, generation TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS customer_sessions (digest TEXT PRIMARY KEY, customer_id TEXT NOT NULL, generation TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS customer_sessions_expiry ON customer_sessions (expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS customer_auth_rate (bucket INTEGER NOT NULL, subject TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(bucket,subject));
