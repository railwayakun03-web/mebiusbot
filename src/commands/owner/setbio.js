import { settingsRepo } from '../../database/repositories.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 113,
  name: 'setbio',
  category: 'owner',
  description: 'Mengatur bio/status WhatsApp bot jika didukung oleh server',
  usage: 'setbio <teks_bio>',
  aliases: ['setstatus'],
  ownerOnly: true,
  async execute(ctx) {
    const bio = ctx.rawArgs.trim();
    if (!bio || bio.length > 139) {
      throw validationError('Bio harus 1–139 karakter.');
    }
    settingsRepo.set('bot_bio', bio, ctx.senderName);
    let waUpdated = false;
    if (ctx.sock?.updateProfileStatus) {
      try {
        await ctx.sock.updateProfileStatus(bio);
        waUpdated = true;
      } catch (err) {
        logger.warn('owner', 'setbio_wa_failed', err.message);
      }
    }
    logger.audit('bot_bio_changed', `Bio bot diperbarui`, ctx.senderName);
    await ctx.reply(`✅ Bio bot disimpan: _"${bio}"_\n• Profil WhatsApp diperbarui: ${waUpdated ? 'Ya' : 'Hanya disimpan di DB (belum terhubung/tidak didukung)'}`);
    return { bio, waUpdated };
  },
};
