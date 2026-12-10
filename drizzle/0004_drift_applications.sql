CREATE TABLE IF NOT EXISTS drift_applications (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, company TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_applications_date ON drift_applications (created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_applications_email_date ON drift_applications (email,created_at);
