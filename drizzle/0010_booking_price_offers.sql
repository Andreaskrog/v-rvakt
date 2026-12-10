ALTER TABLE bookings ADD COLUMN price_required integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE booking_price_offers (
  booking_id text PRIMARY KEY NOT NULL,
  revision text NOT NULL,
  amount integer NOT NULL CHECK(amount BETWEEN 100 AND 5000000),
  scope text NOT NULL,
  status text NOT NULL CHECK(status IN ('offered','accepted','declined')),
  offered_at integer NOT NULL,
  expires_at integer NOT NULL,
  responded_at integer,
  FOREIGN KEY(booking_id) REFERENCES bookings(id)
);
