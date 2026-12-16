import { imageToSticker } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 19,
  name: 'stickerwm',
  category: 'sticker',
  description: 'Membuat sticker dengan teks watermark visual dan EXIF',
  usage: 'stickerwm <teks watermark> | [pack] | [author]',
  aliases: ['stikerwm'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'image' && media.kind !== 'sticker')) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}stickerwm TeksWM | Pack | Author\`.`);
    }
    const parts = ctx.rawArgs.split('|').map((s) => s.trim());
    const watermark = parts[0];
    if (!watermark) {
      throw validationError(`Masukkan teks watermark.\nContoh: \`${ctx.prefix}stickerwm MEBIUS | MyPack | Bimz\``);
    }
    const packname = parts[1] || 'MEBIUS Bot';
    const author = parts[2] || 'BimzOfficial';
    const webpBuf = await imageToSticker(media.buffer, { packname, author, watermark });
    await ctx.sendMedia({ sticker: webpBuf });
    return { watermark, packname, author, sizeBytes: webpBuf.length, mime: 'image/webp', buffer: webpBuf };
  },
};
