export default {
  order: 120,
  name: 'sa',
  category: 'owner',
  description: 'Menampilkan seluruh 120 command MEBIUS dalam satu katalog lengkap',
  usage: 'sa',
  aliases: ['allmenu', 'showall', 'catalog'],
  ownerOnly: false,
  async execute(ctx) {
    const text = ctx.registry.buildFullCatalogText(ctx.prefix);
    await ctx.reply(text);
    return { totalCommands: ctx.registry.commands.size };
  },
};
