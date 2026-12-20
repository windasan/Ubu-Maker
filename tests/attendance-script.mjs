import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {attendanceScript} from './helpers/attendance-script.mjs';

const script = attendanceScript();
const {call, sheets, actor, staffId} = script;
let state = call('state');
assert.equal(state.ok, true);
assert.equal(state.owner, 'cyborged30s@gmail.com');
assert.equal(state.data.ready, true);
assert(!JSON.stringify(state).includes('pin_hash'));
assert.equal(call('challenge', {kind: 'pulang'}).code, 'NOT_CHECKED_IN');
const stale = script.evidence();
script.advance(91000);
assert.equal(call('record', stale).code, 'CHALLENGE');
const badGps = script.evidence();
badGps.samples[0].lat = 0;
assert.equal(call('record', badGps).code, 'LOCATION');
const outside = script.evidence();
outside.samples.forEach(sample => (sample.lat = -7.9));
assert.equal(call('record', outside).code, 'OUTSIDE');
const crossSession = script.evidence();
assert.equal(call('record', crossSession, {...actor, session: 'b'.repeat(64)}).code, 'CHALLENGE');
const wrongKind = script.evidence();
wrongKind.kind = 'pulang';
assert.equal(call('record', wrongKind).code, 'NOT_CHECKED_IN');
const badPhoto = script.evidence();
badPhoto.photo = 'data:image/jpeg;base64,' + Buffer.alloc(200).toString('base64');
assert.equal(call('record', badPhoto).code, 'PHOTO');
const atomic = script.evidence();
script.setFailBatch(true);
assert.equal(call('record', atomic).code, 'BUSY');
for (const name of ['presensi', 'foto', 'maker_presensi_audit'])
  assert.equal(sheets.get(name).values.length, 1);
script.setFailBatch(false);
const recorded = call('record', atomic);
assert.equal(recorded.ok, true);
assert.match(recorded.data.receipt, /^[A-F0-9]{8}$/);
assert.deepEqual(call('record', atomic).data, recorded.data, 'retry is idempotent');
assert.equal(call('record', {...atomic, photo: atomic.photo + 'A'}).code, 'INPUT');
assert.equal(call('record', {...atomic, operationId: randomUUID()}).code, 'ALREADY_RECORDED');
assert.equal(sheets.get('presensi').values.length, 2);
const photoId = sheets.get('presensi').values[1][7];
assert.equal(call('photo', {id: photoId}).ok, true);
sheets
  .get('staff')
  .appendRow([
    'staff-b',
    'Host B',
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
sheets.get('maker_members').appendRow(['host-b', 'U02002', 'staff-b', 'TRUE']);
const actorB = {member: 'host-b', employee: 'U02002', session: 'c'.repeat(64)};
assert.equal(call('photo', {id: photoId}, actorB).code, 'NOT_FOUND');
assert.equal(
  call('history', {month: recorded.data.date.slice(0, 7)}, actorB).data.records.length,
  0,
);
// Checkout updates the right physical row even when the sheet contains blank rows.
sheets.get('presensi').values.splice(1, 0, []);
const checkout = script.evidence('pulang');
assert.equal(call('record', checkout).ok, true);
assert.equal(sheets.get('presensi').values.length, 3);
assert.equal(sheets.get('presensi').values[1].length, 0);
assert(sheets.get('presensi').values[2][6]);
assert.equal(call('challenge', {kind: 'pulang'}).code, 'ALREADY_RECORDED');
const month = recorded.data.date.slice(0, 7);
const leave = {
  start: recorded.data.date,
  end: recorded.data.date,
  kind: 'sakit',
  note: 'Test only',
  operationId: randomUUID(),
};
assert.equal(call('leave', leave).ok, true);
assert.equal(call('leave', leave).ok, true);
assert.equal(sheets.get('izin').values.length, 2);
assert.equal(call('history', {month}).data.leaves[0].status, 'menunggu');
assert.equal(call('leave', {...leave, start: '2026-02-31'}).code, 'INPUT');
assert.equal(call('leave', {...leave, kind: 'approved'}).code, 'INPUT');
assert.equal(call('state', {}, {...actor, employee: 'U02002'}).code, 'NOT_LINKED');
sheets.get('staff').values[1][6] = 'FALSE';
assert.equal(call('state').code, 'INACTIVE');
sheets.get('staff').values[1][6] = 'TRUE';
sheets.get('settings').values[1][1] = '';
assert.equal(call('state').data.areaReady, false);
assert.equal(call('challenge', {kind: 'masuk'}, actorB).code, 'NO_GEOFENCE');
script.setOwner('ubu.maker@gmail.com');
assert.equal(call('state').ok, false, 'presensi uses the explicitly selected owner');
script.setOwner('someone@example.test');
assert.equal(call('state').ok, false);
script.setOwner('cyborged30s@gmail.com');
assert.equal(call('state').ok, true);
assert.equal(
  script.context.doPost({
    postData: {contents: JSON.stringify({payload: '{}', signature: '0'.repeat(64)})},
  }).ok,
  false,
);
assert.equal(staffId, sheets.get('presensi').values[2][1]);
console.log(
  'PASS signed Apps Script attendance: owner, mapping, GPS/session/expiry, atomic photo/audit/log, idempotency and private history/photos',
);
