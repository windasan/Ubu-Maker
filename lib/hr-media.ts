export const questions = [
  'Apa hal yang membuatmu bahagia hari ini?',
  'Apa yang paling menyenangkan bekerja di Ubu Villa?',
  'Apa arti keluarga untukmu?',
  'Hal kecil apa yang kamu syukuri hari ini?',
  'Kebaikan sederhana apa yang ingin kamu lakukan hari ini?',
];
function bad(message: string, status = 400): never {
  throw Object.assign(new Error(message), {status});
}
export async function readBody(req: Request) {
  const multipart = req.headers.get('content-type')?.startsWith('multipart/form-data');
  const max = multipart
    ? new URL(req.url).pathname === '/api/hiring/save'
      ? 8300000
      : new URL(req.url).pathname === '/api/profile'
        ? 7400000
        : new URL(req.url).pathname === '/api/profile/signature'
          ? 2100000
          : 5300000
    : new URL(req.url).pathname === '/api/attendance/record'
      ? 56000
      : new URL(req.url).pathname === '/api/surveys/submit'
        ? 240000
        : 24000;
  if (Number(req.headers.get('content-length') || 0) > max) bad('Data terlalu besar.', 413);
  const reader = req.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        bad('Data terlalu besar.', 413);
      }
      chunks.push(value);
    }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  try {
    if (multipart) {
      const f = await new Response(bytes, {
        headers: {'Content-Type': req.headers.get('content-type')!},
      }).formData();
      return {data: JSON.parse(String(f.get('data'))), files: f};
    }
    return {data: JSON.parse(new TextDecoder().decode(bytes)), files: null};
  } catch {
    bad('Format data tidak valid.');
  }
}
export async function validateMedia(f: FormData | null, b: any) {
  if (!f) bad('Pasfoto dan rekaman suara diperlukan.');
  const photo = f!.get('photo'),
    voice = f!.get('voice');
  if ((b.gender !== 'female' && !(photo instanceof File)) || !(voice instanceof File))
    bad('Pasfoto wajib untuk laki-laki dan rekaman suara diperlukan.');
  if (photo !== null && !(photo instanceof File)) bad('Foto tidak valid.');
  if (
    (photo && (photo.size < 32 || photo.size > 600000)) ||
    voice.size < 32 ||
    voice.size > 3500000
  )
    bad('Foto maksimal 600 KB dan suara maksimal 3,5 MB.', 413);
  const p = photo ? new Uint8Array(await photo.slice(0, 16).arrayBuffer()) : new Uint8Array(),
    v = new Uint8Array(await voice.slice(0, 16).arrayBuffer());
  const ascii = (x: Uint8Array, a: number, n: number) => String.fromCharCode(...x.slice(a, a + n));
  const image =
    !photo ||
    (photo.type === 'image/jpeg' && p[0] === 255 && p[1] === 216 && p[2] === 255) ||
    (photo?.type === 'image/png' && p[0] === 137 && ascii(p, 1, 3) === 'PNG') ||
    (photo?.type === 'image/webp' && ascii(p, 0, 4) === 'RIFF' && ascii(p, 8, 4) === 'WEBP');
  const audio =
    (voice.type.startsWith('audio/webm') &&
      v[0] === 26 &&
      v[1] === 69 &&
      v[2] === 223 &&
      v[3] === 163) ||
    (voice.type.startsWith('audio/ogg') && ascii(v, 0, 4) === 'OggS') ||
    (voice.type.startsWith('audio/mp4') && ascii(v, 4, 4) === 'ftyp') ||
    (['audio/wav', 'audio/x-wav'].includes(voice.type) &&
      ascii(v, 0, 4) === 'RIFF' &&
      ascii(v, 8, 4) === 'WAVE') ||
    (voice.type === 'audio/mpeg' &&
      (ascii(v, 0, 3) === 'ID3' || (v[0] === 255 && (v[1] & 224) === 224)));
  if (!image || !audio) bad('Format foto atau suara tidak didukung.');
  if (
    !questions.includes(b.voiceQuestion) ||
    !Number.isFinite(b.voiceDuration) ||
    b.voiceDuration < 1 ||
    b.voiceDuration > 61
  )
    bad('Pilih satu pertanyaan dan rekam suara selama 1–60 detik.');
  return {photo, voice};
}
export async function saveMedia(bucket: any, id: string, files: any, b: any) {
  if (!bucket) bad('Penyimpanan HR belum tersedia.', 503);
  const prefix = 'hr/' + id + '/' + crypto.randomUUID();
  const media: any = {
    question: b.voiceQuestion,
    duration: b.voiceDuration,
    uploadedAt: new Date().toISOString(),
  };
  try {
    for (const kind of ['photo', 'voice']) {
      const file = files[kind];
      if (!file) continue;
      const key = prefix + '/' + kind;
      await bucket.put(key, await file.arrayBuffer(), {
        httpMetadata: {contentType: file.type.split(';')[0]},
      });
      media[kind] = {key, type: file.type.split(';')[0], size: file.size};
    }
    return media;
  } catch (e) {
    await bucket.delete([prefix + '/photo', prefix + '/voice']);
    throw e;
  }
}
export async function deleteMedia(bucket: any, media: any) {
  if (media) await bucket.delete(['photo', 'voice'].map(k => media[k]?.key).filter(Boolean));
}
