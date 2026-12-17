import { formatDuration } from '../../utils/helpers.js';
import { renderWhatsAppMessage } from '../../services/layout-engine.js';

export default {
  order: 4,
  name: 'runtime',
  category: 'general',
  description: 'Menampilkan uptime proses bot dan koneksi WhatsApp (menggunakan Message Layout Studio)',
  usage: 'runtime',
  aliases: ['uptime'],
  async execute(ctx) {
    const processUptimeMs = Math.round(process.uptime() * 1000);
    const botStatus = ctx.getBotStatus();
    const text = renderWhatsAppMessage({
      scope: 'runtime',
      title: 'SYSTEM RUNTIME',
      command: 'runtime',
      pushname: ctx.senderName || 'User',
      sender: ctx.senderPhone || '-',
      status: botStatus.status || 'ONLINE',
      uptimeMs: processUptimeMs,
      totalCommands: ctx.registry?.commands?.size || 121,
      items: [
        `Uptime Server: ${formatDuration(processUptimeMs)}`,
        `Uptime Koneksi WA: ${botStatus.connectionUptimeMs ? formatDuration(botStatus.connectionUptimeMs) : 'Belum terhubung'}`,
        `Status WA: ${botStatus.status}`,
        `Waktu Server: ${new Date().toISOString()}`,
      ],
    });
    await ctx.reply(text);
    return { processUptimeMs, status: botStatus.status };
  },
};
