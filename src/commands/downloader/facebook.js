import { downloadPlatformViaProvider, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 53,
  name: 'facebook',
  category: 'downloader',
  description: 'Mengambil media Facebook publik via provider aktif',
  usage: 'facebook <url_facebook>',
  aliases: ['fb', 'fbdl'],
  needsConfig: true,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL Facebook.\nContoh: \`${ctx.prefix}facebook https://www.facebook.com/watch/?v=123\``);
    const res = await downloadPlatformViaProvider('Facebook', /(facebook\.com|fb\.watch|fb\.com)/i, url);
    await ctx.sendMedia({ video: res.buffer, mimetype: 'video/mp4', caption: `✅ Facebook Media (${res.provider}) • ${formatBytes(res.sizeBytes)}` });
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
