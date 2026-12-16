import { normalizePhone, phoneToJid, jidToPhone } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 67,
  name: 'demote',
  category: 'group',
  description: 'Menurunkan admin grup menjadi anggota biasa',
  usage: 'demote <@tag|nomor>',
  aliases: ['downadmin'],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    const targetJid =
      ctx.mentionedJids?.[0] ||
      ctx.quotedKey?.participant ||
      (ctx.args[0] ? phoneToJid(normalizePhone(ctx.args[0])) : '');
    if (!targetJid) throw validationError(`Tag, reply, atau masukkan nomor admin.\nContoh: \`${ctx.prefix}demote @user\``);
    const meta = ctx.groupRoles?.metadata || (await ctx.sock.groupMetadata(ctx.chatJid));
    if (meta?.owner && jidToPhone(meta.owner) === jidToPhone(targetJid)) {
      throw validationError('Tidak dapat menurunkan pembuat (superadmin) grup.');
    }
    await ctx.sock.groupParticipantsUpdate(ctx.chatJid, [targetJid], 'demote');
    await ctx.sendMedia({ text: `⬇️ @${jidToPhone(targetJid)} diturunkan menjadi anggota biasa.`, mentions: [targetJid] });
    return { demoted: targetJid };
  },
};
