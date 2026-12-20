> Arsip README sebelum refactor 16 Desember 2026. Klaim deployment, jumlah halaman, hasil tes, dan jalur owner/reset di bawah adalah catatan historis; lihat README dan REFACTOR-PROGRESS-2026-12-16.md untuk kondisi checkout saat ini. Aktivasi Apps Script belum diverifikasi melalui pengiriman nyata pada pekerjaan refactor ini.

# Ubu Hospitality

Public villa catalog and concierge, with a protected Ubu Maker staff portal. Preserves existing Sites project and public access expiry.

## Runtime

- Vinext/Cloudflare Worker, D1 binding `DB`.
- Secret `OPENAI_API_KEY` is configured in Sites. Never commit it.
- Existing public design retained as small vanilla JS/CSS; server-rendered HTML for 30 public URLs. React hydration is not required for the public pages.
- Registration fields: full name, nickname, employee number, DOB, email, WhatsApp, address, gender, marital status, spouse and children, job title and password.
- Owner bootstrap/reset requires dispatch-verified Kunto email and authenticated user ID. No privilege from a nickname alone.
- Pending registrations require HR approval. Kunto assigns Nandar/Denny admin after identity verification. Default supervisor; Internship defaults to user.
- Password PBKDF2 hashes, HttpOnly/Secure/SameSite cookie sessions, server-side authorization, same-origin writes, rate limits and one-use admin reset codes. No automatic email/WhatsApp delivery.
- HR records are not sent to the concierge, search engines, or service-worker caches.
- AI only recommends catalog lodging, with official WhatsApp handoff. Date-sensitive Jogja queries enable web search and citations. Public chat capped at 12 requests/IP/hour and 200/day overall.

## Catalog evidence

28 entries. 25 from the official ubuvilla.com catalog including existing four, plus Ubu Kinanthi, Buruj Wirokerten and KiwaKila from named listing sources retained per record. Instagram feeds could not be retrieved; completeness and current management are not claimed. Photos are retained only when previously verified; new entries show clear photo-pending tiles. No invented prices or capacities.
Admin reviews set active/review/inactive; inactive entries are excluded from public server-rendered cards/details, client results and AI recommendations. Some direct OTA links verified; request remaining villa-specific links through Ubu WhatsApp.

## PWA and SEO

Manifest, 192/512 icons and maskable icon, browser install prompt, offline page, and Ubu Maker shortcut. Only offline page and icons are cached. Account/API traffic bypasses service worker caching. Public pages have canonical, metadata, OG and Organization JSON-LD, sitemap and robots. Public pages are addressed by path (`/about`, `/villas`, `/offers/new`); the hash is reserved for transactional flows that must survive a reload (`#/booking/…`). Legacy `#/…` links still resolve and are canonicalised to the clean path. Ubu Maker/API noindex and no-store. No claim of Google indexing/Search Console verification.
Maps are ordinary external links, no eager map SDK. Chat code lazy-loaded. Images resized and compressed. Public JS+CSS budget 200 KB before compression. No measured Lighthouse/Core Web Vitals score; browser QA unavailable in this environment.

## Verification/build

`node scripts/prepare-public.cjs`
`node tests/auth.mjs` (isolated Miniflare D1 test data only)
`node <sites-plugin>/scripts/build-site.mjs`
`node tests/build.mjs`
`node tests/public-routing.mjs` (path routing, canonical URLs, legacy `#/` links)
`node tests/api-routes.mjs` (API route table order, onboarding gate whitelist)
The schema migration is generated via Drizzle. Added case-insensitive nickname uniqueness in the first, not-yet-applied migration.

## Ubu Team automation (17 October 2026)

Public Site address: https://ubu.team . Custom domain and HTTPS are active. Public pages redirect legacy Site hostnames to ubu.team, preserving paths and query strings; browser redirects also preserve fragments. SEO and account email links use ubu.team. Existing installations on the legacy origin should be reinstalled from ubu.team. Redeploy the updated Apps Script before sending account emails with the new domain.

All future automations must use Apps Script owned by **ubu.maker@gmail.com**. No recurring schedules are added by this change. Super admin > Otomasi reports configuration status and provides the script at `/automation/ubu-team.gs`.

Deploy that script under ubu.maker@gmail.com, run `setupUbuTeam` and authorize MailApp, set Script Property `UBU_AUTOMATION_SECRET` to a random secret of at least 32 characters, then deploy a Web app executing as Me and accepting Anyone. The endpoint accepts only signed, recent requests; access to Google account data is never exposed. Set matching Site runtime secrets `UBU_APPS_SCRIPT_URL` (the deployment `/exec` URL) and `UBU_AUTOMATION_SECRET`, and deploy the Site to apply them. Never store the shared secret in source, a browser page, or this README.

Recovery emails contain an eight-character UVI/positive word-and-number password and a one-time 30-minute activation link. The registered member follows the link and applies that password or a private replacement. Passwords never change just because someone submitted an email address. Unknown emails receive the same public response; IP and member limits constrain abuse. Completing recovery revokes existing sessions and other recovery tokens. Sender identity and the fixed HR CC are checked in Apps Script. No real email delivery has been verified until the Apps Script connection is activated and tested.

Each new registration also sends a notice to HR through the same Apps Script sender, with nickname, employee number, job title, registered email and verification link. Passwords, identity photos and family data are excluded. Delivery failures retain a pending audit entry and do not discard registration. Super admin > Otomasi can retry up to ten pending notices after activating the connection.

Apps Script project created under ubu.maker@gmail.com: https://script.google.com/home/projects/1G8sB3dq7aH24Z8mMKzbQUM8UbV86LIQV-GJAuk1XWqTXME54QRPimJaz/edit . Project title: Ubu Team — Email & HR Automation. OAuth mail consent and shared-secret setup are required before deployment/real delivery.

## Office employee verification (October 2026)

The office roster is imported through a private authenticated request into `employee_onboarding` and `members`. Raw employee records, NIK, DOB, family data, passwords and email links must never be committed to source or placed in static assets. The authenticated bootstrap accepts the 23-record roster in a bounded request body and requires runtime secret `UVI_IMPORT_KEY`; remove that secret after successful import. Repeated imports do not duplicate accounts; employee/email matches and the verified Kunto owner mapping preserve existing password, email and permissions. Source email changes require HR review. New employees receive the basic user role until Kunto assigns additional permissions.

Public registration is closed. First verification uses an invitation link containing a random token in its fragment, the employee's source email, and an eight-character temporary password. Invitation credentials are hashed in D1, expire after 24 hours and are invalidated when the employee sets a distinct private password. Existing employees can use their existing password; the same mandatory password change and profile confirmation gates apply. All non-onboarding staff features are blocked on the server until both steps finish. KTP and male portrait are required for first confirmation; female portrait is optional. HR verification and DOB-based profile unlocking remain separate.

The super-admin **Verifikasi karyawan** panel exposes import/confirmation status and sends test invitations only to Kunto, Aprilinandar, Deany and Vestika. Sending to an already confirmed pilot sends a simple delivery test and leaves the password untouched. There is no bulk send or automatic email triggered by import. Apps Script must be redeployed with the current `/automation/ubu-team.gs`; set the matching server URL and shared secret before testing. Without those settings the interface explicitly reports email as inactive. Recovery email goes to the registered email, with CC HR and ubu.maker@gmail.com. Private replacement passwords are never emailed.

Checks: `node tests/employee-onboarding.mjs`, `node tests/team-automation.mjs`, `node tests/reports.mjs`, `node tests/bootstrap.mjs`, and the Sites production build. Browser QA requires the supported control-browser capability.

## Ubu Makers organization and workspaces — 16 November 2026

The existing Ubu Team source and live D1/R2 bindings are retained. The unrelated public Ubu Villa repository is not a source of employee account data. The idempotent `organization-20261116` policy is stored in `report_settings` when the Maker session is checked. Existing member identities, credentials, report assignments and historical reports are preserved. No employee is promoted or assigned a named manager from an ambiguous title.

Organization separates department, reporting level, employee category and technical account role. Departments include Web & Digital Improvement, HR, Marketing, Sales, Finance, Housekeeping, Operational and Tuan Rumah. Existing Creative & Content / Social Media & KOL groups display under Marketing; Sales & CRM and Sales Distribution display under Sales. General Manager is a new assignable reporting level. Chief remains limited to the existing three employee identities. Sunandar (`U01003`) is the escalation Chief for exceptional decisions; no amount thresholds or new payment powers are inferred.

Maker home uses Beranda, Tugas, Ruang Kerja, Notifikasi and Akun. Belajar in Ruang Kerja contains My Bite and Kuis & Survei, subject to existing participation rules. HR workspace contains recruitment/Ubu Maker to Be. Super Admin tools remain separate from Chief work. Structure & Access reads existing staff assignments, defaults to Office, and lets the owner set department, reporting level and supervisor through the existing versioned audit trail. Managers/GM can see assigned descendant teams; unrelated divisions remain isolated. Host supervisors must come from Housekeeping; assignment cycles are rejected.

Daily Report business actions are now `supervisor_acknowledge` followed by `hr_approve`. Historical storage names stay `approved`/`approver` for supervisor acknowledgement and `acknowledged`/`acknowledger` for final HR approval, preserving stored reports and compatibility with existing clients. UI labels explicitly identify each actor. HR Supervisor can read submitted reports for final approval; HR Team has roster administration and reporting metadata without blanket private-profile or final report approval access. Self approval is denied. Intern has a separate restricted reporting level.

`tests/organization.mjs`, `tests/reports.mjs`, `tests/chief.mjs` and `tests/staff-groups.mjs` verify the updated access paths. Browser QA uses temporary synthetic fixtures, which are removed before packaging. The legacy auth/private-profile suites and full TypeScript check already fail on the unmodified source; compare the baseline before attributing these to the workspace change.

## HR data approvals and Ubu Maker to Be (17 November 2026)

- `hr-access.ts` derives team access from enabled HR/HR & GA assignments (interns excluded). HR supervisors, including Vestika U01009, apply changes directly; HR team members including Shafira U01032 submit proposals. Kunto retains owner oversight; Nandar receives notifications and management selection decisions.
- `hr-desk.ts` stores proposals, before/after values, version guards and review history. Optional values can be cleared. Deleting a person means deactivation/archive; records are retained. Contacts update both roster and member profiles, invalidate existing invitation/reset links where relevant, and deactivation revokes sessions. Existing login accounts retain employee IDs. Creating a personnel record does not create a login account.
- `hiring.ts` stores positions, private PDF CVs, human-reviewed candidate data, stage history and HR-to-management approvals. HR Supervisor explicitly submits a candidate for management review; Nandar or Kunto records a final decision. No automatic candidate ranking or hiring decisions.
- `components/maker/hiring.js` reads text PDFs locally with bundled PDF.js 6.5.438. The form fills only empty fields and requires human confirmation. Scanned/image PDFs use manual entry; no OCR or external AI service is configured. CV files are limited to 4 MB; automatic extraction to 30 pages. PDFs are downloaded as authenticated attachments, never public links.
- `maker_notifications` powers in-app HR/recruitment updates and unread counts. This does not claim email, WhatsApp or OS push delivery. New automation must continue to follow the Apps Script owner rule in AGENTS.md.
- Web Administrator 2026 remains available as a read-only archive; old score writes and assessment ingestion are closed. Its previous reviewer permissions remain intact.
- Runtime table creation uses `CREATE TABLE IF NOT EXISTS` on authenticated endpoints; existing data bindings are unchanged. HR tables include `hr_changes`, `hr_revisions`, `hr_person_details`, `maker_notifications`, `hiring_positions`, `hiring_candidates`, and `hiring_events`.

Validation: `node tests/hr-desk-hiring.mjs`, `node tests/staff-groups.mjs`, and the standard Site build. The HR integration test covers role isolation, approval/rejection, inactive and verified staff, contact synchronization, session/invitation revocation, optional-field removal, canonical roster/account matching, stale versions, private CV storage, shortlist and management decisions.

The legacy `tests/private-profile.mjs` currently expects HR to view another profile without unlocking it first. It fails at line 10 with 403 on the unchanged version-75 baseline as well as this change. The required unlock gate is preserved. The new HR integration suite independently verifies supervisor edits through the existing profile editor with a valid unlocked session, and management notification/contact synchronization.
