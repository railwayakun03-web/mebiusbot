export default {
  order: 63,
  name: 'groupclose',
  category: 'group',
  description: 'Menutup grup agar hanya admin yang dapat mengirim pesan',
  usage: 'groupclose',
  aliases: ['close'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    await ctx.sock.groupSettingUpdate(ctx.chatJid, 'announcement');
    await ctx.reply('🔒 *Grup DITUTUP.* Hanya admin yang dapat mengirim pesan.');
    return { state: 'closed' };
  },
};
