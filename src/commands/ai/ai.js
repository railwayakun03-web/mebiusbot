import { runAiPrompt, getHistory, appendHistory, clearHistory } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 91,
  name: 'ai',
  category: 'ai',
  description: 'Asisten AI teks dengan konteks percakapan (memerlukan provider AI)',
  usage: 'ai <pertanyaan | reset>',
  aliases: ['gpt'],
  needsConfig: true,
  async execute(ctx) {
    const prompt = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (prompt.toLowerCase() === 'reset') {
      clearHistory(ctx.senderJid);
      await ctx.reply('✅ Riwayat percakapan AI kamu telah direset.');
      return { reset: true };
    }
    if (!prompt) throw validationError(`Masukkan pertanyaan.\nContoh: \`${ctx.prefix}ai Jelaskan arsitektur REST API secara singkat\``);
    const res = await runAiPrompt({ prompt, history: getHistory(ctx.senderJid) });
    appendHistory(ctx.senderJid, 'user', prompt);
    appendHistory(ctx.senderJid, 'assistant', res.text);
    await ctx.reply(`🧠 *${res.provider} (${res.model})*\n\n${res.text}`);
    return { provider: res.provider, model: res.model };
  },
};
