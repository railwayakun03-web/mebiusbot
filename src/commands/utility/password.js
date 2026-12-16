import crypto from 'crypto';
import { clamp } from '../../utils/helpers.js';

export default {
  order: 109,
  name: 'password',
  category: 'utility',
  description: 'Membuat password acak kriptografis yang kuat beserta estimasi entropi',
  usage: 'password [panjang 8-64, default 16] [--no-symbols]',
  aliases: ['pw', 'genpass'],
  async execute(ctx) {
    const length = clamp(ctx.args.find((a) => /^\d+$/.test(a)) || 16, 8, 64, 16);
    const noSymbols = ctx.args.includes('--no-symbols');
    const noNumbers = ctx.args.includes('--no-numbers');
    const lowers = 'abcdefghijkmnopqrstuvwxyz';
    const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const numbers = '23456789';
    const symbols = '!@#$%^&*()-_=+[]{}';

    let pool = lowers + uppers;
    if (!noNumbers) pool += numbers;
    if (!noSymbols) pool += symbols;

    const chars = [];
    for (let i = 0; i < length; i++) {
      chars.push(pool[crypto.randomInt(0, pool.length)]);
    }
    const password = chars.join('');
    const entropyBits = Math.round(length * Math.log2(pool.length));
    const strength = entropyBits >= 80 ? 'Sangat Kuat' : entropyBits >= 60 ? 'Kuat' : 'Sedang';

    await ctx.reply([
      '🔐 *PASSWORD GENERATOR (CSPRNG)*',
      `\`${password}\``,
      `• Panjang: ${length} karakter`,
      `• Entropi: ~${entropyBits} bit (${strength})`,
      '_Segera simpan di password manager & hapus pesan jika di grup._',
    ].join('\n'));
    return { length, entropyBits, strength };
  },
};
