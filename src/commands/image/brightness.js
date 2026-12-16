import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 33,
  name: 'brightness',
  category: 'image',
  description: 'Mengatur tingkat kecerahan gambar',
  usage: 'brightness [0.2-3.0 atau 130%, default 1.3]',
  aliases: ['bright', 'terang'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}brightness [nilai]\`.`);
    }
    const raw = (ctx.args[0] || '1.3').trim();
    const val = raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
    const level = clamp(val, 0.2, 3.0, 1.3);
    const out = await sharp(media.buffer).modulate({ brightness: level }).png().toBuffer();
    await ctx.sendMedia({ image: out, caption: `✅ Kecerahan diatur ke ${Math.round(level * 100)}%.` });
    return { level, sizeBytes: out.length, buffer: out };
  },
};
