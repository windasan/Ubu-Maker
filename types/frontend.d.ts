import type {MemberSafe} from '../lib/data/types';
export type Member = MemberSafe;

export interface MeResponse {
  member: Member | null;
}

export interface MakerSession {
  me: Member | null;
  previewKind: string;
  previewLocked: boolean;
  previewSubmitted: boolean;
}

export type ApiData = Record<string, unknown> | FormData;
export type ApiResult = Record<string, unknown>;
export type DemoSimulator = (path: string, data?: ApiData) => ApiResult | undefined;
export interface View {
  render: (segments: string[]) => unknown;
  allowed: (member: Member) => boolean;
}

export type {Capability} from '../lib/capability-definitions';
