import { sessionRepo } from '../../database/repositories.js';
import { formatDuration } from '../../utils/helpers.js';

export default {
  order: 7,
  name: 'status',
  category: 'general',
  description: 'Menampilkan status real-time koneksi WhatsApp',
  usage: 'status',
  aliases: ['conn'],
  async execute(ctx) {
    const live = ctx.getBotStatus();
    const dbRow = sessionRepo.getPrimary();
    const lines = [
      '📡 *STATUS KONEKSI WHATSAPP*',
      `• Status Live: *${String(live.status || dbRow?.status || 'disconnected').toUpperCase()}*`,
      `• Browser Identity: ${dbRow?.browser_identity || 'Ubuntu 22.04 / Chrome / MEBIUS'}`,
      `• Pairing Label: ${dbRow?.pairing_label || 'MEBIUSBT'}`,
      `• Nomor Terhubung: ${dbRow?.phone_number || 'Belum terhubung'}`,
      `• Uptime Koneksi: ${live.connectionUptimeMs ? formatDuration(live.connectionUptimeMs) : '0s'}`,
      dbRow?.disconnect_reason ? `• Info Terakhir: ${dbRow.disconnect_reason}` : null,
    ].filter(Boolean);
    await ctx.reply(lines.join('\n'));
    return { status: live.status || dbRow?.status };
  },
};
