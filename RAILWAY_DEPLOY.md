# Deploy MEBIUS ke Railway & Domain `mebiusbot.dpdns.org`

Railway menjalankan container Linux persisten, sehingga **seluruh stack MEBIUS** (Node.js Express, Baileys 7 WhatsApp WebSocket, Socket.IO, SQLite, Sharp, dan FFmpeg) dapat berjalan penuh 24/7 — tanpa perlu memisahkan frontend ke Vercel.

> **Penting soal keamanan token:** Jangan pernah menempelkan `RAILWAY_TOKEN`, API Key, password admin, atau isi folder `sessions/` ke chat publik maupun repository Git.

---

## 1. Persiapan Wajib di Railway

1. Buat project baru di **Railway** → tambahkan **Empty Service** (atau hubungkan repository GitHub hasil upload ZIP ini).
2. **Wajib pasang Persistent Volume** agar database SQLite dan sesi WhatsApp (`sessions/`) tidak terhapus saat redeploy:
   - Buka service → **Volumes** → **Add Volume**
   - **Mount Path:** `/data`
3. **Wajib pastikan hanya 1 Replica** (`numReplicas: 1` sudah disetel di `railway.json`). Jangan menjalankan 2+ replica dengan sesi Baileys yang sama.
4. Catatan paket: Trial/Free memiliki batas kredit. Untuk bot WhatsApp 24/7 stabil, gunakan paket berbayar Railway (Hobby/Pro) atau VPS Ubuntu 22.04 (`DEPLOY.md`).

---

## 2. Environment Variables di Railway (Tab *Variables*)

Salin variabel berikut ke **Service → Variables**:

```env
NODE_ENV=production
HOST=0.0.0.0
DOMAIN=mebiusbot.dpdns.org
APP_URL=https://mebiusbot.dpdns.org
TRUST_PROXY=1
ALLOW_PREVIEW_IFRAME=false

# Persistent Volume paths
DATABASE_PATH=/data/mebius.db
SESSION_PATH=/data/sessions
BACKUP_PATH=/data/backups
LOG_DIR=/data/logs
TEMP_PATH=/tmp/mebius-temp

# Identitas Bot
BOT_NAME=MEBIUS
BOT_PREFIX=.
PAIRING_LABEL=MEBIUSBT
OWNER_NAME=BimzOfficial
OWNER_NUMBER=628XXXXXXXXXX
TIMEZONE=Asia/Jakarta

# Browser Metadata Baileys
BAILEYS_BROWSER_OS=Ubuntu 22.04
BAILEYS_BROWSER_NAME=Chrome
BAILEYS_BROWSER_LABEL=MEBIUS

# Admin Login Dashboard (disarankan hash bcrypt agar tidak perlu cek SSH)
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=

# Security Keys (isi 64 karakter hex acak masing-masing)
ENCRYPTION_KEY=
BACKUP_ENCRYPTION_KEY=
SESSION_COOKIE_SECRET=
```

Cara membuat hash bcrypt password admin & security keys secara lokal:

```bash
npm install
node scripts/create-admin.js --hash-only "GantiDenganPasswordKuat123!"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

*(Opsional)* Isi API key eksternal (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `REMOVEBG_API_KEY`, `COBALT_API_URL`, dll.) lewat **Variables** atau menu **Dashboard → API Settings**.

> Jangan mengisi variabel `PORT` secara manual jika tidak perlu — Railway otomatis menyuntikkan `PORT` dan `server.js` langsung membacanya.

---

## 3. Cara Deploy (2 Opsi)

### Opsi A — Via GitHub (Paling Aman, Tanpa Token)
1. Ekstrak ZIP ini lalu push ke repository GitHub **private**.
2. Di Railway: **New Project → Deploy from GitHub Repo** → pilih repo MEBIUS.
3. Railway otomatis mendeteksi `railway.json` dan `Dockerfile`, membangun image, mengecek `/api/health`, lalu menyalakan server.

### Opsi B — Via Railway CLI Menggunakan Token Anda (Di Terminal Lokal Anda)
Jangan tempel token di chat — jalankan di komputer/Termux/CI Anda sendiri:

```bash
npm install -g @railway/cli
export RAILWAY_TOKEN="PASTE_PROJECT_TOKEN_DI_TERMINAL_ANDA"

# Ekstrak ZIP dan masuk ke folder
unzip mebius-whatsapp-bot-railway.zip -d mebius-deploy
cd mebius-deploy

# Deploy langsung ke service Railway yang sudah memiliki Volume /data
railway up --detach
```

---

## 4. Menghubungkan Domain `mebiusbot.dpdns.org`

1. Di Railway → buka service → **Settings → Networking → Custom Domain**.
2. Masukkan domain persis: `mebiusbot.dpdns.org`.
3. Railway akan menampilkan target **CNAME** (misal `xxxx.up.railway.app`) dan jika diminta sebuah **TXT record** verifikasi (`_railway-verify...`).
4. Buka panel DNS **DigitalPlat** (nameserver aktif: `dns1.digitalplat.org`, `dns2.digitalplat.org`).
5. Tambahkan record persis sesuai nilai yang ditampilkan Railway (jangan hapus record verifikasi selama domain dipakai).
6. Tunggu propagasi DNS (umumnya beberapa menit hingga 1×24 jam) dan SSL HTTPS otomatis aktif oleh Railway.

---

## 5. Pairing WhatsApp (`MEBIUSBT`) Setelah Deploy

1. Buka `https://mebiusbot.dpdns.org/dashboard`.
2. Login dengan `ADMIN_USERNAME` dan password yang Anda hash di `ADMIN_PASSWORD_HASH`.
3. Buka tab **Connect** → masukkan nomor WhatsApp (`+62...`) → klik **REQUEST PAIRING CODE**.
4. Sistem memanggil Baileys `requestPairingCode` dengan permintaan `MEBIUSBT`. Jika WhatsApp menolak kode kustom, kode 8 karakter asli dari server WhatsApp otomatis ditampilkan.
5. Masukkan kode tersebut di HP: **WhatsApp → Perangkat Tertaut → Tautkan dengan nomor telepon**.
6. Setelah status berubah menjadi **OPEN / ONLINE**, uji `.menu`, `.sa`, `.ping`, dan fitur media di WhatsApp.
