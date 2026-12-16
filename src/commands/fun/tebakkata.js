import { TEBAK_KATA_BANK } from '../../utils/fun-data.js';
import { setActiveGame, getActiveGame, clearActiveGame } from '../../bot/state-store.js';
import { pickRandom } from '../../utils/helpers.js';

function scramble(word) {
  const arr = word.split('');
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const res = arr.join('');
  return res === word ? arr.reverse().join('') : res;
}

export default {
  order: 88,
  name: 'tebakkata',
  category: 'fun',
  description: 'Permainan tebak kata acak dengan petunjuk & skor',
  usage: 'tebakkata [menyerah|hint]',
  aliases: ['tk'],
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase();
    const current = getActiveGame(ctx.chatJid);
    if (sub === 'menyerah' && current?.type === 'tebakkata') {
      clearActiveGame(ctx.chatJid);
      await ctx.reply(`🏳️ Kata yang benar adalah: *${current.answer.toUpperCase()}*.`);
      return { surrendered: true, answer: current.answer };
    }
    if (sub === 'hint' && current?.type === 'tebakkata') {
      const masked = current.answer[0].toUpperCase() + ' ' + '_ '.repeat(Math.max(0, current.answer.length - 2)) + current.answer.slice(-1).toUpperCase();
      await ctx.reply(`💡 Hint: \`${masked.trim()}\` (${current.answer.length} huruf)`);
      return { hint: masked };
    }

    const q = pickRandom(TEBAK_KATA_BANK);
    const scrambled = scramble(q.word);
    setActiveGame(ctx.chatJid, { type: 'tebakkata', answer: q.word.toLowerCase(), hint: q.hint, points: 20 }, 120000);
    await ctx.reply([
      '🎮 *TEBAK KATA MEBIUS*',
      `• Huruf Acak: *${scrambled.split('').join(' ')}*`,
      `• Panjang: ${q.word.length} huruf`,
      `• Petunjuk: ${q.hint}`,
      `• Waktu: 120 detik | Hadiah: *+20 poin*`,
      `Balas langsung dengan jawabanmu atau ketik \`${ctx.prefix}tebakkata menyerah\`.`,
    ].join('\n'));
    return { scrambled, length: q.word.length, hint: q.hint };
  },
};
