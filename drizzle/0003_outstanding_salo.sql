CREATE TABLE `employee_onboarding` (
	`employee` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`source` text NOT NULL,
	`invite_hash` text,
	`invite_token` text,
	`expires` integer DEFAULT 0 NOT NULL,
	`password_changed` integer DEFAULT 0 NOT NULL,
	`confirmed` integer DEFAULT 0 NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `employee_onboarding_member_unique` ON `employee_onboarding` (`member`);