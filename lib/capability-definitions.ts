// Compatibility defaults describe the permissions before migration 0009.
// Explicit D1 rows override each permission, including granted=0 revocations.
export const capabilityDefaults = {
  chief: ['U01001', 'U01002', 'U01003'],
  owner: ['U01002'],
  hr_supervisor: ['U01009'],
  hr_view: ['U01003'],
  hr_workspace: ['U01002', 'U01003', 'U01009', 'U01019'],
  employment_manage: ['U01002', 'U01003'],
  recruitment_view: ['U01002', 'U01003', 'U01009', 'U01019'],
  recruitment_edit: ['U01003'],
  employee_card: ['U01002', 'U01003', 'U01009'],
  villa_sender: ['U01002', 'U01003', 'U01009', 'U01032'],
  maintenance: ['U01003', 'U01019'],
  quiz: ['U01001', 'U01002', 'U01003'],
  survey_review: ['U01002', 'U01003', 'U01009', 'U01019'],
  survey_publish: ['U01009'],
  survey_report: ['U01003'],
  survey_strategy: ['U01009', 'U01019'],
  report_summary: ['U01009', 'U01019'],
  pilot: ['U01002', 'U01003', 'U01009', 'U01019'],
  preview_identity: ['U01002'],
  hr_notify: ['U01002', 'U01003'],
} satisfies Record<string, string[]>;

export type Capability = keyof typeof capabilityDefaults;
