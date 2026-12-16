import { usersRepo, blockedRepo } from '../../database/repositories.js';
import { maskPhone } from '../../utils/crypto.js';

export default {
  order: 9,
  name: 'profile',
  category: 'general',
  description: 'Menampilkan informasi profil pengguna dari database',
  usage: 'profile [@tag]',
  aliases: ['me'],
  async execute(ctx) {
    const targetJid = ctx.mentionedJids?.[0] || ctx.senderJid;
    let user = usersRepo.get(targetJid);
    if (!user) {
      user = usersRepo.upsert({ jid: targetJid, name: ctx.senderName, isOwner: ctx.isOwner });
    }
    const blocked = blockedRepo.isBlocked(targetJid);
    const lines = [
      '👤 *PROFIL PENGGUNA MEBIUS*',
      `• Nama: ${user.name || ctx.senderName}`,
      `• Nomor: ${user.phone ? maskPhone(user.phone) : 'N/A'}`,
      `• Role: ${String(user.role || 'user').toUpperCase()}`,
      `• Command Digunakan: ${user.commands_used}`,
      `• Skor Game: ${user.score} (${user.game_wins} menang)`,
      `• Peringatan: ${user.warnings}`,
      `• Status Akses: ${blocked ? 'DIBLOKIR' : 'AKTIF'}`,
      `• Terdaftar: ${user.first_seen_at}`,
    ];
    await ctx.reply(lines.join('\n'));
    return { jid: targetJid, commandsUsed: user.commands_used, score: user.score };
  },
};
