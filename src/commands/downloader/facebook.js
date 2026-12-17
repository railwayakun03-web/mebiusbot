import { downloadFacebook, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 53,
  name: 'facebook',
  category: 'downloader',
  description: 'Mengambil video Facebook HD/SD, reel & fb.watch via yanz.api / Cobalt',
  usage: 'facebook <url_facebook>',
  aliases: ['fb', 'fbdl'],
  needsConfig: false,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL Facebook.\nContoh: \`${ctx.prefix}facebook https://www.facebook.com/watch/?v=123\``);
    const res = await downloadFacebook(url);
    await ctx.sendMedia({
      video: res.buffer,
      mimetype: 'video/mp4',
      caption: `✅ Facebook Video (${res.provider}) • ${formatBytes(res.sizeBytes)}${res.title ? `\n• Judul: ${res.title.slice(0, 120)}` : ''}`,
    });
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
