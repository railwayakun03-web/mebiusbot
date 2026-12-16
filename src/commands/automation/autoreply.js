import { autoRepliesRepo } from '../../database/repositories.js';
import { isSafeRegex } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 73,
  name: 'autoreply',
  category: 'automation',
  description: 'Mengatur aturan balasan otomatis (add/del/list/toggle)',
  usage: 'autoreply <add keyword => balasan | del id | list | toggle id on/off>',
  aliases: ['ar'],
  ownerOnly: true,
  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase() || 'list';
    if (sub === 'list') {
      const rules = autoRepliesRepo.list();
      if (!rules.length) {
        await ctx.reply(`ℹ️ Belum ada auto reply.\nTambah: \`${ctx.prefix}autoreply add halo => Halo juga! Selamat datang di MEBIUS.\``);
        return { count: 0 };
      }
      const lines = ['🤖 *DAFTAR AUTO REPLY*', ...rules.map((r) => `#${r.id} [${r.enabled ? 'ON' : 'OFF'} | ${r.match_type}] \`${r.keyword}\` → ${r.response.slice(0, 60)} (hit: ${r.hit_count})`)];
      await ctx.reply(lines.join('\n'));
      return { count: rules.length };
    }
    if (sub === 'add') {
      const body = ctx.rawArgs.replace(/^add\s+/i, '');
      const sepIdx = body.indexOf('=>');
      if (sepIdx === -1) throw validationError(`Gunakan pemisah \`=>\`.\nContoh: \`${ctx.prefix}autoreply add harga => Daftar harga ada di website.\``);
      const keyword = body.slice(0, sepIdx).trim();
      const response = body.slice(sepIdx + 2).trim();
      if (!keyword || !response) throw validationError('Keyword dan balasan tidak boleh kosong.');
      const matchType = ctx.args.includes('--regex') ? 'regex' : ctx.args.includes('--exact') ? 'exact' : 'contains';
      const cleanKw = keyword.replace(/--(regex|exact)/gi, '').trim();
      if (matchType === 'regex' && !isSafeRegex(cleanKw)) throw validationError('Pola regex tidak aman atau tidak valid.');
      const rule = autoRepliesRepo.add({ keyword: cleanKw, matchType, response, scope: ctx.isGroup ? 'group' : 'all', chatJid: null, createdBy: ctx.senderName });
      await ctx.reply(`✅ Auto reply #${rule.id} ditambahkan: \`${rule.keyword}\` → ${rule.response}`);
      return { id: rule.id };
    }
    if (sub === 'del' || sub === 'delete') {
      const id = Number(ctx.args[1]);
      if (!id) throw validationError('Masukkan ID auto reply.');
      const ok = autoRepliesRepo.remove(id);
      await ctx.reply(ok ? `✅ Auto reply #${id} dihapus.` : `⚠️ ID #${id} tidak ditemukan.`);
      return { deleted: ok };
    }
    if (sub === 'toggle') {
      const id = Number(ctx.args[1]);
      const st = ctx.args[2]?.toLowerCase() === 'on';
      if (!id) throw validationError('Gunakan: `autoreply toggle <id> <on|off>`.');
      const row = autoRepliesRepo.toggle(id, st);
      await ctx.reply(row ? `✅ Auto reply #${id} kini *${st ? 'ON' : 'OFF'}*.` : `⚠️ ID #${id} tidak ditemukan.`);
      return { id, enabled: st };
    }
    throw validationError('Subcommand tersedia: `list`, `add`, `del`, `toggle`.');
  },
};
