# Integrasi Cobalt v11 untuk MEBIUS

Instance publik `api.cobalt.tools` memakai proteksi bot (Turnstile/JWT) dan tidak menyediakan akses API bebas tanpa izin. Cara resmi dan stabil adalah menjalankan container **Cobalt v11** sendiri (`ghcr.io/imputnet/cobalt:11`) lalu menghubungkannya ke MEBIUS.

## Opsi 1 — Deploy di Railway (2 Service Privat, Direkomendasikan)
1. Buka proyek Railway tempat **MEBIUS** berjalan.
2. Klik **+ New → GitHub Repo → `railwayakun03-web/mebiusbot`**.
3. Pada service baru (beri nama `cobalt`):
   - **Root Directory:** `cobalt` (Railway akan memakai `cobalt/Dockerfile`).
   - **Variables:**
     - `API_URL=http://cobalt.railway.internal:9000` *(atau domain publik service jika diaktifkan)*
     - `PORT=9000`
4. Pada service **MEBIUS**, tambahkan Variable:
   - `COBALT_API_URL=http://cobalt.railway.internal:9000`
   - *(Opsional jika memakai auth key)* `COBALT_API_KEY=<uuid-key>`
5. Redeploy MEBIUS — lalu buka **Dashboard → API Settings → Cek Instance Cobalt** untuk memastikan status **ONLINE** dan daftar layanan aktif tampil.

## Opsi 2 — Self-Host di VPS (Docker Compose)
```bash
docker compose -f cobalt/docker-compose.yml up -d
```
Lalu set di `.env` MEBIUS:
```env
COBALT_API_URL=http://127.0.0.1:9000
COBALT_API_KEY=
```

## Catatan Auth & YouTube
- Jika instance Cobalt dibuka ke publik, selalu aktifkan `API_AUTH_REQUIRED=1` dan file `keys.json` (UUID API key).
- Beberapa layanan (seperti YouTube pada IP datacenter) kadang memerlukan `cookies.json` agar tidak terkena batas `error.api.youtube.login`.
