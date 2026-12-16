import { groupsRepo } from '../../database/repositories.js';
import { isSafeRegex } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 80,
  name: 'filter',
  category: 'automation',
  description: 'Mengatur daftar kata atau pola regex yang difilter di grup',
  usage: 'filter <add kata|/regex/|del kata|list|on|off|action warn/delete/kick>',
  aliases: ['badword'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'list';
    const cfg = groupsRepo.ensure(ctx.chatJid);
    const words = Array.isArray(cfg.filter_words) ? [...cfg.filter_words] : [];

    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { filter_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Filter kata diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'action') {
      const act = ctx.args[1]?.toLowerCase();
      if (!['warn', 'delete', 'kick'].includes(act)) throw validationError('Pilih aksi: `warn`, `delete`, atau `kick`.');
      groupsRepo.update(ctx.chatJid, { filter_action: act });
      await ctx.reply(`✅ Aksi filter diatur ke: *${act.toUpperCase()}*.`);
      return { action: act };
    }
    if (sub === 'add') {
      const term = ctx.rawArgs.replace(/^add\s+/i, '').trim();
      if (!term) throw validationError('Masukkan kata atau pola `/regex/`.');
      if (term.startsWith('/') && term.endsWith('/')) {
        if (!isSafeRegex(term.slice(1, -1))) throw validationError('Pola regex tidak valid atau berisiko ReDoS.');
      }
      if (!words.includes(term)) words.push(term);
      groupsRepo.update(ctx.chatJid, { filter_enabled: 1, filter_words_json: JSON.stringify(words.slice(0, 100)) });
      await ctx.reply(`✅ Pola \`${term}\` ditambahkan ke filter grup (total: ${words.length}).`);
      return { count: words.length };
    }
    if (sub === 'del' || sub === 'delete') {
      const term = ctx.rawArgs.replace(/^(del|delete)\s+/i, '').trim();
      const filtered = words.filter((w) => w.toLowerCase() !== term.toLowerCase());
      groupsRepo.update(ctx.chatJid, { filter_words_json: JSON.stringify(filtered) });
      await ctx.reply(`✅ Filter diperbarui (sisa ${filtered.length} pola).`);
      return { count: filtered.length };
    }
    await ctx.reply(
      `🛡️ *FILTER KATA GRUP* (${cfg.filter_enabled ? 'ON' : 'OFF'} | Aksi: ${cfg.filter_action})\n` +
      (words.length ? words.map((w, i) => `${i + 1}. \`${w}\``).join('\n') : '_Belum ada kata filter._')
    );
    return { count: words.length, enabled: Boolean(cfg.filter_enabled) };
  },
};
