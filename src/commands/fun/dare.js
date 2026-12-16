import { DARE_BANK } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 90,
  name: 'dare',
  category: 'fun',
  description: 'Memberikan tantangan seru (Dare) yang aman dan positif',
  usage: 'dare',
  aliases: ['d'],
  async execute(ctx) {
    const ch = pickRandom(DARE_BANK);
    await ctx.reply(`🔥 *DARE*\n${ch}`);
    return { challenge: ch };
  },
};
