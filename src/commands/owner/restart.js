import { logger } from '../../utils/logger.js';

export default {
  order: 117,
  name: 'restart',
  category: 'owner',
  description: 'Menjadwalkan restart aman proses bot (PM2 auto-restart)',
  usage: 'restart',
  aliases: ['reboot'],
  ownerOnly: true,
  async execute(ctx) {
    logger.audit('bot_restart_requested', 'Restart proses bot diminta.', ctx.senderName);
    await ctx.reply('🔄 *MEBIUS RESTART*\nProses sedang menyimpan state & menjadwalkan restart melalui PM2...');
    if (typeof ctx.requestRestart === 'function') {
      ctx.requestRestart(ctx.senderName);
    }
    return { restartScheduled: true };
  },
};
