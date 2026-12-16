import { settingsRepo } from '../../database/repositories.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 114,
  name: 'maintenance',
  category: 'owner',
  description: 'Mengaktifkan atau menonaktifkan mode maintenance bot',
  usage: 'maintenance <on [alasan]|off|status>',
  aliases: ['mt'],
  ownerOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'status';
    if (sub === 'on') {
      const reason = ctx.args.slice(1).join(' ').trim() || settingsRepo.get('maintenance_reason', 'Sistem sedang dalam pemeliharaan.');
      settingsRepo.set('maintenance_mode', 'true', ctx.senderName);
      settingsRepo.set('maintenance_reason', reason, ctx.senderName);
      logger.audit('maintenance_on', reason, ctx.senderName);
      await ctx.reply(`🛠️ *Maintenance Mode: ON*\nAlasan: ${reason}`);
      return { enabled: true, reason };
    }
    if (sub === 'off') {
      settingsRepo.set('maintenance_mode', 'false', ctx.senderName);
      logger.audit('maintenance_off', 'Maintenance dinonaktifkan', ctx.senderName);
      await ctx.reply('✅ *Maintenance Mode: OFF.* Bot kembali melayani semua pengguna.');
      return { enabled: false };
    }
    if (sub !== 'status') throw validationError('Gunakan: `on [alasan]`, `off`, atau `status`.');
    const enabled = settingsRepo.getBool('maintenance_mode', false);
    const reason = settingsRepo.get('maintenance_reason', '');
    await ctx.reply(`ℹ️ Maintenance Mode: *${enabled ? 'ON' : 'OFF'}*${reason ? `\nAlasan: ${reason}` : ''}`);
    return { enabled, reason };
  },
};
