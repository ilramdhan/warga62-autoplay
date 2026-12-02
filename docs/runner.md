# Playwright runner

Runner membuka satu browser Chromium terpisah untuk tiap akun (profil sendiri-sendiri) dan menjalankan bot yang sama dengan extension. Cocok untuk menjalankan 2 sampai 8 akun sekaligus tanpa jendela terbuka.

> **Gunakan dengan bijak.** Hanya untuk akun milikmu sendiri di room **Privat** atau **Teman**.

## 1. Persiapan (sekali saja)

1. Pasang Node.js 22.13 atau lebih baru. Di macOS: `brew install node` (atau unduh dari nodejs.org). Cek dengan `node -v`.
2. Di folder proyek:

   ```bash
   npm ci
   npx playwright install chromium
   npm run build
   ```

3. Salin contoh konfigurasi dan sesuaikan:

   ```bash
   cp src/runner/runner.config.example.json runner.config.json
   ```

## 2. Login tiap akun (manual)

Untuk setiap nick:

```bash
npm run runner -- login --account ilramdhan.dev
```

Jendela Chromium terbuka. Login seperti biasa, pastikan kamu sudah masuk, lalu tutup jendelanya. Sesi tersimpan di `.runner-profiles/<nick>`.

Jendela login sengaja dibuka sebagai Chromium biasa, **tidak** dikendalikan Playwright, karena Google dan Discord menolak login dari browser yang sedang diotomasi ("browser ini mungkin tidak aman"). Otomasi baru dipakai saat `run`, memakai cookie dari profil yang sama.

> **Folder `.runner-profiles/` berisi cookie login akunmu.** Jaga tetap privat: jangan di-commit, di-zip, atau dibagikan. Folder ini sudah ada di `.gitignore`.

## 3. Jalankan

```bash
npm run runner -- doctor
npm run runner -- run --config runner.config.json
```

Tambahkan `--headful` untuk melihat jendela browser. **Berhenti:** `Ctrl+C` pertama = berhenti **setelah game yang sedang berjalan selesai** (bot tetap main sampai layar hasil, lalu browser ditutup sebelum host menekan Main lagi; kalau tidak ada game berjalan, langsung berhenti). `Ctrl+C` kedua = paksa berhenti sekarang. Di dashboard: tombol `Berhenti setelah game selesai` (bisa dibatalkan dengan `Batalkan berhenti`) dan `Paksa berhenti sekarang`. Kalau layar hasil tidak pernah datang, runner berhenti paksa setelah 2 jam. Dalam mode `--headful`, menutup jendela sebuah akun menghentikan akun itu saja (tidak dibuka ulang).

Tambahkan `--dashboard [port]` (bawaan 6262) untuk memantau dan mengendalikan semua akun di browser: buka `http://127.0.0.1:6262`. Lihat [Dashboard](#dashboard).

Runner menjalankan guest lebih dulu, host terakhir (jeda 2 detik). Log tiap akun tampil di terminal dengan warna berbeda. Jika halaman crash atau tertutup, runner membuka ulang; jika gagal membuka situs, ia mencoba lagi dengan jeda yang makin lama; jika tidak ada event lebih dari `timing.watchdogMs`, halaman dimuat ulang ke `/`.

## Dashboard

`--dashboard [port]` membuka server kecil di `127.0.0.1` (diperbarui tiap ~2 dtk):

Dua halaman: **Pantau** dan **Pengaturan** (tab di kanan atas).

- **Bar atas:** status kesehatan sekilas (`Semua berjalan` / `N akun perlu perhatian` / `N akun bermasalah` / `Runner tidak terjangkau`), akun online, uptime. Di bawahnya info meja: giliran siapa, ronde (dan sisa ronde di mode Ronde), room, mode, tingkat, tempo (bila terbaca), status Krisis, fase, Kas Negara, umur snapshot (diberi tanda bila lebih dari 30 dtk).
- **Spanduk:** akun bermasalah (browser tidak online, error dalam 3 menit terakhir, pemain asing), pengaturan yang menunggu diterapkan, dan runner yang akan berhenti setelah game.
- **Lintasan akun:** semua akun sebagai stasiun di satu jalur. Akun Arena (pintar) diberi cincin biru, akun yang sedang giliran diisi kuning, oranye = perlu perhatian (dijeda, perlu restart, diam lebih dari 5 menit saat game jalan), merah = bermasalah. Klik untuk lompat ke kartu akun.
- **Klasemen:** urut kekayaan bersih, selisih ke pemimpin, kas, aset, utang, posisi, kartu simpanan, lencana giliran/Lapas/bangkrut/AFK/Auto/putus/bot dijeda/bukan akunmu. Baris akun pintar disorot.
- **Papan:** 48 petak dengan warna provinsi, bingkai warna pemilik, kotak kecil = level bangunan, arsir = digadai, token pemain di posisinya (giliran sekarang disorot), dadu terakhir dan keputusan yang ditunggu di tengah.
- **Kejadian & log:** log game (bila state game memuatnya) plus log bot semua akun, terbaru di atas; bisa disaring ke peringatan & error saja.
- **Ringkasan sesi:** game selesai, kemenangan, naik level, level rata-rata & tertinggi.
- **Kartu per akun:** akun pintar paling depan. Mode/peran, level & pangkat, masalah aktif, status bot, keputusan + alasan terakhir, insight, posisi kini, game/menang sesi ini, rata-rata peringkat, game terakhir, screenshot (klik untuk ukuran penuh; hanya diambil selama tab dashboard terbuka), log terakhir (bisa dilipat). Level dibaca dari teks kartu profil game (`Level N, <pangkat>`) saat akun di beranda/`/online`, tiap 20 dtk; tidak ada klik atau API.
- **Riwayat:** dari semua rekaman `.runner-logs` (dimuat di latar saat start): game hari ini, menang, total, win rate, rata-rata peringkat, game/jam (median jeda antar game, jeda > 90 mnt diabaikan), perkiraan waktu ke level berikutnya (butuh ≥1 kenaikan level teramati), dan kisi menang/main per hari (7 hari terakhir). Rekaman lama tanpa `standings` dihitung sebagai game tanpa peringkat. Tombol **Unduh CSV** (per akun per hari).
- **Peringatan:** judul tab menampilkan jumlah akun bermasalah. **Aktifkan notifikasi** = notifikasi browser sekali per masalah serius baru (error, browser mati, pemain asing, akun diam lama); pilihan disimpan di browser.
- **Kejadian & log:** saring per akun dan/atau hanya peringatan & error.

Data meja diambil dari snapshot ringkas yang dikirim bot (`status.table`, dari state game yang sudah dibersihkan dari seed/rng, paling sering tiap 1,5 dtk dan hanya bila berubah). Semua akun melihat meja yang sama; dashboard memakai snapshot terbaru.

**Kontrol** (per akun dan untuk semua akun). Ini hanya mengendalikan runner/loop bot; dashboard **tidak** pernah melakukan aksi di game.

| Tombol                                                | Efek                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `Jeda bot`                                            | Loop bot berhenti, browser tetap terbuka. Bertahan saat halaman dimuat ulang atau browser restart |
| `Lanjutkan bot`                                       | Loop bot jalan lagi                                                                               |
| `Muat ulang halaman`                                  | Membuka ulang beranda game                                                                        |
| `Restart`                                             | Menutup dan membuka ulang browser akun itu (seperti pemulihan crash)                              |
| `Berhenti setelah game selesai` / `Batalkan berhenti` | Sama dengan `Ctrl+C` pertama: tunggu game selesai lalu berhenti                                   |
| `Paksa berhenti sekarang`                             | Sama dengan `Ctrl+C` kedua (ada konfirmasi)                                                       |

**Pengaturan** (panel lipat di bawah tombol kontrol) mengubah `runner.config.json` tanpa mengedit file:

- Room (untuk host): akses (hanya `Privat`/`Teman` dari dashboard), mode Survival/Ronde, batas ronde (saat Ronde), tingkat, modal awal, maks. pemain, tempo, peta, malam penghargaan, atur room menurut pencapaian.
- Per akun: mode (`Normal`, `Arena (pintar)`, `Grinding XP`) dan host (tepat satu). `Pemenang (grind)` muncul bila ada akun grind.
- `Minimal pemain untuk mulai` (`timing.minStartPlayers`).

`Simpan` memvalidasi persis seperti saat runner start; bila salah, pesan tampil di panel dan file tidak diubah. Bila valid, file ditulis atomik (field lain dipertahankan): mode per akun disimpan di `accountModes`, `mode` = mode terbanyak, `smartAccounts` = akun arena. Perubahan **tidak pernah** diterapkan di tengah game dan tidak mengganggu akun lain: akun yang config-nya berubah diberi lencana `perlu restart`. Tombol `Terapkan (setelah game selesai)` me-restart **hanya akun yang berubah**, di antara game; kalau game sedang berjalan, penerapan ditunda sampai layar hasil (`game_over`). Pemulihan crash/watchdog tetap memakai config lama. Ganti host = semua akun berubah, jadi semuanya di-restart dan host baru membuat room baru.

Bot yang dijeda tidak bermain; bila terlalu lama, game bisa menganggap akun itu AFK dan menyalakan Autopilot.

**Keamanan:** server hanya mendengarkan `127.0.0.1`. Setiap POST wajib membawa token acak per-run di header `x-w62-token` (token ditanam di halaman dashboard), tanpa header CORS, sehingga situs lain yang kamu buka tidak bisa mengirim perintah ke runner. Jangan meneruskan port dashboard ke jaringan lain.

## Headless, headful, dan helper `npm run accounts`

- **Headless** (`"headless": true`, bawaan): browser tiap akun jalan tanpa jendela. Kamu tidak perlu "masuk" ke sana; pantau lewat `--dashboard` atau log terminal. Login tersimpan di `.runner-profiles/<nick>`.
- **Headful** (`"headless": false` atau flag `--headful`): jendela tiap akun terlihat, berguna untuk debug.
- Helper `scripts/accounts.sh` (`npm run accounts -- <perintah>`): `login-all`, `login <nick>`, `logout <nick>` (hapus profil), `status` (= `doctor`), `start` (= `run --dashboard`). Panduan langkah demi langkah: [panduan-8-akun.md](panduan-8-akun.md).

## Rekaman sesi

Setiap `run` menulis `.runner-logs/sesi-<waktu>.jsonl` (satu baris JSON per event): log tiap akun, keputusan bot beserta alasannya, snapshot meja sekali per giliran, dan event `game_over` beserta peringkatnya. Isinya hanya data yang juga terlihat pemain. File ini dipakai untuk menganalisis kekalahan dan menyetel strategi. Folder ini ada di `.gitignore`; jangan dibagikan ke publik karena memuat nick akunmu.

## Field `runner.config.json`

Bentuknya sama dengan konfigurasi extension, ditambah:

| Field           | Arti                                                                                                                                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lowGraphics`   | `true` (bawaan): browser runner memakai grafis **Ringan** game (tanpa bayangan/antialias, resolusi 1x, lingkungan diam), ±30% CPU lebih hemat per akun. `false` = grafis normal                                                                                                                 |
| `headless`      | `true` (bawaan) tanpa jendela; `--headful` menimpa                                                                                                                                                                                                                                              |
| `accounts`      | 2 sampai 8 nick milikmu yang ikut main (roster; tiap akun dijalankan); tidak boleh melebihi `room.maxPlayers`                                                                                                                                                                                   |
| `knownAccounts` | opsional: nick milikmu lain yang boleh ada di room tanpa menjeda bot (tidak dijalankan, tidak diundang)                                                                                                                                                                                         |
| `hostName`      | nick host; akun ini jadi `host`, sisanya `guest`                                                                                                                                                                                                                                                |
| `winnerName`    | akun pemenang untuk mode `grind`                                                                                                                                                                                                                                                                |
| `mode`          | `grind` (Grinding XP), `arena` (Arena pintar), atau `normal` (lawan biasa setara Autopilot, tanpa kirim uang)                                                                                                                                                                                   |
| `smartAccounts` | opsional: nick dari `accounts` yang main `arena` (policy pintar) walau `mode` = `grind`/`normal`; tidak boleh berisi `winnerName` (grind)                                                                                                                                                       |
| `roster`        | opsional: subset `accounts` yang dijalankan & diundang (centang "Ikut main" di dashboard). Akun lain di `accounts` tetap dianggap akun sendiri oleh pengaman. Nama di sini = **nama profil**; nick asli dibaca otomatis dari kartu profil game (boleh berganti, termasuk karakter tak terlihat) |
| `accountModes`  | opsional: `{ nick: mode }` per akun, mengalahkan `smartAccounts` dan `mode` (ditulis oleh panel Pengaturan dashboard)                                                                                                                                                                           |
| `room`          | `access` (`privat`/`teman`), `mode`, `difficulty`, `startingCash` (5/10/15), `maxPlayers` (4/6/8), `map`, `awards`, `autoByAchievement`                                                                                                                                                         |
| `achievements`  | `enabled`, `targets` (id pencapaian; kosong = otomatis)                                                                                                                                                                                                                                         |
| `strategy`      | `riskTolerance` 0 sampai 1, `reserveRounds`, `lendInterest`, `usePinjol`                                                                                                                                                                                                                        |
| `chat`          | `enabled`, `stickers`, `quickPhrases`, `customPhrases`                                                                                                                                                                                                                                          |
| `timing`        | `tickMs`, `actionDelayMs` [min, maks], `buildDelayPerTileMs`, `watchdogMs`, `minStartPlayers`, `inviteRetryMs`, `rematchDelayMs` [min, maks]                                                                                                                                                    |
| `debug`         | log lebih rinci                                                                                                                                                                                                                                                                                 |

`myName` dan `role` diisi otomatis per akun.

### Mulai & main lagi tanpa meninggalkan akun

Disarankan `timing.minStartPlayers` = jumlah akun (mis. `8`). Alurnya:

- **Ruang tunggu:** host mengundang akun yang belum masuk tiap `inviteRetryMs` dan baru `Mulai main` setelah semua hadir. Bila ada akun rusak, setelah `watchdogMs` di ruang tunggu host tetap mulai dengan yang hadir (≥ 2) dan menulis siapa yang hilang.
- **Game selesai:** hanya host yang menekan `Main lagi`, dan hanya bila semua akun ada di room, terhubung, dan tidak AFK, lalu menunggu jeda acak `timing.rematchDelayMs` (default 5–20 dtk) agar akun tidak bergerak serentak. Dengan peluang `room.recreateChance` (0–1, default 0,3; 0 = mati) host justru `Keluar` setelah jeda itu, membuat room baru, dan mengundang ulang semua akun. Guest menerima undangan dengan jeda acak 0,5–4 dtk. Ada yang hilang: tunggu `inviteRetryMs` × 3; lalu `Main lagi` bila hadir ≥ `minStartPlayers`, selain itu host `Keluar`, membuat room baru, dan mengundang semua akun lagi. Guest menunggu di layar akhir dan menerima undangan host ke room baru.
- **Room gagal diatur:** host kembali ke beranda setelah 60 dtk dan membuat room baru.
- Hanya **host** yang perlu berteman dengan tiap akun guest (undangan dikirim lewat daftar teman host).

## Kenapa tetap jalan saat Mac dipakai untuk hal lain?

Tiap akun berjalan di jendela Chromium sendiri (biasanya headless), terpisah dari Chrome yang kamu pakai sehari-hari. Runner mematikan pelambatan timer latar belakang (`--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows`), jadi bot tidak ikut melambat ketika jendela tertutup aplikasi lain atau layar dikunci. Yang tetap perlu: komputer tidak tidur (lihat bagian berikut) dan koneksi internet stabil.

## Hemat CPU dan panas

Diukur di MacBook Pro M5 Pro, per akun di beranda game:

| Setelan                                | CPU per akun | Catatan                                     |
| -------------------------------------- | ------------ | ------------------------------------------- |
| Grafis bawaan game                     | ±19%         | render 3D 60 fps walau tidak ada yang lihat |
| `lowGraphics` (bawaan sejak versi ini) | ±13%         | setelan Grafis "Ringan" milik game          |
| Screenshot dashboard                   | +±1%         | hanya saat tab dashboard terbuka            |

Tips lain: tutup tab dashboard kalau tidak dipantau, pakai `tempo: kilat` (game lebih cepat selesai), dan biarkan MacBook di permukaan keras/terbuka. Runner tidak membatasi frame rate game karena bisa mengganggu pembacaan jarum kocok.

## Mencegah komputer tidur

Saat komputer tidur, browser berhenti, koneksi ke game putus, dan akun dianggap AFK. Layar boleh mati; yang tidak boleh tidur adalah sistemnya. Cara paling mudah: bungkus perintah runner, sehingga pencegah tidur otomatis berhenti saat runner berhenti (`Ctrl+C`).

| OS      | Perintah                                                                                        |
| ------- | ----------------------------------------------------------------------------------------------- |
| macOS   | `caffeinate -i npm run accounts -- start`                                                       |
| Linux   | `systemd-inhibit --what=idle:sleep --why=warga62 npm run accounts -- start`                     |
| Windows | lihat di bawah (pakai `npm run runner -- run --config runner.config.json --dashboard` langsung) |

### macOS

- `caffeinate -i` mencegah sistem tidur saat idle; layar tetap boleh mati. Tambah `-d` kalau layar juga harus menyala, `-s` kalau mau tetap jalan hanya saat tercolok charger.
- Alternatif permanen: System Settings → Battery/Energy → Options → aktifkan **Prevent automatic sleeping when the display is off** (saat tercolok daya).
- **Menutup lid MacBook tetap membuat Mac tidur**, walau `caffeinate` jalan, kecuali mode clamshell (charger + monitor eksternal + keyboard/mouse). Biarkan lid terbuka, cukup redupkan layar atau kunci layar (Ctrl+Cmd+Q): mengunci layar tidak menghentikan bot.
- Cek apa yang menahan tidur: `pmset -g assertions`.

### Linux (systemd: Ubuntu, Fedora, Debian, dst.)

- `systemd-inhibit` seperti tabel di atas. Untuk laptop yang lid-nya ditutup, tambahkan `handle-lid-switch`: `--what=idle:sleep:handle-lid-switch`.
- GNOME: Settings → Power → **Automatic Suspend** = Off. Server tanpa GUI: biasanya tidak tidur; cek dengan `systemctl status sleep.target`.
- Runner headless bisa jalan di server/VPS Linux tanpa layar. Login tetap butuh layar sekali: jalankan `login` di komputer dengan GUI, lalu salin folder `.runner-profiles/<nick>` ke server (folder ini berisi cookie login, kirim lewat `scp`, jangan lewat layanan publik).

### Windows

- `scripts/accounts.sh` butuh bash (Git Bash atau WSL). Tanpa bash, pakai perintah runner langsung: `npm run runner -- login --account <nick>`, `npm run runner -- doctor`, `npm run runner -- run --config runner.config.json --dashboard`.
- Matikan sleep saat tercolok daya (PowerShell/CMD): `powercfg /change standby-timeout-ac 0`. Kembalikan nanti, misalnya `powercfg /change standby-timeout-ac 30`.
- Atau Settings → System → Power & battery → Screen and sleep → "When plugged in, put my device to sleep after" = **Never**. Lid laptop: Control Panel → Power Options → "Choose what closing the lid does" → **Do nothing**.
- Microsoft PowerToys punya fitur **Awake** kalau mau tombol on/off sementara.

## Masalah umum

- `dist/bot.js belum ada`: jalankan `npm run build`.
- Sesi kedaluwarsa (bot berhenti di halaman login): jalankan `login --account <nick>` lagi.
- Playwright belum terpasang: `npm ci` lalu `npx playwright install chromium`.
