import { blockedRepo } from '../../database/repositories.js';
import { normalizePhone, phoneToJid, jidToPhone } from '../../utils/helpers.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 116,
  name: 'unblock',
  category: 'owner',
  description: 'Membuka blokir pengguna di database bot dan WhatsApp',
  usage: 'unblock <@tag|nomor>',
  aliases: ['unban'],
  ownerOnly: true,
  async execute(ctx) {
    const targetJid =
      ctx.mentionedJids?.[0] ||
      ctx.quotedKey?.participant ||
      (ctx.args[0] ? phoneToJid(normalizePhone(ctx.args[0])) : '');
    if (!targetJid) throw validationError(`Masukkan nomor atau tag pengguna.\nContoh: \`${ctx.prefix}unblock 628123456789\``);
    const removed = blockedRepo.remove(targetJid);
    let waUnblocked = false;
    if (ctx.sock?.updateBlockStatus) {
      try {
        await ctx.sock.updateBlockStatus(targetJid, 'unblock');
        waUnblocked = true;
      } catch {
        waUnblocked = false;
      }
    }
    logger.audit('user_unblocked', `Blokir dibuka: ${jidToPhone(targetJid)}`, ctx.senderName);
    await ctx.reply(
      `✅ Akses pengguna *${jidToPhone(targetJid)}* dibuka (${removed ? 'dihapus dari DB' : 'tidak ada di DB'}).\n• WhatsApp Unblock API: ${waUnblocked ? 'Ya' : 'Tidak dijalankan/offline'}`
    );
    return { unblocked: targetJid, removed, waUnblocked };
  },
};
