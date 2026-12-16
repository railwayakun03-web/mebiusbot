import { FACTS } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 83,
  name: 'fact',
  category: 'fun',
  description: 'Menampilkan fakta sains dan dunia yang menarik',
  usage: 'fact',
  aliases: ['fakta'],
  async execute(ctx) {
    const text = pickRandom(FACTS);
    await ctx.reply(`💡 *TAHUKAH KAMU?*\n${text}`);
    return { text };
  },
};
