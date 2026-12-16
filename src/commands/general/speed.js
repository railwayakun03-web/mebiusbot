import sharp from 'sharp';
import { getDb } from '../../database/index.js';
import { formatBytes } from '../../utils/helpers.js';

export default {
  order: 8,
  name: 'speed',
  category: 'general',
  description: 'Pengujian kecepatan respons CPU, SQLite, dan Sharp',
  usage: 'speed',
  aliases: ['bench'],
  async execute(ctx) {
    // Real event loop latency test
    const evStart = process.hrtime.bigint();
    await new Promise((r) => setImmediate(r));
    const eventLoopMs = Number(process.hrtime.bigint() - evStart) / 1e6;

    // Real SQLite roundtrip test
    const dbStart = process.hrtime.bigint();
    for (let i = 0; i < 10; i++) getDb().prepare('SELECT COUNT(*) AS c FROM bot_settings').get();
    const db10Ms = Number(process.hrtime.bigint() - dbStart) / 1e6;

    // Real Sharp mini image benchmark
    const sharpStart = process.hrtime.bigint();
    await sharp({ create: { width: 128, height: 128, channels: 4, background: { r: 220, g: 38, b: 38, alpha: 1 } } })
      .blur(2)
      .webp({ quality: 75 })
      .toBuffer();
    const sharpMs = Number(process.hrtime.bigint() - sharpStart) / 1e6;

    const lines = [
      '🚀 *MEBIUS SPEED BENCHMARK*',
      `• Event Loop Delay: ${eventLoopMs.toFixed(2)} ms`,
      `• SQLite (10x query): ${db10Ms.toFixed(2)} ms`,
      `• Sharp 128px Blur→WebP: ${sharpMs.toFixed(2)} ms`,
      `• Memory Heap: ${formatBytes(process.memoryUsage().heapUsed)}`,
    ];
    await ctx.reply(lines.join('\n'));
    return { eventLoopMs, db10Ms, sharpMs };
  },
};
