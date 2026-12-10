ALTER TABLE drift_snow_measurements ADD COLUMN latitude real CHECK(latitude BETWEEN -85 AND 85);
--> statement-breakpoint
ALTER TABLE drift_snow_measurements ADD COLUMN longitude real CHECK(longitude BETWEEN -180 AND 180);
