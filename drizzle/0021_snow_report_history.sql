ALTER TABLE snow_reports ADD COLUMN history_consent INTEGER NOT NULL DEFAULT 0 CHECK(history_consent IN (0,1));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_snow_public_recent ON drift_snow_measurements(measured_at DESC) WHERE public_depth=1 AND latitude IS NOT NULL AND longitude IS NOT NULL;
