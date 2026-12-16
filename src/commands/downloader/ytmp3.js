import { downloadPlatformViaProvider, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 57,
  name: 'ytmp3',
  category: 'downloader',
  description: 'Mengonversi sumber audio YouTube yang diizinkan menjadi MP3',
  usage: 'ytmp3 <url_youtube>',
  aliases: ['yta'],
  needsConfig: true,
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) throw validationError(`Masukkan URL YouTube.\nContoh: \`${ctx.prefix}ytmp3 https://youtu.be/xxxx\``);
    const res = await downloadPlatformViaProvider('YouTube Audio', /(youtube\.com|youtu\.be)/i, url, { audioOnly: true });
    await ctx.sendMedia({ audio: res.buffer, mimetype: 'audio/mpeg', ptt: false, caption: `✅ MP3 (${formatBytes(res.sizeBytes)})` });
    return { provider: res.provider, sizeBytes: res.sizeBytes };
  },
};
