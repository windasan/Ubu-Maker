import {env} from 'cloudflare:workers';

const limit = 2_000_000;
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), {status});
};
const normal = (value: string) =>
  value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('id');
const types: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'application/pdf': 'pdf',
};

export async function validateSignature(data: any, files: FormData | null, fullName: string) {
  const mode = data.signatureMode;
  if (data.signatureConsent !== true || !['draw', 'upload', 'typed'].includes(mode))
    fail('Pilih cara tanda tangan dan centang pernyataan konfirmasi.');
  if (mode === 'typed') {
    const name =
      typeof data.signatureName === 'string' ? data.signatureName.trim().replace(/\s+/gu, ' ') : '';
    if (!name || name.length > 150 || normal(name) !== normal(fullName))
      fail('Tulis nama lengkap yang sama dengan nama pada profil.');
    return {mode, name};
  }
  const entry = files?.get('signature');
  if (!(entry instanceof File) || entry.size < 24 || entry.size > limit)
    fail('Unggah tanda tangan PNG, JPG atau PDF, maksimal 2 MB.');
  const file = entry as File;
  const sig = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const bytes = (...prefix: number[]) => prefix.every((v, i) => v === sig[i]);
  const png = bytes(137, 80, 78, 71, 13, 10, 26, 10),
    jpg = bytes(255, 216, 255),
    pdf = bytes(37, 80, 68, 70, 45);
  const type = png ? 'image/png' : jpg ? 'image/jpeg' : pdf ? 'application/pdf' : '';
  if (!type || (file.type && file.type !== type) || (mode === 'draw' && !png))
    fail('Format tanda tangan tidak cocok. Gunakan PNG, JPG atau PDF.');
  return {mode, file, type};
}

export async function storeSignature(
  member: string,
  signature: Awaited<ReturnType<typeof validateSignature>>,
) {
  const signedAt = new Date().toISOString(),
    bucket = (env as any).BUCKET;
  if (!signature.file) return {mode: signature.mode, name: signature.name, signedAt};
  if (!bucket) fail('Penyimpanan tanda tangan belum tersedia.', 503);
  const key = `hr/${member}/signature/${crypto.randomUUID()}.${types[signature.type!]}`;
  await bucket.put(key, await signature.file.arrayBuffer(), {
    httpMetadata: {contentType: signature.type},
  });
  return {mode: signature.mode, key, type: signature.type, signedAt};
}

export function signatureSummary(sig: any) {
  return sig
    ? {
        mode: sig.mode,
        signedAt: sig.signedAt,
        ...(sig.mode === 'typed' ? {name: sig.name} : {file: true}),
      }
    : null;
}

export async function deleteSignature(sig: any) {
  if (sig?.key) await (env as any).BUCKET?.delete(sig.key).catch(() => {});
}

export async function downloadSignature(sig: any) {
  if (!sig?.key || !types[sig.type]) fail('Berkas tanda tangan belum ada.', 404);
  const file = await (env as any).BUCKET?.get(sig.key);
  if (!file) fail('Berkas tanda tangan tidak ditemukan.', 404);
  return new Response(file.body, {
    headers: {
      'Content-Type': sig.type,
      'Content-Disposition': `attachment; filename="tanda-tangan.${types[sig.type]}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
