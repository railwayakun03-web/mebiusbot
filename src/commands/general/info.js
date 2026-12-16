import os from 'os';
import { config } from '../../config.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import { getMediaCapabilities } from '../../utils/media-handler.js';
import { statsRepo } from '../../database/repositories.js';
import { mediaQueue } from '../../utils/media-queue.js';

export default {
  order: 6,
  name: 'info',
  category: 'general',
  description: 'Informasi lengkap sistem, runtime, dan statistik MEBIUS',
  usage: 'info',
  aliases: ['botinfo', 'sysinfo'],
  async execute(ctx) {
    const mem = process.memoryUsage();
    const caps = getMediaCapabilities();
    const stats = statsRepo.getSummary().totals;
    const q = mediaQueue.getStatus();
    const lines = [
      `╭━━━「 ${config.botName} SYSTEM INFO 」━━━╮`,
      `• Versi Bot: v${config.botVersion}`,
      `• Node.js: ${process.version}`,
      `• Platform: ${os.type()} ${os.release()} (${os.arch()})`,
      `• CPU: ${os.cpus()[0]?.model || 'N/A'} (${os.cpus().length} core)`,
      `• RAM Proses (RSS): ${formatBytes(mem.rss)} / Heap: ${formatBytes(mem.heapUsed)}`,
      `• RAM Sistem: ${formatBytes(os.totalmem() - os.freemem())} / ${formatBytes(os.totalmem())}`,
      `• Uptime: ${formatDuration(process.uptime() * 1000)}`,
      `• Command Aktif: ${ctx.registry.commands.size}`,
      `• Total Sukses/Gagal: ${stats.commands_success} / ${stats.commands_failed}`,
      `• Sharp: v${caps.sharp} | FFmpeg: ${caps.ffmpeg ? 'READY' : 'MISSING'}`,
      `• Antrean Media: ${q.active} aktif / ${q.pending} menunggu`,
      `• Domain: https://${config.domain}`,
      '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
    ];
    await ctx.reply(lines.join('\n'));
    return { node: process.version, commands: ctx.registry.commands.size, ffmpeg: Boolean(caps.ffmpeg) };
  },
};
