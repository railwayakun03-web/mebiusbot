import sharp from 'sharp';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 36,
  name: 'mirror',
  category: 'image',
  description: 'Membalik gambar secara horizontal (efek cermin)',
  usage: 'mirror',
  aliases: ['flop', 'cermin'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}mirror\`.`);
    }
    const out = await sharp(media.buffer).flop().png().toBuffer();
    await ctx.sendMedia({ image: out, caption: '✅ Efek cermin (horizontal mirror) diterapkan.' });
    return { sizeBytes: out.length, buffer: out };
  },
};
