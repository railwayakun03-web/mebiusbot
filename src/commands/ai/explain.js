import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 98,
  name: 'explain',
  category: 'ai',
  description: 'Menjelaskan suatu topik atau konsep secara mudah dipahami',
  usage: 'explain <topik>',
  aliases: ['jelaskan'],
  needsConfig: true,
  async execute(ctx) {
    const topic = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!topic) throw validationError(`Contoh: \`${ctx.prefix}explain Cara kerja HTTPS dan TLS\``);
    const res = await runAiPrompt({
      prompt: `Jelaskan topik "${topic}" secara terstruktur, jelas, mudah dipahami pemula, lengkap dengan analogi singkat.`,
      systemPrompt: 'Kamu adalah pengajar teknologi & sains yang menjelaskan konsep rumit dengan sederhana.',
      temperature: 0.5,
    });
    await ctx.reply(`🎓 *PENJELASAN: ${topic}* (${res.provider})\n\n${res.text}`);
    return { provider: res.provider };
  },
};
