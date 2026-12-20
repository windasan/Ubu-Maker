import {
  json,
  fail,
  password,
  hash,
  random,
  constant,
  validPass,
  limited,
  auth,
  log,
  member,
  db,
  E,
  Ctx,
  Route,
  validateBody,
} from './_context';
import {errorDetails} from './_observability';
import {onboardingGate} from '../employee-onboarding';
import {readBody} from '../hr-media';
import {makerDemo} from '../maker-demo';
import {recruitmentBridge} from '../recruitment';
import * as authRoutes from './auth';
import * as peopleRoutes from './people';
import * as catalogRoutes from './catalog';
import * as hrRoutes from './hr';
import * as reportsRoutes from './reports';
import * as peopleOpsRoutes from './people-ops';
import * as orgRoutes from './org';
import * as miscRoutes from './misc';
import {attendanceRoute} from './attendance';

/**
 * Paths that answer before the onboarding gate. They are checked first and
 * the gate never runs for them.
 */
export const EARLY_ROUTES: Route[] = [
  miscRoutes.webAiAssessment,
  miscRoutes.ownerReviewRoute,
  miscRoutes.maintenanceRoute,
  miscRoutes.creativeRoute,
  hrRoutes.hrDeskRoute,
  hrRoutes.hiringRoute,
  hrRoutes.staffTransitionRoute,
  hrRoutes.hrWorkRoute,
  peopleOpsRoutes.onboardingRoute,
];

/**
 * Paths that skip the onboarding gate for a member who is still onboarding.
 * Every other path is gated for whoever holds a session.
 */
export const NO_GATE = new Set([
  'me',
  'login',
  'logout',
  'password/change',
  'password/forgot',
  'reset',
  'owner/reset',
  'nicknames',
  'chat',
  'catalog',
  'register',
  'profile',
]);

/**
 * The route table. The order is the dispatch order: the first route whose
 * path, prefix and method match answers the request.
 */
export const ROUTES: Route[] = [
  attendanceRoute,
  miscRoutes.previewRoute,
  peopleOpsRoutes.notificationsSubscribe,
  peopleOpsRoutes.elevatePush,
  peopleOpsRoutes.elevateRoute,
  peopleOpsRoutes.employeeCardRoute,
  peopleOpsRoutes.surveysRoute,
  orgRoutes.organizationState,
  orgRoutes.chiefRoute,
  orgRoutes.quizRoute,
  authRoutes.preferredName,
  peopleOpsRoutes.homeVisits,
  authRoutes.privateProfileRoute,
  reportsRoutes.activityLogRoute,
  reportsRoutes.reportsRoute,
  miscRoutes.recruitmentRoute,
  miscRoutes.automationStatusRoute,
  miscRoutes.automationRetry,
  authRoutes.passwordForgot,
  peopleRoutes.nicknames,
  authRoutes.me,
  authRoutes.register,
  authRoutes.profile,
  authRoutes.mediaGet,
  authRoutes.mediaPost,
  authRoutes.login,
  authRoutes.passwordChange,
  authRoutes.logout,
  authRoutes.reset,
  peopleRoutes.employees,
  peopleRoutes.employeesAccess,
  peopleRoutes.team,
  peopleRoutes.teamUpdate,
  peopleRoutes.teamReset,
  authRoutes.ownerReset,
  catalogRoutes.catalogGet,
  catalogRoutes.catalogPost,
  catalogRoutes.chat,
];

/** The upload paths that may carry files. Every other POST rejects them. */
const UPLOAD_PATHS = [
  'register',
  'profile',
  'media',
  'reports/photo',
  'hiring/save',
  'profile/signature',
];

function matches(route: Route, path: string, method: string): boolean {
  if (route.method) {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (!methods.includes(method)) return false;
  }
  if (route.path !== undefined && route.path !== path) return false;
  if (route.prefix !== undefined && !path.startsWith(route.prefix)) return false;
  return true;
}

/** The route that answers a path and method, or null when nothing matches. */
export function resolve(path: string, method: string): {route: Route; early: boolean} | null {
  for (const route of EARLY_ROUTES) if (matches(route, path, method)) return {route, early: true};
  for (const route of ROUTES) if (matches(route, path, method)) return {route, early: false};
  return null;
}

async function dispatch(
  route: Route,
  ctx: Ctx,
): Promise<{matched: boolean; response?: Response | undefined}> {
  if (!matches(route, ctx.path, ctx.req.method)) return {matched: false};
  if (route.auth === 'member') ctx.u = await auth(ctx.req);
  else if (typeof route.auth === 'object') ctx.u = await auth(ctx.req, route.auth.roles);
  if (route.gate && ctx.u) await onboardingGate(ctx.u);
  return {matched: true, response: await route.handler(ctx)};
}

export async function api(req: Request, path: string) {
  const requestId = crypto.randomUUID();
  const response = await handleApi(req, path, requestId);
  response?.headers.set('X-Request-ID', requestId);
  return response;
}

async function handleApi(req: Request, path: string, requestId: string) {
  try {
    if (!db()) fail('Layanan belum tersedia.', 503);
    if (['recruitment/receive', 'recruitment/outbox'].includes(path))
      return await recruitmentBridge(req, path, E());
    if (req.method === 'POST' && req.headers.get('origin') !== new URL(req.url).origin)
      fail('Origin tidak diizinkan.', 403);
    let b: any = {},
      files: FormData | null = null;
    if (req.method === 'POST') {
      const parsed = await readBody(req);
      b = validateBody(parsed!.data);
      files = parsed!.files;
      if (files && !UPLOAD_PATHS.includes(path)) fail('Format tidak diizinkan.');
    }
    const demoResponse = await makerDemo(req, path, b, db(), {
      json,
      fail,
      password,
      hash,
      random,
      constant,
      validPass,
      limited,
      auth,
      log,
    });
    if (demoResponse) return demoResponse;

    const ctx: Ctx = {req, path, b, files, db: db()};
    for (const route of EARLY_ROUTES) {
      const hit = await dispatch(route, ctx);
      if (hit.matched) return hit.response;
    }
    if (!NO_GATE.has(path)) {
      const current = await member(req);
      if (current) await onboardingGate(current);
    }
    for (const route of ROUTES) {
      const hit = await dispatch(route, ctx);
      if (hit.matched) return hit.response;
    }
    return json({error: 'Not found'}, 404);
  } catch (e: any) {
    if (!e?.status) {
      const match = resolve(path, req.method)?.route;
      console.error(
        JSON.stringify({
          requestId,
          route: match?.path || match?.prefix || 'unmatched',
          ...errorDetails(e),
        }),
      );
    }
    return json(
      {error: e?.status ? e.message : 'Layanan mengalami gangguan. Silakan coba kembali.'},
      e?.status || 500,
    );
  }
}
