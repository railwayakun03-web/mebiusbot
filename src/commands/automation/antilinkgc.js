import { groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 78,
  name: 'antilinkgc',
  category: 'automation',
  description: 'Perlindungan tautan undangan grup WhatsApp lain',
  usage: 'antilinkgc <on|off|action warn/delete/kick|status>',
  aliases: ['antlinkgc'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { antilinkgc_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Anti-Link Grup Lain diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'action') {
      const act = ctx.args[1]?.toLowerCase();
      if (!['warn', 'delete', 'kick'].includes(act)) throw validationError('Pilih aksi: `warn`, `delete`, atau `kick`.');
      groupsRepo.update(ctx.chatJid, { antilinkgc_action: act });
      await ctx.reply(`✅ Aksi Anti-LinkGC diatur ke: *${act.toUpperCase()}*.`);
      return { action: act };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`🛡️ *Anti-LinkGC:* ${cfg.antilinkgc_enabled ? 'ON' : 'OFF'} | Aksi: ${cfg.antilinkgc_action}`);
    return { enabled: Boolean(cfg.antilinkgc_enabled) };
  },
};
