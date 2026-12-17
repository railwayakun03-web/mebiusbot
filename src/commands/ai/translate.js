import { runAiPrompt, getActiveAiProvider } from '../../services/ai-service.js';
import { translateWithMyMemory } from '../../services/api-registry.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 93,
  name: 'translate',
  category: 'ai',
  description: 'Menerjemahkan teks (AI jika aktif, fallback otomatis ke MyMemory Free REST API)',
  usage: 'translate <kode/bahasa_target> <teks>',
  aliases: ['tr'],
  needsConfig: false,
  async execute(ctx) {
    const targetLang = ctx.args[0];
    const text = ctx.args.slice(1).join(' ').trim() || ctx.quotedText.trim();
    if (!targetLang || !text) {
      throw validationError(`Gunakan: \`${ctx.prefix}translate <bahasa> <teks>\`\nContoh: \`${ctx.prefix}translate en Selamat pagi dunia\``);
    }

    // 1. Try configured AI provider first if available
    if (getActiveAiProvider()) {
      try {
        const res = await runAiPrompt({
          prompt: `Terjemahkan teks berikut ke bahasa "${targetLang}" secara natural. Kembalikan hanya hasil terjemahannya:\n\n${text}`,
          systemPrompt: 'Kamu adalah penerjemah profesional multibahasa yang akurat dan natural.',
          temperature: 0.2,
        });
        await ctx.reply(`*TRANSLATE → ${targetLang.toUpperCase()}* (${res.provider})\n\n${res.text}`);
        return { targetLang, provider: res.provider };
      } catch {
        // Fallback transparently to MyMemory
      }
    }

    // 2. Real free keyless fallback: MyMemory REST API
    const srcGuess = targetLang.toLowerCase().startsWith('id') ? 'en' : 'id';
    const fb = await translateWithMyMemory(text, targetLang, srcGuess);
    await ctx.reply(`*TRANSLATE → ${targetLang.toUpperCase()}* (${fb.provider})\n\n${fb.text}`);
    return { targetLang, provider: fb.provider, latencyMs: fb.latencyMs };
  },
};
