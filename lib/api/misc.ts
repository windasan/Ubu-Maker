import {json, fail, safe, log, db, E, Ctx, Route} from './_context';
import {applicantWebAiAssessment} from '../web-ai-assessment';
import {ownerReview} from '../maintenance-owner';
import {maintenance} from '../maintenance';
import {creative} from '../creative';
import {organization} from '../organization';
import {hrDesk} from '../hr-desk';
import {hiring} from '../hiring';
import {reports} from '../report-api';
import {recruitment} from '../recruitment';
import {automationStatus, sendRegistrationEmail} from '../team-automation';

export const webAiAssessment: Route = {
  prefix: 'web-ai-assessment/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) =>
    applicantWebAiAssessment(req, path, b, u, db(), E().BUCKET, json, fail),
};

export const ownerReviewRoute: Route = {
  prefix: 'owner-review/',
  handler: async ({req, path, b}: Ctx) => ownerReview(req, path, b, db(), json),
};

export const maintenanceRoute: Route = {
  prefix: 'maintenance/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) => maintenance(req, path, b, u, db(), json),
};

export const creativeRoute: Route = {
  prefix: 'creative/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) => creative(req, path, b, u, db(), json),
};

export const recruitmentRoute: Route = {
  prefix: 'recruitment/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) => recruitment(req, path, b, u, E()),
};

export const automationStatusRoute: Route = {
  path: 'automation/status',
  method: 'GET',
  auth: {roles: ['super_admin']},
  handler: async (): Promise<Response> => {
    const pending = await db()
      .prepare(
        "SELECT COUNT(*) count FROM audit a WHERE a.action='registration.email.pending' AND NOT EXISTS (SELECT 1 FROM audit b WHERE b.target=a.target AND b.action='registration.email.sent')",
      )
      .first();
    return json({...automationStatus(E()), pendingRegistrations: pending.count});
  },
};

export const automationRetry: Route = {
  path: 'automation/retry',
  method: 'POST',
  auth: {roles: ['super_admin']},
  handler: async ({u: actor}: Ctx) => {
    if (!automationStatus(E()).configured) fail('Aktifkan Apps Script terlebih dahulu.', 503);
    const rows = await db()
      .prepare(
        "SELECT DISTINCT m.id,m.nickname,m.employee,m.email,m.profile FROM members m JOIN audit a ON a.target=m.id AND a.action='registration.email.pending' WHERE NOT EXISTS (SELECT 1 FROM audit b WHERE b.target=m.id AND b.action='registration.email.sent') LIMIT 10",
      )
      .all();
    let sent = 0;
    for (const u of rows.results) {
      try {
        await sendRegistrationEmail(E(), {
          nickname: u.nickname,
          employee: u.employee,
          email: u.email,
          jobTitle: JSON.parse(u.profile).jobTitle,
        });
        await log(actor, 'registration.email.sent', u.id);
        sent++;
      } catch {
        break;
      }
    }
    return json({message: sent + ' pemberitahuan registrasi dikirim ke HR.'});
  },
};

export const previewRoute: Route = {
  prefix: 'preview/',
  method: 'GET',
  auth: {roles: ['super_admin']},
  handler: async ({req, path, u}: Ctx) => {
    if (u.employee !== 'U01002') fail('Khusus Kunto.', 403);
    const [, kind, ...parts] = path.split('/'),
      endpoint = parts.join('/');
    const employee =
      kind === 'hr' ? 'U01009' : kind === 'hr-team' ? 'U01032' : kind === 'staff' ? 'U01034' : '';
    const target =
      employee &&
      (await db().prepare('SELECT * FROM members WHERE employee=?').bind(employee).first());
    if (!target) fail('Mode preview tidak tersedia.', 404);
    if (endpoint === 'me')
      return json({
        member: {
          ...(await safe(target)),
          onboarding: null,
          preview: true,
          preferred: JSON.parse(target.profile).preferredName || target.nickname,
        },
      });
    if (endpoint.startsWith('hr-desk/')) return await hrDesk(req, endpoint, {}, target);
    if (endpoint.startsWith('hiring/')) return await hiring(req, endpoint, {}, null, target);
    if (endpoint === 'creative/board') return await creative(req, endpoint, {}, target, db(), json);
    if (endpoint === 'organization/state') return await organization(req, target, db(), json, fail);
    if (endpoint === 'profile/status')
      return json({canBrowse: kind === 'hr', canHR: kind === 'hr'});
    if (endpoint === 'quiz/sample') {
      const {default: data} = await import('../october-quiz.json');
      const {followups} = await import('../october-followups');
      return json({
        questions: (data.sets as Record<string, number[]>)[employee].map(id => ({
          prompt: data.bank[id - 1].prompt,
          options: data.bank[id - 1].options,
        })),
        fields: followups[employee] || [],
      });
    }
    if (
      [
        'reports/config',
        'reports/people',
        'reports/dashboard',
        'reports/list',
        'reports/detail',
        'reports/progress',
        'reports/kpi',
      ].includes(endpoint)
    )
      return await reports(req, endpoint, {}, null, target);
    fail('Fungsi ini hanya tersedia pada akun asli.', 403);
  },
};
