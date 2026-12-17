import { runAiPrompt, getActiveAiProvider } from '../../services/ai-service.js';
import { checkGrammarWithLanguageTool } from '../../services/api-registry.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 95,
  name: 'grammar',
  category: 'ai',
  description: 'Memperbaiki tata bahasa & ejaan (AI jika aktif, fallback gratis ke LanguageTool Public API)',
  usage: 'grammar <teks> (atau reply teks)',
  aliases: ['cekgrammar'],
  needsConfig: false,
  async execute(ctx) {
    const text = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!text) throw validationError(`Berikan teks untuk diperbaiki.\nContoh: \`${ctx.prefix}grammar I has a apple\``);

    if (getActiveAiProvider()) {
      try {
        const res = await runAiPrompt({
          prompt: `Perbaiki ejaan dan tata bahasa teks berikut. Tampilkan: (1) Versi yang sudah diperbaiki, dan (2) Ringkasan singkat perubahan:\n\n${text}`,
          systemPrompt: 'Kamu adalah editor bahasa profesional yang memperbaiki tata bahasa tanpa mengubah makna asli.',
          temperature: 0.2,
        });
        await ctx.reply(`*KOREKSI GRAMMAR (${res.provider})*\n\n${res.text}`);
        return { provider: res.provider };
      } catch {
        // Fallback transparently to LanguageTool
      }
    }

    const fb = await checkGrammarWithLanguageTool(text, 'auto');
    const summary = fb.issuesCount
      ? `\n\n*Catatan (${fb.issuesCount}):*\n${fb.notes.join('\n')}`
      : '\n\nTidak ditemukan kesalahan tata bahasa.';
    await ctx.reply(`*KOREKSI GRAMMAR (${fb.provider})*\nBahasa terdeteksi: ${fb.detectedLang}\n\n${fb.corrected}${summary}`);
    return { provider: fb.provider, issuesCount: fb.issuesCount };
  },
};
