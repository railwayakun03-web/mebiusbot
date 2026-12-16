import { shortenUrl } from '../../services/utility-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 102,
  name: 'shortlink',
  category: 'utility',
  description: 'Memperpendek URL menggunakan provider aktif (Bitly / TinyURL)',
  usage: 'shortlink <url>',
  aliases: ['short', 'shorten'],
  async execute(ctx) {
    const url = ctx.args[0] || ctx.quotedText.trim();
    if (!url) throw validationError(`Masukkan URL.\nContoh: \`${ctx.prefix}shortlink https://mebiusbot.dpdns.org\``);
    const res = await shortenUrl(url);
    await ctx.reply(`🔗 *SHORTLINK (${res.provider})*\n• Asli: ${url}\n• Pendek: *${res.shortUrl}*`);
    return res;
  },
};
