ALTER TABLE drift_snow_measurements ADD COLUMN public_depth INTEGER NOT NULL DEFAULT 0 CHECK(public_depth IN (0,1));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drift_snow_public_place_time ON drift_snow_measurements(place, measured_at DESC) WHERE public_depth=1;
