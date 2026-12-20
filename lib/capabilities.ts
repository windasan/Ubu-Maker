import * as data from './data/capabilities';

import {capabilityDefaults, type Capability} from './capability-definitions';
export {capabilityDefaults, type Capability} from './capability-definitions';

type Subject = {id?: string; employee?: string; caps?: readonly string[]};

export const has = (caps: readonly string[], name: Capability) => caps.includes(name);
export function hasCapability(u: Subject, name: Capability) {
  return u.caps ? has(u.caps, name) : capabilityDefaults[name].includes(u.employee || '');
}

/** Read fresh on every request. Never cache grants across sessions or requests. */
export async function capabilitiesOf(db: D1Database, member: string, employee?: string) {
  const identity = employee ?? (await data.memberIdentity(db, member))?.employee ?? '';
  const result = new Set<Capability>(
    (Object.keys(capabilityDefaults) as Capability[]).filter(name =>
      capabilityDefaults[name].includes(identity),
    ),
  );
  for (const row of (await data.overrides(db, member)).results) {
    if (!Object.hasOwn(capabilityDefaults, row.capability)) continue;
    const name = row.capability as Capability;
    if (row.granted === 1) result.add(name);
    else result.delete(name);
  }
  return [...result].sort();
}

export async function withCapabilities<T extends Subject>(db: D1Database, u: T) {
  return {...u, caps: await capabilitiesOf(db, u.id || '', u.employee)};
}

/** Equivalent SQL for recipient queries and permission filters over many members. */
export function capabilityCondition(name: Capability, alias = 'm') {
  if (!/^[a-z][a-z0-9_]*$/i.test(alias)) throw new Error('Invalid SQL alias');
  const defaults = capabilityDefaults[name].map(employee => "'" + employee + "'").join(',');
  return `COALESCE((SELECT c.granted FROM capabilities c WHERE c.member=${alias}.id AND c.capability='${name}'),CASE WHEN ${alias}.employee IN (${defaults}) THEN 1 ELSE 0 END)=1`;
}

export async function capabilityEmployees(db: D1Database, name: Capability) {
  return (await data.employees(db, capabilityCondition(name))).results.map(row => row.employee);
}
