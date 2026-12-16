import { clamp } from '../../utils/helpers.js';

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export default {
  order: 108,
  name: 'calendar',
  category: 'utility',
  description: 'Menampilkan kalender bulanan rapi dengan penanda hari ini',
  usage: 'calendar [bulan 1-12] [tahun]',
  aliases: ['kalender', 'cal'],
  async execute(ctx) {
    const now = new Date();
    const month = ctx.args[0] ? clamp(ctx.args[0], 1, 12, now.getMonth() + 1) : now.getMonth() + 1;
    const year = ctx.args[1] ? clamp(ctx.args[1], 1970, 2100, now.getFullYear()) : now.getFullYear();

    const firstDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Min
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const isThisMonth = year === now.getFullYear() && month === now.getMonth() + 1;
    const todayDate = now.getDate();

    const rows = ['Min Sen Sel Rab Kam Jum Sab'];
    let line = '    '.repeat(firstDay);
    for (let d = 1; d <= daysInMonth; d++) {
      const cell = isThisMonth && d === todayDate ? `[${String(d).padStart(2, '0')}]` : ` ${String(d).padStart(2, '0')} `;
      line += cell;
      if ((firstDay + d) % 7 === 0 || d === daysInMonth) {
        rows.push(line.trimEnd());
        line = '';
      }
    }
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const out = [
      `📅 *KALENDER ${MONTHS_ID[month - 1].toUpperCase()} ${year}*`,
      '```',
      ...rows,
      '```',
      `Total hari: ${daysInMonth} | Tahun kabisat: ${isLeap ? 'Ya' : 'Tidak'}`,
    ].join('\n');
    await ctx.reply(out);
    return { month, year, daysInMonth, isLeap };
  },
};
