import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 32,
  name: 'sharpen',
  category: 'image',
  description: 'Mempertajam detail gambar menggunakan Sharp',
  usage: 'sharpen [0.5-10, default 2]',
  aliases: ['tajam'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}sharpen [nilai]\`.`);
    }
    const sigma = clamp(ctx.args[0] || 2, 0.5, 10, 2);
    const out = await sharp(media.buffer).sharpen({ sigma }).png().toBuffer();
    await ctx.sendMedia({ image: out, caption: `✅ Gambar dipertajam (sigma ${sigma}).` });
    return { sigma, sizeBytes: out.length, buffer: out };
  },
};
