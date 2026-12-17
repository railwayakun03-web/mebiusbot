import { downloadTwitterX, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 55,
  name: 'twitter',
  category: 'downloader',
  description: 'Mengambil media X / Twitter publik via FxTwitter API',
  usage: 'twitter <url_post_x>',
  aliases: ['x', 'xdl', 'tw'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL X/Twitter.\nContoh: \`${ctx.prefix}twitter https://x.com/user/status/123456\``);
    const res = await downloadTwitterX(url);
    const cap = `✅ *X/Twitter Media* (${res.provider})\n• Author: ${res.author}\n• Ukuran: ${formatBytes(res.sizeBytes)}${res.title ? `\n• Teks: ${res.title}` : ''}`;
    if (res.mime.startsWith('image/')) {
      await ctx.sendMedia({ image: res.buffer, caption: cap });
    } else {
      await ctx.sendMedia({
        video: res.buffer,
        mimetype: 'video/mp4',
        caption: cap,
        ...(res.seconds ? { seconds: res.seconds } : {}),
        ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
      });
    }
    return { provider: res.provider, sizeBytes: res.sizeBytes, mime: res.mime };
  },
};
