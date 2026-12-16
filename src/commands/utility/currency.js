import { convertCurrency } from '../../services/utility-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 106,
  name: 'currency',
  category: 'utility',
  description: 'Konversi mata uang real-time berdasarkan kode ISO 3 huruf',
  usage: 'currency <jumlah> <dari> <ke>',
  aliases: ['kurs', 'convert'],
  async execute(ctx) {
    const [amountStr, from, to] = ctx.args;
    if (!amountStr || !from || !to) {
      throw validationError(`Format salah.\nContoh: \`${ctx.prefix}currency 100 USD IDR\``);
    }
    const res = await convertCurrency(amountStr, from, to);
    const fmtRes = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 }).format(res.result);
    const fmtRate = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 }).format(res.rate);
    await ctx.reply([
      '💱 *KONVERSI MATA UANG*',
      `• ${res.amount} ${res.from} = *${fmtRes} ${res.to}*`,
      `• Kurs: 1 ${res.from} = ${fmtRate} ${res.to}`,
      `• Diperbarui: ${res.updatedAt}`,
      `• Sumber: ${res.provider}`,
    ].join('\n'));
    return res;
  },
};
