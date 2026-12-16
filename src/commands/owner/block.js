import { blockedRepo } from '../../database/repositories.js';
import { normalizePhone, phoneToJid, jidToPhone } from '../../utils/helpers.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 115,
  name: 'block',
  category: 'owner',
  description: 'Memblokir pengguna di database bot dan WhatsApp',
  usage: 'block <@tag|nomor> [alasan]',
  aliases: ['ban'],
  ownerOnly: true,
  async execute(ctx) {
    const targetJid =
      ctx.mentionedJids?.[0] ||
      ctx.quotedKey?.participant ||
      (ctx.args[0] ? phoneToJid(normalizePhone(ctx.args[0])) : '');
    if (!targetJid) throw validationError(`Tag, reply, atau masukkan nomor.\nContoh: \`${ctx.prefix}block 628123456789 spam\``);
    const reason = ctx.args.slice(1).join(' ').trim() || 'Diblokir oleh owner';
    blockedRepo.add({ jid: targetJid, reason, blockedBy: ctx.senderName });

    let waBlocked = false;
    if (ctx.sock?.updateBlockStatus) {
      try {
        await ctx.sock.updateBlockStatus(targetJid, 'block');
        waBlocked = true;
      } catch {
        waBlocked = false;
      }
    }
    logger.audit('user_blocked', `Pengguna diblokir: ${jidToPhone(targetJid)}`, ctx.senderName);
    await ctx.reply(`⛔ Pengguna *${jidToPhone(targetJid)}* diblokir.\n• Alasan: ${reason}\n• WhatsApp Block API: ${waBlocked ? 'Ya' : 'Disimpan di daftar blokir bot'}`);
    return { blocked: targetJid, waBlocked };
  },
};
