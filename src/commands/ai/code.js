import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 97,
  name: 'code',
  category: 'ai',
  description: 'Membantu membuat, memperbaiki, atau menjelaskan kode program',
  usage: 'code <deskripsi atau bahasa pemrograman>',
  aliases: ['coding'],
  needsConfig: true,
  async execute(ctx) {
    const prompt = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!prompt) throw validationError(`Contoh: \`${ctx.prefix}code Buat fungsi Node.js untuk validasi email\``);
    const res = await runAiPrompt({
      prompt,
      systemPrompt: 'Kamu adalah senior software engineer. Berikan kode yang bersih, aman, bebas bug, dengan penjelasan singkat.',
      temperature: 0.25,
      maxTokens: 1200,
    });
    await ctx.reply(`💻 *MEBIUS CODE (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider };
  },
};
