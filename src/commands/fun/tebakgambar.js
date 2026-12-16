import { TEBAK_GAMBAR_BANK } from '../../utils/fun-data.js';
import { renderTebakGambarCard } from '../../utils/media-handler.js';
import { setActiveGame, getActiveGame, clearActiveGame } from '../../bot/state-store.js';
import { pickRandom } from '../../utils/helpers.js';

export default {
  order: 87,
  name: 'tebakgambar',
  category: 'fun',
  description: 'Permainan tebak gambar dengan kartu soal & sistem skor',
  usage: 'tebakgambar [menyerah|hint]',
  aliases: ['tg'],
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase();
    const current = getActiveGame(ctx.chatJid);
    if (sub === 'menyerah' && current?.type === 'tebakgambar') {
      clearActiveGame(ctx.chatJid);
      await ctx.reply(`🏳️ Menyerah! Jawaban yang benar adalah: *${current.answer.toUpperCase()}*.`);
      return { surrendered: true, answer: current.answer };
    }
    if (sub === 'hint' && current?.type === 'tebakgambar') {
      const masked = current.answer.replace(/[a-zA-Z]/g, (c, i) => (i === 0 || i === current.answer.length - 1 ? c : '_'));
      await ctx.reply(`💡 Hint: \`${masked.toUpperCase()}\` — ${current.hint}`);
      return { hint: masked };
    }

    const q = pickRandom(TEBAK_GAMBAR_BANK);
    const round = TEBAK_GAMBAR_BANK.indexOf(q) + 1;
    const cardBuf = await renderTebakGambarCard({
      title: 'TEBAK GAMBAR',
      clue: q.clue,
      hint: q.hint,
      round,
    });
    setActiveGame(ctx.chatJid, { type: 'tebakgambar', answer: q.answer, hint: q.hint, points: 25 }, 120000);
    await ctx.sendMedia({
      image: cardBuf,
      caption: `🎮 *TEBAK GAMBAR #${round}*\nTebak frasa dari kartu di atas! Waktu: *120 detik*.\nHadiah: *+25 poin* | Ketik \`${ctx.prefix}tebakgambar menyerah\` untuk menyerah.`,
    });
    return { round, hint: q.hint, sizeBytes: cardBuf.length, buffer: cardBuf };
  },
};
