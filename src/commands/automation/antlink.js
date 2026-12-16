import { groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 77,
  name: 'antlink',
  category: 'automation',
  description: 'Perlindungan terhadap tautan/link di dalam grup',
  usage: 'antlink <on|off|action warn/delete/kick|status>',
  aliases: ['antilink'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { antlink_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Anti-Link (semua URL) diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'action') {
      const act = ctx.args[1]?.toLowerCase();
      if (!['warn', 'delete', 'kick'].includes(act)) throw validationError('Pilih aksi: `warn`, `delete`, atau `kick`.');
      groupsRepo.update(ctx.chatJid, { antlink_action: act });
      await ctx.reply(`✅ Aksi Anti-Link diatur ke: *${act.toUpperCase()}*.`);
      return { action: act };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`🛡️ *Anti-Link:* ${cfg.antlink_enabled ? 'ON' : 'OFF'} | Aksi: ${cfg.antlink_action}`);
    return { enabled: Boolean(cfg.antlink_enabled) };
  },
};
