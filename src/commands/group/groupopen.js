export default {
  order: 62,
  name: 'groupopen',
  category: 'group',
  description: 'Membuka grup agar semua anggota dapat mengirim pesan',
  usage: 'groupopen',
  aliases: ['open'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    await ctx.sock.groupSettingUpdate(ctx.chatJid, 'not_announcement');
    await ctx.reply('🔓 *Grup DIBUKA.* Semua anggota kini dapat mengirim pesan.');
    return { state: 'open' };
  },
};
