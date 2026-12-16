import { groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 74,
  name: 'welcome',
  category: 'automation',
  description: 'Mengatur pesan selamat datang untuk anggota baru grup',
  usage: 'welcome <on|off|set teks {user} {group} {count}|status>',
  aliases: [],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { welcome_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Welcome grup diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'set') {
      const msg = ctx.rawArgs.replace(/^set\s+/i, '').trim();
      if (!msg) throw validationError('Masukkan teks welcome. Placeholder: `{user}`, `{group}`, `{count}`.');
      groupsRepo.update(ctx.chatJid, { welcome_enabled: 1, welcome_message: msg });
      await ctx.reply(`✅ Pesan welcome diperbarui & diaktifkan:\n${msg}`);
      return { enabled: true, message: msg };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`ℹ️ *Welcome:* ${cfg.welcome_enabled ? 'ON' : 'OFF'}\n• Teks: ${cfg.welcome_message}`);
    return { enabled: Boolean(cfg.welcome_enabled) };
  },
};
