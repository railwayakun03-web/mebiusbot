// In-memory store for active games & temporary 2-step media merge clips (bounded)
const activeGames = new Map();
const pendingMergeClips = new Map();

export function setActiveGame(chatJid, gameData, ttlMs = 120000) {
  const existing = activeGames.get(chatJid);
  if (existing?.timer) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    activeGames.delete(chatJid);
  }, ttlMs);
  if (timer.unref) timer.unref();
  activeGames.set(chatJid, { ...gameData, expiresAt: Date.now() + ttlMs, timer });
}

export function getActiveGame(chatJid) {
  const g = activeGames.get(chatJid);
  if (!g) return null;
  if (Date.now() > g.expiresAt) {
    clearActiveGame(chatJid);
    return null;
  }
  return g;
}

export function clearActiveGame(chatJid) {
  const g = activeGames.get(chatJid);
  if (g?.timer) clearTimeout(g.timer);
  activeGames.delete(chatJid);
}

export function setPendingMergeClip(userKey, buffer, ext = '.mp4', ttlMs = 5 * 60 * 1000) {
  if (pendingMergeClips.size >= 15) {
    const oldest = pendingMergeClips.keys().next().value;
    pendingMergeClips.delete(oldest);
  }
  pendingMergeClips.set(userKey, { buffer, ext, expiresAt: Date.now() + ttlMs });
}

export function takePendingMergeClip(userKey) {
  const entry = pendingMergeClips.get(userKey);
  if (!entry) return null;
  pendingMergeClips.delete(userKey);
  if (Date.now() > entry.expiresAt) return null;
  return entry;
}
