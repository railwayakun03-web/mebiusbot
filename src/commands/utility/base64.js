import { validationError } from '../../bot/error-handler.js';

export default {
  order: 110,
  name: 'base64',
  category: 'utility',
  description: 'Encode dan decode teks menggunakan Base64',
  usage: 'base64 <encode|decode> <teks>',
  aliases: ['b64'],
  async execute(ctx) {
    const mode = ctx.args[0]?.toLowerCase();
    const text = ctx.args.slice(1).join(' ').trim() || ctx.quotedText.trim();
    if (!['encode', 'decode', 'enc', 'dec'].includes(mode) || !text) {
      throw validationError(`Gunakan: \`${ctx.prefix}base64 encode <teks>\` atau \`${ctx.prefix}base64 decode <base64>\``);
    }
    if (mode.startsWith('enc')) {
      const encoded = Buffer.from(text, 'utf8').toString('base64');
      await ctx.reply(`🔤 *BASE64 ENCODE*\n\`\`\`\n${encoded}\n\`\`\``);
      return { mode: 'encode', output: encoded };
    }
    const cleaned = text.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
      throw validationError('Input bukan string Base64 yang valid.');
    }
    const decoded = Buffer.from(cleaned, 'base64').toString('utf8');
    await ctx.reply(`🔓 *BASE64 DECODE*\n${decoded}`);
    return { mode: 'decode', output: decoded };
  },
};
