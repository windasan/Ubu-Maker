type BridgeEnv = {UBU_ATTENDANCE_APPS_SCRIPT_URL?: string; UBU_ATTENDANCE_SECRET?: string};
export function attendanceStatus(env: BridgeEnv) {
  return {
    owner: 'cyborged30s@gmail.com',
    configured:
      /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
        env.UBU_ATTENDANCE_APPS_SCRIPT_URL || '',
      ) && String(env.UBU_ATTENDANCE_SECRET || '').length >= 32,
  };
}
export async function attendanceRequest(
  env: BridgeEnv,
  operation: string,
  actor: {member: string; employee: string; session: string},
  input: Record<string, unknown> = {},
) {
  if (!attendanceStatus(env).configured)
    throw Object.assign(
      new Error('Presensi belum terhubung. Hubungi pengelola untuk mengaktifkan layanan presensi.'),
      {status: 503},
    );
  const payload = JSON.stringify({
    action: 'attendance',
    operation,
    actor,
    input,
    timestamp: Date.now(),
    nonce: crypto.randomUUID(),
  });
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.UBU_ATTENDANCE_SECRET),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))),
    b => b.toString(16).padStart(2, '0'),
  ).join('');
  let result: any;
  try {
    const response = await fetch(env.UBU_ATTENDANCE_APPS_SCRIPT_URL!, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({payload, signature}),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error('bridge');
    result = await response.json();
  } catch {
    throw Object.assign(
      new Error(
        'Layanan presensi belum dapat dihubungi. Periksa status hari ini sebelum mengirim ulang.',
      ),
      {status: 503},
    );
  }
  if (result?.owner !== attendanceStatus(env).owner || typeof result.ok !== 'boolean')
    throw Object.assign(new Error('Layanan presensi belum siap. Hubungi pengelola.'), {
      status: 503,
    });
  if (!result.ok) {
    // Only defined, non-sensitive failure codes may cross the bridge boundary.
    const errors: Record<string, [number, string]> = {
      NOT_CONFIGURED: [503, 'Layanan presensi belum diaktifkan oleh pengelola.'],
      NOT_LINKED: [409, 'Akun Maker Anda belum dihubungkan ke data presensi. Hubungi pengelola.'],
      INACTIVE: [403, 'Akun presensi tidak aktif atau bukan akun staf Tuan Rumah.'],
      TIME_OFF: [409, 'Hari ini jadwal Time Off. Presensi tidak diperlukan.'],
      ALREADY_RECORDED: [409, 'Presensi ini sudah tercatat. Muat ulang status hari ini.'],
      NOT_CHECKED_IN: [409, 'Catat presensi masuk terlebih dahulu.'],
      CHALLENGE: [409, 'Sesi lokasi sudah berakhir atau tidak cocok. Ambil lokasi kembali.'],
      LOCATION: [400, 'Lokasi belum cukup akurat atau sudah kedaluwarsa. Ambil lokasi kembali.'],
      OUTSIDE: [403, 'Lokasi Anda di luar area villa yang ditetapkan.'],
      NO_GEOFENCE: [409, 'Area presensi villa belum ditetapkan. Hubungi pengelola.'],
      PHOTO: [400, 'Foto tidak valid atau terlalu besar. Ambil foto kembali.'],
      INPUT: [400, 'Periksa kembali isian presensi.'],
      NOT_FOUND: [404, 'Bukti presensi tidak ditemukan.'],
      BUSY: [503, 'Presensi sedang diproses. Periksa status hari ini sebelum mencoba kembali.'],
    };
    const [status, message] = errors[result.code] || [
      503,
      'Layanan presensi belum dapat memproses permintaan. Periksa status hari ini.',
    ];
    throw Object.assign(new Error(message), {status});
  }
  if (!result.data || typeof result.data !== 'object')
    throw Object.assign(new Error('Respons presensi tidak valid.'), {status: 503});
  return result.data as Record<string, any>;
}
