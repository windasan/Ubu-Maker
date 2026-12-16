import {json, fail, db, Ctx, Route} from './_context';
import {organization} from '../organization';
import {chief} from '../chief';
import {octoberQuiz} from '../october-quiz';

export const organizationState: Route = {
  path: 'organization/state',
  auth: 'member',
  handler: async ({req, u}: Ctx) => organization(req, u, db(), json, fail),
};

export const chiefRoute: Route = {
  prefix: 'chief/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) => chief(req, path, b, u, db(), json, fail),
};

export const quizRoute: Route = {
  prefix: 'quiz/',
  auth: 'member',
  handler: async ({req, path, b, u}: Ctx) => octoberQuiz(req, path, b, u, db(), json, fail),
};
