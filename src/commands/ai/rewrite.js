import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 96,
  name: 'rewrite',
  category: 'ai',
  description: 'Menulis ulang teks sesuai gaya bahasa (formal/casual/persuasive)',
  usage: 'rewrite <gaya> <teks>',
  aliases: ['parafrase'],
  needsConfig: true,
  async execute(ctx) {
    const style = ctx.args[0] || '';
    const text = ctx.args.slice(1).join(' ').trim() || ctx.quotedText.trim();
    if (!style || !text) {
      throw validationError(`Gunakan: \`${ctx.prefix}rewrite <formal|casual|profesional|singkat|persuasif> <teks>\``);
    }
    const res = await runAiPrompt({
      prompt: `Tulis ulang teks berikut dengan gaya bahasa "${style}" tanpa mengubah makna utamanya:\n\n${text}`,
      systemPrompt: 'Kamu adalah penulis editorial yang mahir menyesuaikan nada dan gaya kalimat.',
      temperature: 0.6,
    });
    await ctx.reply(`🔁 *REWRITE (${style.toUpperCase()} • ${res.provider})*\n\n${res.text}`);
    return { style, provider: res.provider };
  },
};
