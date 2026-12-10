CREATE TABLE `payments` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`reference` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`redirect_url` text,
	`environment` text NOT NULL,
	`merchant` text NOT NULL,
	`lock_owner` text,
	`lock_until` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_reference_unique` ON `payments` (`reference`);