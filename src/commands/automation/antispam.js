import { groupsRepo } from '../../database/repositories.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 76,
  name: 'antispam',
  category: 'automation',
  description: 'Mengatur perlindungan anti-spam pesan di grup',
  usage: 'antispam <on|off|limit N|action warn/delete/kick|status>',
  aliases: [],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on' || sub === 'off') {
      groupsRepo.update(ctx.chatJid, { antispam_enabled: sub === 'on' ? 1 : 0 });
      await ctx.reply(`✅ Anti-Spam diatur ke: *${sub.toUpperCase()}*.`);
      return { enabled: sub === 'on' };
    }
    if (sub === 'limit') {
      const limit = clamp(ctx.args[1], 3, 25, 6);
      const windowSec = clamp(ctx.args[2] || 10, 5, 60, 10);
      groupsRepo.update(ctx.chatJid, { antispam_limit: limit, antispam_window_sec: windowSec });
      await ctx.reply(`✅ Batas Anti-Spam: maks *${limit} pesan* per *${windowSec} detik*.`);
      return { limit, windowSec };
    }
    if (sub === 'action') {
      const act = ctx.args[1]?.toLowerCase();
      if (!['warn', 'delete', 'kick'].includes(act)) throw validationError('Pilih aksi: `warn`, `delete`, atau `kick`.');
      groupsRepo.update(ctx.chatJid, { antispam_action: act });
      await ctx.reply(`✅ Aksi Anti-Spam: *${act.toUpperCase()}*.`);
      return { action: act };
    }
    const cfg = groupsRepo.ensure(ctx.chatJid);
    await ctx.reply(`🛡️ *Anti-Spam:* ${cfg.antispam_enabled ? 'ON' : 'OFF'} | Batas: ${cfg.antispam_limit}/${cfg.antispam_window_sec}s | Aksi: ${cfg.antispam_action}`);
    return { enabled: Boolean(cfg.antispam_enabled) };
  },
};
