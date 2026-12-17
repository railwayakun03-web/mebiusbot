import { downloadPlatformViaProvider, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 56,
  name: 'youtube',
  category: 'downloader',
  description: 'Mengambil media YouTube melalui provider legal yang tersedia',
  usage: 'youtube <url_youtube>',
  aliases: ['yt'],
  needsConfig: true,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL YouTube.\nContoh: \`${ctx.prefix}youtube https://youtu.be/xxxx\``);
    const res = await downloadPlatformViaProvider('YouTube', /(youtube\.com|youtu\.be)/i, url);
    await ctx.sendMedia({
      video: res.buffer,
      mimetype: 'video/mp4',
      caption: `✅ YouTube Video (${res.provider}) • ${formatBytes(res.sizeBytes)}`,
      ...(res.seconds ? { seconds: res.seconds } : {}),
      ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
    });
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
