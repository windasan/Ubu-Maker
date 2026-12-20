import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomBytes, randomUUID, pbkdf2Sync} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {emitKeypressEvents} from 'node:readline';
import {firstAdminBatch, validateFirstAdmin} from './first-admin-data.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const owner = 'cyborged30s@gmail.com';

function readPassword(label) {
  process.stdout.write(label);
  return new Promise((resolve, reject) => {
    let value = '';
    const wasRaw = process.stdin.isRaw;
    const done = error => {
      process.stdin.removeListener('keypress', onKey);
      process.stdin.setRawMode(!!wasRaw);
      process.stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
      value = '';
    };
    const onKey = (text, key) => {
      if (key?.ctrl && key.name === 'c') return done(new Error('Dibatalkan.'));
      if (key?.name === 'return' || key?.name === 'enter') return done();
      if (key?.name === 'backspace') {
        value = Array.from(value).slice(0, -1).join('');
        return;
      }
      if (
        text &&
        !key?.ctrl &&
        !key?.meta &&
        !/[\x00-\x1f\x7f]/.test(text) &&
        value.length + text.length <= 128
      )
        value += text;
    };
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.on('keypress', onKey);
    process.stdin.resume();
  });
}

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error(
      'Jalankan dari terminal interaktif. Password tidak boleh melalui argumen atau pipe.',
    );
  process.env.WRANGLER_SEND_METRICS = 'false';
  process.env.WRANGLER_WRITE_LOGS = 'false';
  const auth = spawnSync(
    process.execPath,
    ['--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js', 'whoami'],
    {encoding: 'utf8', timeout: 45000},
  );
  if (auth.status !== 0 || !auth.stdout.includes(owner))
    throw new Error('Login Wrangler terlebih dahulu sebagai ' + owner + '.');
  const candidates = [
    path.join(os.homedir(), '.wrangler/config/default.toml'),
    path.join(process.env.APPDATA || '', 'xdg.config/.wrangler/config/default.toml'),
    path.join(
      process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'),
      '.wrangler/config/default.toml',
    ),
    path.join(os.homedir(), 'Library/Preferences/.wrangler/config/default.toml'),
  ];
  const authFile = candidates.find(p => fs.existsSync(p));
  const token =
    authFile && fs.readFileSync(authFile, 'utf8').match(/^oauth_token\s*=\s*"([^"\r\n]+)"/m)?.[1];
  if (!token) throw new Error('OAuth Wrangler tidak tersedia. Jalankan pnpm exec wrangler login.');
  const target = JSON.parse(fs.readFileSync('cloudflare.ubu-maker.json', 'utf8'));
  async function api(route, data) {
    const r = await fetch('https://api.cloudflare.com/client/v4/' + route, {
      method: data ? 'POST' : 'GET',
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      ...(data ? {body: JSON.stringify(data)} : {}),
      signal: AbortSignal.timeout(30000),
    });
    const result = await r.json();
    if (!r.ok || result.success === false || result.result?.some?.(q => q.success === false))
      throw new Error(
        'Operasi Cloudflare gagal (HTTP ' +
          r.status +
          '). Tidak ada password atau token yang ditampilkan.',
      );
    return result.result;
  }
  const user = await api('user');
  if (user.email?.toLowerCase() !== owner) throw new Error('Akun Cloudflare tidak sesuai.');
  const route =
    'accounts/' +
    target.CLOUDFLARE_ACCOUNT_ID +
    '/d1/database/' +
    target.UBU_CF_D1_DATABASE_ID +
    '/query';
  const existing = await api(route, {
    sql: "SELECT count(*) AS count FROM members WHERE role='super_admin'",
  });
  if (existing[0].results[0].count)
    throw new Error('Super admin sudah ada. Bootstrap tidak mengubah akun yang sudah dibuat.');
  console.log('Target: ' + target.UBU_CF_D1_DATABASE_NAME + ' / ' + target.customDomain);
  const prompt = createInterface({input: process.stdin, output: process.stdout});
  let identity;
  try {
    identity = {
      name: (await prompt.question('Nama admin: ')).trim(),
      employee: (await prompt.question('Employee ID (U00001): ')).trim().toUpperCase(),
      email: (await prompt.question('Email terdaftar: ')).trim().toLowerCase(),
    };
    validateFirstAdmin(identity);
    const answer = await prompt.question(
      'Buat super admin aktif dengan seluruh hak administrasi? Ketik BUAT: ',
    );
    if (answer.trim() !== 'BUAT') throw new Error('Dibatalkan.');
  } finally {
    prompt.close();
  }
  let password = await readPassword('Password baru (tersembunyi, min. 12 karakter): ');
  let confirmation = await readPassword('Ulangi password (tersembunyi): ');
  if (password !== confirmation) throw new Error('Password tidak sama. Tidak ada akun dibuat.');
  validateFirstAdmin(identity, password);
  const salt = randomBytes(32).toString('hex');
  const passwordHash =
    salt + ':' + pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  password = '';
  confirmation = '';
  const id = randomUUID();
  const batch = firstAdminBatch(
    identity,
    passwordHash,
    id,
    randomUUID(),
    Math.floor(Date.now() / 1000),
  );
  const result = await api(route, {batch});
  const created = result.at(-1)?.results?.[0];
  if (!created)
    throw new Error('Akun tidak dibuat: super admin sudah ada atau identitas sudah digunakan.');
  console.log(
    'Super admin aktif berhasil dibuat. Login dengan Employee ID ' +
      created.employee +
      ' di https://' +
      target.customDomain +
      '/ubu-maker',
  );
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
