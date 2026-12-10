CREATE TABLE public_activity_counts (
 day text NOT NULL,
 kind text NOT NULL,
 area text NOT NULL DEFAULT '',
 total integer NOT NULL DEFAULT 0,
 PRIMARY KEY(day,kind,area)
);
