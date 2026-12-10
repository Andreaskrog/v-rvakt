CREATE TABLE snow_reports (
 id TEXT PRIMARY KEY NOT NULL,
 cell TEXT NOT NULL,
 area TEXT NOT NULL,
 latitude REAL NOT NULL,
 longitude REAL NOT NULL,
 depth_mm INTEGER NOT NULL CHECK(depth_mm BETWEEN 0 AND 5000),
 temp_tenths INTEGER CHECK(temp_tenths BETWEEN -550 AND 450),
 created_at INTEGER NOT NULL,
 hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1))
);
--> statement-breakpoint
CREATE INDEX snow_reports_time ON snow_reports(created_at DESC);
--> statement-breakpoint
CREATE INDEX snow_reports_cell_time ON snow_reports(cell,created_at DESC);
