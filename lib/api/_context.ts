import {withCapabilities} from '../capabilities';
import * as data from '../data/sessions';
import {env} from 'cloudflare:workers';
import {organizationContext, ensureOrganization} from '../organization';
import {onboardingState, onboardingGate} from '../employee-onboarding';
import {canChief} from '../chief';
import {canSurvey} from '../readiness-survey';
import {biteParticipant} from '../elevate';
import {canEmployment} from '../employment';
import {hrAccess} from '../hr-access';
import {recruitmentView} from '../recruitment';
import {z} from 'zod';
import type {MemberSafe} from '../data/types';
import {canAttend} from '../attendance-access';

const bodySchema = z.record(z.unknown());
export function validateBody(value: unknown) {
  const result = bodySchema.safeParse(value);
  if (!result.success) fail('Format data tidak valid.');
  return result.data;
}

export type RuntimeEnv = {
  DB: D1Database;
  BUCKET: R2Bucket;
  OPENAI_API_KEY?: string;
  UBU_APPS_SCRIPT_URL?: string;
  UBU_AUTOMATION_SECRET?: string;
  UBU_ATTENDANCE_APPS_SCRIPT_URL?: string;
  UBU_ATTENDANCE_SECRET?: string;
  UBU_HR_EMAIL_APPS_SCRIPT_URL?: string;
  UBU_HR_EMAIL_SECRET?: string;
  UBU_MAKER_ORIGIN?: string;
};
export const E = () => env as unknown as RuntimeEnv;
export const db = () => E().DB;
export const now = () => Math.floor(Date.now() / 1000);
const encoder = new TextEncoder();
export const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
export const hash = async (s: string) =>
  hex(await crypto.subtle.digest('SHA-256', encoder.encode(s)));
export const json = (v: any, status = 200, extra: any = {}) =>
  new Response(JSON.stringify(v), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extra,
    },
  });
export function fail(s: string, code = 400): never {
  throw Object.assign(new Error(s), {status: code});
}
export async function password(s: string, salt = random()) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(s), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return (
    salt +
    ':' +
    hex(
      await crypto.subtle.deriveBits(
        {name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100000, hash: 'SHA-256'},
        key,
        256,
      ),
    )
  );
}
export function constant(a: string, b: string) {
  let n = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    n |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return n === 0;
}
export async function limited(req: Request, kind: string, max: number, seconds = 900) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const key = kind + ':' + (await hash(ip)) + ':' + Math.floor(now() / seconds);
  const r = await data.incrementLimit(db(), key, now() + seconds);
  if (r.count > max) fail('Terlalu banyak percobaan. Silakan coba lagi nanti.', 429);
}
export async function member(req: Request) {
  const token = req.headers.get('cookie')?.match(/(?:^|;\s*)ubu_session=([^;]+)/)?.[1];
  if (!token) return null;
  const u = await data.sessionMember(db(), await hash(token), now(), 'active');
  return u ? withCapabilities(db(), u) : null;
}
export async function auth(req: Request, roles?: string[]) {
  const u = await member(req);
  if (!u) fail('Silakan login terlebih dahulu.', 401);
  if (roles) {
    await onboardingGate(u);
  }
  if (roles && !roles.includes(u.role)) fail('Akses tidak diizinkan.', 403);
  return u;
}
export async function log(u: any, action: string, target: string) {
  await data.appendAudit(db(), crypto.randomUUID(), u.id, action, target, now());
}
export const safe = async (u: any): Promise<MemberSafe> => {
  u = await withCapabilities(db(), u);
  await ensureOrganization(db());
  const s = await onboardingState(u.id);
  return {
    caps: u.caps,
    attendance: {allowed: await canAttend(db(), u)},
    organization: await organizationContext(db(), u),
    surveyReviewer: canSurvey(u),
    chief: canChief(u),
    biteParticipant: await biteParticipant(db(), u.id),
    id: u.id,
    employee: u.employee,
    preferred: JSON.parse(u.profile).preferredName || '',
    nickname: u.nickname,
    role: u.role,
    status: u.status,
    profile: {},
    directory: await directoryAccess(u),
    onboarding: s
      ? {passwordRequired: !s.password_changed, confirmationRequired: !s.confirmed}
      : null,
  };
};
export async function directoryAccess(u: any) {
  const imported = await data.onboardingSource(db(), u.id);
  const name = imported ? String(JSON.parse(imported.source).nickname || '').toLowerCase() : '';
  const manage = await canEmployment(u);
  return {
    view: manage || name === 'deany' || name === 'deani',
    manage,
    hrDesk: (await hrAccess(db(), u)).view,
    recruitment: (await hrAccess(db(), u)).view || recruitmentView(u),
  };
}
export const required = (b: any, k: string, max = 150) => {
  const v = String(b[k] || '').trim();
  if (!v || v.length > max) fail('Periksa ' + k);
  return v;
};
export function validPass(p: any) {
  if (
    typeof p !== 'string' ||
    p.length < 8 ||
    p.length > 128 ||
    !/[a-z]/.test(p) ||
    !/[A-Z]/.test(p) ||
    !/[0-9]/.test(p)
  )
    fail('Password 8–128 karakter, harus memiliki huruf besar, huruf kecil, dan angka.');
  return p;
}
export function birth(v: any) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !isNaN(Date.parse(v)) &&
    v <= new Date().toISOString().slice(0, 10)
  );
}

/** Everything a handler receives: the request, the path, the parsed body and the uploads. */
export type RequestContext = {
  req: Request;
  path: string;
  b: any;
  files: FormData | null;
  db: D1Database;
  /** The authenticated member, when the route declares an `auth` requirement. */
  u?: any;
};
export type Ctx = RequestContext;

/**
 * `member` requires a session but no role; `roles` also runs the onboarding gate
 * and checks the role, exactly like the auth(req, roles) call it replaces.
 */
export type Auth = 'public' | 'token' | 'disabled' | 'delegated' | 'member' | {roles: string[]};

export type Route = {
  /** Exact path match. */
  path?: string;
  /** Path prefix match. */
  prefix?: string;
  /** Accepted HTTP methods. Missing means every method. */
  method?: string | string[];
  /** Token routes prove possession in their handler; disabled routes always reject. */
  auth: Auth;
  /** Runs the onboarding gate on the authenticated member before the handler. */
  gate?: boolean;
  /** A handler that returns nothing answers with nothing, as the original chain did. */
  handler: (ctx: Ctx) => Promise<Response | undefined>;
};
