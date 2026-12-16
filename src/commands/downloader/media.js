import { inspectUrlMedia, extractFirstUrl } from '../../services/downloader-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 59,
  name: 'media',
  category: 'downloader',
  description: 'Mendeteksi jenis media, MIME, ukuran & status HTTP dari URL',
  usage: 'media <url>',
  aliases: ['detectmedia'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL.\nContoh: \`${ctx.prefix}media https://example.com/file.mp4\``);
    const info = await inspectUrlMedia(url);
    const lines = [
      '🔎 *DETEKSI MEDIA URL*',
      `• Status HTTP: ${info.status} (${info.ok ? 'OK' : 'ERROR'})`,
      `• Kategori: *${info.mediaCategory}*`,
      `• Content-Type: ${info.contentType}`,
      info.magicMime ? `• Magic Bytes MIME: ${info.magicMime}` : null,
      `• Ukuran: ${info.sizeFormatted}`,
      `• Latency: ${info.latencyMs} ms`,
      `• URL Akhir: ${info.finalUrl}`,
    ].filter(Boolean);
    await ctx.reply(lines.join('\n'));
    return info;
  },
};
