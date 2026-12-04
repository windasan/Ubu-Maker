CREATE TABLE `daily_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`date` text NOT NULL,
	`division` text NOT NULL,
	`data` text NOT NULL,
	`status` text NOT NULL,
	`version` integer NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`submitted` integer,
	`first_submitted` integer,
	`review_due` integer,
	`approved` integer,
	`approver` text,
	`acknowledged` integer,
	`acknowledger` text,
	`last_event` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hr_months` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`month` text NOT NULL,
	`data` text NOT NULL,
	`updated` integer NOT NULL,
	`actor` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_admin_events` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`before` text NOT NULL,
	`after` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_events` (
	`id` text PRIMARY KEY NOT NULL,
	`report` text NOT NULL,
	`version` integer NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`comment` text NOT NULL,
	`snapshot` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_people` (
	`member` text PRIMARY KEY NOT NULL,
	`division` text DEFAULT '' NOT NULL,
	`level` text DEFAULT 'staff' NOT NULL,
	`supervisor` text,
	`enabled` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`key` text NOT NULL,
	`type` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
