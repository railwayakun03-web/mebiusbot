import { groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 75,
  name: 'goodbye',
  category: 'automation',
  description: 'Mengatur pesan perpisahan untuk anggota keluar grup',
  usage: 'goodbye <on|off|set teks {user} {group}|status>',
  aliases: ['leave'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { goodbye_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Goodbye grup diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'set') {
      const msg = ctx.rawArgs.replace(/^set\s+/i, '').trim();
      if (!msg) throw validationError('Masukkan teks goodbye. Placeholder: `{user}`, `{group}`, `{count}`.');
      groupsRepo.update(ctx.chatJid, { goodbye_enabled: 1, goodbye_message: msg });
      await ctx.reply(`✅ Pesan goodbye diperbarui & diaktifkan:\n${msg}`);
      return { enabled: true, message: msg };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`ℹ️ *Goodbye:* ${cfg.goodbye_enabled ? 'ON' : 'OFF'}\n• Teks: ${cfg.goodbye_message}`);
    return { enabled: Boolean(cfg.goodbye_enabled) };
  },
};
