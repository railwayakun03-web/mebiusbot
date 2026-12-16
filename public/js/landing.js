function fmtUptime(ms) {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

async function refreshHealth() {
  const dot = document.getElementById('liveDot');
  const txt = document.getElementById('liveBadgeText');
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) {
      if (dot && txt) {
        dot.className = 'dot pairing';
        txt.textContent = 'FRONTEND LIVE · BACKEND BELUM TERTAUT';
      }
      return;
    }
    const data = await res.json();
    const cmd = document.getElementById('metaCommands');
    const up = document.getElementById('metaUptime');
    const dom = document.getElementById('footDomain');

    if (cmd) cmd.textContent = String(data.commandsCount ?? 120);
    if (up) up.textContent = fmtUptime(data.uptimeMs);
    if (dom && data.domain) dom.textContent = data.domain;

    const st = String(data.whatsappStatus || 'disconnected').toLowerCase();
    if (dot && txt) {
      dot.className = 'dot ' + (st === 'open' ? 'online' : ['pairing', 'qr', 'connecting'].includes(st) ? st : 'offline');
      txt.textContent = st === 'open'
        ? 'WHATSAPP ONLINE'
        : st === 'pairing'
          ? 'MENUNGGU PAIRING'
          : st === 'qr'
            ? 'MENUNGGU SCAN QR'
            : st === 'connecting'
              ? 'MENGHUBUNGKAN...'
              : 'SERVER AKTIF · WA BELUM TERHUBUNG';
    }
  } catch {
    const txt = document.getElementById('liveBadgeText');
    if (txt) txt.textContent = 'SERVER TIDAK TERJANGKAU';
  }
}

refreshHealth();
setInterval(refreshHealth, 10000);
