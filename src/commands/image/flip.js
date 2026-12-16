import sharp from 'sharp';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 37,
  name: 'flip',
  category: 'image',
  description: 'Membalik gambar secara vertikal',
  usage: 'flip',
  aliases: ['vflip'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}flip\`.`);
    }
    const out = await sharp(media.buffer).flip().png().toBuffer();
    await ctx.sendMedia({ image: out, caption: '✅ Gambar dibalik vertikal.' });
    return { sizeBytes: out.length, buffer: out };
  },
};
