/**
 * Presensi Tuan Rumah for Ubu Maker.
 * Deploy WITH ubu-attendance-webapp.gs, only as cyborged30s@gmail.com.
 * Properties: UBU_PRESENSI_SPREADSHEET_ID; optional UBU_PRESENSI_LOG_SHEET.
 * Enable the advanced Google Sheets service (Sheets API v4).
 * No triggers, email, public photo sharing, or name/phone based account linking.
 */
var UBU_ATTENDANCE_HEADERS_ = {
  staff: [
    'id',
    'nama',
    'no_hp',
    'pin_hash',
    'role',
    'villa',
    'aktif',
    'tanggal_bergabung',
    'jam_masuk',
    'jam_pulang',
    'jadwal_mingguan',
  ],
  settings: ['key', 'value'],
  presensi: [
    'id',
    'staff_id',
    'nama_staff',
    'villa',
    'tanggal',
    'waktu_masuk',
    'waktu_pulang',
    'foto_masuk',
    'foto_pulang',
    'status',
    'terlambat',
  ],
  foto: ['id', 'staff_id', 'filename', 'mime', 'data', 'created_at'],
  izin: [
    'id',
    'staff_id',
    'nama_staff',
    'villa',
    'tanggal',
    'tanggal_selesai',
    'jenis',
    'keterangan',
    'status',
    'dibuat',
  ],
  maker_members: ['member', 'employee', 'staff_id', 'active'],
  maker_presensi_audit: [
    'id',
    'operation_id',
    'presensi_id',
    'staff_id',
    'member',
    'employee',
    'tanggal',
    'waktu',
    'jenis',
    'lat',
    'lng',
    'accuracy',
    'photo_sha256',
    'request_hash',
    'signature',
    'created_at',
  ],
};
function attendanceFail_(code) {
  throw Object.assign(new Error('Attendance request rejected'), {attendanceCode: code});
}
function attendanceBook_() {
  var id = PropertiesService.getScriptProperties().getProperty('UBU_PRESENSI_SPREADSHEET_ID');
  if (!id || !/^[A-Za-z0-9_-]{10,150}$/.test(id)) attendanceFail_('NOT_CONFIGURED');
  return SpreadsheetApp.openById(id);
}
function attendanceLogName_() {
  var name =
    PropertiesService.getScriptProperties().getProperty('UBU_PRESENSI_LOG_SHEET') || 'presensi';
  if (!/^[A-Za-z0-9_ -]{1,60}$/.test(name)) attendanceFail_('NOT_CONFIGURED');
  return name;
}
function setupUbuPresensi() {
  assertUbuAttendanceOwner_();
  if (typeof Sheets === 'undefined')
    throw new Error('Aktifkan layanan Google Sheets API v4 terlebih dahulu.');
  var book = attendanceBook_();
  Object.keys(UBU_ATTENDANCE_HEADERS_).forEach(function (key) {
    var name = key === 'presensi' ? attendanceLogName_() : key;
    var sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (!sheet.getLastRow()) sheet.appendRow(UBU_ATTENDANCE_HEADERS_[key]);
    attendanceTable_(book, key); // Validate existing headers without overwriting any data.
  });
  console.log(
    'Struktur presensi siap. Isi maker_members, jadwal, dan geofence; deploy ulang dan uji dengan akun Tuan Rumah.',
  );
}
function attendanceTable_(book, key) {
  var sheet = book.getSheetByName(key === 'presensi' ? attendanceLogName_() : key);
  if (!sheet || !sheet.getLastRow()) attendanceFail_('NOT_CONFIGURED');
  var values = sheet.getDataRange().getDisplayValues();
  var headers = UBU_ATTENDANCE_HEADERS_[key];
  if (
    headers.some(function (h, i) {
      return values[0][i] !== h;
    })
  )
    attendanceFail_('NOT_CONFIGURED');
  return {
    sheet: sheet,
    rows: values.slice(1).filter(function (r) {
      return r[0];
    }),
  };
}
function attendanceTrue_(value) {
  return value === 'TRUE' || value === 'true' || value === '1';
}
function attendanceDate_(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !isNaN(Date.parse(value)) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value
  );
}
function attendanceDay_(now) {
  return Utilities.formatDate(new Date(now), 'Asia/Jakarta', 'yyyy-MM-dd');
}
function attendanceTime_(now) {
  return Utilities.formatDate(new Date(now), 'Asia/Jakarta', 'HH:mm');
}
function attendancePerson_(book, actor) {
  if (
    !actor ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(actor.member || '') ||
    !/^U[0-9]{5}$/.test(actor.employee || '') ||
    !/^[a-f0-9]{64}$/.test(actor.session || '')
  )
    attendanceFail_('INPUT');
  var links = attendanceTable_(book, 'maker_members').rows;
  var matches = links.filter(function (r) {
    return r[0] === actor.member || r[1] === actor.employee;
  });
  if (
    matches.length !== 1 ||
    matches[0][0] !== actor.member ||
    matches[0][1] !== actor.employee ||
    !attendanceTrue_(matches[0][3]) ||
    links.filter(function (r) {
      return r[2] === matches[0][2] && attendanceTrue_(r[3]);
    }).length !== 1
  )
    attendanceFail_('NOT_LINKED');
  var staff = attendanceTable_(book, 'staff').rows.filter(function (r) {
    return r[0] === matches[0][2];
  });
  if (
    staff.length !== 1 ||
    staff[0][4] !== 'staff' ||
    !attendanceTrue_(staff[0][6]) ||
    !staff[0][5]
  )
    attendanceFail_('INACTIVE');
  return staff[0];
}
function attendanceSchedule_(staff, settings, date) {
  var day = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'][
    new Date(date + 'T12:00:00Z').getUTCDay()
  ];
  var schedule = {};
  try {
    schedule = JSON.parse(staff[10] || '{}');
  } catch (_) {
    attendanceFail_('NOT_CONFIGURED');
  }
  var entry = schedule[day] || {};
  var start = entry.masuk || staff[8] || settings.jam_masuk_batas || '08:00';
  var end = entry.pulang || staff[9] || settings.jam_pulang_awal || '17:00';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end))
    attendanceFail_('NOT_CONFIGURED');
  return {start: start, end: end, timeOff: entry.time_off === true};
}
function attendanceSettings_(book) {
  var settings = Object.create(null);
  attendanceTable_(book, 'settings').rows.forEach(function (row) {
    settings[row[0]] = row[1];
  });
  return settings;
}
function attendanceFence_(settings, villa) {
  var fence;
  try {
    fence = JSON.parse(settings['geofence:' + villa] || 'null');
  } catch (_) {
    return null;
  }
  return fence &&
    Number.isFinite(fence.lat) &&
    Math.abs(fence.lat) <= 90 &&
    Number.isFinite(fence.lng) &&
    Math.abs(fence.lng) <= 180 &&
    Number.isFinite(fence.radius) &&
    fence.radius >= 10 &&
    fence.radius <= 1000
    ? fence
    : null;
}
function attendanceRecordView_(row) {
  var photo = function (id) {
    return /^[a-f0-9-]{36}$/.test(id || '') ? id : null;
  };
  return {
    id: row[0],
    date: row[4],
    timeIn: row[5],
    timeOut: row[6],
    status: row[9],
    late: attendanceTrue_(row[10]),
    photoIn: photo(row[7]),
    photoOut: photo(row[8]),
  };
}
function attendanceHex_(bytes) {
  return bytes
    .map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join('');
}
function attendanceDigest_(value) {
  return attendanceHex_(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8),
  );
}
function attendanceDistance_(a, b) {
  var rad = Math.PI / 180,
    dlat = (b.lat - a.lat) * rad,
    dlng = (b.lng - a.lng) * rad;
  var h =
    Math.pow(Math.sin(dlat / 2), 2) +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.pow(Math.sin(dlng / 2), 2);
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function attendanceGps_(input, challenge, now, fence) {
  if (
    !Array.isArray(input.samples) ||
    input.samples.length < 3 ||
    input.samples.length > 12 ||
    !Number.isFinite(input.clientNow) ||
    Math.abs(input.clientNow - now) > 600000 ||
    now - challenge.issuedAt < 1500 ||
    now - challenge.issuedAt > 90000
  )
    attendanceFail_('LOCATION');
  var offset = input.clientNow - now;
  var samples = input.samples.slice().sort(function (a, b) {
    return a.timestamp - b.timestamp;
  });
  samples.forEach(function (s, i) {
    if (
      !s ||
      !Number.isFinite(s.lat) ||
      Math.abs(s.lat) > 90 ||
      !Number.isFinite(s.lng) ||
      Math.abs(s.lng) > 180 ||
      !Number.isFinite(s.accuracy) ||
      s.accuracy <= 0 ||
      s.accuracy > 100 ||
      !Number.isFinite(s.timestamp) ||
      s.timestamp - offset < challenge.issuedAt - 5000 ||
      s.timestamp - offset > now + 2000
    )
      attendanceFail_('LOCATION');
    if (
      i &&
      (s.timestamp <= samples[i - 1].timestamp ||
        attendanceDistance_(s, samples[i - 1]) / ((s.timestamp - samples[i - 1].timestamp) / 1000) >
          50)
    )
      attendanceFail_('LOCATION');
  });
  if (
    samples[samples.length - 1].timestamp - samples[0].timestamp < 1500 ||
    input.clientNow - samples[samples.length - 1].timestamp > 15000
  )
    attendanceFail_('LOCATION');
  var median = function (key) {
    var n = samples
      .map(function (s) {
        return s[key];
      })
      .sort(function (a, b) {
        return a - b;
      });
    var m = Math.floor(n.length / 2);
    return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
  };
  var point = {lat: median('lat'), lng: median('lng'), accuracy: median('accuracy')};
  if (attendanceDistance_(point, fence) > fence.radius + Math.min(point.accuracy, 30))
    attendanceFail_('OUTSIDE');
  return point;
}
function attendanceAppend_(sheet, values) {
  return {
    appendCells: {
      sheetId: sheet.getSheetId(),
      rows: [
        {
          values: values.map(function (v) {
            return {userEnteredValue: {stringValue: String(v == null ? '' : v)}};
          }),
        },
      ],
      fields: 'userEnteredValue',
    },
  };
}
function attendanceBatch_(book, requests) {
  if (typeof Sheets === 'undefined') attendanceFail_('NOT_CONFIGURED');
  // A single Sheets batch commits the photo, attendance and signed audit together.
  Sheets.Spreadsheets.batchUpdate({requests: requests}, book.getId());
}
function attendanceUbu_(data) {
  var owner = 'cyborged30s@gmail.com';
  try {
    return {ok: true, owner: owner, data: attendanceRun_(data)};
  } catch (error) {
    return {ok: false, owner: owner, code: error.attendanceCode || 'BUSY'};
  }
}
function attendanceRun_(data) {
  var book = attendanceBook_(),
    staff = attendancePerson_(book, data.actor),
    input = data.input || {};
  var now = Date.now(),
    date = attendanceDay_(now),
    time = attendanceTime_(now);
  var settings = attendanceSettings_(book),
    schedule = attendanceSchedule_(staff, settings, date);
  var fence = attendanceFence_(settings, staff[5]),
    table = attendanceTable_(book, 'presensi');
  var records = table.rows.filter(function (r) {
    return r[1] === staff[0];
  });
  var today = records.filter(function (r) {
    return r[4] === date;
  });
  if (today.length > 1) attendanceFail_('BUSY');
  if (data.operation === 'state')
    return {
      date: date,
      serverTime: time,
      villa: staff[5],
      schedule: schedule,
      areaReady: !!fence,
      ready: !!fence && typeof Sheets !== 'undefined',
      today: today[0] ? attendanceRecordView_(today[0]) : null,
    };
  if (data.operation === 'history') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month || '')) attendanceFail_('INPUT');
    return {
      records: records
        .filter(function (r) {
          return r[4].slice(0, 7) === input.month;
        })
        .sort(function (a, b) {
          return b[4].localeCompare(a[4]);
        })
        .slice(0, 62)
        .map(attendanceRecordView_),
      leaves: attendanceTable_(book, 'izin')
        .rows.filter(function (r) {
          return r[1] === staff[0] && r[4].slice(0, 7) === input.month;
        })
        .slice(-62)
        .reverse()
        .map(function (r) {
          return {id: r[0], start: r[4], end: r[5], kind: r[6], note: r[7], status: r[8]};
        }),
    };
  }
  if (data.operation === 'photo') {
    // An owned log record must reference the photo, and its staff owner must match.
    if (
      !records.some(function (r) {
        return r[7] === input.id || r[8] === input.id;
      })
    )
      attendanceFail_('NOT_FOUND');
    var photos = attendanceTable_(book, 'foto').rows.filter(function (r) {
      return r[0] === input.id && r[1] === staff[0];
    });
    if (photos.length !== 1 || photos[0][3] !== 'image/jpeg') attendanceFail_('NOT_FOUND');
    return {base64: photos[0][4]};
  }
  if (data.operation === 'leave') {
    if (
      !attendanceDate_(input.start) ||
      !attendanceDate_(input.end) ||
      input.end < input.start ||
      Date.parse(input.end) - Date.parse(input.start) > 31 * 86400000 ||
      ['sakit', 'keperluan_keluarga', 'lainnya'].indexOf(input.kind) < 0 ||
      typeof input.note !== 'string' ||
      !input.note.trim() ||
      input.note.length > 500 ||
      !/^[a-f0-9-]{36}$/.test(input.operationId || '')
    )
      attendanceFail_('INPUT');
    var izin = attendanceTable_(book, 'izin'),
      prior = izin.rows.find(function (r) {
        return r[0] === input.operationId;
      });
    if (prior) {
      if (
        prior[1] !== staff[0] ||
        prior[4] !== input.start ||
        prior[5] !== input.end ||
        prior[6] !== input.kind ||
        prior[7] !== input.note.trim()
      )
        attendanceFail_('INPUT');
      return {id: prior[0], status: prior[8]};
    }
    attendanceBatch_(book, [
      attendanceAppend_(izin.sheet, [
        input.operationId,
        staff[0],
        staff[1],
        staff[5],
        input.start,
        input.end,
        input.kind,
        input.note.trim(),
        'menunggu',
        new Date(now).toISOString(),
      ]),
    ]);
    return {id: input.operationId, status: 'menunggu'};
  }
  if (
    ['challenge', 'record'].indexOf(data.operation) < 0 ||
    ['masuk', 'pulang'].indexOf(input.kind) < 0
  )
    attendanceFail_('INPUT');
  var audit = attendanceTable_(book, 'maker_presensi_audit');
  var inputHash = attendanceDigest_(JSON.stringify(input));
  if (data.operation === 'record') {
    if (!/^[a-f0-9-]{36}$/.test(input.operationId || '')) attendanceFail_('INPUT');
    var priorAudit = audit.rows.find(function (r) {
      return r[1] === input.operationId;
    });
    if (priorAudit) {
      if (
        priorAudit[3] !== staff[0] ||
        priorAudit[4] !== data.actor.member ||
        priorAudit[8] !== input.kind ||
        priorAudit[13] !== inputHash
      )
        attendanceFail_('INPUT');
      return {
        id: priorAudit[2],
        receipt: priorAudit[14].slice(0, 8).toUpperCase(),
        date: priorAudit[6],
        time: priorAudit[7],
        kind: priorAudit[8],
      };
    }
  }
  if (schedule.timeOff) attendanceFail_('TIME_OFF');
  if (!fence) attendanceFail_('NO_GEOFENCE');
  if (input.kind === 'masuk' && today[0] && today[0][5]) attendanceFail_('ALREADY_RECORDED');
  if (input.kind === 'pulang' && (!today[0] || !today[0][5])) attendanceFail_('NOT_CHECKED_IN');
  if (input.kind === 'pulang' && today[0][6]) attendanceFail_('ALREADY_RECORDED');
  var cache = CacheService.getScriptCache();
  if (data.operation === 'challenge') {
    var challenge = Utilities.getUuid();
    cache.put(
      'attendance:' + challenge,
      JSON.stringify({
        member: data.actor.member,
        session: data.actor.session,
        staff: staff[0],
        villa: staff[5],
        kind: input.kind,
        issuedAt: now,
      }),
      90,
    );
    return {challenge: challenge, issuedAt: now, expiresAt: now + 90000};
  }
  var raw =
    /^[a-f0-9-]{36}$/.test(input.challenge || '') && cache.get('attendance:' + input.challenge);
  var challenge = raw && JSON.parse(raw);
  if (
    !challenge ||
    challenge.member !== data.actor.member ||
    challenge.session !== data.actor.session ||
    challenge.staff !== staff[0] ||
    challenge.villa !== staff[5] ||
    challenge.kind !== input.kind ||
    now - challenge.issuedAt > 90000
  )
    attendanceFail_('CHALLENGE');
  var point = attendanceGps_(input, challenge, now, fence);
  if (
    typeof input.photo !== 'string' ||
    input.photo.length > 45000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(input.photo)
  )
    attendanceFail_('PHOTO');
  var base64 = input.photo.split(',')[1],
    bytes = Utilities.base64Decode(base64);
  if (
    bytes.length < 100 ||
    (bytes[0] + 256) % 256 !== 255 ||
    (bytes[1] + 256) % 256 !== 216 ||
    (bytes[2] + 256) % 256 !== 255 ||
    (bytes[bytes.length - 2] + 256) % 256 !== 255 ||
    (bytes[bytes.length - 1] + 256) % 256 !== 217
  )
    attendanceFail_('PHOTO');
  var photoHash = attendanceHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
  var id = today[0] ? today[0][0] : Utilities.getUuid(),
    photoId = Utilities.getUuid();
  var row = today[0]
    ? today[0].slice(0, 11)
    : [
        id,
        staff[0],
        staff[1],
        staff[5],
        date,
        time,
        '',
        photoId,
        '',
        time > schedule.start ? 'terlambat' : 'hadir',
        time > schedule.start ? 'TRUE' : 'FALSE',
      ];
  if (input.kind === 'pulang') {
    row[6] = time;
    row[8] = photoId;
    if (time < schedule.end) row[9] = 'pulang_awal';
  }
  var evidence = [
    id,
    staff[0],
    data.actor.member,
    data.actor.employee,
    date,
    time,
    input.kind,
    point.lat,
    point.lng,
    point.accuracy,
    photoHash,
    input.operationId,
    inputHash,
  ];
  var signature = attendanceHex_(
    Utilities.computeHmacSha256Signature(
      JSON.stringify(evidence),
      PropertiesService.getScriptProperties().getProperty('UBU_ATTENDANCE_SECRET'),
      Utilities.Charset.UTF_8,
    ),
  );
  var requests = [
    attendanceAppend_(attendanceTable_(book, 'foto').sheet, [
      photoId,
      staff[0],
      input.kind + '_' + date + '.jpg',
      'image/jpeg',
      base64,
      new Date(now).toISOString(),
    ]),
  ];
  if (!today[0]) requests.push(attendanceAppend_(table.sheet, row));
  else {
    // Locate the physical row without collapsing blank rows in the source sheet.
    var all = table.sheet.getDataRange().getDisplayValues(),
      index = all.findIndex(function (r) {
        return r[0] === id;
      });
    requests.push({
      updateCells: {
        start: {sheetId: table.sheet.getSheetId(), rowIndex: index, columnIndex: 0},
        rows: [
          {
            values: row.map(function (v) {
              return {userEnteredValue: {stringValue: String(v || '')}};
            }),
          },
        ],
        fields: 'userEnteredValue',
      },
    });
  }
  requests.push(
    attendanceAppend_(audit.sheet, [
      Utilities.getUuid(),
      input.operationId,
      id,
      staff[0],
      data.actor.member,
      data.actor.employee,
      date,
      time,
      input.kind,
      point.lat,
      point.lng,
      point.accuracy,
      photoHash,
      inputHash,
      signature,
      new Date(now).toISOString(),
    ]),
  );
  attendanceBatch_(book, requests);
  cache.remove('attendance:' + input.challenge);
  return {
    id: id,
    receipt: signature.slice(0, 8).toUpperCase(),
    date: date,
    time: time,
    kind: input.kind,
  };
}
