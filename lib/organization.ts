import {defaultChiefEmployee} from './data/identity-content';
import {hasCapability, withCapabilities} from './capabilities';
import {canChief} from './chief';
import {staffCategorySql, staffNameSql} from './staff-category';
export const department = (division: string) =>
  ({
    Management: 'Management',
    'HR & GA': 'HR',
    'Finance & Accounting': 'Finance',
    'Sales & CRM': 'Sales',
    'Sales Distribution': 'Sales',
    'Creative & Content': 'Marketing',
    'Social Media & KOL': 'Marketing',
    'Purchasing & Inventory': 'Operational',
    Operations: 'Operational',
    Housekeeping: 'Housekeeping',
    'Tuan Rumah': 'Tuan Rumah',
    'Web & Digital Improvement': 'Web & Digital Improvement',
    Marketing: 'Marketing',
    Sales: 'Sales',
    Finance: 'Finance',
    HR: 'HR',
    Operational: 'Operational',
  })[division] ||
  division ||
  'Belum ditetapkan';
export const hierarchy = ['chief', 'general_manager', 'manager', 'spv', 'staff', 'intern'];
export const levelLabels: Record<string, string> = {
  chief: 'Chief',
  general_manager: 'General Manager',
  manager: 'Manager',
  spv: 'Supervisor',
  staff: 'Tim',
  hr: 'HR Supervisor',
  intern: 'Intern',
};
export const orgPolicy = {
  version: '20261116-001',
  hierarchy,
  departments: [
    'Web & Digital Improvement',
    'HR',
    'Marketing',
    'Sales',
    'Finance',
    'Housekeeping',
    'Operational',
    'Tuan Rumah',
  ],
  chiefEscalationEmployee: defaultChiefEmployee,
  dailyReport: ['Tim mengirim', 'Acknowledgement supervisor', 'Approval HR'],
  approval: {
    routine: 'Supervisor sesuai mandat',
    significant: 'Manager / General Manager sesuai mandat',
    exceptional: 'Sunandar · Chief of Operational',
  },
  thresholdsConfigured: false,
  learning: ['My Bite', 'Kuis & Survei'],
  recruitment: 'HR → Rekrutmen → Ubu Maker to Be',
  hostSupervisorDepartment: 'Housekeeping',
};
export async function ensureOrganization(db: any) {
  await db
    .prepare('INSERT OR IGNORE INTO report_settings(id,data) VALUES (?,?)')
    .bind('organization-20261116', JSON.stringify(orgPolicy))
    .run();
}
export async function organizationContext(db: any, u: any) {
  const p = await db.prepare('SELECT * FROM report_people WHERE member=?').bind(u.id).first();
  u = await withCapabilities(db, u);
  const chief = canChief(u),
    d = department(p?.division),
    level = chief ? 'chief' : p?.level || 'staff';
  return {
    department: d,
    division: p?.division || '',
    level,
    label: levelLabels[level] || level,
    supervisor: p?.supervisor || null,
    enabled: p?.enabled !== 0,
    chief,
    superAdmin: hasCapability(u, 'owner') && u.role === 'super_admin',
    hrWorkspace: d === 'HR' || hasCapability(u, 'hr_workspace'),
    hrApprover:
      !!p?.enabled &&
      (p.level === 'hr' || (d === 'HR' && ['spv', 'manager', 'general_manager'].includes(level))),
    canAssign: hasCapability(u, 'owner') && u.role === 'super_admin',
    escalation: chief && hasCapability(u, 'recruitment_edit'),
  };
}
export async function organization(req: Request, u: any, db: any, json: any, fail: any) {
  if (req.method !== 'GET') fail('Metode tidak diizinkan.', 405);
  await ensureOrganization(db);
  const context = await organizationContext(db, u);
  const rows = (
    await db
      .prepare(
        `SELECT m.id,m.employee,${staffNameSql} AS name,${staffCategorySql},m.status,p.division,p.level,p.supervisor,p.enabled FROM members m LEFT JOIN report_people p ON p.member=m.id ORDER BY m.employee`,
      )
      .all()
  ).results.filter((r: any) => r.category !== 'Arsip duplikat');
  for (const row of rows) Object.assign(row, await withCapabilities(db, row));
  const own = rows.find((r: any) => r.id === u.id),
    team = new Set<string>([u.id]);
  if (['general_manager', 'manager', 'chief'].includes(context.level)) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rows)
        if (r.enabled && team.has(r.supervisor) && !team.has(r.id)) {
          team.add(r.id);
          changed = true;
        }
    }
  } else for (const r of rows) if (r.supervisor === u.id) team.add(r.id);
  const all = context.chief || context.superAdmin || context.hrApprover;
  const people = rows
    .filter((r: any) => all || team.has(r.id) || (!!own?.division && r.division === own.division))
    .map((r: any) => ({
      ...r,
      caps: undefined,
      department: department(r.division),
      level: canChief(r) ? 'chief' : r.level || 'staff',
      levelLabel: levelLabels[canChief(r) ? 'chief' : r.level || 'staff'],
      isSelf: r.id === u.id,
    }));
  const counts = await db
    .prepare(
      "SELECT COUNT(*) total,SUM(CASE WHEN status='draft' THEN 1 ELSE 0 END) drafts,SUM(CASE WHEN status='revision' THEN 1 ELSE 0 END) revisions FROM daily_reports WHERE member=?",
    )
    .bind(u.id)
    .first();
  return json({
    context,
    policy: orgPolicy,
    people,
    ownReports: counts,
    canAssign: context.canAssign,
    levelLabels,
  });
}
