# Laporan Hasil Pengujian MEBIUS

**Tanggal:** 2026-12-16T14:19:08.020Z
**Total:** 129 pengujian — **PASS:** 107 | **FAIL:** 0 | **NEEDS CONFIGURATION:** 22

> Catatan kejujuran pengujian: Item yang membutuhkan VPS Ubuntu 22.04 nyata, DNS/IP publik asli, nomor WhatsApp fisik, atau API key eksternal tetap diberi status `NEEDS CONFIGURATION` dan TIDAK diubah menjadi `PASS`.

| Bagian | Pengujian | Status | Keterangan |
|---|---|---|---|
| Security/Conn | AES-256-GCM string encryption round-trip | **PASS** | cipher prefix=v1:ffd3449... |
| Security/Conn | AES-256-GCM backup buffer encryption round-trip | **PASS** | 59 bytes encrypted |
| Security/Conn | Secret redaction hides tokens/keys/passwords | **PASS** | mask=sk-••••123, phone=6281****90 |
| Security/Conn | ReDoS regex guard rejects dangerous backtracking | **PASS** | Safe regex filter verified |
| Security/Conn | Pairing phone validator (valid & invalid numbers) | **PASS** | 0812 -> 62812 normalized, invalid rejected |
| Security/Conn | Baileys browser identity & MEBIUSBT label length | **PASS** | browser=[Ubuntu, Chrome, 22.04.4] |
| Security/Conn | ReconnectManager classifies 401/500/515/440/428 correctly | **PASS** | All disconnect reasons handled |
| Interactive | Menu header & numbered text fallback contain 12 categories | **PASS** | 12 categories rendered |
| Interactive | Native flow interactive menu send & automatic fallback to list/text | **PASS** | native_flow -> list_message fallback verified |
| Interactive | All 12 category submenus render cleanly | **PASS** | 12/12 submenus OK |
| Interactive | Callback ID parsing (native_flow/list/buttons/numeric fallback) | **PASS** | All 4 callback shapes parsed accurately |
| Commands | Registry loads exact 120 unique commands | **PASS** | 120 commands, 138 aliases |
| Commands | Message parser handles prefix, spaces, quoted messages | **PASS** | cmd=stickerwm, quoted="pesan dikutip" |
| Commands | Aliases (.s, .antilink, .allmenu) resolve cleanly | **PASS** | All required aliases mapped |
| Commands | Permission guard blocks non-owner on .setprefix & non-group on .groupopen | **PASS** | ownerOnly & groupOnly enforced |
| Commands | .menu | **PASS** | reply 917 chars |
| Commands | .menu sticker | **PASS** | reply 1196 chars |
| Commands | .help sticker | **PASS** | reply 211 chars |
| Commands | .ping | **PASS** | reply 133 chars |
| Commands | .runtime | **PASS** | reply 149 chars |
| Commands | .owner | **PASS** | reply 171 chars |
| Commands | .info | **PASS** | reply 433 chars |
| Commands | .status | **PASS** | reply 241 chars |
| Commands | .speed | **PASS** | reply 143 chars |
| Commands | .profile | **PASS** | reply 198 chars |
| Commands | .report Uji laporan otomatis | **PASS** | reply 127 chars |
| Commands | .sa catalog includes all 120 commands | **PASS** | Catalog len=8804 chars, 120/120 listed |
| Commands | .calculator safe mathjs (no eval) | **PASS** | result=112 |
| Commands | .time WIB | **PASS** | 🕒 *WAKTU (Asia/Jakarta)* Rabu, 16 Desember 2026 pukul 21.19.00 WIB |
| Commands | .calendar 12 2026 | **PASS** | Dec 2026 (31 days) |
| Commands | .password 24 | **PASS** | len=24, entropy=149b |
| Commands | .base64 encode/decode round-trip | **PASS** | MEBIUS 2026 |
| Commands | .joke | **PASS** | Generated content |
| Commands | .quotes | **PASS** | Generated content |
| Commands | .fact | **PASS** | Generated content |
| Commands | .motivasi | **PASS** | Generated content |
| Commands | .pantun | **PASS** | Generated content |
| Commands | .puisi | **PASS** | Generated content |
| Commands | .tebakkata | **PASS** | Generated content |
| Commands | .truth | **PASS** | Generated content |
| Commands | .dare | **PASS** | Generated content |
| Commands | Automation commands (.autoread/.autoreact/.autoreply/.welcome/.goodbye/.antispam/.antlink/.antilinkgc/.antibot/.filter) | **PASS** | All 10 automation commands executed & persisted |
| Commands | Group commands (61-70) invoke real Baileys group methods | **PASS** | All 10 group commands verified (setting:not_announcement, setting:announcement, part:add, part:remove, part:promote, part:demote) |
| Commands | Owner commands (.setprefix/.setname/.setbio/.maintenance/.block/.unblock/.restart/.backup/.logs) | **PASS** | All owner commands ok; backup=mebius-backup-2026-12-16T14-19-00-332Z.mebiusenc |
| Commands | .ai (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .ask (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .translate (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .summarize (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .grammar (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .rewrite (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .code (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .explain (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .caption (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .story (honest NEEDS CONFIGURATION check) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .removebg (honest NEEDS CONFIGURATION when unconfigured) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .checkurl blocks localhost/private IP (SSRF Guard) | **PASS** | Alamat IP privat/loopback diblokir demi keamanan. |
| Commands | .checkurl blocks AWS metadata 169.254.169.254 | **PASS** | Alamat IP privat/loopback diblokir demi keamanan. |
| Commands | .instagram (provider/config guard) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .facebook (provider/config guard) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .youtube (provider/config guard) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .ytmp3 (provider/config guard) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | .ytmp4 (provider/config guard) | **NEEDS CONFIGURATION** | Returns honest config guide (no fake response) |
| Commands | Empty/invalid args rejected gracefully across commands | **PASS** | Validation enforced |
| Commands | .weather "Medan" (live network check) | **PASS** | Kota Medan, Daerah Tingkat I Sumatera Utara, Indonesia 24.8°C |
| Commands | .currency "10 USD IDR" (live network check) | **PASS** | 184325 IDR |
| Commands | .checkurl "https://example.com" (live network check) | **PASS** | HTTP 200 |
| Media | .sticker (image -> WebP + EXIF) | **PASS** | 512x512 webp, pack=TestPack |
| Media | .s (alias sticker) | **PASS** | 3560 bytes |
| Media | .sticker (video -> animated WebP) | **PASS** | 18 frames, 83506 bytes |
| Media | .toimg (WebP -> PNG) | **PASS** | 512x512 png |
| Media | .tovideo (animated WebP -> MP4) | **PASS** | 23172 bytes mp4 |
| Media | .take (EXIF rewrite) | **PASS** | pack=NewPack, author=NewAuthor |
| Media | .circle (circular sticker) | **PASS** | 8258 bytes |
| Media | .crop (16:9) | **PASS** | 400x225 |
| Media | .stickerwm (visual watermark) | **PASS** | 6728 bytes |
| Media | .stickerinfo | **PASS** | pages=1 |
| Media | .tomp3 (FFmpeg real audio) | **PASS** | 37659 bytes |
| Media | .toaudio (FFmpeg real audio) | **PASS** | 37762 bytes |
| Media | .bass (FFmpeg real audio) | **PASS** | 37659 bytes |
| Media | .deep (FFmpeg real audio) | **PASS** | 42048 bytes |
| Media | .nightcore (FFmpeg real audio) | **PASS** | 28882 bytes |
| Media | .slow (FFmpeg real audio) | **PASS** | 46436 bytes |
| Media | .fast (FFmpeg real audio) | **PASS** | 27628 bytes |
| Media | .reverse (FFmpeg real audio) | **PASS** | 37659 bytes |
| Media | .volume (FFmpeg real audio) | **PASS** | 37659 bytes |
| Media | .audioinfo (FFprobe real metadata) | **PASS** | mp3, 44100Hz, 1.54s |
| Media | .blur (Sharp real image) | **PASS** | 15648 bytes png |
| Media | .sharpen (Sharp real image) | **PASS** | 6936 bytes png |
| Media | .brightness (Sharp real image) | **PASS** | 4322 bytes png |
| Media | .contrast (Sharp real image) | **PASS** | 4844 bytes png |
| Media | .grayscale (Sharp real image) | **PASS** | 5063 bytes png |
| Media | .mirror (Sharp real image) | **PASS** | 5387 bytes png |
| Media | .flip (Sharp real image) | **PASS** | 5393 bytes png |
| Media | .rotate (Sharp real image) | **PASS** | 5729 bytes png |
| Media | .resize (Sharp real image) | **PASS** | 3509 bytes png |
| Media | .compress (FFmpeg real video) | **PASS** | 27468 bytes |
| Media | .gif (FFmpeg real video) | **PASS** | 209737 bytes |
| Media | .mp4 (FFmpeg real video) | **PASS** | 33069 bytes |
| Media | .mute (FFmpeg real video) | **PASS** | 22320 bytes |
| Media | .speedvideo (FFmpeg real video) | **PASS** | 21148 bytes |
| Media | .reversevideo (FFmpeg real video) | **PASS** | 24376 bytes |
| Media | .thumbnail (FFmpeg real video) | **PASS** | 9398 bytes |
| Media | .extractframe (FFmpeg real video) | **PASS** | 14415 bytes |
| Media | .videoinfo (FFprobe real metadata) | **PASS** | 320x240 h264 |
| Media | .mergevideo (2 videos concat) | **PASS** | 76686 bytes merged mp4 |
| Media | .qr -> .readqr round-trip | **PASS** | https://mebiusbot.dpdns.org |
| Media | .tebakgambar (Sharp SVG card) | **PASS** | 40355 bytes png |
| Media | Corrupt media file rejected cleanly | **PASS** | Rejected corrupt buffer |
| Media | Oversized buffer rejected cleanly | **PASS** | Rejected >1MB limit |
| Dashboard/API | GET / and /dashboard serve HTML | **PASS** | HTTP 200 OK on both pages |
| Dashboard/API | GET /api/health returns honest live state & 120 commands | **PASS** | status=disconnected, commands=120 |
| Dashboard/API | Unauthenticated /api/overview, /api/logs, /api/providers return 401 | **PASS** | 4/4 protected endpoints blocked |
| Dashboard/API | Direct access to /sessions/ and /.env blocked (403) | **PASS** | Sensitive paths blocked |
| Dashboard/API | POST /api/auth/login rejects wrong password (401) | **PASS** | Rejected invalid credentials |
| Dashboard/API | POST /api/auth/login succeeds with HTTP-only cookie + CSRF token | **PASS** | Logged in as admin (HttpOnly + CSRF) |
| Dashboard/API | CSRF guard blocks mutating request without X-CSRF-Token (403) | **PASS** | CSRF blocked missing token |
| Dashboard/API | GET /api/overview & /api/commands (120) authenticated | **PASS** | commands=120, wa=disconnected |
| Dashboard/API | POST /api/bot/pair rejects invalid phone number (400) | **PASS** | Invalid phone cleanly rejected |
| Dashboard/API | POST /api/commands/test executes .calculator & .sa live | **PASS** | calculator 2^10 = 1024 |
| Dashboard/API | POST /api/media/sticker returns real WebP sticker | **PASS** | 1774 bytes WebP |
| Dashboard/API | POST /api/media/audio returns real FFmpeg MP3 | **PASS** | 20732 bytes MP3 |
| Dashboard/API | GET /api/providers masks secrets (zero plaintext keys) | **PASS** | 16 providers returned safely |
| Dashboard/API | POST /api/auth/logout revokes session cookie | **PASS** | Session revoked cleanly |
| Pairing (Live WA) | Pairing WhatsApp asli & kode MEBIUSBT dari server WhatsApp | **NEEDS CONFIGURATION** | Membutuhkan nomor WhatsApp aktif milik operator untuk verifikasi Perangkat Tertaut. |
| Pairing (Live WA) | Session persistence setelah pairing & WA logout nyata | **NEEDS CONFIGURATION** | Dijalankan setelah perangkat tertaut pertama kali di VPS. |
| Koneksi (Live WA) | Auto reconnect saat internet VPS terputus | **NEEDS CONFIGURATION** | Klasifikasi reconnect telah PASS di unit test; uji jaringan nyata dilakukan di VPS. |
| Deployment | DNS propagation mebiusbot.dpdns.org (dns1/dns2.digitalplat.org) | **NEEDS CONFIGURATION** | Membutuhkan IPv4 publik asli VPS dari subnet 208.77.246.0/23 pada panel DNS. |
| Deployment | Nginx reverse proxy HTTPS 443 -> localhost:3000 & Let's Encrypt SSL | **NEEDS CONFIGURATION** | Config siap di deploy/nginx-mebius.conf; dijalankan di Ubuntu 22.04 setelah DNS aktif. |
| Deployment | PM2 24/7 persistence setelah reboot VPS | **NEEDS CONFIGURATION** | ecosystem.config.cjs siap; jalankan pm2 save && pm2 startup di VPS. |
