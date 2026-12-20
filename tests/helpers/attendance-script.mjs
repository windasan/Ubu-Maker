import fs from 'node:fs';
import vm from 'node:vm';
import {createHmac, createHash, randomUUID} from 'node:crypto';

export function attendanceScript() {
  const secret = 'test-attendance-secret-12345678901234567890';
  let now = Date.now(),
    owner = 'cyborged30s@gmail.com',
    nextId = 1,
    failBatch = false;
  const sheets = new Map(),
    cache = new Map();
  const properties = {
    UBU_ATTENDANCE_SECRET: secret,
    UBU_PRESENSI_SPREADSHEET_ID: 'attendance-test-spreadsheet',
  };
  const book = {
    getId: () => properties.UBU_PRESENSI_SPREADSHEET_ID,
    getSheetByName: name => sheets.get(name),
    insertSheet(name) {
      if (sheets.has(name)) throw Error('duplicate');
      const sheet = {
        name,
        id: nextId++,
        values: [],
        getSheetId() {
          return this.id;
        },
        getLastRow() {
          return this.values.length;
        },
        getDataRange() {
          return {
            getDisplayValues: () => this.values.map(row => row.map(value => String(value ?? ''))),
          };
        },
        appendRow(row) {
          this.values.push([...row]);
        },
      };
      sheets.set(name, sheet);
      return sheet;
    },
  };
  class ClockDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const context = vm.createContext({
    Date: ClockDate,
    console: {log() {}},
    Session: {getEffectiveUser: () => ({getEmail: () => owner})},
    PropertiesService: {getScriptProperties: () => ({getProperty: key => properties[key]})},
    SpreadsheetApp: {
      openById: id => {
        if (id !== book.getId()) throw Error('wrong book');
        return book;
      },
    },
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    CacheService: {
      getScriptCache: () => ({
        get: key => {
          const v = cache.get(key);
          return v && v.until > now ? v.value : null;
        },
        put: (key, value, ttl) => cache.set(key, {value, until: now + ttl * 1000}),
        remove: key => cache.delete(key),
      }),
    },
    Utilities: {
      Charset: {UTF_8: 'UTF-8'},
      DigestAlgorithm: {SHA_256: 'SHA-256'},
      getUuid: randomUUID,
      formatDate: (date, zone, format) => {
        if (zone !== 'Asia/Jakarta') throw Error('wrong timezone');
        const v = new Date(date.getTime() + 7 * 3600000).toISOString();
        return format === 'yyyy-MM-dd' ? v.slice(0, 10) : v.slice(11, 16);
      },
      base64Decode: value => [...Buffer.from(value, 'base64')],
      computeHmacSha256Signature: (value, key) => [
        ...createHmac('sha256', key).update(value).digest(),
      ],
      computeDigest: (_, value) => [
        ...createHash('sha256')
          .update(typeof value === 'string' ? value : Buffer.from(value))
          .digest(),
      ],
    },
    Sheets: {
      Spreadsheets: {
        batchUpdate({requests}, id) {
          if (id !== book.getId()) throw Error('wrong book');
          if (failBatch) throw Error('simulated unavailable');
          const changes = requests.map(request => {
            const append = request.appendCells,
              update = request.updateCells;
            const sheet = [...sheets.values()].find(
              sheet => sheet.id === (append?.sheetId ?? update?.start.sheetId),
            );
            if (!sheet) throw Error('missing sheet');
            const rows = (append?.rows ?? update.rows).map(row =>
              row.values.map(cell => cell.userEnteredValue.stringValue),
            );
            return () => {
              if (append) sheet.values.push(...rows);
              else rows.forEach((row, i) => (sheet.values[update.start.rowIndex + i] = row));
            };
          });
          changes.forEach(change => change());
        },
      },
    },
    ContentService: {
      MimeType: {JSON: 'json'},
      createTextOutput: text => ({setMimeType: () => JSON.parse(text)}),
    },
  });
  for (const file of ['ubu-attendance-webapp.gs', 'ubu-attendance.gs'])
    vm.runInContext(fs.readFileSync('public/automation/' + file, 'utf8'), context);
  context.setupUbuPresensi();
  const actor = {member: 'host-a', employee: 'U02001', session: 'a'.repeat(64)};
  const staffId = randomUUID();
  sheets
    .get('staff')
    .appendRow([
      staffId,
      'Host A',
      '',
      'unused',
      'staff',
      'Villa Test',
      'TRUE',
      '',
      '08:00',
      '17:00',
      '{}',
    ]);
  sheets
    .get('settings')
    .appendRow(['geofence:Villa Test', JSON.stringify({lat: -7.8, lng: 110.3, radius: 100})]);
  sheets.get('maker_members').appendRow([actor.member, actor.employee, staffId, 'TRUE']);
  const call = (operation, input = {}, identity = actor) => {
    const payload = JSON.stringify({
      action: 'attendance',
      operation,
      actor: identity,
      input,
      timestamp: now,
      nonce: randomUUID(),
    });
    const signature = createHmac('sha256', secret).update(payload).digest('hex');
    return context.doPost({postData: {contents: JSON.stringify({payload, signature})}});
  };
  const photo =
    'data:image/jpeg;base64,' +
    Buffer.concat([
      Buffer.from([255, 216, 255]),
      Buffer.alloc(200, 7),
      Buffer.from([255, 217]),
    ]).toString('base64');
  const evidence = (kind = 'masuk', identity = actor) => {
    const challenge = call('challenge', {kind}, identity);
    if (!challenge.ok) throw Error('challenge failed: ' + challenge.code);
    const issued = now;
    now += 2500;
    return {
      kind,
      challenge: challenge.data.challenge,
      clientNow: now,
      photo,
      operationId: randomUUID(),
      samples: [0, 1000, 2000].map(t => ({
        lat: -7.8,
        lng: 110.3,
        accuracy: 10,
        timestamp: issued + t,
      })),
    };
  };
  return {
    context,
    properties,
    secret,
    book,
    sheets,
    call,
    actor,
    staffId,
    photo,
    evidence,
    get now() {
      return now;
    },
    advance: ms => (now += ms),
    setNow: value => (now = value),
    setOwner: value => (owner = value),
    setFailBatch: value => (failBatch = value),
  };
}
