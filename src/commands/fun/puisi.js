import { PUISI_TEMPLATES } from '../../utils/fun-data.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 86,
  name: 'puisi',
  category: 'fun',
  description: 'Membuat puisi berdasarkan tema pilihan',
  usage: 'puisi [cinta|persahabatan|malam|perjuangan|alam|tema]',
  aliases: [],
  async execute(ctx) {
    const theme = ctx.rawArgs.trim() || pickRandom(Object.keys(PUISI_TEMPLATES));
    const key = theme.toLowerCase();
    const builder = PUISI_TEMPLATES[key] || PUISI_TEMPLATES[pickRandom(Object.keys(PUISI_TEMPLATES))];
    const poem = builder(theme);
    await ctx.reply(`🪶 *PUISI: ${theme.toUpperCase()}*\n\n${poem}`);
    return { theme, poem };
  },
};
