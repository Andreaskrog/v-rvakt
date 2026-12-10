CREATE TABLE driver_eta (
 booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
 job_id TEXT NOT NULL,
 driver_id TEXT NOT NULL,
 eta_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 sms_state TEXT NOT NULL DEFAULT 'none' CHECK(sms_state IN ('none','sending','submitted','rejected','uncertain','aborted')),
 sms_attempt_at INTEGER,
 sms_eta_at INTEGER,
 sms_provider_ref TEXT
);
--> statement-breakpoint
CREATE INDEX driver_eta_sms_attempts ON driver_eta(sms_attempt_at) WHERE sms_attempt_at IS NOT NULL;
