import { runStickerConversion } from './sticker.js';

export default {
  order: 12,
  name: 's',
  category: 'sticker',
  description: 'Alias cepat untuk membuat sticker dari gambar/video',
  usage: 's [pack | author]',
  aliases: [],
  requiresMedia: true,
  execute: runStickerConversion,
};
