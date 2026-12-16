import { groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 79,
  name: 'antibot',
  category: 'automation',
  description: 'Deteksi dan tindak bot yang tidak diizinkan di grup',
  usage: 'antibot <on|off|action warn/delete/kick|status>',
  aliases: [],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { antibot_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Anti-Bot diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'action') {
      const act = ctx.args[1]?.toLowerCase();
      if (!['warn', 'delete', 'kick'].includes(act)) throw validationError('Pilih aksi: `warn`, `delete`, atau `kick`.');
      groupsRepo.update(ctx.chatJid, { antibot_action: act });
      await ctx.reply(`✅ Aksi Anti-Bot diatur ke: *${act.toUpperCase()}*.`);
      return { action: act };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`🛡️ *Anti-Bot:* ${cfg.antibot_enabled ? 'ON' : 'OFF'} | Aksi: ${cfg.antibot_action}`);
    return { enabled: Boolean(cfg.antibot_enabled) };
  },
};
