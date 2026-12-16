import { downloadTikTok, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 51,
  name: 'tiktok',
  category: 'downloader',
  description: 'Mengunduh video TikTok publik yang dapat diakses',
  usage: 'tiktok <url_tiktok>',
  aliases: ['tt', 'ttdl'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL TikTok.\nContoh: \`${ctx.prefix}tiktok https://www.tiktok.com/@user/video/123\``);
    const res = await downloadTikTok(url);
    await ctx.sendMedia({
      video: res.buffer,
      mimetype: 'video/mp4',
      caption: `✅ *TikTok Downloaded* (${res.provider})\n• Judul: ${res.title}\n• Author: ${res.author}\n• Ukuran: ${formatBytes(res.sizeBytes)}`,
    });
    return { provider: res.provider, sizeBytes: res.sizeBytes, mime: res.mime };
  },
};
