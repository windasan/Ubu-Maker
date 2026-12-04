CREATE TABLE employment_status (id TEXT PRIMARY KEY,active INTEGER NOT NULL,reason TEXT NOT NULL,note TEXT NOT NULL,version INTEGER NOT NULL,updated INTEGER NOT NULL,actor TEXT NOT NULL,marker TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE employment_events (id TEXT PRIMARY KEY,target TEXT NOT NULL,member TEXT,active INTEGER NOT NULL,reason TEXT NOT NULL,note TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
INSERT INTO employment_status(id,active,reason,note,version,updated,actor,marker)
SELECT id,0,'Mengundurkan diri','Instruksi Kunto 16 November 2026',1,unixepoch(),'58d7ccc9-0acf-4d4c-aac3-786abac7e38f','resign-20261116' FROM hr_roster WHERE (id='cce039f8-84d9-46c6-84da-cf070cd40bb2' AND name='Wisnu Yoga Wiratama') OR (id='5e00972f-d3c2-46f3-8f1b-bc2ff9952d0b' AND name='Dona') OR (id='9a3bbc55-6668-4f6b-a313-ece780c8bdb2' AND name='Elang Kertapat') OR (id='22746672-f5fe-4ea3-953c-68f3de9c0029' AND name='Heny Wahyuni');
--> statement-breakpoint
INSERT INTO employment_events SELECT 'resign-20261116-'||s.id,s.id,r.member,0,s.reason,s.note,s.actor,s.updated FROM employment_status s JOIN hr_roster r ON r.id=s.id WHERE s.marker='resign-20261116';
--> statement-breakpoint
UPDATE members SET status='disabled' WHERE id IN (SELECT r.member FROM hr_roster r JOIN employment_status s ON s.id=r.id WHERE s.marker='resign-20261116');
--> statement-breakpoint
DELETE FROM sessions WHERE member IN (SELECT r.member FROM hr_roster r JOIN employment_status s ON s.id=r.id WHERE s.marker='resign-20261116');
--> statement-breakpoint
DELETE FROM resets WHERE member IN (SELECT r.member FROM hr_roster r JOIN employment_status s ON s.id=r.id WHERE s.marker='resign-20261116');
--> statement-breakpoint
DELETE FROM profile_unlocks WHERE member IN (SELECT r.member FROM hr_roster r JOIN employment_status s ON s.id=r.id WHERE s.marker='resign-20261116');
--> statement-breakpoint
UPDATE employee_onboarding SET invite_token=NULL,invite_hash=NULL,expires=0,sent=0 WHERE member IN (SELECT r.member FROM hr_roster r JOIN employment_status s ON s.id=r.id WHERE s.marker='resign-20261116');
--> statement-breakpoint
UPDATE hr_roster SET active=0 WHERE id IN (SELECT id FROM employment_status WHERE marker='resign-20261116');
--> statement-breakpoint
INSERT INTO audit SELECT 'resign-20261116-'||s.id,s.actor,'member.login.disabled',COALESCE(r.member,r.id),s.updated FROM employment_status s JOIN hr_roster r ON r.id=s.id WHERE s.marker='resign-20261116';
