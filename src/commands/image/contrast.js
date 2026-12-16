import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 34,
  name: 'contrast',
  category: 'image',
  description: 'Mengatur tingkat kontras gambar',
  usage: 'contrast [0.3-3.0, default 1.4]',
  aliases: ['kontras'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}contrast [nilai]\`.`);
    }
    const factor = clamp(ctx.args[0] || 1.4, 0.3, 3.0, 1.4);
    const offset = -(128 * (factor - 1));
    const out = await sharp(media.buffer).linear(factor, offset).png().toBuffer();
    await ctx.sendMedia({ image: out, caption: `✅ Kontras diatur ke faktor ${factor.toFixed(2)}.` });
    return { factor, sizeBytes: out.length, buffer: out };
  },
};
