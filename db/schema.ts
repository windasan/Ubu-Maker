import {sqliteTable, text, integer} from 'drizzle-orm/sqlite-core';
export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  nickname: text('nickname').notNull().unique(),
  employee: text('employee').notNull().unique(),
  email: text('email').notNull().unique(),
  profile: text('profile').notNull(),
  password: text('password').notNull(),
  role: text('role').notNull().default('supervisor'),
  status: text('status').notNull().default('pending'),
  created: integer('created').notNull(),
});
export const sessions = sqliteTable('sessions', {
  token: text('token').primaryKey(),
  member: text('member').notNull(),
  expires: integer('expires').notNull(),
});
export const resets = sqliteTable('resets', {
  token: text('token').primaryKey(),
  member: text('member').notNull(),
  expires: integer('expires').notNull(),
});
export const limits = sqliteTable('limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expires: integer('expires').notNull(),
});
export const reviews = sqliteTable('reviews', {
  id: text('id').primaryKey(),
  status: text('status').notNull(),
});
export const audit = sqliteTable('audit', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  created: integer('created').notNull(),
});
export const reportPeople = sqliteTable('report_people', {
  member: text('member').primaryKey(),
  division: text('division').notNull().default(''),
  level: text('level').notNull().default('staff'),
  supervisor: text('supervisor'),
  enabled: integer('enabled').notNull().default(1),
});
export const dailyReports = sqliteTable('daily_reports', {
  id: text('id').primaryKey(),
  member: text('member').notNull(),
  date: text('date').notNull(),
  division: text('division').notNull(),
  data: text('data').notNull(),
  status: text('status').notNull(),
  version: integer('version').notNull(),
  created: integer('created').notNull(),
  updated: integer('updated').notNull(),
  submitted: integer('submitted'),
  firstSubmitted: integer('first_submitted'),
  reviewDue: integer('review_due'),
  approved: integer('approved'),
  approver: text('approver'),
  acknowledged: integer('acknowledged'),
  acknowledger: text('acknowledger'),
  lastEvent: text('last_event').notNull(),
});
export const reportEvents = sqliteTable('report_events', {
  id: text('id').primaryKey(),
  report: text('report').notNull(),
  version: integer('version').notNull(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  comment: text('comment').notNull(),
  snapshot: text('snapshot').notNull(),
  created: integer('created').notNull(),
});
export const reportPhotos = sqliteTable('report_photos', {
  id: text('id').primaryKey(),
  member: text('member').notNull(),
  key: text('key').notNull(),
  type: text('type').notNull(),
  created: integer('created').notNull(),
});
export const hrMonths = sqliteTable('hr_months', {
  id: text('id').primaryKey(),
  member: text('member').notNull(),
  month: text('month').notNull(),
  data: text('data').notNull(),
  updated: integer('updated').notNull(),
  actor: text('actor').notNull(),
});
export const reportSettings = sqliteTable('report_settings', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
});
export const reportAdminEvents = sqliteTable('report_admin_events', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  before: text('before').notNull(),
  after: text('after').notNull(),
  created: integer('created').notNull(),
});
export const profileState = sqliteTable('profile_state', {
  member: text('member').primaryKey(),
  verified: integer('verified').notNull().default(0),
  version: integer('version').notNull().default(1),
  marker: text('marker').notNull().default(''),
});
export const profileUnlocks = sqliteTable('profile_unlocks', {
  session: text('session').primaryKey(),
  member: text('member').notNull(),
  expires: integer('expires').notNull(),
});
export const profileRequests = sqliteTable('profile_requests', {
  id: text('id').primaryKey(),
  member: text('member').notNull(),
  note: text('note').notNull(),
  status: text('status').notNull(),
  created: integer('created').notNull(),
  updated: integer('updated').notNull(),
  actor: text('actor'),
  response: text('response').notNull().default(''),
});

export const employeeOnboarding = sqliteTable('employee_onboarding', {
  employee: text('employee').primaryKey(),
  member: text('member').notNull().unique(),
  source: text('source').notNull(),
  inviteHash: text('invite_hash'),
  inviteToken: text('invite_token'),
  expires: integer('expires').notNull().default(0),
  passwordChanged: integer('password_changed').notNull().default(0),
  confirmed: integer('confirmed').notNull().default(0),
  sent: integer('sent').notNull().default(0),
});

export const elevateWeeks = sqliteTable('elevate_weeks', {
  week: text('week').primaryKey(),
  title: text('title').notNull(),
  data: text('data').notNull(),
  startDate: text('start_date').notNull(),
  actor: text('actor').notNull(),
  updated: integer('updated').notNull(),
});
export const elevateEntries = sqliteTable('elevate_entries', {
  id: text('id').primaryKey(),
  member: text('member').notNull(),
  date: text('date').notNull(),
  week: text('week').notNull(),
  lessonId: text('lesson_id').notNull(),
  readAt: integer('read_at').notNull(),
  answers: text('answers').notNull().default('[]'),
  score: integer('score').notNull().default(0),
  submitted: integer('submitted'),
  insight: text('insight').notNull().default(''),
  action: text('action').notNull().default(''),
});

export const hrRoster = sqliteTable('hr_roster', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  employee: text('employee').unique(),
  member: text('member').unique(),
  category: text('category').notNull(),
  unit: text('unit').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  active: integer('active').notNull(),
  source: text('source').unique(),
});
export const platformAudits = sqliteTable('platform_audits', {
  id: text('id').primaryKey(),
  assignee: text('assignee').notNull(),
  actor: text('actor').notNull(),
  scope: text('scope').notNull(),
  due: text('due').notNull(),
  brief: text('brief').notNull(),
  response: text('response').notNull(),
  status: text('status').notNull(),
  updated: integer('updated').notNull(),
});

export const employmentStatus = sqliteTable('employment_status', {
  id: text('id').primaryKey(),
  active: integer('active').notNull(),
  reason: text('reason').notNull(),
  note: text('note').notNull(),
  version: integer('version').notNull(),
  updated: integer('updated').notNull(),
  actor: text('actor').notNull(),
  marker: text('marker').notNull(),
});
export const employmentEvents = sqliteTable('employment_events', {
  id: text('id').primaryKey(),
  target: text('target').notNull(),
  member: text('member'),
  active: integer('active').notNull(),
  reason: text('reason').notNull(),
  note: text('note').notNull(),
  actor: text('actor').notNull(),
  created: integer('created').notNull(),
});

// Tables previously initialized lazily by request handlers.
export * from './runtime-schema';
