import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 31,
  name: 'blur',
  category: 'image',
  description: 'Memberikan efek Gaussian blur pada gambar',
  usage: 'blur [0.3-30, default 5]',
  aliases: [],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}blur [kekuatan]\`.`);
    }
    const sigma = clamp(ctx.args[0] || 5, 0.3, 30, 5);
    const out = await sharp(media.buffer).blur(sigma).png().toBuffer();
    await ctx.sendMedia({ image: out, caption: `✅ Efek blur (sigma ${sigma}) diterapkan.` });
    return { sigma, sizeBytes: out.length, buffer: out };
  },
};
