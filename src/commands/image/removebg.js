import { removeBackground } from '../../services/removebg-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 40,
  name: 'removebg',
  category: 'image',
  description: 'Menghapus background gambar via Remove.bg / Rembg API nyata',
  usage: 'removebg (reply gambar)',
  aliases: ['rbg', 'nobg'],
  requiresMedia: true,
  needsConfig: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}removebg\`.`);
    }
    const result = await removeBackground(media.buffer);
    await ctx.sendMedia({ image: result.buffer, caption: `✅ Background berhasil dihapus via ${result.provider}.` });
    return { provider: result.provider, sizeBytes: result.buffer.length };
  },
};
