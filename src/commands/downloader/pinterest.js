import { downloadPinterest, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 54,
  name: 'pinterest',
  category: 'downloader',
  description: 'Mengambil gambar atau video Pinterest publik',
  usage: 'pinterest <url_pin>',
  aliases: ['pin', 'pindl'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL Pinterest.\nContoh: \`${ctx.prefix}pinterest https://pin.it/xxxx\``);
    const res = await downloadPinterest(url);
    if (res.mime.startsWith('video/')) {
      await ctx.sendMedia({
        video: res.buffer,
        mimetype: 'video/mp4',
        caption: `✅ Pinterest Video • ${formatBytes(res.sizeBytes)}`,
        ...(res.seconds ? { seconds: res.seconds } : {}),
        ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
      });
    } else {
      await ctx.sendMedia({ image: res.buffer, caption: `✅ Pinterest Image • ${formatBytes(res.sizeBytes)}` });
    }
    return { provider: res.provider, sizeBytes: res.sizeBytes, mime: res.mime };
  },
};
