# Panduan: 8 akun sendiri di satu room Privat (runner headless)

Panduan langkah demi langkah untuk pemula di macOS. Tujuannya: 8 akun Google **milik kamu sendiri** main bareng di satu room **Privat**, satu akun memakai mode pintar (smart) melawan 7 akun mode `normal`, dan semuanya dipantau lewat dashboard.

> Gunakan dengan bijak: hanya akun milik sendiri, hanya room Privat. Bot bisa melanggar ketentuan game dan risikonya ditanggung sendiri. Baca [responsible-use.md](responsible-use.md).

## Ringkasan alur

| #   | Langkah                  | Perintah utama                                     | Seberapa sering    |
| --- | ------------------------ | -------------------------------------------------- | ------------------ |
| 1   | Persiapan                | `npm ci`, `npx playwright install chromium`, build | sekali             |
| 2   | Tulis config             | edit `runner.config.json`                          | sekali / bila ubah |
| 3   | Login 8 akun             | `npm run accounts -- login-all`                    | sekali             |
| 4   | Pertemanan host ↔ 7 akun | `npm run accounts -- login <nick>` (manual)        | sekali             |
| 5   | Cek                      | `npm run accounts -- status`                       | sebelum main       |
| 6   | Main + dashboard         | `caffeinate -i npm run accounts -- start`          | tiap sesi          |
| 7   | Update kode              | `git pull && npm ci && npm run build`              | bila ada rilis     |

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

### Semua opsi `room`

| Field               | Pilihan                                                       | Catatan                                                 |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------------- |
| `access`            | `privat`, `teman`                                             | tetap `privat` untuk akun sendiri                       |
| `mode`              | `survival`, `ronde`                                           | `ronde` = game berhenti setelah `rounds`                |
| `rounds`            | `10`, `15`, `20`                                              | hanya untuk `ronde`; Juara 2 dihitung bila ≥ 10 ronde   |
| `difficulty`        | `santai`, `normal`, `inflasi`, `krismon`                      | Krismon tidak punya Pinjol                              |
| `startingCash`      | `5`, `10`, `15` (juta)                                        | modal kecil = smart paling unggul                       |
| `maxPlayers`        | `4`, `6`, `8`                                                 | harus ≥ jumlah `accounts`                               |
| `tempo`             | `santai`, `normal`, `kilat`                                   | Kilat = batas waktu 0,6×, game lebih cepat              |
| `map`               | `pulau`, `kota-banjir`, `ibu-kota-baru`, `desa-sawah`, `acak` |                                                         |
| `awards`            | `true`, `false`                                               | Malam penghargaan di akhir game                         |
| `autoByAchievement` | `true`, `false`                                               | `true` = room diganti sesuai misi; peluang menang turun |

Rekomendasi untuk 1 smart vs 7 normal (hasil simulasi): `ronde`, `rounds: 20`, `normal`, `startingCash: 5`, `tempo: kilat`, `autoByAchievement: false`, plus `"timing": { "minStartPlayers": 8 }`. Lebih singkat: `rounds: 15`.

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

### Lupa nick akun?

Nick di config **harus sama persis** dengan nick yang tampil di game (bot mencocokkan nama pemain). Kalau belum tahu:

1. Login dengan nama sementara: `npm run runner -- login --account akun1` (lalu `akun2` … `akun8`, satu akun Google per nama).
2. Saat sudah di beranda game, catat nick yang tampil (pojok profil / kartu pemain), lalu Cmd+Q.
3. Ganti nama folder profil ke nick asli. Spasi dan karakter selain huruf/angka/`.`/`_`/`-` menjadi `_`:

   ```bash
   mv .runner-profiles/akun1 ".runner-profiles/WARGA_SATU"      # nick "WARGA SATU"
   ```

4. Tulis nick asli (dengan spasi, persis seperti di game) di `accounts` pada `runner.config.json`, lalu `npm run accounts -- status`.

## 4b. Pertemanan (sekali saja)

Game hanya bisa mengundang **teman yang online**. Cukup **host** yang berteman dengan tiap akun lain (tamu tidak perlu saling berteman):

1. Untuk tiap akun selain host: `npm run accounts -- login "<nick>"`, buka menu **Teman** di game, kirim permintaan teman ke nick host, Cmd+Q.
2. Lalu `npm run accounts -- login "<nick host>"`, terima semua permintaan di menu Teman, Cmd+Q.

Kalau log menulis "Belum bisa diundang … tidak ada di daftar teman online", akun itu belum berteman dengan host (atau belum online).

**Google bilang "browser ini mungkin tidak aman"?** Itu muncul kalau login dilakukan di browser yang sedang dikendalikan otomasi. Perintah login di sini sengaja membuka Chromium biasa tanpa otomasi, jadi umumnya tidak muncul. Kalau tetap muncul: tutup semua Chromium (Cmd+Q), coba lagi, dan pastikan memakai perintah `login` di atas, bukan `run --headful`.

## 5. Cek

```bash
npm run accounts -- status
```

Ini menjalankan `npm run runner -- doctor`: memeriksa Node, Playwright, `dist/bot.js`, config, dan profil tiap akun. Semua baris harus `[OK]`.

## 6. Jalankan dan pantau

```bash
caffeinate -i npm run accounts -- start      # macOS: Mac tidak tidur selama bot jalan
```

Jalankan di Terminal biasa (prosesnya terus berjalan sampai `Ctrl+C`). Lalu buka <http://127.0.0.1:6262> di browser biasa. **Bot belum jalan**: buka **Pengaturan**, pilih preset **Semua akun bot** (8 jendela), Simpan, lalu tekan **Mulai bot**. Mau main bareng? Pilih **1 bot jadi host** atau **1 bot jadi tamu**: hanya 1 jendela bot, 7 akun lain kamu mainkan sendiri. Dashboard menampilkan papan (pemilik petak, bangunan, posisi pion), tabel pemain (kas, kekayaan, utang, kartu, Lapas/AFK), ronde/fase/giliran, log gabungan, serta kartu per akun berisi tangkapan layar dan keputusan bot terakhir. Tiap akun (atau semua sekaligus) punya tombol `Jeda bot`, `Lanjutkan bot`, `Muat ulang halaman`, dan `Restart`. `Hentikan bot` menutup browser bot tapi dashboard tetap jalan; `Tutup runner & dashboard` sama dengan `Ctrl+C`. Rincian: [runner.md](runner.md#dashboard). Perintah yang setara tanpa skrip:

```bash
npm run runner -- run --config runner.config.json --dashboard
npm run runner -- run --config runner.config.json --dashboard --now   # langsung jalan tanpa menunggu Mulai bot
```

Mau melihat jendela aslinya (misalnya saat pertama kali mencoba)? Tambahkan `--headful`:

```bash
npm run runner -- run --config runner.config.json --headful
```

**Mulai & main lagi bersama-sama:** tambahkan `"timing": { "minStartPlayers": 8 }` di `runner.config.json`. Host baru `Mulai main` setelah kedelapan akun hadir. Setelah game selesai host menekan `Main lagi` hanya bila ketujuh guest masih di room, terhubung, dan tidak AFK; kalau ada yang hilang, host menunggu sebentar lalu `Keluar`, membuat room baru, dan mengundang semuanya lagi. Akun rusak tidak menahan selamanya: setelah `watchdogMs` di ruang tunggu host mulai dengan yang hadir. Hanya akun **host** yang perlu berteman dengan ketujuh akun lain.

**Berhenti:** tekan `Ctrl+C` sekali di Terminal (atau `Hentikan bot setelah game selesai` di dashboard, yang membiarkan dashboard tetap jalan): bot menyelesaikan game yang sedang berjalan dulu, lalu berhenti. Mau berhenti saat itu juga? Tekan `Ctrl+C` lagi (atau `Paksa berhenti sekarang`). Tekan `Ctrl+C` ketiga kali hanya kalau macet.

## 7. Logout, login ulang, ganti akun

| Mau apa                         | Perintah                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------ |
| Logout (hapus cookie) satu akun | `npm run accounts -- logout warga.tiga` (ada konfirmasi; profil dihapus total) |
| Login ulang                     | `npm run accounts -- login warga.tiga`                                         |
| Ganti ke akun Google lain       | `logout` dulu, ubah nick di `runner.config.json`, lalu `login-all`             |

Hentikan bot dulu (`Ctrl+C`) sebelum logout atau login ulang.

## 7b. Update ke versi terbaru

Hentikan runner (`Ctrl+C`), lalu:

```bash
git pull && npm ci && npm run build
```

Profil login tidak hilang saat update. Kalau semua akun tiba-tiba terlihat logout setelah update dari versi ≤ 2.7, login ulang tiap akun sekali (versi lama menghapus cookie, lihat [troubleshooting](troubleshooting.md)).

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
