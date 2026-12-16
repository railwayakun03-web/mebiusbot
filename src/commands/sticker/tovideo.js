import { animatedStickerToVideo } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 14,
  name: 'tovideo',
  category: 'sticker',
  description: 'Mengubah sticker animasi WebP menjadi video MP4',
  usage: 'tovideo (reply sticker animasi)',
  aliases: ['tomp4sticker'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'sticker' && !/webp/i.test(media.mime))) {
      throw validationError(`Reply sticker animasi WebP dengan \`${ctx.prefix}tovideo\`.`);
    }
    const mp4Buf = await animatedStickerToVideo(media.buffer);
    await ctx.sendMedia({ video: mp4Buf, mimetype: 'video/mp4', caption: '✅ Sticker animasi berhasil dikonversi ke MP4.' });
    return { sizeBytes: mp4Buf.length, mime: 'video/mp4', buffer: mp4Buf };
  },
};
