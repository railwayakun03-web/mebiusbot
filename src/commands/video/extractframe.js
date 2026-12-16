import { processVideoBuffer, probeMediaBuffer } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 49,
  name: 'extractframe',
  category: 'video',
  description: 'Mengekstrak frame spesifik dari video dalam format PNG',
  usage: 'extractframe [nomor_detik, default 0] (reply video)',
  aliases: ['frame'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Reply video dengan \`${ctx.prefix}extractframe [detik]\`.`);
    }
    const probe = await probeMediaBuffer(media.buffer, '.mp4').catch(() => ({}));
    const dur = Math.max(0.2, Number(probe?.format?.duration || 1));
    const sec = clamp(ctx.args[0] || 0, 0, Math.max(0, dur - 0.05), 0);
    const out = await processVideoBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: '.png',
      prefixArgs: ['-ss', sec.toFixed(2)],
      ffmpegArgs: ['-frames:v', '1'],
    });
    await ctx.sendMedia({ image: out, caption: `📸 Frame PNG diekstrak pada ${sec.toFixed(2)}s / ${dur.toFixed(2)}s.` });
    return { sec, sizeBytes: out.length, buffer: out };
  },
};
