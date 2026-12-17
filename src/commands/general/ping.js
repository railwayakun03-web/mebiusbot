import { getDb } from '../../database/index.js';
import { renderWhatsAppMessage } from '../../services/layout-engine.js';

export default {
  order: 3,
  name: 'ping',
  category: 'general',
  description: 'Mengukur latency respons bot dan database (menggunakan Message Layout Studio)',
  usage: 'ping',
  aliases: ['p'],
  async execute(ctx) {
    const startHr = process.hrtime.bigint();
    const dbStart = process.hrtime.bigint();
    getDb().prepare('SELECT 1 AS ok').get();
    const dbMs = Number(process.hrtime.bigint() - dbStart) / 1e6;
    const msgLagMs = Math.max(0, Date.now() - (ctx.timestampMs || Date.now()));
    const procMs = Number(process.hrtime.bigint() - startHr) / 1e6;
    const statusInfo = ctx.getBotStatus();

    const reply = renderWhatsAppMessage({
      scope: 'ping',
      title: 'PONG — LATENCY',
      command: 'ping',
      pushname: ctx.senderName || 'User',
      sender: ctx.senderPhone || '-',
      status: statusInfo.status || 'ONLINE',
      uptimeMs: statusInfo.uptimeMs || process.uptime() * 1000,
      totalCommands: ctx.registry?.commands?.size || 121,
      items: [
        `Proses Handler: ${procMs.toFixed(2)} ms`,
        `SQLite Query: ${dbMs.toFixed(2)} ms`,
        `Selisih Timestamp Pesan: ${msgLagMs} ms`,
        `Status Koneksi: ${statusInfo.status}`,
      ],
    });
    await ctx.reply(reply);
    return { procMs, dbMs, msgLagMs };
  },
};
