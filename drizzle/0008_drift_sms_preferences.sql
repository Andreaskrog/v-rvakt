CREATE TABLE drift_sms_preferences (
  id text PRIMARY KEY NOT NULL,
  phone text NOT NULL,
  enabled integer NOT NULL DEFAULT 0,
  new_booking integer NOT NULL DEFAULT 1,
  cancelled_booking integer NOT NULL DEFAULT 0,
  new_application integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE drift_sms_events (
  id text PRIMARY KEY NOT NULL,
  kind text NOT NULL,
  attempted_at integer NOT NULL,
  status text NOT NULL
);
--> statement-breakpoint
CREATE INDEX drift_sms_events_attempt ON drift_sms_events (attempted_at);
