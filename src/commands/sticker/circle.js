import { imageToSticker } from '../../utils/media-handler.js';
import { settingsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 16,
  name: 'circle',
  category: 'sticker',
  description: 'Membuat sticker berbentuk lingkaran dari gambar',
  usage: 'circle [pack | author]',
  aliases: ['scircle'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'image' && media.kind !== 'sticker')) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}circle\`.`);
    }
    const [p, a] = ctx.rawArgs ? ctx.rawArgs.split('|').map((s) => s.trim()) : [];
    const packname = p || settingsRepo.get('sticker_packname', 'MEBIUS Bot');
    const author = a || settingsRepo.get('sticker_author', 'BimzOfficial');
    const webpBuf = await imageToSticker(media.buffer, { packname, author, circle: true });
    await ctx.sendMedia({ sticker: webpBuf });
    return { sizeBytes: webpBuf.length, mime: 'image/webp', buffer: webpBuf };
  },
};
