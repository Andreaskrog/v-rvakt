ALTER TABLE bookings ADD COLUMN admin_approved_at integer;
--> statement-breakpoint
CREATE TABLE drift_snow_measurements (
  id text PRIMARY KEY NOT NULL,
  place text NOT NULL,
  site text NOT NULL,
  depth_mm integer NOT NULL CHECK(depth_mm BETWEEN 0 AND 5000),
  measured_at integer NOT NULL,
  notes text NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX drift_snow_measured_at ON drift_snow_measurements(measured_at);
