/** Ubu Team: deploy ONLY from ubu.maker@gmail.com. No secrets in source.
 * Script Property UBU_AUTOMATION_SECRET must match the Site runtime secret.
 * Deploy > Web app > Execute as Me > Anyone. Signed POST requests only.
 * Site runtime: UBU_APPS_SCRIPT_URL = deployed /exec URL.
 * All future scheduled Ubu Team tasks belong to this account's Apps Script.
 */
function setupUbuTeam() {
  assertUbuOwner_();
  if (MailApp.getRemainingDailyQuota() < 2) throw new Error('Kuota email belum tersedia.');
  console.log(
    'Akun pengirim terverifikasi. Set Script Property UBU_AUTOMATION_SECRET, lalu deploy Web app.',
  );
}
function assertUbuOwner_() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== 'ubu.maker@gmail.com') {
    throw new Error('Jalankan dan deploy hanya sebagai ubu.maker@gmail.com.');
  }
}
function doPost(e) {
  var lock = LockService.getScriptLock(),
    locked = false;
  try {
    assertUbuOwner_();
    if (!e || !e.postData || e.postData.contents.length > 400000)
      throw new Error('Invalid request');
    var envelope = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('UBU_AUTOMATION_SECRET');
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
      [
        'password-recovery',
        'new-registration',
        'employee-invitation',
        'employee-test',
        'recruitment-result',
      ].indexOf(data.action) < 0 ||
      !Number.isFinite(data.timestamp) ||
      Math.abs(Date.now() - data.timestamp) > 300000 ||
      !/^[a-f0-9-]{36}$/.test(data.nonce || '')
    )
      throw new Error('Expired request');
    if (data.action === 'recruitment-result') {
      lock.waitLock(5000);
      locked = true;
      sendRecruitmentResult_(data);
      return jsonUbu_({ok: true, sender: 'ubu.maker@gmail.com'});
    }
    if (data.action === 'employee-test') {
      if (
        typeof data.email !== 'string' ||
        data.email.length > 150 ||
        !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(data.email) ||
        typeof data.nickname !== 'string' ||
        data.nickname.length > 40
      )
        throw new Error('Invalid test');
      lock.waitLock(5000);
      locked = true;
      var testCache = CacheService.getScriptCache();
      if (testCache.get('sent:' + data.nonce)) throw new Error('Duplicate request');
      MailApp.sendEmail({
        to: data.email,
        subject: 'Ubu Maker — Uji email akun UVI',
        name: 'Ubu Maker',
        replyTo: 'ubuvilla.hrd@gmail.com',
        body:
          'Halo ' +
          data.nickname +
          ',\n\nIni adalah email uji Ubu Maker. Verifikasi pertama akun Anda sudah selesai. Silakan login dengan password pribadi melalui:\nhttps://ubu.team/ubu-maker\n\nPassword tidak diubah oleh pengiriman ini. Mohon balas untuk mengonfirmasi penerimaan email uji.\n\nUbu rumah kita.\nUbu Maker\nubu.maker@gmail.com',
      });
      testCache.put('sent:' + data.nonce, 'sent', 600);
      return jsonUbu_({ok: true, sender: 'ubu.maker@gmail.com'});
    }
    if (data.action === 'employee-invitation') {
      if (
        !/^U[0-9]{5}$/.test(data.employee || '') ||
        typeof data.email !== 'string' ||
        data.email.length > 150 ||
        !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(data.email) ||
        typeof data.nickname !== 'string' ||
        data.nickname.length > 40 ||
        !/^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9]{8}$/.test(data.password || '') ||
        !/^https:\/\/ubu\.team\/ubu-maker#verify=[a-f0-9]{64}$/.test(data.verifyUrl || '')
      )
        throw new Error('Invalid invitation');
      lock.waitLock(5000);
      locked = true;
      var invitationCache = CacheService.getScriptCache();
      if (invitationCache.get('sent:' + data.nonce)) throw new Error('Duplicate request');
      if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Daily quota reached');
      MailApp.sendEmail({
        to: data.email,
        subject: 'Ubu Maker — Uji verifikasi pertama akun UVI',
        name: 'Ubu Maker',
        replyTo: 'ubuvilla.hrd@gmail.com',
        body:
          'Halo ' +
          data.nickname +
          ',\n\nSelamat datang di Ubu Maker! 🌿\n\nData awal Anda sudah disiapkan dari catatan HR UVI. Ini adalah undangan uji terbatas.\n\nEmployee ID: ' +
          data.employee +
          '\nEmail undangan: ' +
          data.email +
          '\nPassword sementara (8 karakter): ' +
          data.password +
          '\n\nBuka tautan verifikasi pertama:\n' +
          data.verifyUrl +
          '\n\nUndangan berlaku 24 jam. Login menggunakan Employee ID dan password sementara di https://ubu.team/ubu-maker. Anda wajib mengganti password (minimal 8 karakter, huruf besar, huruf kecil dan angka) terlebih dahulu, kemudian login kembali untuk memeriksa dan melengkapi data diri, keluarga, pasfoto (wajib bagi laki-laki, opsional bagi perempuan), dan foto KTP. Setelah selesai gunakan tombol Login masuk biasa.\n\nJangan bagikan password atau tautan ini. Password pribadi baru hanya Anda yang mengetahui. Jika ada kesalahan email atau data, hubungi HR. Mohon balas untuk mengonfirmasi penerimaan email uji.\n\nUbu rumah kita.\nSalam hangat,\nUbu Maker\nubu.maker@gmail.com',
      });
      invitationCache.put('sent:' + data.nonce, 'sent', 600);
      return jsonUbu_({ok: true, sender: 'ubu.maker@gmail.com'});
    }
    if (data.action === 'new-registration') {
      if (
        typeof data.nickname !== 'string' ||
        data.nickname.length > 40 ||
        typeof data.employee !== 'string' ||
        data.employee.length > 50 ||
        typeof data.jobTitle !== 'string' ||
        data.jobTitle.length > 100 ||
        typeof data.email !== 'string' ||
        data.email.length > 150 ||
        !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(data.email) ||
        data.teamUrl !== 'https://ubu.team/ubu-maker'
      )
        throw new Error('Invalid registration');
      lock.waitLock(5000);
      locked = true;
      var registrationCache = CacheService.getScriptCache();
      if (registrationCache.get('sent:' + data.nonce)) throw new Error('Duplicate request');
      if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Daily quota reached');
      MailApp.sendEmail({
        to: 'ubuvilla.hrd@gmail.com',
        subject: 'Ubu Team — Registrasi baru menunggu verifikasi HR',
        name: 'Ubu Team',
        replyTo: 'ubu.maker@gmail.com',
        body:
          'Halo Tim HR,\n\nAda registrasi baru di Ubu Team.\n\nNama panggilan: ' +
          data.nickname +
          '\nNomor pegawai: ' +
          data.employee +
          '\nJabatan: ' +
          data.jobTitle +
          '\nEmail terdaftar: ' +
          data.email +
          '\n\nSilakan periksa identitas dan setujui akun melalui menu Tim & HR:\n' +
          data.teamUrl +
          '\n\nPassword, foto KTP, dan data keluarga tidak dilampirkan.\n\nSalam hangat,\nUbu Team',
      });
      registrationCache.put('sent:' + data.nonce, 'sent', 600);
      return jsonUbu_({ok: true, sender: 'ubu.maker@gmail.com'});
    }
    if (
      typeof data.email !== 'string' ||
      data.email.length > 150 ||
      !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(data.email) ||
      !/^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9]{8}$/.test(data.password || '') ||
      !/^https:\/\/ubu\.team\/ubu-maker#reset=[a-f0-9]{64}$/.test(data.resetUrl || '')
    )
      throw new Error('Invalid data');
    if (typeof data.nickname !== 'string' || data.nickname.length > 40)
      throw new Error('Invalid data');
    lock.waitLock(5000);
    locked = true;
    var cache = CacheService.getScriptCache(),
      key = 'sent:' + data.nonce;
    if (cache.get(key)) throw new Error('Duplicate request');
    if (MailApp.getRemainingDailyQuota() < 2) throw new Error('Daily quota reached');
    var text =
      'Halo ' +
      data.nickname +
      ',\n\nMari kembali berkarya bersama Ubu! 🌿\n\nPassword baru 8 karakter: ' +
      data.password +
      '\n\nBuka tautan berikut dan masukkan password di atas untuk menerapkannya:\n' +
      data.resetUrl +
      '\n\nTautan berlaku 30 menit dan sekali pakai. Anda juga boleh memilih password pribadi dengan huruf besar, kecil, dan angka.\n\nPassword lama tetap berlaku sampai pemulihan diselesaikan. Jika tidak meminta pemulihan, abaikan email ini dan hubungi HR.\n\nSalam hangat,\nUbu Team\nubu.maker@gmail.com';
    MailApp.sendEmail({
      to: data.email,
      cc: 'ubuvilla.hrd@gmail.com,ubu.maker@gmail.com',
      subject: 'Ubu Team — Pemulihan password',
      body: text,
      name: 'Ubu Team',
      replyTo: 'ubuvilla.hrd@gmail.com',
    });
    cache.put(key, 'sent', 600);
    return jsonUbu_({ok: true, sender: 'ubu.maker@gmail.com'});
  } catch (error) {
    return jsonUbu_({ok: false});
  } finally {
    if (locked) lock.releaseLock();
  }
}
function doGet() {
  return jsonUbu_({service: 'Ubu Team automation', method: 'signed POST only'});
}
function jsonUbu_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

// Recruitment notifications: signed server payload only; never log answers or addresses.
function sendRecruitmentResult_(data) {
  if (
    !/^UV-0[1-5]$/.test(data.code || '') ||
    !/^[a-f0-9-]{36}$/.test(data.submissionId || '') ||
    typeof data.name !== 'string' ||
    data.name.length > 120 ||
    !Array.isArray(data.recipients) ||
    data.recipients.length !== 4 ||
    new Set(data.recipients).size !== 4 ||
    data.recipients.some(function (x) {
      return typeof x !== 'string' || x.length > 150 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(x);
    }) ||
    data.dashboardUrl !== 'https://ubu.team/ubu-maker#recruitment' ||
    !data.result ||
    JSON.stringify(data.result).length > 150000 ||
    ![0, 5, 10, 15, 20].includes(data.penalty)
  )
    throw new Error('Invalid recruitment notice');
  var properties = PropertiesService.getScriptProperties(),
    key = 'recruitment-sent:' + data.submissionId;
  if (properties.getProperty(key)) return;
  if (MailApp.getRemainingDailyQuota() < 4) throw new Error('Daily quota reached');
  var submitted =
    Utilities.formatDate(new Date(data.submittedAt), 'Asia/Jakarta', 'dd MMM yyyy HH:mm:ss') +
    ' WIB';
  var body =
    'Halo Vestika, Deany, Kunto, dan Nandar,\n\nHasil simulasi Web Administrator telah diterima.\n\nKandidat: ' +
    data.name +
    ' (' +
    data.code +
    ')\nReceipt: ' +
    data.submissionId +
    '\nSubmit: ' +
    submitted +
    '\nDeadline: Jumat, 30 Oktober 2026 pukul 21.00 WIB\nPotongan keterlambatan: ' +
    data.penalty +
    ' poin (5 poin per 24 jam yang sudah dimulai, maksimal 20).\n\nSkor kompetensi menunggu penilaian reviewer. Survei gaji dan jadwal kerja terpisah dari skor.\n\nBuka Ubu Maker, lalu menu Ubu Maker to Be untuk membandingkan lima kandidat dan memberi nilai:\n' +
    data.dashboardUrl +
    '\n\nJawaban lengkap dan survei terlampir dalam JSON. Informasi rekrutmen bersifat internal; jangan diteruskan di luar empat reviewer tanpa persetujuan.\n\nUbu Maker';
  MailApp.sendEmail({
    to: data.recipients.join(','),
    subject: '[Ubu Maker to Be] ' + data.code + ' — Hasil tes ' + data.name,
    name: 'Ubu Maker',
    replyTo: 'ubuvilla.hrd@gmail.com',
    body: body,
    attachments: [
      Utilities.newBlob(
        JSON.stringify(
          {
            receipt: data.submissionId,
            submittedAt: data.submittedAt,
            penalty: data.penalty,
            result: data.result,
          },
          null,
          2,
        ),
        'application/json',
        'UbuMaker-' + data.code + '.json',
      ),
    ],
  });
  properties.setProperty(key, new Date().toISOString());
}
function recruitmentOutbox_(body) {
  assertUbuOwner_();
  var secret = PropertiesService.getScriptProperties().getProperty('UBU_AUTOMATION_SECRET');
  if (!secret || secret.length < 32) throw new Error('Missing secret');
  body.timestamp = Date.now();
  var text = JSON.stringify(body);
  var signature = Utilities.computeHmacSha256Signature(text, secret, Utilities.Charset.UTF_8)
    .map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join('');
  var response = UrlFetchApp.fetch('https://ubu.team/api/recruitment/outbox', {
    method: 'post',
    contentType: 'application/json',
    headers: {'X-Ubu-Signature': signature},
    payload: text,
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) throw new Error('Outbox unavailable');
  return JSON.parse(response.getContentText());
}
function retryUbuRecruitmentEmails() {
  assertUbuOwner_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var jobs = recruitmentOutbox_({action: 'list'}).jobs || [];
    jobs.forEach(function (job) {
      sendRecruitmentResult_(job);
      recruitmentOutbox_({action: 'ack', receipt: job.submissionId});
    });
  } finally {
    lock.releaseLock();
  }
}
function installRecruitmentRetry() {
  assertUbuOwner_();
  var existing = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'retryUbuRecruitmentEmails';
  });
  if (!existing.length)
    ScriptApp.newTrigger('retryUbuRecruitmentEmails').timeBased().everyMinutes(5).create();
}
