import { buildMenuHeaderText, buildCategorySubmenuText, sendInteractiveMainMenu } from '../../bot/interactive-handler.js';

export default {
  order: 1,
  name: 'menu',
  category: 'general',
  description: 'Menampilkan menu utama interaktif MEBIUS',
  usage: 'menu [kategori]',
  aliases: ['m'],
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase();
    if (sub) {
      const subText = buildCategorySubmenuText(sub, ctx.registry, ctx.prefix);
      if (subText) {
        await ctx.reply(subText);
        return { category: sub };
      }
      await ctx.reply(`Kategori "${sub}" tidak ditemukan. Ketik *${ctx.prefix}menu* atau *${ctx.prefix}sa*.`);
      return { category: null };
    }
    const statusInfo = ctx.getBotStatus();
    const headerText = buildMenuHeaderText({
      status: statusInfo.status || 'OFFLINE',
      totalCommands: ctx.registry.commands.size,
      uptimeMs: statusInfo.uptimeMs || process.uptime() * 1000,
      prefix: ctx.prefix,
    });
    return sendInteractiveMainMenu(ctx, { headerText, registry: ctx.registry });
  },
};
