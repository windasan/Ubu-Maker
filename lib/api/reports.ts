import {Ctx, Route} from './_context';
import {reports} from '../report-api';
import {activityLog} from '../activity-log';

export const reportsRoute: Route = {
  prefix: 'reports/',
  auth: 'member',
  handler: async ({req, path, b, files, u}: Ctx) => reports(req, path, b, files, u),
};

export const activityLogRoute: Route = {
  path: 'activity-log',
  method: 'GET',
  auth: {roles: ['super_admin']},
  handler: async ({req, u}: Ctx) => activityLog(req, u),
};
