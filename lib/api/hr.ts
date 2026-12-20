import {auth, password, random, hash, db, Ctx, Route} from './_context';
import {hrDesk} from '../hr-desk';
import {hiring} from '../hiring';
import {staffTransition} from '../staff-transition';
import {hrWork} from '../hr-work';

export const hrDeskRoute: Route = {
  prefix: 'hr-desk/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) => hrDesk(req, path, b, u),
};

export const hiringRoute: Route = {
  prefix: 'hiring/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, files, u}: Ctx) => hiring(req, path, b, files, u),
};

export const staffTransitionRoute: Route = {
  prefix: 'staff-transition/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) =>
    staffTransition(req, path, b, u, db(), {password, random, hash}),
};

export const hrWorkRoute: Route = {
  auth: 'delegated',
  prefix: 'hr-work/',
  handler: async ({req, path, b}: Ctx) => hrWork(req, path, b, {auth, password, random, hash}),
};
