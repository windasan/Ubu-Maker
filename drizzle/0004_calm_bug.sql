CREATE TABLE `elevate_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`date` text NOT NULL,
	`week` text NOT NULL,
	`lesson_id` text NOT NULL,
	`read_at` integer NOT NULL,
	`answers` text DEFAULT '[]' NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`submitted` integer,
	`insight` text DEFAULT '' NOT NULL,
	`action` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `elevate_weeks` (
	`week` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`data` text NOT NULL,
	`start_date` text NOT NULL,
	`actor` text NOT NULL,
	`updated` integer NOT NULL
);
