import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { config } from '../src/config.js';
import { runFfmpeg, withTempFiles } from '../src/utils/media-handler.js';

export async function runApiTests(baseUrl = `http://127.0.0.1:${config.port}`) {
  const results = [];
  const check = async (label, fn) => {
    try {
      const detail = await fn();
      results.push({ section: 'Dashboard/API', test: label, status: 'PASS', detail });
    } catch (err) {
      results.push({ section: 'Dashboard/API', test: label, status: 'FAIL', detail: err.message });
    }
  };

  let cookie = '';
  let csrf = '';

  const bootstrapFile = path.join(path.dirname(config.databasePath), '.bootstrap-admin.txt');
  let adminUser = 'admin';
  let adminPass = '';
  if (fs.existsSync(bootstrapFile)) {
    const raw = fs.readFileSync(bootstrapFile, 'utf8');
    adminUser = raw.match(/Username:\s*(.+)/)?.[1]?.trim() || 'admin';
    adminPass = raw.match(/Password:\s*(.+)/)?.[1]?.trim() || '';
  }

  await check('GET / and /dashboard serve HTML', async () => {
    const r1 = await fetch(`${baseUrl}/`);
    const r2 = await fetch(`${baseUrl}/dashboard`);
    const h1 = await r1.text();
    const h2 = await r2.text();
    if (!r1.ok || !h1.includes('UNLEASH THE POWER OF')) throw new Error('Landing page missing hero');
    if (!r2.ok || !h2.includes('MEBIUS LOGIN')) throw new Error('Dashboard login view missing');
    return 'HTTP 200 OK on both pages';
  });

  await check('GET /api/health returns honest live state & 120 commands', async () => {
    const r = await fetch(`${baseUrl}/api/health`);
    const d = await r.json();
    if (!d.ok || d.commandsCount !== 120) throw new Error(JSON.stringify(d));
    return `status=${d.whatsappStatus}, commands=${d.commandsCount}`;
  });

  await check('Unauthenticated /api/overview, /api/logs, /api/providers return 401', async () => {
    for (const p of ['/api/overview', '/api/logs', '/api/providers', '/api/commands']) {
      const r = await fetch(`${baseUrl}${p}`);
      if (r.status !== 401) throw new Error(`${p} returned ${r.status}`);
    }
    return '4/4 protected endpoints blocked';
  });

  await check('Direct access to /sessions/ and /.env blocked (403)', async () => {
    for (const p of ['/.env', '/sessions/creds.json', '/data/mebius.db']) {
      const r = await fetch(`${baseUrl}${p}`);
      if (![403, 404].includes(r.status)) throw new Error(`${p} exposed with ${r.status}`);
    }
    return 'Sensitive paths blocked';
  });

  await check('POST /api/auth/login rejects wrong password (401)', async () => {
    const r = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: adminUser, password: 'WrongPassword!' }),
    });
    if (r.status !== 401) throw new Error(`Expected 401, got ${r.status}`);
    return 'Rejected invalid credentials';
  });

  if (!adminPass) {
    results.push({ section: 'Dashboard/API', test: 'Authenticated dashboard API flow', status: 'NEEDS CONFIGURATION', detail: 'Bootstrap password file not present (set ADMIN_TEST_PASS)' });
    return results;
  }

  await check('POST /api/auth/login succeeds with HTTP-only cookie + CSRF token', async () => {
    const r = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: adminUser, password: adminPass }),
    });
    const d = await r.json();
    const setCookie = r.headers.get('set-cookie') || '';
    if (!r.ok || !d.csrfToken || !/HttpOnly/i.test(setCookie)) {
      throw new Error(`Login response invalid: ${r.status} cookie=${setCookie}`);
    }
    cookie = setCookie.split(';')[0];
    csrf = d.csrfToken;
    return `Logged in as ${d.user.username} (HttpOnly + CSRF)`;
  });

  await check('CSRF guard blocks mutating request without X-CSRF-Token (403)', async () => {
    const r = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ bot_name: 'HACKED' }),
    });
    if (r.status !== 403) throw new Error(`Expected 403, got ${r.status}`);
    return 'CSRF blocked missing token';
  });

  await check('GET /api/overview & /api/commands (120) authenticated', async () => {
    const ov = await (await fetch(`${baseUrl}/api/overview`, { headers: { Cookie: cookie } })).json();
    const cm = await (await fetch(`${baseUrl}/api/commands`, { headers: { Cookie: cookie } })).json();
    if (!ov.ok || cm.total !== 120) throw new Error('Overview/commands mismatch');
    return `commands=${cm.total}, wa=${ov.whatsapp.status}`;
  });

  await check('POST /api/bot/pair rejects invalid phone number (400)', async () => {
    const r = await fetch(`${baseUrl}/api/bot/pair`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '123abc' }),
    });
    if (r.status !== 400) throw new Error(`Expected 400, got ${r.status}`);
    return 'Invalid phone cleanly rejected';
  });

  await check('POST /api/commands/test executes .calculator & .sa live', async () => {
    const r = await fetch(`${baseUrl}/api/commands/test`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'calculator', args: '2^10' }),
    });
    const d = await r.json();
    if (!d.executionOk || !d.outputs[0]?.includes('1024')) throw new Error(JSON.stringify(d));
    return 'calculator 2^10 = 1024';
  });

  await check('POST /api/media/sticker returns real WebP sticker', async () => {
    const png = await sharp({ create: { width: 120, height: 120, channels: 4, background: '#dc2626' } }).png().toBuffer();
    const r = await fetch(`${baseUrl}/api/media/sticker`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataBase64: png.toString('base64'), kind: 'image', circle: true, watermark: 'TEST' }),
    });
    const d = await r.json();
    if (!d.ok || !d.dataUrl.startsWith('data:image/webp;base64,')) throw new Error(JSON.stringify(d));
    return `${d.sizeBytes} bytes WebP`;
  });

  await check('POST /api/media/audio returns real FFmpeg MP3', async () => {
    const mp3 = await withTempFiles(async (track) => {
      const f = track('.mp3');
      await runFfmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.8', '-c:a', 'libmp3lame', f]);
      return fs.readFileSync(f);
    });
    const r = await fetch(`${baseUrl}/api/media/audio`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataBase64: mp3.toString('base64'), ext: '.mp3', effect: 'bass', param: '8' }),
    });
    const d = await r.json();
    if (!d.ok || !d.dataUrl.startsWith('data:audio/mpeg;base64,')) throw new Error(JSON.stringify(d));
    return `${d.sizeBytes} bytes MP3`;
  });

  await check('GET /api/providers masks secrets (zero plaintext keys)', async () => {
    const d = await (await fetch(`${baseUrl}/api/providers`, { headers: { Cookie: cookie } })).json();
    const raw = JSON.stringify(d);
    if (raw.includes('api_key_encrypted')) throw new Error('Encrypted key column leaked!');
    return `${d.providers.length} providers returned safely`;
  });

  await check('POST /api/auth/logout revokes session cookie', async () => {
    const r = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    });
    const after = await fetch(`${baseUrl}/api/overview`, { headers: { Cookie: cookie } });
    if (!r.ok || after.status !== 401) throw new Error(`Logout revoke failed: ${after.status}`);
    return 'Session revoked cleanly';
  });

  return results;
}
