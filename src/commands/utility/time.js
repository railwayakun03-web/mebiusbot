import { settingsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

const TZ_ALIASES = {
  wib: 'Asia/Jakarta',
  jakarta: 'Asia/Jakarta',
  medan: 'Asia/Jakarta',
  wita: 'Asia/Makassar',
  bali: 'Asia/Makassar',
  makassar: 'Asia/Makassar',
  wit: 'Asia/Jayapura',
  jayapura: 'Asia/Jayapura',
  sg: 'Asia/Singapore',
  singapore: 'Asia/Singapore',
  tokyo: 'Asia/Tokyo',
  jst: 'Asia/Tokyo',
  utc: 'UTC',
  gmt: 'UTC',
  london: 'Europe/London',
  ny: 'America/New_York',
  nyc: 'America/New_York',
  dubai: 'Asia/Dubai',
  seoul: 'Asia/Seoul',
  sydney: 'Australia/Sydney',
};

export default {
  order: 107,
  name: 'time',
  category: 'utility',
  description: 'Menampilkan waktu saat ini berdasarkan zona waktu IANA / kota',
  usage: 'time [WIB|WITA|WIT|Tokyo|London|Asia/Jakarta]',
  aliases: ['waktu', 'jam'],
  async execute(ctx) {
    const input = ctx.rawArgs.trim();
    const defaultTz = settingsRepo.get('timezone', 'Asia/Jakarta');
    const tz = input ? (TZ_ALIASES[input.toLowerCase()] || input) : defaultTz;
    let formatted;
    try {
      formatted = new Intl.DateTimeFormat('id-ID', {
        timeZone: tz,
        dateStyle: 'full',
        timeStyle: 'long',
      }).format(new Date());
    } catch {
      throw validationError(`Zona waktu "${input}" tidak dikenali. Contoh valid: \`WIB\`, \`WITA\`, \`WIT\`, \`Tokyo\`, \`UTC\`, \`Asia/Jakarta\`.`);
    }
    await ctx.reply(`🕒 *WAKTU (${tz})*\n${formatted}`);
    return { timezone: tz, formatted };
  },
};
