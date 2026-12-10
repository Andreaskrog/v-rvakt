CREATE TABLE IF NOT EXISTS drift_receipt_photos (
  id TEXT PRIMARY KEY NOT NULL,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  jpeg_base64 TEXT NOT NULL CHECK(length(jpeg_base64) <= 147000),
  created_at INTEGER NOT NULL
);
