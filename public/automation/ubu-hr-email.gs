/** Employee verification only. Deploy as cyborged30s@gmail.com. No recovery actions. */
function assertHrEmailOwner_() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== 'cyborged30s@gmail.com')
    throw new Error('Gunakan akun cyborged30s@gmail.com.');
}
function setupHrEmail() {
  assertHrEmailOwner_();
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Kuota email belum tersedia.');
  console.log('Izin pengiriman email HR tersedia; deployment dan uji penerimaan masih diperlukan.');
}
function hrEmailJson_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function doPost(e) {
  var lock = LockService.getScriptLock(),
    locked = false;
  try {
    assertHrEmailOwner_();
    if (!e || !e.postData || e.postData.contents.length > 12000) throw new Error('Invalid request');
    var envelope = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('UBU_HR_EMAIL_SECRET');
    if (
      !secret ||
      secret.length < 32 ||
      typeof envelope.payload !== 'string' ||
      !/^[a-f0-9]{64}$/.test(envelope.signature || '')
    )
      throw new Error('Invalid request');
    var signature = Utilities.computeHmacSha256Signature(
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
      mismatch |= signature.charCodeAt(i) ^ envelope.signature.charCodeAt(i);
    if (mismatch) throw new Error('Invalid request');
    var data = JSON.parse(envelope.payload);
    if (
      !Number.isFinite(data.timestamp) ||
      Math.abs(Date.now() - data.timestamp) > 300000 ||
      !/^[a-f0-9-]{36}$/.test(data.nonce || '') ||
      ['employee-invitation', 'employee-test', 'status'].indexOf(data.action) < 0
    )
      throw new Error('Invalid request');
    if (data.action === 'status')
      return hrEmailJson_({
        ok: true,
        sender: 'cyborged30s@gmail.com',
        quotaAvailable: MailApp.getRemainingDailyQuota() > 0,
      });
    if (
      typeof data.email !== 'string' ||
      data.email.length > 150 ||
      !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(data.email) ||
      typeof data.nickname !== 'string' ||
      !data.nickname ||
      data.nickname.length > 40 ||
      !/^U[0-9]{5}$/.test(data.employee || '')
    )
      throw new Error('Invalid recipient');
    var origin = 'https://ubu.team.cryed.cloud';
    if (
      data.action === 'employee-invitation' &&
      (!/^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9]{8}$/.test(data.password || '') ||
        !/^https:\/\/ubu\.team\.cryed\.cloud\/ubu-maker#verify=[a-f0-9]{64}$/.test(
          data.verifyUrl || '',
        ))
    )
      throw new Error('Invalid invitation');
    lock.waitLock(5000);
    locked = true;
    var cache = CacheService.getScriptCache(),
      key = 'sent:' + data.nonce;
    if (cache.get(key)) return hrEmailJson_({ok: true, sender: 'cyborged30s@gmail.com'});
    if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Email quota');
    var body = 'Halo ' + data.nickname + ',\n\n';
    if (data.action === 'employee-invitation')
      body +=
        'HR mengundang Anda untuk verifikasi akun Ubu Maker.\n\nEmployee ID: ' +
        data.employee +
        '\nPassword sementara: ' +
        data.password +
        '\n\nBuka tautan ini:\n' +
        data.verifyUrl +
        '\n\nUndangan berlaku 24 jam. Ganti password sementara dengan password pribadi, lalu periksa dan lengkapi data Anda. Jangan bagikan password atau tautan ini.';
    else
      body +=
        'Ini adalah uji pengiriman email Ubu Maker. Password akun Anda tidak diubah.\n\nBuka Ubu Maker: ' +
        origin +
        '/ubu-maker\n\nMohon konfirmasi jika email ini sudah diterima.';
    body += '\n\nSalam,\nUbu Maker\ncyborged30s@gmail.com';
    MailApp.sendEmail({
      to: data.email,
      subject:
        data.action === 'employee-invitation'
          ? 'Ubu Maker — Verifikasi akun pegawai'
          : 'Ubu Maker — Uji pengiriman email HR',
      body: body,
      name: 'Ubu Maker',
      replyTo: 'cyborged30s@gmail.com',
    });
    cache.put(key, 'sent', 600);
    return hrEmailJson_({ok: true, sender: 'cyborged30s@gmail.com'});
  } catch {
    return hrEmailJson_({ok: false, sender: 'cyborged30s@gmail.com'});
  } finally {
    if (locked) lock.releaseLock();
  }
}
function doGet() {
  return hrEmailJson_({service: 'Ubu Maker HR email', method: 'signed POST only'});
}
