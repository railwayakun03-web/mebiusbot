import sharp from 'sharp';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 13,
  name: 'toimg',
  category: 'sticker',
  description: 'Mengubah sticker WebP menjadi gambar PNG',
  usage: 'toimg (reply sticker)',
  aliases: ['sticker2img'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'sticker' && !/webp/i.test(media.mime))) {
      throw validationError(`Reply sticker WebP dengan \`${ctx.prefix}toimg\`.`);
    }
    const pngBuf = await sharp(media.buffer, { page: 0 }).png().toBuffer();
    await ctx.sendMedia({ image: pngBuf, caption: '✅ Sticker berhasil dikonversi ke PNG.' });
    return { sizeBytes: pngBuf.length, mime: 'image/png', buffer: pngBuf };
  },
};
