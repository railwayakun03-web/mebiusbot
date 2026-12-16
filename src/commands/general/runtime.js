import { formatDuration } from '../../utils/helpers.js';

export default {
  order: 4,
  name: 'runtime',
  category: 'general',
  description: 'Menampilkan uptime proses bot dan koneksi WhatsApp',
  usage: 'runtime',
  aliases: ['uptime'],
  async execute(ctx) {
    const processUptimeMs = Math.round(process.uptime() * 1000);
    const botStatus = ctx.getBotStatus();
    const lines = [
      '⏱️ *MEBIUS RUNTIME*',
      `• Uptime Proses Server: *${formatDuration(processUptimeMs)}*`,
      `• Uptime Koneksi WA: *${botStatus.connectionUptimeMs ? formatDuration(botStatus.connectionUptimeMs) : 'Belum terhubung'}*`,
      `• Status WA: ${botStatus.status}`,
      `• Waktu Server: ${new Date().toISOString()}`,
    ];
    await ctx.reply(lines.join('\n'));
    return { processUptimeMs, status: botStatus.status };
  },
};
