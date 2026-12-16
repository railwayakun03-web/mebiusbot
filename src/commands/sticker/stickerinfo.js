import { readStickerMetadata } from '../../utils/media-handler.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 20,
  name: 'stickerinfo',
  category: 'sticker',
  description: 'Menampilkan detail metadata teknis & EXIF file sticker',
  usage: 'stickerinfo (reply sticker)',
  aliases: ['sinfo'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'sticker' && !/webp/i.test(media.mime))) {
      throw validationError(`Reply sticker WebP dengan \`${ctx.prefix}stickerinfo\`.`);
    }
    const info = await readStickerMetadata(media.buffer);
    const lines = [
      'ℹ️ *INFORMASI STICKER*',
      `• Format: ${String(info.format || 'webp').toUpperCase()}`,
      `• Dimensi: ${info.width}×${info.height} px`,
      `• Animasi: ${info.animated ? `Ya (${info.pages} frame)` : 'Tidak (Statis)'}`,
      `• Transparansi Alpha: ${info.hasAlpha ? 'Ya' : 'Tidak'}`,
      `• Ukuran File: ${formatBytes(info.sizeBytes)}`,
      `• EXIF Packname: ${info.packname || '(tidak ada)'}`,
      `• EXIF Author: ${info.author || '(tidak ada)'}`,
      info.packId ? `• Pack ID: ${info.packId}` : null,
    ].filter(Boolean);
    await ctx.reply(lines.join('\n'));
    return info;
  },
};
