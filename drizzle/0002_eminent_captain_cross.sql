CREATE TABLE `profile_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`note` text NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`actor` text,
	`response` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profile_state` (
	`member` text PRIMARY KEY NOT NULL,
	`verified` integer DEFAULT 0 NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`marker` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profile_unlocks` (
	`session` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`expires` integer NOT NULL
);
