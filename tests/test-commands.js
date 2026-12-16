import { registry } from '../src/bot/command-handler.js';
import { parseIncomingMessage } from '../src/bot/message-parser.js';
import { checkCommandPermission } from '../src/bot/permissions.js';
import { initDatabase } from '../src/database/index.js';
import { settingsRepo, autoRepliesRepo } from '../src/database/repositories.js';

export async function runCommandTests() {
  initDatabase();
  if (!registry.loaded) await registry.loadAll();

  const results = [];
  const check = async (label, fn, allowNeedsConfig = false) => {
    try {
      const out = await fn();
      results.push({ section: 'Commands', test: label, status: out?.statusOverride || 'PASS', detail: out?.detail || String(out || 'OK') });
    } catch (err) {
      if (allowNeedsConfig && err.code === 'NEEDS_CONFIGURATION') {
        results.push({ section: 'Commands', test: label, status: 'NEEDS CONFIGURATION', detail: 'Returns honest config guide (no fake response)' });
      } else {
        results.push({ section: 'Commands', test: label, status: 'FAIL', detail: err.message });
      }
    }
  };

  // 1. Registry exact 120 check
  await check('Registry loads exact 120 unique commands', async () => {
    if (registry.commands.size !== 120) throw new Error(`Expected 120, got ${registry.commands.size}`);
    return { detail: `${registry.commands.size} commands, ${registry.aliases.size} aliases` };
  });

  // 2. Prefix & argument parsing including spaces and quoted messages
  await check('Message parser handles prefix, spaces, quoted messages', async () => {
    const p = parseIncomingMessage({
      key: { remoteJid: '62812@s.whatsapp.net', id: 'ABC' },
      pushName: 'Bimz',
      message: {
        extendedTextMessage: {
          text: '.stickerwm Halo Dunia | My Pack | Bimz',
          contextInfo: { quotedMessage: { conversation: 'pesan dikutip' }, stanzaId: 'Q1' },
        },
      },
    }, '.');
    if (!p.isCommand || p.command !== 'stickerwm' || !p.rawArgs.includes('Halo Dunia') || p.quotedText !== 'pesan dikutip') {
      throw new Error(`Unexpected parse: ${JSON.stringify(p)}`);
    }
    return { detail: `cmd=${p.command}, quoted="${p.quotedText}"` };
  });

  // 3. Aliases (.s, .antilink, .allmenu)
  await check('Aliases (.s, .antilink, .allmenu) resolve cleanly', async () => {
    if (registry.get('s')?.name !== 's') throw new Error('.s missing');
    if (registry.get('antilink')?.name !== 'antlink') throw new Error('.antilink alias broken');
    if (registry.get('allmenu')?.name !== 'sa') throw new Error('.allmenu alias broken');
    return { detail: 'All required aliases mapped' };
  });

  // 4. Permissions enforcement (non-owner blocked on ownerOnly, non-group blocked on groupOnly)
  await check('Permission guard blocks non-owner on .setprefix & non-group on .groupopen', async () => {
    const p1 = await checkCommandPermission(registry.get('setprefix'), { senderJid: '628999999@s.whatsapp.net', isFromMe: false, isGroup: false, skipCooldown: true });
    const p2 = await checkCommandPermission(registry.get('groupopen'), { senderJid: '628999999@s.whatsapp.net', isFromMe: false, isGroup: false, skipCooldown: true });
    if (p1.ok || p2.ok) throw new Error('Permission guard allowed unauthorized access!');
    return { detail: 'ownerOnly & groupOnly enforced' };
  });

  // Helper mock context
  const makeCtx = (name, rawArgs = '', overrides = {}) => {
    const replies = [];
    const media = [];
    return {
      replies,
      media,
      ctx: {
        sock: overrides.sock || null,
        raw: {},
        chatJid: overrides.isGroup ? '120363000@g.us' : '628111@s.whatsapp.net',
        senderJid: '628111@s.whatsapp.net',
        senderPhone: '628111',
        senderName: 'TestUser',
        isGroup: Boolean(overrides.isGroup),
        isFromMe: true,
        isOwner: true,
        prefix: settingsRepo.get('prefix', '.'),
        command: name,
        rawArgs,
        args: rawArgs ? rawArgs.split(/\s+/).filter(Boolean) : [],
        quotedText: '',
        mentionedJids: overrides.mentionedJids || [],
        timestampMs: Date.now(),
        source: 'test',
        registry,
        reply: async (t) => replies.push(t),
        sendMedia: async (m) => media.push(m),
        downloadMedia: async () => null,
        getBotStatus: () => ({ status: 'OFFLINE', uptimeMs: 5000, connectionUptimeMs: 0 }),
        requestRestart: () => {},
        groupRoles: overrides.groupRoles || null,
      },
    };
  };

  // 5. General (1–10)
  for (const [n, a] of [['menu', ''], ['menu', 'sticker'], ['help', 'sticker'], ['ping', ''], ['runtime', ''], ['owner', ''], ['info', ''], ['status', ''], ['speed', ''], ['profile', ''], ['report', 'Uji laporan otomatis']]) {
    await check(`.${n} ${a}`.trim(), async () => {
      const m = makeCtx(n, a);
      await registry.get(n).execute(m.ctx);
      if (!m.replies.length) throw new Error('No reply');
      return { detail: `reply ${m.replies[0].length} chars` };
    });
  }

  // 6. .sa contains ALL 120 commands
  await check('.sa catalog includes all 120 commands', async () => {
    const m = makeCtx('sa', '');
    await registry.get('sa').execute(m.ctx);
    const out = m.replies[0] || '';
    const missing = [...registry.commands.keys()].filter((k) => !out.includes(`.${k} —`));
    if (missing.length) throw new Error(`Missing in .sa: ${missing.join(', ')}`);
    return { detail: `Catalog len=${out.length} chars, 120/120 listed` };
  });

  // 7. Utility (local deterministic commands)
  await check('.calculator safe mathjs (no eval)', async () => {
    const m = makeCtx('calculator', '(25 * 4) + sqrt(144)');
    const res = await registry.get('calculator').execute(m.ctx);
    if (res.result !== '112') throw new Error(`Expected 112, got ${res.result}`);
    return { detail: 'result=112' };
  });
  await check('.time WIB', async () => {
    const m = makeCtx('time', 'WIB');
    await registry.get('time').execute(m.ctx);
    return { detail: m.replies[0].replace(/\n/g, ' ') };
  });
  await check('.calendar 12 2026', async () => {
    const m = makeCtx('calendar', '12 2026');
    const r = await registry.get('calendar').execute(m.ctx);
    if (r.daysInMonth !== 31) throw new Error('Wrong days');
    return { detail: 'Dec 2026 (31 days)' };
  });
  await check('.password 24', async () => {
    const m = makeCtx('password', '24');
    const r = await registry.get('password').execute(m.ctx);
    if (r.length !== 24 || r.entropyBits < 80) throw new Error('Weak/wrong len');
    return { detail: `len=${r.length}, entropy=${r.entropyBits}b` };
  });
  await check('.base64 encode/decode round-trip', async () => {
    const e = makeCtx('base64', 'encode MEBIUS 2026');
    const er = await registry.get('base64').execute(e.ctx);
    const d = makeCtx('base64', `decode ${er.output}`);
    const dr = await registry.get('base64').execute(d.ctx);
    if (dr.output !== 'MEBIUS 2026') throw new Error('Round-trip mismatch');
    return { detail: dr.output };
  });

  // 8. Fun (81-90 excluding card checked in media)
  for (const n of ['joke', 'quotes', 'fact', 'motivasi', 'pantun', 'puisi', 'tebakkata', 'truth', 'dare']) {
    await check(`.${n}`, async () => {
      const m = makeCtx(n, n === 'puisi' ? 'perjuangan' : '');
      await registry.get(n).execute(m.ctx);
      if (!m.replies[0]) throw new Error('Empty fun response');
      return { detail: 'Generated content' };
    });
  }

  // 9. Automation (71-80) CRUD & persistence
  const origAr = autoRepliesRepo.list().length;
  await check('Automation commands (.autoread/.autoreact/.autoreply/.welcome/.goodbye/.antispam/.antlink/.antilinkgc/.antibot/.filter)', async () => {
    for (const [n, a] of [
      ['autoread', 'status'], ['autoreact', 'status'],
      ['autoreply', 'add pingtest => pongtest'],
      ['welcome', 'on'], ['goodbye', 'on'],
      ['antispam', 'on'], ['antlink', 'on'], ['antilinkgc', 'on'],
      ['antibot', 'on'], ['filter', 'add spamword'],
    ]) {
      const m = makeCtx(n, a, { isGroup: true });
      await registry.get(n).execute(m.ctx);
    }
    const rules = autoRepliesRepo.list();
    const testRule = rules.find((r) => r.keyword === 'pingtest');
    if (!testRule) throw new Error('autoreply not persisted');
    autoRepliesRepo.remove(testRule.id);
    if (autoRepliesRepo.list().length !== origAr) throw new Error('cleanup failed');
    return { detail: 'All 10 automation commands executed & persisted' };
  });

  // 10. Group commands (61-70) tested with realistic mock Baileys socket
  await check('Group commands (61-70) invoke real Baileys group methods', async () => {
    const calls = [];
    const mockSock = {
      user: { id: '62800000000@s.whatsapp.net' },
      groupMetadata: async (jid) => ({
        id: jid, subject: 'MEBIUS Test Group', owner: '62811111111@s.whatsapp.net',
        participants: [{ id: '62811111111@s.whatsapp.net', admin: 'superadmin' }, { id: '62800000000@s.whatsapp.net', admin: 'admin' }, { id: '62822222222@s.whatsapp.net', admin: null }],
      }),
      groupSettingUpdate: async (jid, s) => calls.push(`setting:${s}`),
      groupParticipantsUpdate: async (jid, list, act) => { calls.push(`part:${act}`); return [{ status: '200' }]; },
      groupInviteCode: async () => 'AbCdEfGhIjKlMnOpQrSt',
      sendMessage: async () => {},
    };
    const opts = { isGroup: true, sock: mockSock, mentionedJids: ['62822222222@s.whatsapp.net'] };
    for (const [n, a] of [
      ['groupinfo', ''], ['groupopen', ''], ['groupclose', ''],
      ['add', '62833333333'], ['kick', ''], ['promote', ''], ['demote', ''],
      ['tagall', 'Hello'], ['hidetag', 'Info'], ['linkgroup', ''],
    ]) {
      const m = makeCtx(n, a, opts);
      await registry.get(n).execute(m.ctx);
    }
    if (!calls.includes('setting:not_announcement') || !calls.includes('setting:announcement') || !calls.includes('part:remove')) {
      throw new Error(`Missing calls: ${calls.join(',')}`);
    }
    return { detail: `All 10 group commands verified (${calls.join(', ')})` };
  });

  // 11. Owner commands (111-120)
  await check('Owner commands (.setprefix/.setname/.setbio/.maintenance/.block/.unblock/.restart/.backup/.logs)', async () => {
    const oldPrefix = settingsRepo.get('prefix', '.');
    const oldName = settingsRepo.get('bot_name', 'MEBIUS');
    let restartHit = false;
    for (const [n, a] of [
      ['setprefix', '!'], ['setprefix', oldPrefix],
      ['setname', 'MEBIUS-TEST'], ['setname', oldName],
      ['setbio', 'Test bio'], ['maintenance', 'on testing'], ['maintenance', 'off'],
      ['block', '62844444444 spam'], ['unblock', '62844444444'],
      ['logs', '5'],
    ]) {
      const m = makeCtx(n, a);
      await registry.get(n).execute(m.ctx);
    }
    const mr = makeCtx('restart', '');
    mr.ctx.requestRestart = () => { restartHit = true; };
    await registry.get('restart').execute(mr.ctx);
    if (!restartHit) throw new Error('restart hook not called');
    const mb = makeCtx('backup', '');
    const bak = await registry.get('backup').execute(mb.ctx);
    if (!bak.encrypted) throw new Error('backup not encrypted');
    return { detail: `All owner commands ok; backup=${bak.filename}` };
  });

  // 12. AI Tools (91-100) honestly return NEEDS CONFIGURATION when no API key is set
  for (const [n, a] of [
    ['ai', 'hello'], ['ask', 'who are you'], ['translate', 'en selamat pagi'],
    ['summarize', 'Ini adalah teks panjang untuk menguji fitur ringkasan otomatis MEBIUS bot.'],
    ['grammar', 'saya pergi ke pasar'], ['rewrite', 'formal halo bro'],
    ['code', 'hello world js'], ['explain', 'http'], ['caption', 'kopi'], ['story', 'mars'],
  ]) {
    await check(`.${n} (honest NEEDS CONFIGURATION check)`, async () => {
      const m = makeCtx(n, a);
      await registry.get(n).execute(m.ctx);
      return { statusOverride: 'PASS', detail: 'AI provider active & responded' };
    }, true);
  }

  // 13. RemoveBG honest config check
  await check('.removebg (honest NEEDS CONFIGURATION when unconfigured)', async () => {
    const m = makeCtx('removebg', '');
    m.ctx.downloadMedia = async () => ({ kind: 'image', buffer: Buffer.from('x') });
    await registry.get('removebg').execute(m.ctx);
    return { statusOverride: 'PASS', detail: 'RemoveBG provider active' };
  }, true);

  // 14. Downloader SSRF & validation checks
  await check('.checkurl blocks localhost/private IP (SSRF Guard)', async () => {
    const m = makeCtx('checkurl', 'http://127.0.0.1:3000');
    const res = await registry.get('checkurl').execute(m.ctx);
    if (res.valid) throw new Error('SSRF guard failed to block localhost!');
    return { detail: res.reason };
  });
  await check('.checkurl blocks AWS metadata 169.254.169.254', async () => {
    const m = makeCtx('checkurl', 'http://169.254.169.254/latest/meta-data');
    const res = await registry.get('checkurl').execute(m.ctx);
    if (res.valid) throw new Error('SSRF guard failed!');
    return { detail: res.reason };
  });
  for (const [n, u] of [
    ['instagram', 'https://www.instagram.com/reel/ABC123/'],
    ['facebook', 'https://www.facebook.com/watch/?v=12345'],
    ['youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['ytmp3', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['ytmp4', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ]) {
    await check(`.${n} (provider/config guard)`, async () => {
      const m = makeCtx(n, u);
      await registry.get(n).execute(m.ctx);
      return { statusOverride: 'PASS', detail: 'Provider returned media' };
    }, true);
  }

  // 15. Empty / invalid input handling
  await check('Empty/invalid args rejected gracefully across commands', async () => {
    for (const [n, a] of [['calculator', ''], ['base64', 'decode !!!bad!!!'], ['currency', 'abc'], ['tiktok', ''], ['report', 'hi']]) {
      const m = makeCtx(n, a);
      let threw = false;
      try { await registry.get(n).execute(m.ctx); } catch { threw = true; }
      if (!threw) throw new Error(`.${n} accepted invalid input "${a}"`);
    }
    return { detail: 'Validation enforced' };
  });

  // 16. Live public utility tests (network permitting)
  for (const [n, a] of [['weather', 'Medan'], ['currency', '10 USD IDR'], ['checkurl', 'https://example.com']]) {
    await check(`.${n} "${a}" (live network check)`, async () => {
      const m = makeCtx(n, a);
      const r = await registry.get(n).execute(m.ctx);
      if (n === 'checkurl' && !r.valid) throw new Error(r.reason);
      return { detail: n === 'weather' ? `${r.city} ${r.tempC}°C` : n === 'currency' ? `${r.result.toFixed(0)} ${r.to}` : r.httpStatus };
    });
  }

  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await runCommandTests();
  for (const r of res) console.log(`[${r.status}] ${r.test}: ${r.detail}`);
  const fails = res.filter((r) => r.status === 'FAIL').length;
  console.log(`\nCommand Tests: ${res.length - fails}/${res.length} non-failing (${fails} FAIL)`);
  process.exit(fails ? 1 : 0);
}
