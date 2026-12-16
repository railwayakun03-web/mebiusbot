export default {
  order: 70,
  name: 'linkgroup',
  category: 'group',
  description: 'Mendapatkan tautan undangan resmi grup WhatsApp',
  usage: 'linkgroup',
  aliases: ['linkgc', 'invite'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    const code = await ctx.sock.groupInviteCode(ctx.chatJid);
    const link = `https://chat.whatsapp.com/${code}`;
    await ctx.reply(`🔗 *TAUTAN UNDANGAN GRUP*\n${link}`);
    return { link };
  },
};
