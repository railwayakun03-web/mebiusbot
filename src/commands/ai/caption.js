import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 99,
  name: 'caption',
  category: 'ai',
  description: 'Membuat caption media sosial menarik beserta hashtag',
  usage: 'caption <tema / deskripsi postingan>',
  aliases: ['cap'],
  needsConfig: true,
  async execute(ctx) {
    const topic = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!topic) throw validationError(`Contoh: \`${ctx.prefix}caption Launching produk kopi lokal Medan di Instagram\``);
    const res = await runAiPrompt({
      prompt: `Buat 3 variasi caption media sosial yang menarik untuk topik berikut lengkap dengan hashtag relevan:\n\n${topic}`,
      systemPrompt: 'Kamu adalah social media strategist kreatif berbahasa Indonesia.',
      temperature: 0.85,
    });
    await ctx.reply(`✨ *IDE CAPTION (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider };
  },
};
