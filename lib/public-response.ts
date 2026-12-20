export function publicError(status: 404 | 500, villa = false, requestId?: string) {
  const title =
    status === 500
      ? 'Halaman belum dapat dimuat'
      : villa
        ? 'Villa belum tersedia'
        : 'Halaman tidak ditemukan';
  const message =
    status === 500
      ? 'Silakan coba kembali dalam beberapa saat.'
      : villa
        ? 'Hubungi Ubu untuk pilihan menginap lainnya.'
        : 'Temukan villa dan informasi perjalanan melalui beranda Ubu.';
  return new Response(
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} | Ubu Hospitality</title><style>body{margin:0;background:#f5f3ec;color:#173e35;font:18px/1.6 system-ui,sans-serif}main{max-width:640px;margin:12vh auto;padding:32px}a{color:#087765}small{letter-spacing:.08em}h1{line-height:1.2}</style></head><body><main><small>UBU HOSPITALITY · ${status}</small><h1>${title}</h1><p>${message}</p><a href="/">Ke beranda</a> · <a href="/villas">Lihat villa</a></main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Content-Type-Options': 'nosniff',
        ...(requestId ? {'X-Request-ID': requestId} : {}),
      },
    },
  );
}
