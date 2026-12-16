export default {
  order: 69,
  name: 'hidetag',
  category: 'group',
  description: 'Mengirim pengumuman ke semua anggota tanpa menampilkan daftar tag',
  usage: 'hidetag <pesan>',
  aliases: ['ht', 'h'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const meta = ctx.groupRoles?.metadata || (await ctx.sock.groupMetadata(ctx.chatJid));
    const mentions = (meta.participants || []).map((p) => p.id);
    const text = ctx.rawArgs || ctx.quotedText || 'Perhatian untuk seluruh anggota grup.';
    await ctx.sendMedia({ text, mentions });
    return { mentionedCount: mentions.length };
  },
};
