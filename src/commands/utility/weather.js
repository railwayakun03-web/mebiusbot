import { getWeatherByCity } from '../../services/utility-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 105,
  name: 'weather',
  category: 'utility',
  description: 'Informasi cuaca real-time berdasarkan kota (Open-Meteo / OpenWeather)',
  usage: 'weather <nama_kota>',
  aliases: ['cuaca'],
  async execute(ctx) {
    const city = ctx.rawArgs.trim();
    if (!city) throw validationError(`Masukkan nama kota.\nContoh: \`${ctx.prefix}weather Medan\``);
    const w = await getWeatherByCity(city);
    const lines = [
      `🌤️ *CUACA: ${w.city}*`,
      `• Kondisi: *${w.condition}*`,
      `• Suhu: ${w.tempC}°C (terasa ${w.feelsLikeC}°C)`,
      `• Kelembapan: ${w.humidity}%`,
      `• Angin: ${w.windKmh} km/jam`,
      `• Sumber: ${w.provider}`,
    ];
    await ctx.reply(lines.join('\n'));
    return w;
  },
};
