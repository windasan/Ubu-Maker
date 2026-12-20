/** Standalone signed presensi bridge. Deploy as cyborged30s@gmail.com. */
function assertUbuAttendanceOwner_() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== 'cyborged30s@gmail.com')
    throw new Error('Jalankan dan deploy presensi hanya sebagai cyborged30s@gmail.com.');
}
function attendanceJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function doPost(e) {
  var lock = LockService.getScriptLock(),
    locked = false;
  try {
    assertUbuAttendanceOwner_();
    if (!e || !e.postData || e.postData.contents.length > 400000)
      throw new Error('Invalid request');
    var envelope = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('UBU_ATTENDANCE_SECRET');
    if (
      !secret ||
      secret.length < 32 ||
      typeof envelope.payload !== 'string' ||
      !/^[a-f0-9]{64}$/.test(envelope.signature || '')
    )
      throw new Error('Invalid request');
    var expected = Utilities.computeHmacSha256Signature(
      envelope.payload,
      secret,
      Utilities.Charset.UTF_8,
    )
      .map(function (b) {
        return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
      })
      .join('');
    var mismatch = 0;
    for (var i = 0; i < 64; i++)
      mismatch |= expected.charCodeAt(i) ^ envelope.signature.charCodeAt(i);
    if (mismatch) throw new Error('Invalid request');
    var data = JSON.parse(envelope.payload);
    if (
      data.action !== 'attendance' ||
      !Number.isFinite(data.timestamp) ||
      Math.abs(Date.now() - data.timestamp) > 300000 ||
      !/^[a-f0-9-]{36}$/.test(data.nonce || '')
    )
      throw new Error('Expired request');
    lock.waitLock(5000);
    locked = true;
    return attendanceJson_(attendanceUbu_(data));
  } catch {
    return attendanceJson_({ok: false, owner: 'cyborged30s@gmail.com', code: 'BUSY'});
  } finally {
    if (locked) lock.releaseLock();
  }
}
