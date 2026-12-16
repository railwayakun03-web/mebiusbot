import { groupsRepo } from '../../database/repositories.js';

export default {
  order: 61,
  name: 'groupinfo',
  category: 'group',
  description: 'Menampilkan informasi lengkap grup WhatsApp',
  usage: 'groupinfo',
  aliases: ['infogc', 'gcinfo'],
  groupOnly: true,
  async execute(ctx) {
    if (!ctx.sock?.groupMetadata) throw new Error('Socket WhatsApp belum terhubung.');
    const meta = await ctx.sock.groupMetadata(ctx.chatJid);
    const participants = meta.participants || [];
    const admins = participants.filter((p) => p.admin === 'admin' || p.admin === 'superadmin');
    const cfg = groupsRepo.ensure(ctx.chatJid, meta.subject);
    const created = meta.creation ? new Date(meta.creation * 1000).toLocaleString('id-ID') : 'N/A';

    const lines = [
      '╭━━━「 INFORMASI GRUP 」━━━╮',
      `• Nama: *${meta.subject}*`,
      `• ID: \`${meta.id}\``,
      `• Anggota: ${participants.length} (${admins.length} admin)`,
      `• Status Chat: ${meta.announce ? 'Tertutup (Khusus Admin)' : 'Terbuka'}`,
      `• Edit Info: ${meta.restrict ? 'Khusus Admin' : 'Semua Anggota'}`,
      `• Dibuat: ${created}`,
      `• Automasi: Welcome=${cfg.welcome_enabled ? 'ON' : 'OFF'} | AntiSpam=${cfg.antispam_enabled ? 'ON' : 'OFF'} | AntiLink=${cfg.antlink_enabled ? 'ON' : 'OFF'}`,
      meta.desc ? `\n📝 *Deskripsi:*\n${meta.desc.slice(0, 400)}` : null,
      '╰━━━━━━━━━━━━━━━━━━━━━━╯',
    ].filter(Boolean);
    await ctx.reply(lines.join('\n'));
    return { subject: meta.subject, count: participants.length, admins: admins.length };
  },
};
