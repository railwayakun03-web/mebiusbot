import { processVideoBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 44,
  name: 'mute',
  category: 'video',
  description: 'Menghapus trek suara (audio) dari video',
  usage: 'mute (reply video)',
  aliases: ['removeaudio', 'noaudio'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video dengan \`${ctx.prefix}mute\`.`);
    }
    const out = await processVideoBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: '.mp4',
      ffmpegArgs: ['-c:v', 'copy', '-an', '-movflags', '+faststart'],
    });
    await ctx.sendMedia({ video: out, mimetype: 'video/mp4', caption: '🔇 Audio berhasil dihapus dari video.' });
    return { sizeBytes: out.length, buffer: out };
  },
};
