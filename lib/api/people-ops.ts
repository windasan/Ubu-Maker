import {
  json,
  fail,
  hash,
  db,
  auth,
  password,
  random,
  constant,
  limited,
  safe,
  log,
  validPass,
  Ctx,
  Route,
} from './_context';
import {onboarding} from '../employee-onboarding';
import {employeeCard} from '../employee-card';
import {readinessSurvey} from '../readiness-survey';
import {elevate} from '../elevate';
import {subscription} from '../bite-push';
import {isHR} from '../private-profile';

export const onboardingRoute: Route = {
  prefix: 'onboarding/',
  handler: async ({req, path, b}: Ctx) =>
    onboarding(req, path, b, {
      auth,
      password,
      random,
      hash,
      constant,
      limited,
      safe,
      log,
      validPass,
    }),
};

export const employeeCardRoute: Route = {
  prefix: 'employee-card/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) => employeeCard(req, path, b, u, db(), json, fail),
};

export const surveysRoute: Route = {
  prefix: 'surveys/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) => readinessSurvey(req, path, b, u, db(), json, fail),
};

export const notificationsSubscribe: Route = {
  path: 'notifications/subscribe',
  auth: 'member',
  handler: async ({req, b, u}: Ctx) => subscription(db(), u.id, req.method, b),
};

export const elevatePush: Route = {
  path: 'elevate/push',
  auth: 'member',
  handler: async ({req, b, u}: Ctx) => subscription(db(), u.id, req.method, b),
};

export const elevateRoute: Route = {
  prefix: 'elevate/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) =>
    elevate(req, path, b, u, db(), (await isHR(u)) || ['U01002', 'U01003'].includes(u.employee)),
};

export const homeVisits: Route = {
  path: 'home-visits',
  method: 'POST',
  handler: async ({b}: Ctx) => {
    const date = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jakarta'});
    if (!/^[a-f0-9-]{36}$/.test(b.visitor || '')) fail('ID kunjungan tidak valid.');
    const key = 'home-visit:' + date + ':' + (await hash(b.visitor));
    await db()
      .prepare('INSERT OR IGNORE INTO limits(key,count,expires) VALUES (?,1,?)')
      .bind(key, 4102444800)
      .run();
    return json(
      await db().prepare("SELECT count(*) total FROM limits WHERE key LIKE 'home-visit:%'").first(),
    );
  },
};
