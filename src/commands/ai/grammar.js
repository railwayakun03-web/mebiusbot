import { runAiPrompt } from '../../services/ai-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 95,
  name: 'grammar',
  category: 'ai',
  description: 'Memperbaiki tata bahasa, ejaan, dan tanda baca teks',
  usage: 'grammar <teks> (atau reply teks)',
  aliases: ['cekgrammar'],
  needsConfig: true,
  async execute(ctx) {
    const text = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!text) throw validationError(`Berikan teks untuk diperbaiki.\nContoh: \`${ctx.prefix}grammar Saya pergi ke pasar kemarin malam hari\``);
    const res = await runAiPrompt({
      prompt: `Perbaiki ejaan dan tata bahasa teks berikut. Tampilkan: (1) Versi yang sudah diperbaiki, dan (2) Ringkasan singkat perubahan:\n\n${text}`,
      systemPrompt: 'Kamu adalah editor bahasa profesional yang memperbaiki tata bahasa tanpa mengubah makna asli.',
      temperature: 0.2,
    });
    await ctx.reply(`✍️ *KOREKSI GRAMMAR (${res.provider})*\n\n${res.text}`);
    return { provider: res.provider };
  },
};
