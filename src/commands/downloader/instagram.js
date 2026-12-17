import { downloadInstagram, extractFirstUrl, fetchMediaBufferChecked } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 52,
  name: 'instagram',
  category: 'downloader',
  description: 'Mengambil reel, foto, atau carousel Instagram publik via yanz.api / Cobalt',
  usage: 'instagram <url_instagram>',
  aliases: ['ig', 'igdl'],
  needsConfig: false,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL Instagram.\nContoh: \`${ctx.prefix}instagram https://www.instagram.com/reel/xxx/\``);
    const res = await downloadInstagram(url);
    const cap = `✅ Instagram Media (${res.provider}) • ${formatBytes(res.sizeBytes)}`;
    if (res.mime.startsWith('image/')) {
      await ctx.sendMedia({ image: res.buffer, caption: cap });
      if (Array.isArray(res.extraImages) && res.extraImages.length) {
        for (const imgUrl of res.extraImages) {
          try {
            const extra = await fetchMediaBufferChecked(imgUrl, ['image/']);
            await ctx.sendMedia({ image: extra.buffer, caption: `Instagram Slide (${res.provider})` });
          } catch { /* skip */ }
        }
      }
    } else {
      await ctx.sendMedia({
        video: res.buffer,
        mimetype: 'video/mp4',
        caption: cap,
        ...(res.seconds ? { seconds: res.seconds } : {}),
        ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
      });
    }
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
