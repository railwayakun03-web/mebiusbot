import sharp from 'sharp';
import fs from 'fs';
import { registry } from '../src/bot/command-handler.js';
import { runFfmpeg, withTempFiles, readStickerMetadata, assertBufferSize } from '../src/utils/media-handler.js';
import { initDatabase } from '../src/database/index.js';

export async function runMediaTests() {
  initDatabase();
  if (!registry.loaded) await registry.loadAll();

  const results = [];
  const check = async (label, fn) => {
    try {
      const detail = await fn();
      results.push({ section: 'Media', test: label, status: 'PASS', detail: detail || 'OK' });
    } catch (err) {
      results.push({ section: 'Media', test: label, status: 'FAIL', detail: err.message });
    }
  };

  // Generate real synthetic test assets (PNG, animated WebP, MP3, MP4)
  const testPng = await sharp({
    create: { width: 400, height: 300, channels: 4, background: { r: 220, g: 38, b: 38, alpha: 1 } },
  })
    .composite([{
      input: Buffer.from('<svg width="400" height="300"><rect x="40" y="40" width="320" height="220" rx="20" fill="#ffffff"/><text x="200" y="165" font-size="36" font-family="DejaVu Sans" text-anchor="middle" fill="#dc2626">MEBIUS</text></svg>'),
    }])
    .png()
    .toBuffer();

  const testMp3 = await withTempFiles(async (track) => {
    const out = track('.mp3');
    await runFfmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.5', '-c:a', 'libmp3lame', '-b:a', '128k', out]);
    return fs.readFileSync(out);
  });

  const testMp4 = await withTempFiles(async (track) => {
    const out = track('.mp4');
    await runFfmpeg([
      '-f', 'lavfi', '-i', 'testsrc=duration=1.5:size=320x240:rate=12',
      '-f', 'lavfi', '-i', 'sine=frequency=523:duration=1.5',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast',
      '-c:a', 'aac', '-shortest', out,
    ]);
    return fs.readFileSync(out);
  });

  const makeCtx = (cmdName, argsStr, mediaObj, extra = {}) => {
    const sent = [];
    const replies = [];
    return {
      sent,
      replies,
      ctx: {
        prefix: '.',
        command: cmdName,
        rawArgs: argsStr,
        args: argsStr ? argsStr.split(/\s+/).filter(Boolean) : [],
        chatJid: 'test@s.whatsapp.net',
        senderJid: '628000000001@s.whatsapp.net',
        senderPhone: '628000000001',
        senderName: 'Tester',
        isOwner: true,
        source: 'test',
        registry,
        downloadMedia: async () => mediaObj,
        sendMedia: async (c) => { sent.push(c); },
        reply: async (t) => { replies.push(t); },
        ...extra,
      },
    };
  };

  let staticStickerBuf = null;
  let animatedStickerBuf = null;

  // --- STICKER ---
  await check('.sticker (image -> WebP + EXIF)', async () => {
    const { ctx, sent } = makeCtx('sticker', 'TestPack | TestAuth', { kind: 'image', mime: 'image/png', buffer: testPng });
    await registry.get('sticker').execute(ctx);
    staticStickerBuf = sent[0]?.sticker;
    if (!staticStickerBuf) throw new Error('Sticker buffer missing');
    const meta = await readStickerMetadata(staticStickerBuf);
    if (meta.format !== 'webp' || meta.packname !== 'TestPack') throw new Error(`Bad meta: ${JSON.stringify(meta)}`);
    return `${meta.width}x${meta.height} webp, pack=${meta.packname}`;
  });

  await check('.s (alias sticker)', async () => {
    const { ctx, sent } = makeCtx('s', '', { kind: 'image', mime: 'image/png', buffer: testPng });
    await registry.get('s').execute(ctx);
    if (!sent[0]?.sticker) throw new Error('Alias .s failed');
    return `${sent[0].sticker.length} bytes`;
  });

  await check('.sticker (video -> animated WebP)', async () => {
    const { ctx, sent } = makeCtx('sticker', 'AnimPack | MEBIUS', { kind: 'video', mime: 'video/mp4', buffer: testMp4 });
    await registry.get('sticker').execute(ctx);
    animatedStickerBuf = sent[0]?.sticker;
    const meta = await readStickerMetadata(animatedStickerBuf);
    if (!meta.animated) throw new Error('Expected animated WebP');
    return `${meta.pages} frames, ${meta.sizeBytes} bytes`;
  });

  await check('.toimg (WebP -> PNG)', async () => {
    const { ctx, sent } = makeCtx('toimg', '', { kind: 'sticker', mime: 'image/webp', buffer: staticStickerBuf });
    await registry.get('toimg').execute(ctx);
    const meta = await sharp(sent[0].image).metadata();
    if (meta.format !== 'png') throw new Error('Not PNG');
    return `${meta.width}x${meta.height} png`;
  });

  await check('.tovideo (animated WebP -> MP4)', async () => {
    const { ctx, sent } = makeCtx('tovideo', '', { kind: 'sticker', mime: 'image/webp', buffer: animatedStickerBuf });
    await registry.get('tovideo').execute(ctx);
    if (!sent[0]?.video || sent[0].video.length < 1000) throw new Error('MP4 output missing/tiny');
    return `${sent[0].video.length} bytes mp4`;
  });

  await check('.take (EXIF rewrite)', async () => {
    const { ctx, sent } = makeCtx('take', 'NewPack | NewAuthor', { kind: 'sticker', mime: 'image/webp', buffer: staticStickerBuf });
    await registry.get('take').execute(ctx);
    const meta = await readStickerMetadata(sent[0].sticker);
    if (meta.packname !== 'NewPack' || meta.author !== 'NewAuthor') throw new Error('EXIF rewrite failed');
    return `pack=${meta.packname}, author=${meta.author}`;
  });

  await check('.circle (circular sticker)', async () => {
    const { ctx, sent } = makeCtx('circle', '', { kind: 'image', mime: 'image/png', buffer: testPng });
    await registry.get('circle').execute(ctx);
    if (!sent[0]?.sticker) throw new Error('Circle sticker missing');
    return `${sent[0].sticker.length} bytes`;
  });

  await check('.crop (16:9)', async () => {
    const { ctx, sent } = makeCtx('crop', '16:9', { kind: 'image', mime: 'image/png', buffer: testPng });
    const res = await registry.get('crop').execute(ctx);
    if (!sent[0]?.image || res.width <= res.height) throw new Error('Crop ratio wrong');
    return `${res.width}x${res.height}`;
  });

  await check('.stickerwm (visual watermark)', async () => {
    const { ctx, sent } = makeCtx('stickerwm', 'MEBIUS WM | Pack | Bimz', { kind: 'image', mime: 'image/png', buffer: testPng });
    await registry.get('stickerwm').execute(ctx);
    if (!sent[0]?.sticker) throw new Error('WM sticker missing');
    return `${sent[0].sticker.length} bytes`;
  });

  await check('.stickerinfo', async () => {
    const { ctx, replies } = makeCtx('stickerinfo', '', { kind: 'sticker', mime: 'image/webp', buffer: staticStickerBuf });
    const res = await registry.get('stickerinfo').execute(ctx);
    if (!replies[0]?.includes('TestPack') || res.format !== 'webp') throw new Error('Missing metadata');
    return `pages=${res.pages}`;
  });

  // --- AUDIO (21-30) ---
  for (const [cmdName, arg, srcMedia] of [
    ['tomp3', '', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['toaudio', '', { kind: 'video', ext: '.mp4', mime: 'video/mp4', buffer: testMp4 }],
    ['bass', '10', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['deep', '', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['nightcore', '', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['slow', '0.8', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['fast', '1.4', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['reverse', '', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
    ['volume', '+6dB', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 }],
  ]) {
    await check(`.${cmdName} (FFmpeg real audio)`, async () => {
      const { ctx, sent } = makeCtx(cmdName, arg, srcMedia);
      await registry.get(cmdName).execute(ctx);
      if (!sent[0]?.audio || sent[0].audio.length < 1000) throw new Error('Audio output empty');
      return `${sent[0].audio.length} bytes`;
    });
  }

  await check('.audioinfo (FFprobe real metadata)', async () => {
    const { ctx, replies } = makeCtx('audioinfo', '', { kind: 'audio', ext: '.mp3', mime: 'audio/mpeg', buffer: testMp3 });
    const res = await registry.get('audioinfo').execute(ctx);
    if (!res.codec || !replies[0]?.includes('mp3')) throw new Error('Bad probe result');
    return `${res.codec}, ${res.sampleRate}Hz, ${res.durationSec.toFixed(2)}s`;
  });

  // --- IMAGE (31-39) ---
  for (const [cmdName, arg] of [
    ['blur', '4'], ['sharpen', '2'], ['brightness', '1.4'], ['contrast', '1.3'],
    ['grayscale', ''], ['mirror', ''], ['flip', ''], ['rotate', '90'], ['resize', '200x150'],
  ]) {
    await check(`.${cmdName} (Sharp real image)`, async () => {
      const { ctx, sent } = makeCtx(cmdName, arg, { kind: 'image', mime: 'image/png', buffer: testPng });
      await registry.get(cmdName).execute(ctx);
      if (!sent[0]?.image || sent[0].image.length < 500) throw new Error('Image output empty');
      return `${sent[0].image.length} bytes png`;
    });
  }

  // --- VIDEO (41-50) ---
  for (const [cmdName, arg, key] of [
    ['compress', 'medium', 'video'],
    ['gif', '2', 'document'],
    ['mp4', '', 'video'],
    ['mute', '', 'video'],
    ['speedvideo', '1.5', 'video'],
    ['reversevideo', '', 'video'],
    ['thumbnail', '0.5', 'image'],
    ['extractframe', '0.3', 'image'],
  ]) {
    await check(`.${cmdName} (FFmpeg real video)`, async () => {
      const { ctx, sent } = makeCtx(cmdName, arg, { kind: 'video', ext: '.mp4', mime: 'video/mp4', buffer: testMp4 });
      await registry.get(cmdName).execute(ctx);
      if (!sent[0]?.[key] || sent[0][key].length < 500) throw new Error(`Missing ${key} output`);
      return `${sent[0][key].length} bytes`;
    });
  }

  await check('.videoinfo (FFprobe real metadata)', async () => {
    const { ctx } = makeCtx('videoinfo', '', { kind: 'video', ext: '.mp4', mime: 'video/mp4', buffer: testMp4 });
    const res = await registry.get('videoinfo').execute(ctx);
    if (res.width !== 320 || res.height !== 240) throw new Error('Wrong dimensions');
    return `${res.width}x${res.height} ${res.codec}`;
  });

  await check('.mergevideo (2 videos concat)', async () => {
    const { ctx, sent } = makeCtx('mergevideo', '', null, { extraMediaBuffers: [testMp4, testMp4] });
    await registry.get('mergevideo').execute(ctx);
    if (!sent[0]?.video || sent[0].video.length < 2000) throw new Error('Merged video empty');
    return `${sent[0].video.length} bytes merged mp4`;
  });

  // --- QR Round-trip (103 + 104) & TebakGambar card (87) ---
  let qrBuf = null;
  await check('.qr -> .readqr round-trip', async () => {
    const q1 = makeCtx('qr', 'https://mebiusbot.dpdns.org', null);
    await registry.get('qr').execute(q1.ctx);
    qrBuf = q1.sent[0]?.image;
    const q2 = makeCtx('readqr', '', { kind: 'image', mime: 'image/png', buffer: qrBuf });
    const decoded = await registry.get('readqr').execute(q2.ctx);
    if (decoded.data !== 'https://mebiusbot.dpdns.org') throw new Error(`QR mismatch: ${decoded.data}`);
    return decoded.data;
  });

  await check('.tebakgambar (Sharp SVG card)', async () => {
    const { ctx, sent } = makeCtx('tebakgambar', '', null);
    await registry.get('tebakgambar').execute(ctx);
    if (!sent[0]?.image) throw new Error('Card missing');
    return `${sent[0].image.length} bytes png`;
  });

  // --- Negative tests: corrupt & oversized ---
  await check('Corrupt media file rejected cleanly', async () => {
    const { ctx } = makeCtx('sticker', '', { kind: 'image', mime: 'image/png', buffer: Buffer.from('NOT_AN_IMAGE_1234') });
    let threw = false;
    try { await registry.get('sticker').execute(ctx); } catch { threw = true; }
    if (!threw) throw new Error('Corrupt file should throw');
    return 'Rejected corrupt buffer';
  });

  await check('Oversized buffer rejected cleanly', async () => {
    const fakeBig = Buffer.alloc(2 * 1024 * 1024);
    let threw = false;
    try { assertBufferSize(fakeBig, 1); } catch { threw = true; }
    if (!threw) throw new Error('Oversized buffer should throw');
    return 'Rejected >1MB limit';
  });

  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await runMediaTests();
  for (const r of res) console.log(`[${r.status}] ${r.test}: ${r.detail}`);
  const fails = res.filter((r) => r.status === 'FAIL').length;
  console.log(`\nMedia Tests: ${res.length - fails}/${res.length} PASS`);
  process.exit(fails ? 1 : 0);
}
