import {sql} from 'drizzle-orm';
import {sqliteTable, text, integer, primaryKey, index, uniqueIndex} from 'drizzle-orm/sqlite-core';

export const capabilities = sqliteTable(
  'capabilities',
  {
    member: text('member').notNull(),
    capability: text('capability').notNull(),
    granted: integer('granted').notNull().default(1),
    updated: integer('updated').notNull(),
    updatedBy: text('updated_by'),
  },
  table => [primaryKey({columns: [table.member, table.capability]})],
);

export const bitePush = sqliteTable('bite_push', {
  endpoint: text('endpoint').primaryKey(),
  member: text('member').notNull(),
  lastEvent: text('last_event').default(''),
  lease: integer('lease').default(0),
});

export const bitePushKey = sqliteTable('bite_push_key', {
  id: integer('id').primaryKey(),
  jwk: text('jwk').notNull(),
  public: text('public').notNull(),
});

export const chiefDecisions = sqliteTable('chief_decisions', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  decision: text('decision').notNull(),
  due: text('due').notNull(),
  priority: text('priority').notNull(),
  status: text('status').notNull(),
  pic: text('pic').notNull(),
  note: text('note').notNull(),
  version: integer('version').notNull().default(1),
  updated: integer('updated'),
  actor: text('actor'),
  marker: text('marker'),
});

export const creativeCards = sqliteTable('creative_cards', {
  id: text('id').primaryKey(),
  campaign: text('campaign').notNull(),
  title: text('title').notNull(),
  channel: text('channel').notNull(),
  creator: text('creator').notNull(),
  publisher: text('publisher').notNull(),
  due: text('due').notNull(),
  target: text('target').notNull(),
  brief: text('brief').notNull(),
  stage: integer('stage').notNull().default(0),
  draft: text('draft'),
  published: text('published'),
  revision: text('revision'),
  version: integer('version').notNull().default(0),
  scheduled: text('scheduled'),
  author: text('author').notNull(),
});

export const hiringCandidates = sqliteTable('hiring_candidates', {
  id: text('id').primaryKey(),
  position: text('position').notNull(),
  data: text('data').notNull(),
  stage: text('stage').notNull().default('screening'),
  version: integer('version').notNull().default(1),
  created: integer('created').notNull(),
  updated: integer('updated').notNull(),
});

export const hiringEvents = sqliteTable('hiring_events', {
  id: text('id').primaryKey(),
  candidate: text('candidate').notNull(),
  actor: text('actor').notNull(),
  stage: text('stage').notNull(),
  note: text('note').notNull(),
  created: integer('created').notNull(),
});

export const hiringPositions = sqliteTable('hiring_positions', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  department: text('department').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'),
  created: integer('created').notNull(),
});

export const hiringWebAiSubmissions = sqliteTable('hiring_web_ai_submissions', {
  candidate: text('candidate').primaryKey(),
  member: text('member').notNull(),
  receipt: text('receipt').notNull(),
  answers: text('answers').notNull(),
  created: integer('created').notNull(),
});

export const hrChanges = sqliteTable(
  'hr_changes',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    target: text('target').notNull(),
    payload: text('payload').notNull(),
    beforeData: text('before_data').notNull(),
    version: integer('version').notNull(),
    actor: text('actor').notNull(),
    status: text('status').notNull().default('pending'),
    reviewer: text('reviewer'),
    note: text('note').notNull(),
    reviewNote: text('review_note').notNull().default(''),
    marker: text('marker').notNull().default(''),
    created: integer('created').notNull(),
    updated: integer('updated').notNull(),
  },
  t => [
    uniqueIndex('hr_change_pending')
      .on(t.kind, t.target)
      .where(sql`status='pending'`),
  ],
);

export const hrPersonDetails = sqliteTable('hr_person_details', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
});

export const hrRevisions = sqliteTable('hr_revisions', {
  id: text('id').primaryKey(),
  version: integer('version').notNull().default(0),
  marker: text('marker').notNull().default(''),
});

export const maintenanceOwner = sqliteTable('maintenance_owner', {
  token: text('token').primaryKey(),
  villa: text('villa').notNull(),
  sender: text('sender').notNull(),
  phone: text('phone').notNull(),
  details: text('details').notNull(),
  expires: integer('expires').notNull(),
  response: text('response'),
  submitted: text('submitted'),
});

export const maintenancePolicy = sqliteTable('maintenance_policy', {
  id: integer('id').primaryKey(),
  payload: text('payload').notNull(),
  actor: text('actor').notNull(),
  published: text('published').notNull(),
});

export const makerCardTokens = sqliteTable(
  'maker_card_tokens',
  {
    member: text('member').primaryKey(),
    token: text('token'),
    expires: integer('expires'),
  },
  t => [uniqueIndex('maker_card_tokens_token_unique').on(t.token)],
);

export const makerDemoAccounts = sqliteTable('maker_demo_accounts', {
  employee: text('employee').primaryKey(),
  password: text('password').notNull(),
  version: integer('version').notNull().default(1),
});

export const makerDemoSessions = sqliteTable('maker_demo_sessions', {
  token: text('token').primaryKey(),
  employee: text('employee').notNull(),
  version: integer('version').notNull(),
  expires: integer('expires').notNull(),
});

export const makerNotifications = sqliteTable(
  'maker_notifications',
  {
    id: text('id').primaryKey(),
    recipient: text('recipient').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    target: text('target').notNull(),
    created: integer('created').notNull(),
    seen: integer('seen').notNull().default(0),
  },
  t => [index('maker_notifications_recipient').on(t.recipient, t.created)],
);

export const makerSurveyAnswers = sqliteTable(
  'maker_survey_answers',
  {
    kind: text('kind'),
    member: text('member'),
    answers: text('answers'),
    created: text('created').default(sql`CURRENT_TIMESTAMP`),
  },
  t => [primaryKey({columns: [t.kind, t.member]})],
);

export const makerSurveyConfig = sqliteTable('maker_survey_config', {
  id: text('id').primaryKey(),
  live: integer('live').notNull().default(0),
});

export const quizOct26 = sqliteTable('quiz_oct26', {
  member: text('member').primaryKey(),
  started: integer('started').notNull(),
  locked: integer('locked'),
  answers: text('answers'),
  score: integer('score'),
  submitted: integer('submitted'),
  extra: text('extra'),
});

export const quizOct26Shared = sqliteTable('quiz_oct26_shared', {
  member: text('member').primaryKey(),
});

export const recruitmentReviews = sqliteTable(
  'recruitment_reviews',
  {
    code: text('code').notNull(),
    reviewer: text('reviewer').notNull(),
    scores: text('scores').notNull(),
    note: text('note').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  t => [primaryKey({columns: [t.code, t.reviewer]})],
);

export const recruitmentSubmissions = sqliteTable(
  'recruitment_submissions',
  {
    code: text('code').primaryKey(),
    receipt: text('receipt').notNull(),
    name: text('name').notNull(),
    data: text('data').notNull(),
    submittedAt: integer('submitted_at').notNull(),
    penalty: integer('penalty').notNull(),
    emailStatus: text('email_status').notNull().default('pending'),
    emailSentAt: integer('email_sent_at'),
  },
  t => [uniqueIndex('recruitment_submissions_receipt_unique').on(t.receipt)],
);

export const studioDetails = sqliteTable('studio_details', {
  card: text('card').primaryKey(),
  villa: text('villa').notNull(),
  photo: text('photo').notNull(),
  pillar: text('pillar').notNull(),
  caption: text('caption').notNull(),
  destination: text('destination').notNull().default(''),
  version: integer('version').default(1),
});

export const studioEntries = sqliteTable(
  'studio_entries',
  {
    id: text('id').primaryKey(),
    card: text('card').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    note: text('note').notNull(),
    person: text('person').notNull(),
    day: text('day').notNull(),
    detail: text('detail').notNull(),
    author: text('author').notNull(),
    closed: integer('closed').notNull().default(0),
    version: integer('version').notNull().default(1),
    created: text('created')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  t => [index('studio_entries_card').on(t.card, t.kind)],
);
