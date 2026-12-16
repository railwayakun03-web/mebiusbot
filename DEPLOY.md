# Panduan Deployment MEBIUS — Ubuntu 22.04 LTS

**Domain Target:** `https://mebiusbot.dpdns.org`
**Subnet Referensi:** `208.77.246.0/23` (gunakan IPv4 publik asli yang diberikan provider VPS Anda)
**Nameservers:** `dns1.digitalplat.org`, `dns2.digitalplat.org`
**Developer:** BimzOfficial

> ⚠️ **Penting:** Jangan deploy bot Baileys ke platform serverless (seperti Vercel Functions). Socket WhatsApp memerlukan proses Linux persisten 24/7 (VPS / Dedicated Server).

---

## 1. Konfigurasi DNS Domain (`mebiusbot.dpdns.org`)

1. Pastikan nameserver berikut sudah terdaftar dan didelegasikan aktif di registrar domain Anda:
   - `dns1.digitalplat.org`
   - `dns2.digitalplat.org`
2. Buat DNS Record di panel DNS provider Anda menggunakan **IP publik asli VPS** (JANGAN mengarang IP):
   - `A` record: `mebiusbot.dpdns.org` → `<IPv4_PUBLIK_VPS_ASLI>`
   - `AAAA` record *(opsional, hanya jika VPS memiliki IPv6 aktif)*: `<IPv6_PUBLIK_VPS_ASLI>`
   - `CNAME` / `A` untuk `www.mebiusbot.dpdns.org` *(opsional)*
3. Jika layanan domain Anda berupa Dynamic DNS, jalankan `deploy/ddns-update.sh` dengan `DDNS_UPDATE_URL` dan `DDNS_TOKEN` di environment (cron tiap 5 menit).
4. Verifikasi propagasi DNS sebelum menjalankan Certbot:
   ```bash
   dig +short NS mebiusbot.dpdns.org
   dig +short A mebiusbot.dpdns.org
   ```

## 2. Instalasi Dependensi Sistem (Ubuntu 22.04)

```bash
git clone <REPO_URL> /opt/mebius
cd /opt/mebius
chmod +x deploy/install-ubuntu22.sh
bash deploy/install-ubuntu22.sh /opt/mebius
```

Skrip menginstal: Node.js 20 LTS, npm, FFmpeg, SQLite3, dependensi Sharp (`libvips-dev`), Git, Nginx, Certbot, dan PM2.

## 3. Konfigurasi Environment (`.env`)

1. Generate password hash admin (bcrypt cost 12):
   ```bash
   node scripts/create-admin.js --hash-only "GantiPasswordKuat123!"
   ```
2. Edit `.env` (permission `chmod 600 .env`):
   - `OWNER_NUMBER=628xxxxxxxxxx`
   - `ADMIN_USERNAME=admin`
   - `ADMIN_PASSWORD_HASH=$2b$12$...`
   - `ENCRYPTION_KEY=` *(opsional, 64 hex chars; otomatis dibuat aman di `data/.encryption.key` jika kosong)*
   - API Provider opsional (atau atur langsung dari **Dashboard → API Settings**): `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `REMOVEBG_API_KEY`, `COBALT_API_URL`, `OPENWEATHER_API_KEY`, `BITLY_API_KEY`.

## 4. Migrasi Database SQLite

```bash
npm run migrate
npm run verify:count
```

Pastikan 12 tabel inti (+ `admin_sessions`) terbentuk dan 120 command unik terverifikasi.

## 5. Menjalankan Bot 24/7 dengan PM2

```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
# Jalankan perintah sudo env PATH=... yang ditampilkan PM2
```

Cek log & status:
```bash
pm2 status
pm2 logs mebius-bot --lines 50
```

## 6. Firewall (UFW) & Nginx Reverse Proxy + HTTPS

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

sudo cp deploy/nginx-mebius.conf /etc/nginx/sites-available/mebiusbot.dpdns.org
sudo ln -sf /etc/nginx/sites-available/mebiusbot.dpdns.org /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

sudo certbot --nginx -d mebiusbot.dpdns.org
```

*(Catatan: Untuk test pertama sebelum sertifikat ada, sementara comment 2 baris `ssl_certificate` di config Nginx atau biarkan Certbot mengisi blok 443 otomatis.)*

## 7. Uji Domain & Pairing WhatsApp

1. Buka `https://mebiusbot.dpdns.org` → pastikan HTTPS aktif & Landing Page tampil.
2. Buka `https://mebiusbot.dpdns.org/dashboard` → login dengan akun admin.
3. Buka menu **Connect** → masukkan nomor WhatsApp (`628...`) → klik **REQUEST PAIRING CODE**.
4. Sistem akan mengirim permintaan `MEBIUSBT` ke Baileys `requestPairingCode` dan menampilkan kode asli dari server WhatsApp.
5. Masukkan kode tersebut di **WhatsApp HP → Perangkat Tertaut → Tautkan dengan nomor telepon**.
6. Setelah status berubah menjadi **ONLINE**, kirim `.menu` dan `.sa` untuk menguji bot!

## 8. Chrome Desktop (Opsional di Ubuntu 22.04)

Identitas `Ubuntu 22.04 / Chrome / MEBIUS` pada Baileys adalah metadata klien WebSocket, bukan geolokasi GPS atau Selenium. Jika Anda memerlukan browser Chrome desktop untuk membuka dashboard di server GUI Ubuntu 22.04:
```bash
wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
sudo apt-get install -y ./google-chrome-stable_current_amd64.deb
```
