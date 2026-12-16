import { settingsRepo } from '../../database/repositories.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 112,
  name: 'setname',
  category: 'owner',
  description: 'Mengubah nama bot di pengaturan dan profil WhatsApp (jika didukung)',
  usage: 'setname <nama_baru>',
  aliases: ['setbotname'],
  ownerOnly: true,
  async execute(ctx) {
    const name = ctx.rawArgs.trim();
    if (!name || name.length > 40) {
      throw validationError('Nama bot harus 1–40 karakter.');
    }
    settingsRepo.set('bot_name', name, ctx.senderName);
    let waUpdated = false;
    if (ctx.sock?.updateProfileName) {
      try {
        await ctx.sock.updateProfileName(name);
        waUpdated = true;
      } catch (err) {
        logger.warn('owner', 'setname_wa_failed', err.message);
      }
    }
    logger.audit('bot_name_changed', `Nama bot diubah menjadi "${name}"`, ctx.senderName);
    await ctx.reply(`✅ Nama bot diperbarui menjadi *${name}*.\n• Profil WhatsApp diperbarui: ${waUpdated ? 'Ya' : 'Hanya disimpan di DB (offline/tidak didukung)'}`);
    return { name, waUpdated };
  },
};
