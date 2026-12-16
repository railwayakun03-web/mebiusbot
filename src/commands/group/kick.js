import { normalizePhone, phoneToJid, jidToPhone } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 65,
  name: 'kick',
  category: 'group',
  description: 'Mengeluarkan anggota dari grup (tag/reply/nomor)',
  usage: 'kick <@tag|nomor>',
  aliases: ['remove'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    const targetJid =
      ctx.mentionedJids?.[0] ||
      ctx.quotedKey?.participant ||
      (ctx.args[0] ? phoneToJid(normalizePhone(ctx.args[0])) : '');

    if (!targetJid) throw validationError(`Tag, reply, atau masukkan nomor anggota.\nContoh: \`${ctx.prefix}kick @user\``);
    const botNum = jidToPhone(ctx.sock.user?.id || '');
    if (jidToPhone(targetJid) === botNum) {
      throw validationError('Bot tidak dapat mengeluarkan dirinya sendiri.');
    }
    const meta = ctx.groupRoles?.metadata || (await ctx.sock.groupMetadata(ctx.chatJid));
    if (meta?.owner && jidToPhone(meta.owner) === jidToPhone(targetJid)) {
      throw validationError('Tidak dapat mengeluarkan pembuat (superadmin) grup.');
    }

    await ctx.sock.groupParticipantsUpdate(ctx.chatJid, [targetJid], 'remove');
    await ctx.sendMedia({ text: `🚫 @${jidToPhone(targetJid)} telah dikeluarkan dari grup.`, mentions: [targetJid] });
    return { removed: targetJid };
  },
};
