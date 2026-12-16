import { logsRepo } from '../../database/repositories.js';
import { clamp } from '../../utils/helpers.js';
import { redactSecrets } from '../../utils/logger.js';

export default {
  order: 119,
  name: 'logs',
  category: 'owner',
  description: 'Menampilkan log sistem terbaru (kredensial otomatis disamarkan)',
  usage: 'logs [jumlah 5-25] [system|command]',
  aliases: ['log'],
  ownerOnly: true,
  async execute(ctx) {
    const limit = clamp(ctx.args.find((a) => /^\d+$/.test(a)) || 10, 1, 25, 10);
    const kind = ctx.args.includes('command') ? 'command' : 'system';
    if (kind === 'command') {
      const rows = logsRepo.recentCommandLogs(limit);
      const text = rows.length
        ? rows.map((r) => `• [${r.status}] ${r.command} (${r.duration_ms}ms) — ${r.created_at}`).join('\n')
        : '_Belum ada log command._';
      await ctx.reply(`📋 *LOG COMMAND (${rows.length})*\n${redactSecrets(text)}`);
      return { kind, count: rows.length };
    }
    const rows = logsRepo.recentSystemLogs({ limit });
    const text = rows.length
      ? rows.map((r) => `• [${r.level.toUpperCase()}/${r.category}] ${r.event}: ${redactSecrets(r.message).slice(0, 80)}`).join('\n')
      : '_Belum ada log sistem._';
    await ctx.reply(`📋 *LOG SISTEM (${rows.length})*\n${text}`);
    return { kind, count: rows.length };
  },
};
