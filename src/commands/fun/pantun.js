import { PANTUN_BANK } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 85,
  name: 'pantun',
  category: 'fun',
  description: 'Membuat pantun 4 baris berima A-B-A-B',
  usage: 'pantun',
  aliases: [],
  async execute(ctx) {
    const text = pickRandom(PANTUN_BANK);
    await ctx.reply(`📜 *PANTUN MEBIUS*\n\n${text}`);
    return { text };
  },
};
