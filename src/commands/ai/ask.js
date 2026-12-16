import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 92,
  name: 'ask',
  category: 'ai',
  description: 'Menjawab pertanyaan faktual secara ringkas menggunakan AI',
  usage: 'ask <pertanyaan>',
  aliases: ['tanya'],
  needsConfig: true,
  async execute(ctx) {
    const q = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!q) throw validationError(`Masukkan pertanyaan.\nContoh: \`${ctx.prefix}ask Berapa jarak Bumi ke Bulan?\``);
    const res = await runAiPrompt({
      prompt: q,
      systemPrompt: 'Jawab pertanyaan secara faktual, langsung ke inti, ringkas, dan jelas dalam bahasa pengguna.',
      temperature: 0.3,
    });
    await ctx.reply(`❓ *JAWABAN (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider, model: res.model };
  },
};
