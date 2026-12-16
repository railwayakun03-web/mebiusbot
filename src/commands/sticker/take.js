import { setWebpExif } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 15,
  name: 'take',
  category: 'sticker',
  description: 'Mengganti metadata EXIF (pack & author) pada sticker',
  usage: 'take <packname> | <author> (reply sticker)',
  aliases: ['wm', 'swm'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'sticker' && !/webp/i.test(media.mime))) {
      throw validationError(`Reply sticker WebP dengan \`${ctx.prefix}take PackBaru | NamaAuthor\`.`);
    }
    const parts = ctx.rawArgs.split('|').map((s) => s.trim());
    const packname = parts[0] || '';
    const author = parts[1] || 'MEBIUS Bot';
    if (!packname) {
      throw validationError(`Masukkan nama pack.\nContoh: \`${ctx.prefix}take MEBIUS Pack | BimzOfficial\``);
    }
    const outBuf = await setWebpExif(media.buffer, { packname, author });
    await ctx.sendMedia({ sticker: outBuf });
    return { packname, author, sizeBytes: outBuf.length, mime: 'image/webp', buffer: outBuf };
  },
};
