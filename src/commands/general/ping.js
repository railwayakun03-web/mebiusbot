import { getDb } from '../../database/index.js';

export default {
  order: 3,
  name: 'ping',
  category: 'general',
  description: 'Mengukur latency respons bot dan database',
  usage: 'ping',
  aliases: ['p'],
  async execute(ctx) {
    const startHr = process.hrtime.bigint();
    const dbStart = process.hrtime.bigint();
    getDb().prepare('SELECT 1 AS ok').get();
    const dbMs = Number(process.hrtime.bigint() - dbStart) / 1e6;
    const msgLagMs = Math.max(0, Date.now() - (ctx.timestampMs || Date.now()));
    const procMs = Number(process.hrtime.bigint() - startHr) / 1e6;
    const reply = [
      '⚡ *PONG — MEBIUS LATENCY*',
      `• Proses Handler: ${procMs.toFixed(2)} ms`,
      `• SQLite Query: ${dbMs.toFixed(2)} ms`,
      `• Selisih Timestamp Pesan: ${msgLagMs} ms`,
      `• Status Koneksi: ${ctx.getBotStatus().status}`,
    ].join('\n');
    await ctx.reply(reply);
    return { procMs, dbMs, msgLagMs };
  },
};
