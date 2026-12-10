CREATE TABLE booking_fixed_coverage (place TEXT PRIMARY KEY NOT NULL);
--> statement-breakpoint
INSERT INTO booking_fixed_coverage (place) VALUES ('kongsberg'),('skollenborg'),('hvittingfoss'),('jondalen'),('heistadmoen');
--> statement-breakpoint
INSERT INTO booking_estimate_rates (service,size,amount) VALUES
 ('Brøyting','Inntil 100 m²',85000),('Strøing','Inntil 100 m²',60000),('Brøyting og strøing','Inntil 100 m²',125000),
 ('Brøyting','101–200 m²',110000),('Strøing','101–200 m²',75000),('Brøyting og strøing','101–200 m²',165000),
 ('Brøyting','201–300 m²',140000),('Strøing','201–300 m²',90000),('Brøyting og strøing','201–300 m²',210000),
 ('Brøyting','301–500 m²',190000),('Strøing','301–500 m²',125000),('Brøyting og strøing','301–500 m²',290000),
 ('Brøyting','501–800 m²',250000),('Strøing','501–800 m²',165000),('Brøyting og strøing','501–800 m²',390000)
 ON CONFLICT(service,size) DO NOTHING;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN fixed_price_amount INTEGER;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN special_scope INTEGER NOT NULL DEFAULT 0;
