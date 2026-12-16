import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 93,
  name: 'translate',
  category: 'ai',
  description: 'Menerjemahkan teks ke bahasa target menggunakan AI',
  usage: 'translate <kode/bahasa_target> <teks>',
  aliases: ['tr'],
  needsConfig: true,
  async execute(ctx) {
    const targetLang = ctx.args[0];
    const text = ctx.args.slice(1).join(' ').trim() || ctx.quotedText.trim();
    if (!targetLang || !text) {
      throw validationError(`Gunakan: \`${ctx.prefix}translate <bahasa> <teks>\`\nContoh: \`${ctx.prefix}translate en Selamat pagi dunia\``);
    }
    const res = await runAiPrompt({
      prompt: `Terjemahkan teks berikut ke bahasa "${targetLang}" secara natural. Kembalikan hanya hasil terjemahannya:\n\n${text}`,
      systemPrompt: 'Kamu adalah penerjemah profesional multibahasa yang akurat dan natural.',
      temperature: 0.2,
    });
    await ctx.reply(`🌐 *TRANSLATE → ${targetLang.toUpperCase()}* (${res.provider})\n\n${res.text}`);
    return { targetLang, provider: res.provider };
  },
};
