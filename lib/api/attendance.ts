import {json, fail, hash, limited, type Route, type Ctx, db, E} from './_context';
import {canAttend} from '../attendance-access';
import {attendanceRequest, attendanceStatus} from '../attendance-bridge';
import {z} from 'zod';

const sample = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().positive().max(100),
  timestamp: z.number().finite().positive(),
});
const record = z
  .object({
    kind: z.enum(['masuk', 'pulang']),
    challenge: z.string().uuid(),
    samples: z.array(sample).min(3).max(12),
    clientNow: z.number().finite().positive(),
    photo: z
      .string()
      .min(100)
      .max(45000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/),
    operationId: z.string().uuid(),
  })
  .strict();
const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => {
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });
const leave = z
  .object({
    start: validDate,
    end: validDate,
    kind: z.enum(['sakit', 'keperluan_keluarga', 'lainnya']),
    note: z.string().trim().min(1).max(500),
    operationId: z.string().uuid(),
  })
  .strict()
  .refine(
    value =>
      value.end >= value.start && Date.parse(value.end) - Date.parse(value.start) <= 31 * 86400000,
  );

export const attendanceRoute: Route = {
  prefix: 'attendance/',
  auth: 'member',
  gate: true,
  handler: async ({req, path, b, u}: Ctx) => {
    if (!(await canAttend(db(), u))) fail('Presensi hanya tersedia untuk Tuan Rumah aktif.', 403);
    const cookie = req.headers.get('cookie')?.match(/(?:^|;\s*)ubu_session=([^;]+)/)?.[1] || '';
    const actor = {member: u.id, employee: u.employee, session: await hash(cookie)};
    const call = (operation: string, input: Record<string, unknown> = {}) =>
      attendanceRequest(E(), operation, actor, input);
    if (path === 'attendance/state' && req.method === 'GET') {
      if (!attendanceStatus(E()).configured) return json({configured: false});
      await limited(req, 'attendance-read:' + u.id, 90, 60);
      return json({configured: true, ...(await call('state'))});
    }
    if (path === 'attendance/challenge' && req.method === 'POST') {
      const parsed = z
        .object({kind: z.enum(['masuk', 'pulang'])})
        .strict()
        .safeParse(b);
      if (!parsed.success) fail('Jenis presensi tidak valid.');
      await limited(req, 'attendance-challenge:' + u.id, 15, 300);
      return json(await call('challenge', parsed.data));
    }
    if (path === 'attendance/record' && req.method === 'POST') {
      const parsed = record.safeParse(b);
      if (!parsed.success) fail('Foto dan bukti lokasi yang valid diperlukan.');
      await limited(req, 'attendance-record:' + u.id, 12, 300);
      return json(await call('record', parsed.data));
    }
    if (path === 'attendance/history' && req.method === 'GET') {
      const month = new URL(req.url).searchParams.get('month') || '';
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail('Bulan tidak valid.');
      await limited(req, 'attendance-read:' + u.id, 90, 60);
      return json(await call('history', {month}));
    }
    if (path === 'attendance/leave' && req.method === 'POST') {
      const parsed = leave.safeParse(b);
      if (!parsed.success)
        fail(
          'Periksa tanggal, jenis izin, dan keterangan (maksimal 500 karakter; rentang maksimal 31 hari).',
        );
      await limited(req, 'attendance-leave:' + u.id, 8, 3600);
      return json(await call('leave', parsed.data));
    }
    if (path === 'attendance/photo' && req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('id') || '';
      if (!z.string().uuid().safeParse(id).success) fail('Bukti tidak ditemukan.', 404);
      await limited(req, 'attendance-read:' + u.id, 90, 60);
      const photo = await call('photo', {id});
      if (
        typeof photo.base64 !== 'string' ||
        photo.base64.length > 45000 ||
        !/^[A-Za-z0-9+/]+=*$/.test(photo.base64)
      )
        fail('Bukti tidak dapat dibaca.', 503);
      const bytes = Uint8Array.from(atob(photo.base64), char => char.charCodeAt(0));
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
        fail('Bukti tidak dapat dibaca.', 503);
      return new Response(bytes, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    fail('Tidak ditemukan.', 404);
  },
};
