import type {members} from '../../db/schema';

export type Member = typeof members.$inferSelect;

// Shared API contract, used by the server serializer and browser JSDoc.
// Deliberately pick public fields instead of inheriting the stored credential fields.
export type MemberSafe = Pick<Member, 'id' | 'employee' | 'nickname' | 'role' | 'status'> & {
  preferred: string;
  organization: {
    department: string;
    division: string;
    level: string;
    label: string;
    supervisor: string | null;
    enabled: boolean;
    chief: boolean;
    superAdmin: boolean;
    hrWorkspace: boolean;
    hrApprover: boolean;
    canAssign: boolean;
    escalation: boolean;
  };
  chief: boolean;
  surveyReviewer: boolean;
  biteParticipant: boolean;
  directory: {view: boolean; manage: boolean; hrDesk: boolean; recruitment: boolean};
  onboarding: {passwordRequired: boolean; confirmationRequired: boolean} | null;
  profile: Record<string, unknown>;
  attendance?: {allowed: boolean};
  demo?: boolean;
  preview?: boolean;
  caps?: string[];
};
