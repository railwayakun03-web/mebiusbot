import { processVideoBuffer, probeMediaBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 48,
  name: 'thumbnail',
  category: 'video',
  description: 'Mengambil gambar thumbnail dari video pada detik tertentu',
  usage: 'thumbnail [detik atau 25%] (reply video)',
  aliases: ['thumb', 'vthumb'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Reply video dengan \`${ctx.prefix}thumbnail [detik]\`.`);
    }
    const probe = await probeMediaBuffer(media.buffer, '.mp4').catch(() => ({}));
    const dur = Number(probe?.format?.duration || 1);
    let seekSec = Math.min(1, dur * 0.2);
    if (ctx.args[0]) {
      const arg = ctx.args[0].trim();
      if (arg.endsWith('%')) {
        seekSec = Math.max(0, Math.min(dur - 0.1, (parseFloat(arg) / 100) * dur));
      } else if (/^\d+(?:\.\d+)?$/.test(arg)) {
        seekSec = Math.max(0, Math.min(dur - 0.05, parseFloat(arg)));
      }
    }
    const out = await processVideoBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: '.jpg',
      prefixArgs: ['-ss', seekSec.toFixed(2)],
      ffmpegArgs: ['-frames:v', '1', '-q:v', '2'],
    });
    await ctx.sendMedia({ image: out, caption: `🖼️ Thumbnail diambil pada detik ${seekSec.toFixed(2)}s.` });
    return { seekSec, sizeBytes: out.length, buffer: out };
  },
};
