import { settingsRepo } from '../../database/repositories.js';
import { phoneToJid } from '../../utils/helpers.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 10,
  name: 'report',
  category: 'general',
  description: 'Mengirim laporan error atau masukan kepada owner',
  usage: 'report <isi laporan>',
  aliases: ['bug', 'lapor'],
  async execute(ctx) {
    const msg = ctx.rawArgs.trim();
    if (msg.length < 5) {
      throw validationError(`Tuliskan detail laporan minimal 5 karakter.\nContoh: \`${ctx.prefix}report Fitur .weather timeout untuk kota Medan\``);
    }
    if (msg.length > 800) {
      throw validationError('Laporan maksimal 800 karakter.');
    }

    const reportId = `RPT-${Date.now().toString(36).toUpperCase()}`;
    logger.warn('report', 'user_report', `[${reportId}] ${msg}`, {
      reportId,
      senderName: ctx.senderName,
      chatJid: ctx.chatJid,
    }, ctx.senderName);

    const ownerNumber = (settingsRepo.get('owner_number', '') || '').replace(/[^\d]/g, '');
    let forwarded = false;
    if (ownerNumber && ctx.sock?.sendMessage && ctx.source === 'whatsapp') {
      try {
        await ctx.sock.sendMessage(phoneToJid(ownerNumber), {
          text: [
            `🚨 *LAPORAN PENGGUNA [${reportId}]*`,
            `• Dari: ${ctx.senderName} (${ctx.senderPhone})`,
            `• Asal: ${ctx.isGroup ? 'Grup' : 'Chat Pribadi'}`,
            `• Pesan: ${msg}`,
          ].join('\n'),
        });
        forwarded = true;
      } catch {
        forwarded = false;
      }
    }

    await ctx.reply(
      `✅ Laporan diterima dan dicatat ke sistem log!\n• ID Laporan: *${reportId}*\n• Diteruskan ke Owner WA: ${forwarded ? 'Ya' : 'Disimpan di Dashboard Logs'}`
    );
    return { reportId, forwarded };
  },
};
