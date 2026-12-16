import sharp from 'sharp';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 39,
  name: 'resize',
  category: 'image',
  description: 'Mengubah ukuran gambar ke resolusi WxH yang diminta',
  usage: 'resize <WxH> [cover|contain|fill|inside]',
  aliases: ['ukur'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}resize 800x600\`.`);
    }
    const dim = ctx.args[0] || '';
    const match = dim.match(/^(\d{2,4})[xX×](\d{2,4})$/);
    if (!match) {
      throw validationError(`Format ukuran tidak valid. Contoh: \`${ctx.prefix}resize 512x512 cover\``);
    }
    const width = clamp(match[1], 16, 4096, 512);
    const height = clamp(match[2], 16, 4096, 512);
    const fitArg = (ctx.args[1] || 'inside').toLowerCase();
    const fit = ['cover', 'contain', 'fill', 'inside', 'outside'].includes(fitArg) ? fitArg : 'inside';

    const out = await sharp(media.buffer).resize(width, height, { fit }).png().toBuffer();
    const meta = await sharp(out).metadata();
    await ctx.sendMedia({ image: out, caption: `✅ Ukuran diubah ke ${meta.width}×${meta.height}px (${fit}).` });
    return { width: meta.width, height: meta.height, sizeBytes: out.length, buffer: out };
  },
};
