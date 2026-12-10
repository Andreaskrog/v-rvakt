CREATE TABLE partner_vipps_links (
 booking_id TEXT PRIMARY KEY NOT NULL REFERENCES bookings(id),
 seller TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK (amount BETWEEN 100 AND 5000000),
 invoice TEXT NOT NULL,
 url TEXT NOT NULL UNIQUE,
 verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1)),
 updated_at INTEGER NOT NULL
);
