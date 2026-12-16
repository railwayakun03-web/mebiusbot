import { TRUTH_BANK } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 89,
  name: 'truth',
  category: 'fun',
  description: 'Memberikan pertanyaan jujur (Truth) untuk permainan grup',
  usage: 'truth',
  aliases: ['t'],
  async execute(ctx) {
    const q = pickRandom(TRUTH_BANK);
    await ctx.reply(`🫣 *TRUTH*\n${q}`);
    return { question: q };
  },
};
