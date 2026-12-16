import { downloadPlatformViaProvider, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 52,
  name: 'instagram',
  category: 'downloader',
  description: 'Mengambil media Instagram publik via provider aktif',
  usage: 'instagram <url_instagram>',
  aliases: ['ig', 'igdl'],
  needsConfig: true,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL Instagram.\nContoh: \`${ctx.prefix}instagram https://www.instagram.com/reel/xxx/\``);
    const res = await downloadPlatformViaProvider('Instagram', /(instagram\.com|instagr\.am)/i, url);
    if (res.mime.startsWith('image/')) {
      await ctx.sendMedia({ image: res.buffer, caption: `✅ Instagram Image (${res.provider}) • ${formatBytes(res.sizeBytes)}` });
    } else {
      await ctx.sendMedia({ video: res.buffer, mimetype: 'video/mp4', caption: `✅ Instagram Video (${res.provider}) • ${formatBytes(res.sizeBytes)}` });
    }
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
