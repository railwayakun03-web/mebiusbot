import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 100,
  name: 'story',
  category: 'ai',
  description: 'Membuat cerita pendek kreatif berdasarkan tema atau genre',
  usage: 'story <tema / genre cerita>',
  aliases: ['cerita'],
  needsConfig: true,
  async execute(ctx) {
    const topic = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!topic) throw validationError(`Contoh: \`${ctx.prefix}story Sci-fi tentang penjaga mercusuar di orbit Mars\``);
    const res = await runAiPrompt({
      prompt: `Tulis cerita pendek yang menarik, memiliki awal-konflik-penyelesaian yang jelas (maksimal 250 kata), berdasarkan tema: ${topic}`,
      systemPrompt: 'Kamu adalah penulis cerita pendek imajinatif berbahasa Indonesia.',
      temperature: 0.9,
      maxTokens: 900,
    });
    await ctx.reply(`📖 *CERITA PENDEK (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider };
  },
};
