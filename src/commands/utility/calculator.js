import { create, all } from 'mathjs';
import { validationError } from '../../bot/error-handler.js';

const math = create(all, {});
// Disable dangerous functions for sandboxed safe evaluation
const safeEvaluate = math.evaluate;
math.import({
  import: () => { throw new Error('Fungsi import dinonaktifkan'); },
  createUnit: () => { throw new Error('Fungsi createUnit dinonaktifkan'); },
  evaluate: () => { throw new Error('Fungsi evaluate bersarang dinonaktifkan'); },
  parse: () => { throw new Error('Fungsi parse dinonaktifkan'); },
  simplify: () => { throw new Error('Fungsi simplify dinonaktifkan'); },
  derivative: () => { throw new Error('Fungsi derivative dinonaktifkan'); },
}, { override: true });

export default {
  order: 101,
  name: 'calculator',
  category: 'utility',
  description: 'Kalkulator matematika aman berbasis mathjs (tanpa eval)',
  usage: 'calculator <ekspresi>',
  aliases: ['calc', 'hitung'],
  async execute(ctx) {
    const expr = ctx.rawArgs.trim() || ctx.quotedText.trim();
    if (!expr) throw validationError(`Masukkan ekspresi matematika.\nContoh: \`${ctx.prefix}calculator (25 * 4) + sqrt(144)\``);
    if (expr.length > 150) throw validationError('Ekspresi terlalu panjang (maks 150 karakter).');
    if (/[;{}[\]]/.test(expr)) throw validationError('Karakter tidak diizinkan dalam ekspresi.');
    const result = safeEvaluate(expr);
    const formatted = typeof result === 'number' ? Number(result.toPrecision(12)).toString() : String(result);
    await ctx.reply(`🧮 *KALKULATOR MEBIUS*\n• Ekspresi: \`${expr}\`\n• Hasil: *${formatted}*`);
    return { expression: expr, result: formatted };
  },
};
