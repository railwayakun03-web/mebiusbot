import { JOKES_ID } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 81,
  name: 'joke',
  category: 'fun',
  description: 'Menampilkan lelucon ringan berbahasa Indonesia',
  usage: 'joke [en]',
  aliases: ['jokes', 'receh'],
  async execute(ctx) {
    if (ctx.args[0]?.toLowerCase() === 'en') {
      try {
        const res = await fetch('https://v2.jokeapi.dev/joke/Programming,Misc?safe-mode&type=single', {
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.joke) {
            await ctx.reply(`😂 *JOKE (JokeAPI)*\n${data.joke}`);
            return { source: 'jokeapi', text: data.joke };
          }
        }
      } catch {
        // Fallback to local collection
      }
    }
    const text = pickRandom(JOKES_ID);
    await ctx.reply(`😂 *JOKE MEBIUS*\n${text}`);
    return { source: 'local', text };
  },
};
