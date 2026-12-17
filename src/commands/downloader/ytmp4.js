import { downloadPlatformViaProvider, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 58,
  name: 'ytmp4',
  category: 'downloader',
  description: 'Mengonversi sumber video YouTube yang diizinkan menjadi MP4',
  usage: 'ytmp4 <url_youtube>',
  aliases: ['ytv'],
  needsConfig: true,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL YouTube.\nContoh: \`${ctx.prefix}ytmp4 https://youtu.be/xxxx\``);
    const res = await downloadPlatformViaProvider('YouTube Video', /(youtube\.com|youtu\.be)/i, url, { audioOnly: false });
    await ctx.sendMedia({
      video: res.buffer,
      mimetype: 'video/mp4',
      caption: `✅ YouTube MP4 (${res.provider}) • ${formatBytes(res.sizeBytes)}`,
      ...(res.seconds ? { seconds: res.seconds } : {}),
      ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
    });
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
