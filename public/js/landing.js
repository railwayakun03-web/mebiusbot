import { fmtDuration } from './api.js?v=3.8';

function applyLiveState(data) {
  const dot = document.getElementById('liveDot');
  const txt = document.getElementById('liveBadgeText');
  const activeCountEl = document.getElementById('metaActiveBots');
  const activeSubEl = document.getElementById('metaActiveBotsSub');
  const liveHeroDot = document.getElementById('liveCountDot');
  const mockStatus = document.getElementById('mockBotStatus');
  const cmd = document.getElementById('metaCommands');
  const up = document.getElementById('metaUptime');
  const foot = document.getElementById('footDomain');

  const isConnected = Boolean(data.isConnected);
  const activeBots = typeof data.activeBots === 'number' ? data.activeBots : (isConnected ? 1 : 0);
  const rawStatus = String(data.whatsappStatus || (isConnected ? 'connected' : 'disconnected')).toLowerCase();

  let statusLabel = 'Belum terhubung';
  if (isConnected) statusLabel = 'Terhubung langsung';
  else if (/^(connecting|pairing|qr|opening)$/.test(rawStatus)) statusLabel = 'Sedang menyambung...';

  if (dot) dot.className = `dot ${isConnected ? 'online' : 'offline'}`;
  if (liveHeroDot) liveHeroDot.className = `dot ${isConnected ? 'online' : 'offline'}`;
  if (txt) {
    txt.textContent = isConnected
      ? `${activeBots} BOT AKTIF · LIVE REAL-TIME`
      : `0 BOT TERHUBUNG · ${rawStatus === 'connecting' ? 'MENYAMBUNG...' : 'STANDBY'}`;
  }
  if (activeCountEl) activeCountEl.textContent = `${activeBots} Bot`;
  if (activeSubEl) activeSubEl.textContent = `${statusLabel} · update otomatis`;
  if (mockStatus) {
    mockStatus.textContent = isConnected ? 'Online' : 'Offline';
    mockStatus.style.color = isConnected ? '#047857' : '#64748b';
  }
  if (cmd && data.commandsCount !== undefined) cmd.textContent = String(data.commandsCount);
  if (up && data.uptimeMs !== undefined) up.textContent = fmtDuration(data.uptimeMs);
  if (foot && data.domain) foot.textContent = data.domain;
}

async function loadHealthFallback() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    applyLiveState(data);
  } catch {
    const txt = document.getElementById('liveBadgeText');
    const sub = document.getElementById('metaActiveBotsSub');
    if (txt) txt.textContent = 'STATUS BELUM TERJANGKAU';
    if (sub) sub.textContent = 'Mencoba menghubungkan ulang...';
  }
}

// Real-time Server-Sent Events stream with automatic polling fallback
let fallbackTimer = null;
function startLiveStream() {
  if (!('EventSource' in window)) {
    loadHealthFallback();
    fallbackTimer = setInterval(loadHealthFallback, 5000);
    return;
  }
  const es = new EventSource('/api/public/live');
  es.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      applyLiveState(data);
    } catch { /* ignore malformed frame */ }
  };
  es.onerror = () => {
    if (!fallbackTimer) {
      loadHealthFallback();
      fallbackTimer = setInterval(loadHealthFallback, 5000);
    }
  };
  es.onopen = () => {
    if (fallbackTimer) {
      clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
  };
  window.addEventListener('beforeunload', () => es.close(), { once: true });
}

// Interactive command category filter chips
const filterChips = document.querySelectorAll('.filter-chip[data-filter]');
const catCards = document.querySelectorAll('#commandCatalog [data-group]');
filterChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const target = chip.dataset.filter;
    filterChips.forEach((c) => c.classList.toggle('active', c === chip));
    catCards.forEach((card) => {
      const show = target === 'all' || card.dataset.group === target;
      card.classList.toggle('hidden', !show);
      if (show) card.classList.add('in-view');
    });
  });
});

// Pause subtle background animation automatically when tab is hidden (saves GPU/battery)
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('lg-paused', document.hidden);
});

// Initial instant paint + real-time live stream
loadHealthFallback();
startLiveStream();
