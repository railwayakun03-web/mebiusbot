import sharp from 'sharp';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 35,
  name: 'grayscale',
  category: 'image',
  description: 'Mengubah gambar menjadi hitam-putih (grayscale)',
  usage: 'grayscale',
  aliases: ['bw', 'gray'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}grayscale\`.`);
    }
    const out = await sharp(media.buffer).grayscale().png().toBuffer();
    await ctx.sendMedia({ image: out, caption: '✅ Efek grayscale diterapkan.' });
    return { sizeBytes: out.length, buffer: out };
  },
};
