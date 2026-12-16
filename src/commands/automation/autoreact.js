import { settingsRepo, groupsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 72,
  name: 'autoreact',
  category: 'automation',
  description: 'Mengaktifkan atau mematikan auto react emoji pada pesan',
  usage: 'autoreact <on [emoji]|off|status>',
  aliases: [],
  ownerOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on') {
      const emoji = ctx.args[1] || settingsRepo.get('autoreact_emoji', '⚡');
      if (ctx.isGroup) {
        groupsRepo.update(ctx.chatJid, { autoreact_override: 'on', autoreact_emoji: emoji.slice(0, 8) });
      } else {
        settingsRepo.set('autoreact_global', 'true', ctx.senderName);
        settingsRepo.set('autoreact_emoji', emoji.slice(0, 8), ctx.senderName);
      }
      await ctx.reply(`✅ Auto React diaktifkan (${emoji.slice(0, 8)}).`);
      return { enabled: true, emoji: emoji.slice(0, 8) };
    }
    if (sub === 'off') {
      if (ctx.isGroup) groupsRepo.update(ctx.chatJid, { autoreact_override: 'off' });
      else settingsRepo.set('autoreact_global', 'false', ctx.senderName);
      await ctx.reply('✅ Auto React dimatikan.');
      return { enabled: false };
    }
    const enabled = settingsRepo.getBool('autoreact_global', false);
    const emoji = settingsRepo.get('autoreact_emoji', '⚡');
    if (sub !== 'status') throw validationError('Gunakan: `on [emoji]`, `off`, atau `status`.');
    await ctx.reply(`ℹ️ Auto React global: *${enabled ? 'ON' : 'OFF'}* (${emoji}).`);
    return { enabled, emoji };
  },
};
