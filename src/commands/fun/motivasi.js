import { MOTIVASI } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 84,
  name: 'motivasi',
  category: 'fun',
  description: 'Menampilkan kata-kata motivasi penyemangat hari',
  usage: 'motivasi',
  aliases: ['semangat'],
  async execute(ctx) {
    const text = pickRandom(MOTIVASI);
    await ctx.reply(`🔥 *MOTIVASI HARI INI*\n${text}`);
    return { text };
  },
};
