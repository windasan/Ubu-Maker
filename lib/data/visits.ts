// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
export function recordHomeVisit(db: D1Database, key: string, expires: number) {
  return db
    .prepare('INSERT OR IGNORE INTO limits(key,count,expires) VALUES (?,1,?)')
    .bind(key, expires)
    .run();
}

export function homeVisitCount(db: D1Database) {
  return db.prepare("SELECT count(*) total FROM limits WHERE key LIKE 'home-visit:%'").first<any>();
}
