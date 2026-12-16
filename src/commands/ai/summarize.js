import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 94,
  name: 'summarize',
  category: 'ai',
  description: 'Meringkas teks panjang atau pesan kutipan menjadi poin inti',
  usage: 'summarize <teks> (atau reply teks panjang)',
  aliases: ['ringkas', 'tldr'],
  needsConfig: true,
  async execute(ctx) {
    const text = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (text.length < 20) throw validationError('Berikan atau reply teks minimal 20 karakter untuk diringkas.');
    const res = await runAiPrompt({
      prompt: `Ringkas teks berikut menjadi poin-poin inti yang jelas dan padat:\n\n${text}`,
      systemPrompt: 'Ringkas teks secara objektif dalam bentuk bullet points singkat dalam bahasa teks asli.',
      temperature: 0.3,
    });
    await ctx.reply(`📝 *RINGKASAN (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider };
  },
};
