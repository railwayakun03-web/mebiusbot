import { normalizePhone, isValidWhatsAppPhone, phoneToJid } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 64,
  name: 'add',
  category: 'group',
  description: 'Menambahkan anggota baru ke dalam grup',
  usage: 'add <nomor_wa>',
  aliases: [],
  groupOnly: true,
  adminOnly: true,
  botAdminRequired: true,
  async execute(ctx) {
    const phone = normalizePhone(ctx.args[0] || ctx.quotedText);
    if (!isValidWhatsAppPhone(phone)) {
      throw validationError(`Masukkan nomor valid dengan kode negara.\nContoh: \`${ctx.prefix}add 6281234567890\``);
    }
    const targetJid = phoneToJid(phone);
    const res = await ctx.sock.groupParticipantsUpdate(ctx.chatJid, [targetJid], 'add');
    const status = String(res?.[0]?.status || '');
    if (status === '403') {
      await ctx.reply(`⚠️ Privasi @${phone} menolak penambahan langsung. Kirimkan tautan undangan grup secara manual.`);
      return { added: false, status: '403' };
    }
    if (status === '409') {
      await ctx.reply(`ℹ️ @${phone} sudah berada di dalam grup.`);
      return { added: false, status: '409' };
    }
    await ctx.reply(`✅ Permintaan tambah anggota diproses untuk @${phone} (status: ${status || '200'}).`);
    return { added: true, targetJid, status: status || '200' };
  },
};
