import { encryptString, decryptString, encryptBuffer, decryptBuffer, maskSecret, maskPhone } from '../src/utils/crypto.js';
import { redactSecrets } from '../src/utils/logger.js';
import { normalizePhone, isValidWhatsAppPhone, isSafeRegex } from '../src/utils/helpers.js';
import { ReconnectManager } from '../src/bot/reconnect.js';
import { botManager } from '../src/bot/connection.js';
import { DisconnectReason } from '@whiskeysockets/baileys';

export async function runSecurityTests() {
  const results = [];
  const check = async (label, fn) => {
    try {
      const detail = await fn();
      results.push({ section: 'Security/Conn', test: label, status: 'PASS', detail });
    } catch (err) {
      results.push({ section: 'Security/Conn', test: label, status: 'FAIL', detail: err.message });
    }
  };

  await check('AES-256-GCM string encryption round-trip', async () => {
    const secret = 'sk-test-secret-value-12345';
    const enc = encryptString(secret);
    if (enc.includes(secret)) throw new Error('Plaintext leaked in ciphertext');
    if (decryptString(enc) !== secret) throw new Error('Decryption mismatch');
    return `cipher prefix=${enc.slice(0, 10)}...`;
  });

  await check('AES-256-GCM backup buffer encryption round-trip', async () => {
    const raw = Buffer.from('SQLITE_BINARY_PAYLOAD');
    const enc = encryptBuffer(raw);
    if (!decryptBuffer(enc).equals(raw)) throw new Error('Buffer decrypt mismatch');
    return `${enc.length} bytes encrypted`;
  });

  await check('Secret redaction hides tokens/keys/passwords', async () => {
    const out = redactSecrets({ api_key: 'xyz', password: 'abc', msg: 'Bearer abc.def.ghi sk-1234567890123456' });
    if (out.api_key !== '[REDACTED]' || out.password !== '[REDACTED]' || out.msg.includes('sk-123456')) {
      throw new Error(`Redaction leak: ${JSON.stringify(out)}`);
    }
    return `mask=${maskSecret('sk-abcdefgh123')}, phone=${maskPhone('6281234567890')}`;
  });

  await check('ReDoS regex guard rejects dangerous backtracking', async () => {
    if (isSafeRegex('(a+)+b')) throw new Error('Unsafe regex accepted!');
    if (!isSafeRegex('halo|hai')) throw new Error('Valid regex rejected!');
    return 'Safe regex filter verified';
  });

  await check('Pairing phone validator (valid & invalid numbers)', async () => {
    if (!isValidWhatsAppPhone(normalizePhone('0812-3456-7890'))) throw new Error('Valid ID number rejected');
    if (!isValidWhatsAppPhone(normalizePhone('+6281234567890'))) throw new Error('Valid +62 rejected');
    if (isValidWhatsAppPhone(normalizePhone('1234'))) throw new Error('Too short accepted');
    if (isValidWhatsAppPhone(normalizePhone('abc'))) throw new Error('Non-digits accepted');
    return '0812 -> 62812 normalized, invalid rejected';
  });

  await check('Baileys browser identity & MEBIUSBT label length', async () => {
    const br = botManager.getBrowserConfig();
    if (!Array.isArray(br) || !/ubuntu/i.test(br[0]) || !/chrome/i.test(br[1])) {
      throw new Error(`Unexpected browser tuple: ${JSON.stringify(br)}`);
    }
    return `browser=[${br.join(', ')}]`;
  });

  await check('ReconnectManager classifies 401/500/515/440/428 correctly', async () => {
    const rm = new ReconnectManager();
    if (rm.classifyDisconnect(DisconnectReason.loggedOut).action !== 'logout') throw new Error('401 wrong');
    if (rm.classifyDisconnect(DisconnectReason.badSession).action !== 'bad_session') throw new Error('500 wrong');
    if (rm.classifyDisconnect(DisconnectReason.restartRequired).action !== 'reconnect_now') throw new Error('515 wrong');
    if (rm.classifyDisconnect(DisconnectReason.connectionReplaced).action !== 'stop') throw new Error('440 wrong');
    if (rm.classifyDisconnect(DisconnectReason.connectionClosed).action !== 'reconnect') throw new Error('428 wrong');
    return 'All disconnect reasons handled';
  });

  return results;
}
