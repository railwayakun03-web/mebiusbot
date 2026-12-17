import { registry } from '../src/bot/command-handler.js';

const REQUIRED_120 = [
  // A. GENERAL
  'menu','help','ping','runtime','owner','info','status','speed','profile','report',
  // B. STICKER
  'sticker','s','toimg','tovideo','take','circle','crop','emojimix','stickerwm','stickerinfo','brat',
  // C. AUDIO
  'tomp3','toaudio','bass','deep','nightcore','slow','fast','reverse','volume','audioinfo',
  // D. IMAGE
  'blur','sharpen','brightness','contrast','grayscale','mirror','flip','rotate','resize','removebg',
  // E. VIDEO
  'compress','gif','mp4','mute','speedvideo','reversevideo','videoinfo','thumbnail','extractframe','mergevideo',
  // F. DOWNLOADER
  'tiktok','instagram','facebook','pinterest','twitter','youtube','ytmp3','ytmp4','media','checkurl',
  // G. GROUP
  'groupinfo','groupopen','groupclose','add','kick','promote','demote','tagall','hidetag','linkgroup',
  // H. AUTOMATION
  'autoread','autoreact','autoreply','welcome','goodbye','antispam','antlink','antilinkgc','antibot','filter',
  // I. FUN
  'joke','quotes','fact','motivasi','pantun','puisi','tebakgambar','tebakkata','truth','dare',
  // J. AI
  'ai','ask','translate','summarize','grammar','rewrite','code','explain','caption','story',
  // K. UTILITY
  'calculator','shortlink','qr','readqr','weather','currency','time','calendar','password','base64',
  // L. OWNER
  'setprefix','setname','setbio','maintenance','block','unblock','restart','backup','logs','sa',
];

const loaded = await registry.loadAll();
const actualNames = new Set(registry.getAll().map((c) => c.name));
const missing = REQUIRED_120.filter((n) => !actualNames.has(n));
const extra = [...actualNames].filter((n) => !REQUIRED_120.includes(n));

console.log(`Loaded unique commands: ${loaded}`);
console.log(`Expected commands: ${REQUIRED_120.length}`);
console.log(`Missing (${missing.length}):`, missing);
console.log(`Extra (${extra.length}):`, extra);

const summary = registry.getCatalogSummary();
for (const cat of summary.categories) {
  console.log(`  - ${cat.id.padEnd(12)}: ${cat.count} commands`);
}

if (loaded !== 120 || missing.length > 0 || extra.length > 0) {
  process.exit(1);
}
console.log('PASS: Exact 120 unique commands verified!');
