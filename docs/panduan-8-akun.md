# Panduan: 8 akun sendiri di satu room Privat (runner headless)

Panduan langkah demi langkah untuk pemula di macOS. Tujuannya: 8 akun Google **milik kamu sendiri** main bareng di satu room **Privat**, satu akun memakai mode pintar (smart) melawan 7 akun mode `normal`, dan semuanya dipantau lewat dashboard.

> Gunakan dengan bijak: hanya akun milik sendiri, hanya room Privat. Bot bisa melanggar ketentuan game dan risikonya ditanggung sendiri. Baca [responsible-use.md](responsible-use.md).

## 1. Apa itu "headless"?

- Runner membuka satu browser Chromium **per akun** di latar belakang, **tanpa jendela**. Itu yang disebut headless.
- Kamu tidak "membuka" atau "masuk" ke browser headless. Untuk melihat apa yang terjadi, pakai **dashboard** (tangkapan layar langsung + log semua akun) atau jalankan dengan `--headful` supaya jendela aslinya muncul.
- Status login (cookie) tiap akun disimpan di folder `.runner-profiles/<nick>/`. Login cukup sekali; selama folder itu ada, akun tetap masuk.

## 2. Persiapan (sekali saja)

1. Pasang Node.js versi 22.13 atau lebih baru dari <https://nodejs.org> (pilih LTS). Cek di Terminal: `node -v`.
2. Buka Terminal di folder proyek, lalu:

```bash
npm ci                              # pasang dependency
npx playwright install chromium     # unduh Chromium untuk runner
npm run build                       # buat dist/bot.js
```

## 3. Buat `runner.config.json` untuk 8 akun

Buat file `runner.config.json` di folder proyek (atau salin dari `src/runner/runner.config.example.json` lalu edit). Contoh:

```json
{
  "headless": true,
  "accounts": [
    "warga.satu",
    "warga.dua",
    "warga.tiga",
    "warga.empat",
    "warga.lima",
    "warga.enam",
    "warga.tujuh",
    "warga.delapan"
  ],
  "hostName": "warga.satu",
  "mode": "normal",
  "smartAccounts": ["warga.satu"],
  "room": {
    "access": "privat",
    "maxPlayers": 8,
    "difficulty": "normal",
    "startingCash": 5,
    "mode": "ronde",
    "rounds": 20
  }
}
```

- `accounts`: nama 8 akun. **Tips: pakai nick yang tampil di game**, supaya log dan dashboard mudah dibaca.
- `hostName`: akun yang membuat room dan memulai game.
- `mode`: `"normal"` = akun lain main jujur setara Autopilot game: **tidak ada uang yang dikirim antar akun**, tidak
  meminjamkan, menolak permintaan uang & tukar tanah, dan akun sendiri tidak diperlakukan khusus. (`"grind"` =
  pengumpan mengirim kas ke `winnerName`.)
- `smartAccounts`: akun utama yang bermain dengan mode pintar (arena). Harus ada di `accounts`. Di mode grind tidak
  boleh sama dengan `winnerName`.
- `room`: setelan yang paling menguntungkan akun pintar menurut simulasi (Normal, modal 5 jt, Ronde 20); lihat
  [Rekomendasi room](strategy.md#rekomendasi-room).
- `room.access` tetap `"privat"`.

Opsi lain (strategi, jeda, chat) dijelaskan di [runner.md](runner.md).

## 4. Login tiap akun

```bash
npm run accounts -- login-all
```

Skrip membaca `accounts` dari config, lalu untuk tiap akun yang belum punya profil:

1. Terminal menampilkan **akun mana yang harus dipakai login**.
2. Jendela Chromium biasa terbuka (bukan otomasi). Login dengan akun Google milik akun tersebut sampai masuk ke game.
3. **Keluar dengan Cmd+Q.** Jangan hanya menutup jendela (tombol merah), karena cookie baru tersimpan setelah browser benar-benar berhenti.
4. Skrip lanjut ke akun berikutnya.

Akun yang sudah punya profil dilewati. Untuk login ulang satu akun: `npm run accounts -- login warga.tiga`.

**Google bilang "browser ini mungkin tidak aman"?** Itu muncul kalau login dilakukan di browser yang sedang dikendalikan otomasi. Perintah login di sini sengaja membuka Chromium biasa tanpa otomasi, jadi umumnya tidak muncul. Kalau tetap muncul: tutup semua Chromium (Cmd+Q), coba lagi, dan pastikan memakai perintah `login` di atas, bukan `run --headful`.

## 5. Cek

```bash
npm run accounts -- status
```

Ini menjalankan `npm run runner -- doctor`: memeriksa Node, Playwright, `dist/bot.js`, config, dan profil tiap akun. Semua baris harus `[OK]`.

## 6. Jalankan dan pantau

```bash
npm run accounts -- start
```

Lalu buka <http://127.0.0.1:6262> di browser biasa. Dashboard menampilkan papan (pemilik petak, bangunan, posisi pion), tabel pemain (kas, kekayaan, utang, kartu, Lapas/AFK), ronde/fase/giliran, log gabungan, serta kartu per akun berisi tangkapan layar dan keputusan bot terakhir. Tiap akun (atau semua sekaligus) punya tombol `Jeda bot`, `Lanjutkan bot`, `Muat ulang halaman`, dan `Restart`; `Hentikan runner` sama dengan `Ctrl+C`. Rincian: [runner.md](runner.md#dashboard). Perintah yang setara tanpa skrip:

```bash
npm run runner -- run --config runner.config.json --dashboard
```

Mau melihat jendela aslinya (misalnya saat pertama kali mencoba)? Tambahkan `--headful`:

```bash
npm run runner -- run --config runner.config.json --headful
```

**Mulai & main lagi bersama-sama:** tambahkan `"timing": { "minStartPlayers": 8 }` di `runner.config.json`. Host baru `Mulai main` setelah kedelapan akun hadir. Setelah game selesai host menekan `Main lagi` hanya bila ketujuh guest masih di room, terhubung, dan tidak AFK; kalau ada yang hilang, host menunggu sebentar lalu `Keluar`, membuat room baru, dan mengundang semuanya lagi. Akun rusak tidak menahan selamanya: setelah `watchdogMs` di ruang tunggu host mulai dengan yang hadir. Hanya akun **host** yang perlu berteman dengan ketujuh akun lain.

**Berhenti:** tekan `Ctrl+C` di Terminal. Tunggu pesan "Menutup browser..." selesai. Tekan `Ctrl+C` sekali lagi hanya kalau macet.

## 7. Logout, login ulang, ganti akun

| Mau apa                         | Perintah                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------ |
| Logout (hapus cookie) satu akun | `npm run accounts -- logout warga.tiga` (ada konfirmasi; profil dihapus total) |
| Login ulang                     | `npm run accounts -- login warga.tiga`                                         |
| Ganti ke akun Google lain       | `logout` dulu, ubah nick di `runner.config.json`, lalu `login-all`             |

Hentikan bot dulu (`Ctrl+C`) sebelum logout atau login ulang.

## 8. Kenapa tidak kena AFK?

> **Syarat: komputer jangan tidur.** Di Mac jalankan `caffeinate -i npm run accounts -- start` dan jangan tutup lid MacBook. Linux dan Windows: lihat [runner.md → Mencegah komputer tidur](runner.md#mencegah-komputer-tidur).

Browser biasa memperlambat tab yang tersembunyi atau jendela yang tertutup, sehingga bot bisa terlambat dan dianggap AFK. Runner menjalankan Chromium dengan flag yang mematikan pelambatan itu (`--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows`). Di mode headless juga tidak ada "tab tersembunyi": tiap akun punya halaman sendiri yang selalu aktif. Jadi komputer tetap bisa dipakai untuk hal lain.

## 9. Perkiraan RAM

Kira-kira 250 sampai 400 MB per akun (angka kasar, tergantung peta dan lamanya game). 8 akun berarti sekitar 2 sampai 3,2 GB. Mode `--headful` dan dashboard sedikit menambah pemakaian.

## 10. Kalau ada masalah

| Gejala                                             | Penyebab & solusi                                                                                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Akun terlihat logout di dashboard                  | Cookie hilang/kedaluwarsa, atau dulu jendela login ditutup tanpa Cmd+Q. Hentikan bot, `npm run accounts -- login <nick>`, login, Cmd+Q.                                  |
| Error "profile in use" / `SingletonLock`           | Chromium sebelumnya untuk profil itu masih jalan. Pastikan jendela login sudah Cmd+Q dan runner sebelumnya sudah berhenti (cek Activity Monitor: Chromium), lalu ulangi. |
| Bot diam/macet di satu layar                       | Watchdog otomatis me-reload halaman setelah beberapa menit tanpa kemajuan. Kalau sering terjadi, lihat [troubleshooting.md](troubleshooting.md).                         |
| `doctor` bilang `dist/bot.js` belum ada            | Jalankan `npm run build`.                                                                                                                                                |
| `doctor` bilang Playwright belum terpasang         | Jalankan `npm ci && npx playwright install chromium`.                                                                                                                    |
| Config ditolak karena `smartAccounts`/`winnerName` | Akun di `smartAccounts` harus ada di `accounts` dan tidak boleh sama dengan `winnerName`.                                                                                |
