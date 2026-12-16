import { QUOTES } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 82,
  name: 'quotes',
  category: 'fun',
  description: 'Menampilkan kutipan inspiratif pilihan',
  usage: 'quotes',
  aliases: ['quote'],
  async execute(ctx) {
    const q = pickRandom(QUOTES);
    await ctx.reply(`💬 _"${q.text}"_\n\n— *${q.author}*`);
    return q;
  },
};
