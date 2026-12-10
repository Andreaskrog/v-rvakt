CREATE TABLE booking_estimate_rates (
  service text NOT NULL,
  size text NOT NULL,
  amount integer NOT NULL CHECK(amount BETWEEN 100 AND 5000000),
  PRIMARY KEY(service,size)
);
