import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 38,
  name: 'rotate',
  category: 'image',
  description: 'Memutar gambar berdasarkan sudut derajat (-360 s/d 360)',
  usage: 'rotate [derajat, default 90]',
  aliases: ['putar'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}rotate 90\`.`);
    }
    const angle = clamp(ctx.args[0] || 90, -360, 360, 90);
    const out = await sharp(media.buffer).rotate(angle, { background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
    await ctx.sendMedia({ image: out, caption: `✅ Gambar diputar ${angle}°.` });
    return { angle, sizeBytes: out.length, buffer: out };
  },
};
