import { providersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { validateSafeHttpUrl } from '../utils/url-safety.js';

const AI_ORDER = ['openai', 'gemini', 'groq', 'openrouter', 'ollama', 'custom_ai'];

const CONFIG_GUIDE = [
  '⚠️ *AI PROVIDER BELUM DIKONFIGURASI (NEEDS CONFIGURATION)*',
  '',
  'MEBIUS tidak menghasilkan respons AI palsu. Silakan aktifkan salah satu provider nyata berikut:',
  '1. Buka *Dashboard MEBIUS → API Settings → AI Tools*',
  '2. Pilih provider: OpenAI, Google Gemini, Groq, OpenRouter, Ollama (lokal), atau Custom OpenAI-Compatible',
  '3. Masukkan API Key (atau URL Ollama) lalu klik *Simpan & Aktifkan*',
  'Atau isi environment variable di `.env` (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, atau `OLLAMA_BASE_URL`) lalu restart bot.',
].join('\n');

export function getActiveAiProvider() {
  const preferred = config.providers.aiProvider;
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

export async function runAiPrompt({ prompt, systemPrompt = 'Kamu adalah MEBIUS, asisten AI cerdas yang menjawab dalam bahasa pengguna secara ringkas, akurat, dan membantu.', history = [], temperature = 0.7, maxTokens = 900 }) {
  const provider = getActiveAiProvider();
  if (!provider) {
    const err = new Error(CONFIG_GUIDE);
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }

  const name = provider.provider_name;
  const timeoutMs = 35000;

  try {
    if (name === 'gemini') {
      const model = provider.model || 'gemini-2.0-flash';
      const base = (provider.endpoint_url || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
      const contents = [
        ...history.slice(-6).map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })),
        { role: 'user', parts: [{ text: prompt }] },
      ];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature, maxOutputTokens: maxTokens },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      }
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('')?.trim();
      if (!text) throw new Error('Respons Gemini kosong.');
      providersRepo.update(name, { last_status: 'ok' });
      return { text, provider: 'Google Gemini', model };
    }

    if (name === 'ollama') {
      const base = (provider.endpoint_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const model = provider.model || 'llama3.2';
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-6),
            { role: 'user', content: prompt },
          ],
          options: { temperature },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Ollama HTTP ${res.status}`);
      const text = data?.message?.content?.trim();
      if (!text) throw new Error('Respons Ollama kosong.');
      providersRepo.update(name, { last_status: 'ok' });
      return { text, provider: 'Ollama', model };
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
    const model = provider.model || (name === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');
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
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-6),
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `${provider.display_name} HTTP ${res.status}`);
    }
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`Respons ${provider.display_name} kosong.`);
    providersRepo.update(name, { last_status: 'ok' });
    return { text, provider: provider.display_name, model };
  } catch (err) {
    providersRepo.update(name, { last_status: 'error' });
    throw err;
  }
}

// Per-user short context history (bounded memory)
const chatHistories = new Map();
export function appendHistory(userJid, role, content) {
  if (!userJid) return;
  const list = chatHistories.get(userJid) || [];
  list.push({ role, content: String(content).slice(0, 1000) });
  while (list.length > 8) list.shift();
  chatHistories.set(userJid, list);
  if (chatHistories.size > 500) {
    const oldest = chatHistories.keys().next().value;
    chatHistories.delete(oldest);
  }
}

export function getHistory(userJid) {
  return chatHistories.get(userJid) || [];
}

export function clearHistory(userJid) {
  chatHistories.delete(userJid);
}
