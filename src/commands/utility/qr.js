import QRCode from 'qrcode';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 103,
  name: 'qr',
  category: 'utility',
  description: 'Membuat gambar QR code dari teks atau URL',
  usage: 'qr <teks atau URL>',
  aliases: ['qrcode', 'makeqr'],
  async execute(ctx) {
    const content = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!content) throw validationError(`Masukkan teks atau URL.\nContoh: \`${ctx.prefix}qr https://mebiusbot.dpdns.org\``);
    if (content.length > 1500) throw validationError('Teks QR maksimal 1500 karakter.');
    const pngBuf = await QRCode.toBuffer(content, {
      type: 'png',
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    });
    await ctx.sendMedia({ image: pngBuf, caption: `📱 *QR Code berhasil dibuat*\nIsi: ${content.slice(0, 120)}` });
    return { sizeBytes: pngBuf.length, contentLength: content.length, mime: 'image/png', buffer: pngBuf };
  },
};
