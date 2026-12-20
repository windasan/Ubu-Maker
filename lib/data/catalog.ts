// SQL extracted without changes. Authorization and HTTP responses belong in lib/api.
export function reviews(db: D1Database) {
  return db.prepare('SELECT * FROM reviews').all<any>();
}

export function saveReview(db: D1Database, id: string, status: string) {
  return db
    .prepare(
      'INSERT INTO reviews VALUES (?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status',
    )
    .bind(id, status)
    .run();
}

export function incrementChatLimit(db: D1Database, key: string, expires: number) {
  return db
    .prepare(
      'INSERT INTO limits(key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',
    )
    .bind(key, expires)
    .first<any>();
}

export function chatReviews(db: D1Database) {
  return db.prepare('SELECT * FROM reviews').all<any>();
}
