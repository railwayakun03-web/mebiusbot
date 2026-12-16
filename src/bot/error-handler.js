import { logger, redactSecrets } from '../utils/logger.js';

export function formatUserError(commandName, err) {
  const safeMsg = redactSecrets(err?.message || 'Terjadi kesalahan internal.');
  if (err?.code === 'NEEDS_CONFIGURATION') {
    return safeMsg;
  }
  if (err?.code === 'VALIDATION') {
    return `⚠️ *Input tidak valid (.${commandName})*\n${safeMsg}`;
  }
  return `❌ *Gagal menjalankan .${commandName}*\n${safeMsg}`;
}

export function handleCommandError(commandName, err, ctx = {}) {
  const safeMsg = redactSecrets(err?.message || String(err));
  const level = err?.code === 'NEEDS_CONFIGURATION' || err?.code === 'VALIDATION' ? 'warn' : 'error';
  logger[level]('command', `cmd_${commandName}_error`, safeMsg, {
    command: commandName,
    code: err?.code || 'ERR',
    sender: ctx.senderJid || '',
  });
  return formatUserError(commandName, err);
}

export function validationError(message) {
  const err = new Error(message);
  err.code = 'VALIDATION';
  return err;
}
