import { providersRepo, settingsRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { validateSafeHttpUrl } from '../utils/url-safety.js';
import { yanzAiDeepAi } from './external-apis.js';

const AI_ORDER = ['gemini', 'openai', 'groq', 'openrouter', 'ollama', 'custom_ai'];

/**
 * Verified official Google Gemini API models (Gemini 2.0 → Gemini 4 series).
 * Status reflects Google AI Developer docs as of December 2026.
 */
export const GEMINI_MODELS = [
  // Gemini 4 Series (2026 Flagship)
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', gen: 'Gemini 4', status: 'GA', freeTier: false, note: 'Frontier cepat, 1M context, thinking levels (Paid)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', gen: 'Gemini 4', status: 'GA', freeTier: false, note: 'Reasoning terdalam, 1M context (tujuan auto-route Argon)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', gen: 'Gemini 4', status: 'GA', freeTier: true, note: 'Rekomendasi utama — Free & Paid tier, cepat & pintar' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon', gen: 'Gemini 4', status: 'Deprecated → Carbon', freeTier: false, note: 'Oct 2026 · Auto-route ke gemini-4-carbon (15 Des 2026)' },
  // Gemini 3.x Series
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', gen: 'Gemini 3.x', status: 'GA', freeTier: true, note: 'Flash terkuat, coding & agen (Free & Paid)' },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', gen: 'Gemini 3.x', status: 'Deprecated → 3.8 Flash', freeTier: true, note: 'Auto-route ke gemini-3.8-flash' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', gen: 'Gemini 3.x', status: 'GA', freeTier: true, note: 'Efisien token & cepat (Free & Paid)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', gen: 'Gemini 3.x', status: 'Deprecated → 3.6 Flash', freeTier: true, note: 'Auto-route ke gemini-3.6-flash' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', gen: 'Gemini 3.x', status: 'GA', freeTier: true, note: 'Latensi sangat rendah & hemat (Free & Paid)' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro (Preview)', gen: 'Gemini 3.x', status: 'Preview', freeTier: false, note: 'Context 2M token (Paid preview)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', gen: 'Gemini 3.x', status: 'Deprecated (2027)', freeTier: true, note: 'Digantikan 3.5 Flash-Lite' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash (Preview)', gen: 'Gemini 3.x', status: 'Preview', freeTier: true, note: 'Generasi awal Gemini 3' },
  { id: 'gemini-3-pro-preview', label: 'Gemini 3 Pro (Preview)', gen: 'Gemini 3.x', status: 'Shut down → 3.1 Pro', freeTier: false, note: 'Diarahkan ke gemini-3.1-pro-preview' },
  // Gemini 2.5 Series
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite', gen: 'Gemini 2.5', status: 'Available', freeTier: true, note: 'Multimodal hemat, masih aktif di API' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', gen: 'Gemini 2.5', status: 'Deprecated → 3.5 Lite', freeTier: true, note: 'Auto-route ke gemini-3.5-flash-lite (1 Des 2026)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', gen: 'Gemini 2.5', status: 'Deprecated → 3.8 Flash', freeTier: false, note: 'Auto-route ke gemini-3.8-flash (1 Des 2026)' },
  // Gemini 2.0 Series (Legacy)
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', gen: 'Gemini 2.0', status: 'Shut down', freeTier: false, note: 'Legacy · Dinonaktifkan Google 1 Jun 2026' },
  { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash-Lite', gen: 'Gemini 2.0', status: 'Shut down', freeTier: false, note: 'Legacy · Dinonaktifkan Google 1 Jun 2026' },
];

export const PROVIDER_MODEL_PRESETS = {
  gemini: GEMINI_MODELS,
  openai: [
    { id: 'gpt-4.1', label: 'GPT-4.1', gen: 'OpenAI', status: 'GA', freeTier: false, note: 'Model utama OpenAI' },
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', gen: 'OpenAI', status: 'GA', freeTier: false, note: 'Cepat & hemat' },
    { id: 'gpt-4o', label: 'GPT-4o', gen: 'OpenAI', status: 'GA', freeTier: false, note: 'Multimodal' },
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini', gen: 'OpenAI', status: 'GA', freeTier: false, note: 'Ekonomis' },
    { id: 'o3-mini', label: 'o3-mini', gen: 'OpenAI', status: 'GA', freeTier: false, note: 'Reasoning ringan' },
  ],
  groq: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile', gen: 'Groq', status: 'GA', freeTier: true, note: 'Cepat & akurat' },
    { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', gen: 'Groq', status: 'GA', freeTier: true, note: 'Ultra cepat' },
    { id: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B', gen: 'Groq', status: 'Legacy', freeTier: true, note: '32K context' },
  ],
  openrouter: [
    { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (OR)', gen: 'OpenRouter', status: 'GA', freeTier: false, note: 'Via OpenRouter' },
    { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini (OR)', gen: 'OpenRouter', status: 'GA', freeTier: false, note: 'Via OpenRouter' },
    { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4 (OR)', gen: 'OpenRouter', status: 'GA', freeTier: false, note: 'Via OpenRouter' },
  ],
  ollama: [
    { id: 'llama3.2', label: 'Llama 3.2', gen: 'Local', status: 'Local', freeTier: true, note: 'Ollama lokal' },
    { id: 'qwen2.5:7b', label: 'Qwen 2.5 7B', gen: 'Local', status: 'Local', freeTier: true, note: 'Ollama lokal' },
    { id: 'gemma3:4b', label: 'Gemma 3 4B', gen: 'Local', status: 'Local', freeTier: true, note: 'Ollama lokal' },
  ],
  custom_ai: [],
};

const DEFAULT_AI_CONFIG = {
  preferredProvider: '',
  temperature: 0.7,
  maxTokens: 900,
  thinkingLevel: 'medium', // low | medium | high | xhigh (Gemini 4)
  systemPrompt: 'Kamu adalah MEBIUS, asisten AI cerdas yang menjawab dalam bahasa pengguna secara ringkas, akurat, dan membantu.',
};

export function getAiConfig() {
  const raw = settingsRepo.get('ai_config', '');
  if (!raw) return { ...DEFAULT_AI_CONFIG };
  try {
    const parsed = JSON.parse(raw);
    return {
      preferredProvider: String(parsed.preferredProvider || '').trim(),
      temperature: Math.min(2, Math.max(0, Number(parsed.temperature ?? DEFAULT_AI_CONFIG.temperature))),
      maxTokens: Math.min(8192, Math.max(64, Math.round(Number(parsed.maxTokens ?? DEFAULT_AI_CONFIG.maxTokens)))),
      thinkingLevel: ['low', 'medium', 'high', 'xhigh'].includes(parsed.thinkingLevel) ? parsed.thinkingLevel : 'medium',
      systemPrompt: String(parsed.systemPrompt || DEFAULT_AI_CONFIG.systemPrompt).trim().slice(0, 2000),
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(patch = {}, actor = 'admin') {
  const cur = getAiConfig();
  const next = {
    preferredProvider: patch.preferredProvider !== undefined ? String(patch.preferredProvider || '').trim() : cur.preferredProvider,
    temperature: patch.temperature !== undefined ? Math.min(2, Math.max(0, Number(patch.temperature))) : cur.temperature,
    maxTokens: patch.maxTokens !== undefined ? Math.min(8192, Math.max(64, Math.round(Number(patch.maxTokens)))) : cur.maxTokens,
    thinkingLevel: ['low', 'medium', 'high', 'xhigh'].includes(patch.thinkingLevel) ? patch.thinkingLevel : cur.thinkingLevel,
    systemPrompt: patch.systemPrompt !== undefined ? String(patch.systemPrompt).trim().slice(0, 2000) : cur.systemPrompt,
  };
  settingsRepo.set('ai_config', JSON.stringify(next), actor);
  return next;
}

const CONFIG_GUIDE = [
  '⚠️ *AI PROVIDER BELUM DIKONFIGURASI (NEEDS CONFIGURATION)*',
  '',
  'MEBIUS tidak menghasilkan respons AI palsu. Silakan aktifkan salah satu provider nyata berikut:',
  '1. Buka *Dashboard MEBIUS → API Settings*',
  '2. Pilih provider: Google Gemini (2.0–4.x), OpenAI, Groq, OpenRouter, Ollama, atau Custom OpenAI-Compatible',
  '3. Masukkan API Key, pilih model nyata (mis. `gemini-4-hydrogen`), lalu klik *Simpan & Aktifkan*',
  'Atau isi environment variable di `.env` (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, atau `OLLAMA_BASE_URL`) lalu restart bot.',
].join('\n');

export function getActiveAiProvider() {
  const aiCfg = getAiConfig();
  const preferred = aiCfg.preferredProvider || config.providers.aiProvider;
  const candidates = preferred ? [preferred, ...AI_ORDER.filter((p) => p !== preferred)] : AI_ORDER;

  for (const name of candidates) {
    const p = providersRepo.getResolved(name);
    if (!p || !p.enabled) continue;
    if (name === 'ollama' && p.endpoint_url) return p;
    if (name === 'custom_ai' && p.endpoint_url) return p;
    if (p.apiKey) return p;
  }
  return null;
}

export function getAiConfigurationGuide() {
  return CONFIG_GUIDE;
}

/**
 * Fetches live available model IDs directly from the provider's official API
 * using the stored encrypted API key. Never fabricates results.
 */
export async function fetchLiveProviderModels(providerName) {
  const p = providersRepo.getResolved(providerName);
  if (!p) throw new Error('Provider tidak ditemukan.');

  const timeoutMs = 15000;
  if (providerName === 'gemini') {
    if (!p.apiKey) throw new Error('API Key Gemini belum diisi. Simpan API key terlebih dahulu untuk mengambil daftar model live.');
    const base = (p.endpoint_url || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const res = await fetch(`${base}/models?pageSize=200&key=${encodeURIComponent(p.apiKey)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `Gemini Models HTTP ${res.status}`);
    const models = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => ({
        id: String(m.name || '').replace(/^models\//, ''),
        label: m.displayName || m.name,
        description: (m.description || '').slice(0, 120),
        inputTokenLimit: m.inputTokenLimit || null,
        outputTokenLimit: m.outputTokenLimit || null,
      }))
      .sort((a, b) => b.id.localeCompare(a.id));
    return { source: 'live_api', provider: providerName, models };
  }

  if (providerName === 'ollama') {
    const base = (p.endpoint_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const models = (data.models || []).map((m) => ({
      id: m.name,
      label: m.name,
      description: m.size ? `${(m.size / 1e9).toFixed(1)} GB local model` : 'Ollama local',
    }));
    return { source: 'live_api', provider: providerName, models };
  }

  // OpenAI-compatible /models
  const defaultEndpoints = {
    openai: 'https://api.openai.com/v1',
    groq: 'https://api.groq.com/openai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
  };
  const base = (p.endpoint_url || defaultEndpoints[providerName] || '').replace(/\/+$/, '');
  if (!base) throw new Error('Endpoint URL provider belum diisi.');
  if (providerName === 'custom_ai') {
    const check = await validateSafeHttpUrl(base);
    if (!check.valid) throw new Error(`Endpoint tidak valid: ${check.reason}`);
  }
  const headers = {};
  if (p.apiKey) headers.Authorization = `Bearer ${p.apiKey}`;
  const res = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(timeoutMs) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Models HTTP ${res.status}`);
  const models = (data.data || [])
    .map((m) => ({ id: m.id, label: m.name || m.id, description: m.owned_by || '' }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return { source: 'live_api', provider: providerName, models };
}

export async function runAiPrompt({
  prompt,
  systemPrompt,
  history = [],
  temperature,
  maxTokens,
  overrideProvider = null,
  overrideModel = null,
}) {
  const aiCfg = getAiConfig();
  const provider = overrideProvider
    ? providersRepo.getResolved(overrideProvider)
    : getActiveAiProvider();

  if (!provider || (provider.provider_name !== 'ollama' && provider.provider_name !== 'custom_ai' && !provider.apiKey)) {
    // Try verified yanz.api DeepAI fallback if user hasn't configured a primary AI key
    if (!overrideProvider) {
      const fbStart = Date.now();
      try {
        const fallback = await yanzAiDeepAi(prompt);
        if (fallback?.text) {
          return { ...fallback, reportedModel: fallback.model, latencyMs: Date.now() - fbStart };
        }
      } catch {
        // fall through to clear configuration guide
      }
    }
    const err = new Error(CONFIG_GUIDE);
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }

  const effectiveSystem = systemPrompt || aiCfg.systemPrompt;
  const effectiveTemp = temperature !== undefined ? temperature : aiCfg.temperature;
  const effectiveMaxTokens = maxTokens !== undefined ? maxTokens : aiCfg.maxTokens;
  const name = provider.provider_name;
  const timeoutMs = 45000;
  const startedAt = Date.now();

  try {
    if (name === 'gemini') {
      const model = (overrideModel || provider.model || 'gemini-4-hydrogen').trim();
      const base = (provider.endpoint_url || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
      const contents = [
        ...history.slice(-6).map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })),
        { role: 'user', parts: [{ text: prompt }] },
      ];
      const genCfg = { maxOutputTokens: effectiveMaxTokens };
      const isGemini4 = /^gemini-4/i.test(model);
      if (isGemini4) {
        // Gemini 4 models use thinkingConfig.thinkingLevel (low|medium|high|xhigh)
        const level = aiCfg.thinkingLevel === 'xhigh' && !/neon|hydrogen/i.test(model)
          ? 'high'
          : aiCfg.thinkingLevel;
        genCfg.thinkingConfig = { thinkingLevel: level };
      } else {
        genCfg.temperature = effectiveTemp;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: effectiveSystem }] },
          contents,
          generationConfig: genCfg,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      }
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('')?.trim()
        || parts.map((p) => p.text || '').join('').trim();
      if (!text) throw new Error('Respons Gemini kosong.');
      providersRepo.update(name, { last_status: 'ok' });
      return {
        text,
        provider: 'Google Gemini',
        model,
        reportedModel: data?.modelVersion || model,
        latencyMs: Date.now() - startedAt,
      };
    }

    if (name === 'ollama') {
      const base = (provider.endpoint_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const model = (overrideModel || provider.model || 'llama3.2').trim();
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: effectiveSystem },
            ...history.slice(-6),
            { role: 'user', content: prompt },
          ],
          options: { temperature: effectiveTemp },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Ollama HTTP ${res.status}`);
      const text = data?.message?.content?.trim();
      if (!text) throw new Error('Respons Ollama kosong.');
      providersRepo.update(name, { last_status: 'ok' });
      return { text, provider: 'Ollama', model, latencyMs: Date.now() - startedAt };
    }

    // OpenAI-compatible: openai, groq, openrouter, custom_ai
    const defaultEndpoints = {
      openai: 'https://api.openai.com/v1',
      groq: 'https://api.groq.com/openai/v1',
      openrouter: 'https://openrouter.ai/api/v1',
    };
    const base = (provider.endpoint_url || defaultEndpoints[name] || '').replace(/\/+$/, '');
    if (!base) throw new Error(`Endpoint provider ${name} belum diisi.`);
    if (name === 'custom_ai') {
      const check = await validateSafeHttpUrl(base);
      if (!check.valid) throw new Error(`Endpoint custom AI tidak valid: ${check.reason}`);
    }
    const model = (overrideModel || provider.model || (name === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini')).trim();
    const headers = { 'Content-Type': 'application/json' };
    if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
    if (name === 'openrouter') {
      headers['HTTP-Referer'] = config.appUrl;
      headers['X-Title'] = config.botName;
    }

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: effectiveTemp,
        max_tokens: effectiveMaxTokens,
        messages: [
          { role: 'system', content: effectiveSystem },
          ...history.slice(-6),
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `${name} HTTP ${res.status}`);
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`Respons ${provider.display_name} kosong.`);
    providersRepo.update(name, { last_status: 'ok' });
    return {
      text,
      provider: provider.display_name,
      model,
      reportedModel: data?.model || model,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    providersRepo.update(name, { last_status: 'error' });
    throw err;
  }
}

// Per-user lightweight conversation history (in-memory, capped)
const aiHistoryMap = new Map();
const MAX_HISTORY_TURNS = 12;

export function getHistory(userKey) {
  return aiHistoryMap.get(String(userKey || 'global')) || [];
}

export function appendHistory(userKey, role, content) {
  const key = String(userKey || 'global');
  const list = getHistory(key).slice();
  list.push({ role: role === 'assistant' ? 'assistant' : 'user', content: String(content || '').slice(0, 2000) });
  while (list.length > MAX_HISTORY_TURNS) list.shift();
  aiHistoryMap.set(key, list);
  if (aiHistoryMap.size > 500) {
    const oldest = aiHistoryMap.keys().next().value;
    aiHistoryMap.delete(oldest);
  }
}

export function clearHistory(userKey) {
  aiHistoryMap.delete(String(userKey || 'global'));
}
