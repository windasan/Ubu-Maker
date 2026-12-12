import {participantSource} from './elevate';
// Empty Web Push messages wake the service worker. No member details leave the site.
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
const segment = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));
async function setup(db: any) {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS bite_push_key (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL, public TEXT NOT NULL)',
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS bite_push (endpoint TEXT PRIMARY KEY,member TEXT NOT NULL,last_event TEXT DEFAULT '',lease INTEGER DEFAULT 0)",
    )
    .run();
  let row = await db.prepare('SELECT * FROM bite_push_key WHERE id=1').first();
  if (!row) {
    const pair = (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const privateKey = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const publicKey = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
    await db
      .prepare('INSERT OR IGNORE INTO bite_push_key VALUES(1,?,?)')
      .bind(JSON.stringify(privateKey), publicKey)
      .run();
    row = await db.prepare('SELECT * FROM bite_push_key WHERE id=1').first();
  }
  return row;
}
function response(data: unknown, status = 200) {
  return Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
}
export async function subscription(db: any, member: string, method: string, data: any) {
  const key = await setup(db);
  if (method === 'GET') return response({key: key.public});
  let url: URL;
  try {
    url = new URL(data.endpoint);
  } catch {
    return response({error: 'Alamat push tidak valid.'}, 400);
  }
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.href.length > 3000 ||
    !/^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
      url.hostname,
    )
  )
    return response({error: 'Layanan push belum didukung.'}, 400);
  await db
    .prepare(
      'INSERT INTO bite_push(endpoint,member) VALUES(?,?) ON CONFLICT(endpoint) DO UPDATE SET member=excluded.member',
    )
    .bind(url.href, member)
    .run();
  return response({ok: true});
}
export async function deliverBite(db: any) {
  const time = Date.now(),
    local = new Date(time + 7 * 3600000),
    date = local.toISOString().slice(0, 10),
    day = local.getUTCDay(),
    hour = local.getUTCHours();
  if (
    date < '2026-11-11' ||
    date > '2026-12-04' ||
    hour < 6 ||
    hour >= 18 ||
    !(day === 1 || day === 5 || date === '2026-11-11')
  )
    return;
  const key = await setup(db),
    privateKey = await crypto.subtle.importKey(
      'jwk',
      JSON.parse(key.jwk),
      {name: 'ECDSA', namedCurve: 'P-256'},
      false,
      ['sign'],
    );
  const rows = (
    await db
      .prepare(
        'SELECT endpoint FROM bite_push WHERE member IN (SELECT m.id ' +
          participantSource +
          ') AND last_event<>? AND lease<? LIMIT 8',
      )
      .bind(date, time)
      .all()
  ).results;
  for (const {endpoint} of rows) {
    const claim = await db
      .prepare('UPDATE bite_push SET lease=? WHERE endpoint=? AND lease<? AND last_event<>?')
      .bind(time + 300000, endpoint, time, date)
      .run();
    if (!claim.meta.changes) continue;
    const unsigned =
      segment({typ: 'JWT', alg: 'ES256'}) +
      '.' +
      segment({
        aud: new URL(endpoint).origin,
        exp: Math.floor(time / 1000) + 3600,
        sub: 'mailto:ubu.maker@gmail.com',
      });
    const signature = encode(
      new Uint8Array(
        await crypto.subtle.sign(
          {name: 'ECDSA', hash: 'SHA-256'},
          privateKey,
          new TextEncoder().encode(unsigned),
        ),
      ),
    );
    const sent = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      headers: {
        Authorization: 'vapid t=' + unsigned + '.' + signature + ', k=' + key.public,
        TTL: String(Math.max(1, Math.floor((Date.parse(date + 'T18:00:00+07:00') - time) / 1000))),
      },
    });
    if (sent.ok)
      await db
        .prepare('UPDATE bite_push SET last_event=?,lease=0 WHERE endpoint=?')
        .bind(date, endpoint)
        .run();
    else if ([404, 410].includes(sent.status))
      await db.prepare('DELETE FROM bite_push WHERE endpoint=?').bind(endpoint).run();
  }
}
