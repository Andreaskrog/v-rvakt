ALTER TABLE bookings ADD COLUMN drift_alert_read_at integer;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN drift_sms_state text;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN drift_sms_attempt_at integer;
--> statement-breakpoint
UPDATE bookings SET drift_alert_read_at=created_at WHERE drift_alert_read_at IS NULL;
--> statement-breakpoint
CREATE INDEX bookings_drift_sms_attempt ON bookings (drift_sms_attempt_at);
--> statement-breakpoint
CREATE INDEX bookings_drift_alert_read ON bookings (drift_alert_read_at,created_at);
