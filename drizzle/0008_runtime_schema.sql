-- Additive and idempotent: existing runtime tables and their data are retained.
CREATE TABLE IF NOT EXISTS bite_push_key (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL, public TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bite_push (endpoint TEXT PRIMARY KEY,member TEXT NOT NULL,last_event TEXT DEFAULT '',lease INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS chief_decisions(id TEXT PRIMARY KEY,title TEXT NOT NULL,decision TEXT NOT NULL,due TEXT NOT NULL,priority TEXT NOT NULL,status TEXT NOT NULL,pic TEXT NOT NULL,note TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER,actor TEXT,marker TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS studio_details(card TEXT PRIMARY KEY,villa TEXT NOT NULL,photo TEXT NOT NULL,pillar TEXT NOT NULL,caption TEXT NOT NULL, destination TEXT NOT NULL DEFAULT '',version INTEGER DEFAULT 1);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS studio_entries(id TEXT PRIMARY KEY,card TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,note TEXT NOT NULL,person TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL,author TEXT NOT NULL,closed INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS studio_entries_card ON studio_entries(card,kind);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS creative_cards (
    id TEXT PRIMARY KEY, campaign TEXT NOT NULL, title TEXT NOT NULL, channel TEXT NOT NULL,
    creator TEXT NOT NULL, publisher TEXT NOT NULL, due TEXT NOT NULL, target TEXT NOT NULL,
    brief TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 0, draft TEXT, published TEXT,
    revision TEXT, version INTEGER NOT NULL DEFAULT 0, scheduled TEXT, author TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_card_tokens(member TEXT PRIMARY KEY,token TEXT UNIQUE,expires INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hiring_positions(id TEXT PRIMARY KEY,title TEXT NOT NULL,department TEXT NOT NULL,description TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hiring_candidates(id TEXT PRIMARY KEY,position TEXT NOT NULL,data TEXT NOT NULL,stage TEXT NOT NULL DEFAULT 'screening',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL,updated INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hiring_events(id TEXT PRIMARY KEY,candidate TEXT NOT NULL,actor TEXT NOT NULL,stage TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hr_changes(id TEXT PRIMARY KEY,kind TEXT NOT NULL,target TEXT NOT NULL,payload TEXT NOT NULL,before_data TEXT NOT NULL,version INTEGER NOT NULL,actor TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',reviewer TEXT,note TEXT NOT NULL,review_note TEXT NOT NULL DEFAULT '',marker TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS hr_change_pending ON hr_changes(kind,target) WHERE status='pending';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hr_revisions(id TEXT PRIMARY KEY,version INTEGER NOT NULL DEFAULT 0,marker TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_notifications(id TEXT PRIMARY KEY,recipient TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS maker_notifications_recipient ON maker_notifications(recipient,created);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hr_person_details(id TEXT PRIMARY KEY,data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maintenance_owner (token TEXT PRIMARY KEY, villa TEXT NOT NULL, sender TEXT NOT NULL, phone TEXT NOT NULL, details TEXT NOT NULL, expires INTEGER NOT NULL, response TEXT, submitted TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maintenance_policy (id INTEGER PRIMARY KEY, payload TEXT NOT NULL, actor TEXT NOT NULL, published TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_demo_accounts(employee TEXT PRIMARY KEY, password TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_demo_sessions(token TEXT PRIMARY KEY, employee TEXT NOT NULL, version INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS quiz_oct26(member TEXT PRIMARY KEY,started INTEGER NOT NULL,locked INTEGER,answers TEXT,score INTEGER,submitted INTEGER,extra TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS quiz_oct26_shared(member TEXT PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_survey_config (id TEXT PRIMARY KEY,live INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS maker_survey_answers (kind TEXT,member TEXT,answers TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(kind,member));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS recruitment_submissions (code TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, name TEXT NOT NULL, data TEXT NOT NULL, submitted_at INTEGER NOT NULL, penalty INTEGER NOT NULL, email_status TEXT NOT NULL DEFAULT 'pending', email_sent_at INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS recruitment_reviews (code TEXT NOT NULL, reviewer TEXT NOT NULL, scores TEXT NOT NULL, note TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(code,reviewer));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hiring_web_ai_submissions(candidate TEXT PRIMARY KEY, member TEXT NOT NULL, receipt TEXT NOT NULL, answers TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
-- Stable names let future Drizzle migrations address these unique indexes.
CREATE UNIQUE INDEX IF NOT EXISTS maker_card_tokens_token_unique ON maker_card_tokens(token);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS recruitment_submissions_receipt_unique ON recruitment_submissions(receipt);
