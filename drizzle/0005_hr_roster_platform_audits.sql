CREATE TABLE `hr_roster` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`employee` text,
	`member` text,
	`category` text NOT NULL,
	`unit` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`active` integer NOT NULL,
	`source` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hr_roster_employee_unique` ON `hr_roster` (`employee`);--> statement-breakpoint
CREATE UNIQUE INDEX `hr_roster_member_unique` ON `hr_roster` (`member`);--> statement-breakpoint
CREATE UNIQUE INDEX `hr_roster_source_unique` ON `hr_roster` (`source`);--> statement-breakpoint
CREATE TABLE `platform_audits` (
	`id` text PRIMARY KEY NOT NULL,
	`assignee` text NOT NULL,
	`actor` text NOT NULL,
	`scope` text NOT NULL,
	`due` text NOT NULL,
	`brief` text NOT NULL,
	`response` text NOT NULL,
	`status` text NOT NULL,
	`updated` integer NOT NULL
);
