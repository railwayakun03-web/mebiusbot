import { providersRepo } from '../database/repositories.js';
import { validateSafeHttpUrl } from '../utils/url-safety.js';

export async function shortenUrl(rawUrl) {
  const check = await validateSafeHttpUrl(rawUrl, { resolveDns: false });
  if (!check.valid) throw new Error(check.reason);

  const bitly = providersRepo.getResolved('bitly');
  if (bitly && bitly.enabled && bitly.apiKey) {
    const res = await fetch('https://api-ssl.bitly.com/v4/shorten', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bitly.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ long_url: check.url.toString() }),
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.link) {
      providersRepo.update('bitly', { last_status: 'error' });
      throw new Error(data.message || `Bitly HTTP ${res.status}`);
    }
    providersRepo.update('bitly', { last_status: 'ok' });
    return { shortUrl: data.link, provider: 'Bitly' };
  }

  const tinyUrlRes = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(check.url.toString())}`, {
    signal: AbortSignal.timeout(12000),
  });
  if (!tinyUrlRes.ok) {
    providersRepo.update('tinyurl', { last_status: 'error' });
    throw new Error(`TinyURL gagal (HTTP ${tinyUrlRes.status})`);
  }
  const shortUrl = (await tinyUrlRes.text()).trim();
  if (!shortUrl.startsWith('http')) throw new Error('Respons TinyURL tidak valid.');
  providersRepo.update('tinyurl', { last_status: 'ok' });
  return { shortUrl, provider: 'TinyURL' };
}

const WMO_CODES = {
  0: 'Cerah', 1: 'Cerah Berawan', 2: 'Berawan Sebagian', 3: 'Mendung',
  45: 'Berkabut', 48: 'Kabut Tebal', 51: 'Gerimis Ringan', 53: 'Gerimis Sedang', 55: 'Gerimis Lebat',
  61: 'Hujan Ringan', 63: 'Hujan Sedang', 65: 'Hujan Lebat',
  71: 'Salju Ringan', 80: 'Hujan Lokal', 81: 'Hujan Deras Lokal', 82: 'Hujan Badai',
  95: 'Badai Petir', 96: 'Badai Petir & Hujan Es', 99: 'Badai Petir Kuat',
};

export async function getWeatherByCity(city) {
  const owm = providersRepo.getResolved('openweather');
  if (owm && owm.enabled && owm.apiKey) {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&lang=id&appid=${encodeURIComponent(owm.apiKey)}`,
      { signal: AbortSignal.timeout(12000) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      providersRepo.update('openweather', { last_status: 'error' });
      throw new Error(data.message || `OpenWeather HTTP ${res.status}`);
    }
    providersRepo.update('openweather', { last_status: 'ok' });
    return {
      city: `${data.name}, ${data.sys?.country || ''}`,
      tempC: data.main.temp,
      feelsLikeC: data.main.feels_like,
      humidity: data.main.humidity,
      windKmh: Math.round((data.wind?.speed || 0) * 3.6),
      condition: data.weather?.[0]?.description || 'Tidak diketahui',
      provider: 'OpenWeatherMap',
    };
  }

  // Free Open-Meteo (no API key required)
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id&format=json`,
    { signal: AbortSignal.timeout(12000) }
  );
  const geoData = await geoRes.json().catch(() => ({}));
  const place = geoData?.results?.[0];
  if (!geoRes.ok || !place) {
    throw new Error(`Kota "${city}" tidak ditemukan di layanan geocoding cuaca.`);
  }
  const wRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`,
    { signal: AbortSignal.timeout(12000) }
  );
  const wData = await wRes.json().catch(() => ({}));
  if (!wRes.ok || !wData?.current) {
    providersRepo.update('openmeteo', { last_status: 'error' });
    throw new Error('Gagal mengambil data cuaca dari Open-Meteo.');
  }
  providersRepo.update('openmeteo', { last_status: 'ok' });
  const c = wData.current;
  return {
    city: `${place.name}${place.admin1 ? ', ' + place.admin1 : ''}, ${place.country}`,
    tempC: c.temperature_2m,
    feelsLikeC: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    windKmh: c.wind_speed_10m,
    condition: WMO_CODES[c.weather_code] || `Kode cuaca ${c.weather_code}`,
    timezone: wData.timezone,
    provider: 'Open-Meteo',
  };
}

let ratesCache = { base: '', data: null, fetchedAt: 0 };

export async function convertCurrency(amount, fromCode, toCode) {
  const from = String(fromCode || '').toUpperCase().trim();
  const to = String(toCode || '').toUpperCase().trim();
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('Jumlah mata uang harus angka positif.');
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    throw new Error('Kode mata uang harus 3 huruf ISO (contoh: USD, IDR, EUR, JPY, SGD).');
  }

  let rates;
  let updatedAt = '';
  if (ratesCache.base === from && Date.now() - ratesCache.fetchedAt < 10 * 60 * 1000 && ratesCache.data) {
    rates = ratesCache.data;
    updatedAt = ratesCache.updatedAt;
  } else {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`, {
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.result !== 'success' || !data.rates) {
      providersRepo.update('frankfurter', { last_status: 'error' });
      throw new Error(`Gagal mengambil kurs untuk ${from}. Periksa kode mata uang.`);
    }
    rates = data.rates;
    updatedAt = data.time_last_update_utc || new Date().toUTCString();
    ratesCache = { base: from, data: rates, fetchedAt: Date.now(), updatedAt };
    providersRepo.update('frankfurter', { last_status: 'ok' });
  }

  const rate = rates[to];
  if (!rate) throw new Error(`Mata uang tujuan "${to}" tidak tersedia.`);
  return {
    amount: amt,
    from,
    to,
    rate,
    result: amt * rate,
    updatedAt,
    provider: 'ExchangeRate-API (open.er-api.com)',
  };
}
