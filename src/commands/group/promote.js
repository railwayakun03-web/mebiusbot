import { normalizePhone, phoneToJid, jidToPhone } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 66,
  name: 'promote',
  category: 'group',
  description: 'Mengangkat anggota grup menjadi admin',
  usage: 'promote <@tag|nomor>',
  aliases: ['upadmin'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    const targetJid =
      ctx.mentionedJids?.[0] ||
      ctx.quotedKey?.participant ||
      (ctx.args[0] ? phoneToJid(normalizePhone(ctx.args[0])) : '');
    if (!targetJid) throw validationError(`Tag, reply, atau masukkan nomor anggota.\nContoh: \`${ctx.prefix}promote @user\``);
    await ctx.sock.groupParticipantsUpdate(ctx.chatJid, [targetJid], 'promote');
    await ctx.sendMedia({ text: `👑 @${jidToPhone(targetJid)} sekarang menjadi *Admin Grup*.`, mentions: [targetJid] });
    return { promoted: targetJid };
  },
};
