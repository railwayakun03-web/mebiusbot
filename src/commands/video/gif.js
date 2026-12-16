import { processVideoBuffer } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 42,
  name: 'gif',
  category: 'video',
  description: 'Mengubah video (maks 15 detik) menjadi GIF animasi',
  usage: 'gif [durasi detik 1-15, default 6] (reply video)',
  aliases: ['togif'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video dengan \`${ctx.prefix}gif [durasi]\`.`);
    }
    const duration = clamp(ctx.args[0] || 6, 1, 15, 6);
    const out = await processVideoBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: '.gif',
      ffmpegArgs: [
        '-t', String(duration),
        '-vf', 'fps=10,scale=400:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
      ],
    });
    await ctx.sendMedia({
      document: out,
      mimetype: 'image/gif',
      fileName: `mebius-${Date.now()}.gif`,
      caption: `✅ Video dikonversi ke GIF animasi (${duration}s).`,
    });
    return { duration, sizeBytes: out.length, mime: 'image/gif', buffer: out };
  },
};
