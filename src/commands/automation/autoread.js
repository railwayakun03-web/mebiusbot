import { settingsRepo, groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 71,
  name: 'autoread',
  category: 'automation',
  description: 'Mengaktifkan atau mematikan auto read pesan (global/grup)',
  usage: 'autoread <on|off|status|group on|group off>',
  aliases: [],
  ownerOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'group' && ctx.isGroup) {
      const mode = ctx.args[1]?.toLowerCase();
      if (!['on', 'off', 'default'].includes(mode)) throw validationError('Gunakan: `on`, `off`, atau `default`.');
      groupsRepo.update(ctx.chatJid, { autoread_override: mode === 'default' ? null : mode });
      await ctx.reply(`✅ Auto Read grup ini diatur ke: *${mode.toUpperCase()}*.`);
      return { scope: 'group', mode };
    }
    if (sub === 'on' || sub === 'off') {
      settingsRepo.set('autoread_global', sub === 'on' ? 'true' : 'false', ctx.senderName);
      await ctx.reply(`✅ Auto Read global diatur ke: *${sub.toUpperCase()}*.`);
      return { scope: 'global', enabled: sub === 'on' };
    }
    const cur = settingsRepo.getBool('autoread_global', false);
    await ctx.reply(`ℹ️ Status Auto Read global: *${cur ? 'ON' : 'OFF'}*.`);
    return { enabled: cur };
  },
};
