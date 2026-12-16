import sharp from 'sharp';
import jsQR from 'jsqr';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 104,
  name: 'readqr',
  category: 'utility',
  description: 'Membaca dan mendekode QR code dari gambar',
  usage: 'readqr (kirim atau reply gambar QR)',
  aliases: ['scanqr', 'decodeqr'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['image', 'sticker'].includes(media.kind)) {
      throw validationError(`Kirim atau reply gambar QR code dengan \`${ctx.prefix}readqr\`.`);
    }
    const { data, info } = await sharp(media.buffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const code = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (!code || !code.data) {
      throw new Error('QR code tidak terdeteksi pada gambar. Pastikan gambar jelas dan tidak terpotong.');
    }
    await ctx.reply(`📷 *HASIL BACA QR CODE*\n${code.data}`);
    return { data: code.data };
  },
};
