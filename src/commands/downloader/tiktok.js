import { downloadTikTok, extractFirstUrl, fetchMediaBufferChecked } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 51,
  name: 'tiktok',
  category: 'downloader',
  description: 'Mengunduh video atau slide foto TikTok tanpa watermark (yanz.api / RESTAPIBIMZ / TikWM)',
  usage: 'tiktok <url_tiktok>',
  aliases: ['tt', 'ttdl'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL TikTok.\nContoh: \`${ctx.prefix}tiktok https://www.tiktok.com/@user/video/123\``);
    const res = await downloadTikTok(url);
    const caption = `✅ *TikTok Downloaded* (${res.provider})\n• Judul: ${res.title}\n• Author: ${res.author}\n• Ukuran: ${formatBytes(res.sizeBytes)}`;
    if (res.mime.startsWith('image/')) {
      await ctx.sendMedia({ image: res.buffer, caption });
      if (Array.isArray(res.extraImages) && res.extraImages.length) {
        for (const imgUrl of res.extraImages) {
          try {
            const extra = await fetchMediaBufferChecked(imgUrl, ['image/']);
            await ctx.sendMedia({ image: extra.buffer, caption: `TikTok Slide (${res.provider})` });
          } catch { /* skip broken slide */ }
        }
      }
    } else {
      await ctx.sendMedia({
        video: res.buffer,
        mimetype: 'video/mp4',
        caption,
        ...(res.seconds ? { seconds: res.seconds } : {}),
        ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
      });
    }
    return { provider: res.provider, sizeBytes: res.sizeBytes, mime: res.mime };
  },
};
