# Playwright runner

Runner membuka satu browser Chromium terpisah untuk tiap akun (profil sendiri-sendiri) dan menjalankan bot yang sama dengan extension. Cocok untuk menjalankan 2 sampai 8 akun sekaligus tanpa jendela terbuka.

**Dengan `--dashboard`, bot tidak langsung jalan.** Buka dashboard, atur akun di **Pengaturan**, lalu tekan **Mulai bot**: jumlah jendela = jumlah akun yang dicentang "Ikut main". Tambahkan `--now` untuk langsung menjalankan bot seperti dulu.

Preset di Pengaturan → Akun:

| Preset          | Hasil                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Semua akun bot  | Semua akun dicentang dan dijalankan bot (satu jendela per akun)                                                              |
| 1 bot jadi host | Hanya akun bot yang dicentang dan menjadi host: membuat room tanpa mengundang, mulai saat `Minimal pemain untuk mulai` hadir |
| 1 bot jadi tamu | Hanya akun bot yang dicentang; host dipindah ke akun yang kamu mainkan manual. Bot menunggu undangan dari host itu           |

Akun yang tidak dicentang ditandai **Main manual**: tetap dianggap akun milikmu oleh pengaman, jadi boleh ada di room. Dashboard tetap menganalisa semua pemain di meja (kekayaan, peluang juara, AFK/Auto/putus, kejadian), termasuk yang dimainkan manual. Jangan login akun bot di browser lain selama runner jalan: game menolak sesi ganda.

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

Tambahkan `--headful` untuk melihat jendela browser. **Berhenti:** `Ctrl+C` pertama = berhenti **setelah game yang sedang berjalan selesai** (bot tetap main sampai layar hasil, lalu browser ditutup sebelum host menekan Main lagi; kalau tidak ada game berjalan, langsung berhenti). `Ctrl+C` kedua = paksa berhenti sekarang. Di dashboard: `Hentikan bot setelah game selesai` / `Hentikan bot sekarang` menutup browser bot tapi dashboard tetap jalan (ganti pengaturan lalu `Mulai bot` lagi); `Tutup runner & dashboard` sama dengan `Ctrl+C`. Kalau layar hasil tidak pernah datang, runner berhenti paksa setelah 2 jam. Dalam mode `--headful`, menutup jendela sebuah akun menghentikan akun itu saja (tidak dibuka ulang).

Tambahkan `--dashboard [port]` (bawaan 6262) untuk memantau dan mengendalikan semua akun di browser: buka `http://127.0.0.1:6262`. Lihat [Dashboard](#dashboard).

Runner menjalankan guest lebih dulu, host terakhir (jeda 2 detik). Log tiap akun tampil di terminal dengan warna berbeda. Jika halaman crash atau tertutup, runner membuka ulang; jika gagal membuka situs, ia mencoba lagi dengan jeda yang makin lama; jika tidak ada event lebih dari `timing.watchdogMs`, halaman dimuat ulang ke `/`.

## Dashboard

`--dashboard [port]` membuka server kecil di `127.0.0.1` (bawaan 6262). Halamannya aplikasi React + [shadcn/ui](https://ui.shadcn.com)
di `src/dashboard/`, dibangun oleh `npm run build` ke `dist/dashboard/` dan disajikan apa adanya oleh
`src/runner/dashboard.js` (paket React/Vite/Tailwind hanya `devDependencies`; runner tidak bertambah dependency).
Belum di-build = halaman penjelasan, API tetap jalan.

```bash
npm ci && npm run build          # bangun bot + extension + dashboard
W62_SKIP_DASHBOARD=1 npm run build   # lewati dashboard (build bot cepat)
```

Data diambil dengan polling: `/api/state` tiap 2 dtk, `/api/history` tiap 30 dtk (3 dtk selagi rekaman dimuat),
`/api/profiles` & `/api/achievements` tiap 10 dtk; polling berhenti saat tab tersembunyi. Tema terang/gelap ikut sistem
(tombol bulan/matahari di bar atas, disimpan di browser). Navigasi di sidebar (bisa diciutkan, `Ctrl/⌘+B`):

- **Bar atas (semua halaman):** kesehatan sekilas (`Semua akun berjalan` / `N akun perlu perhatian` / `N akun bermasalah` /
  `Runner tidak terjangkau`), lama runner aktif, tombol notifikasi browser, tema, dan menu **Kontrol runner** (semua akun).
- **Spanduk (semua halaman):** runner offline, akan berhenti setelah game (+ `Batalkan berhenti`), akun bermasalah
  (browser tidak online, error dalam 3 menit terakhir, pemain asing; tautan ke akunnya), pengaturan menunggu diterapkan
  (+ `Terapkan`), data meja lebih dari 30 dtk.
- **Ringkasan:** KPI (akun online + kemenangan sesi, game hari ini, win rate total & per mode, persentase kalahkan Negara),
  status semua akun (giliran ditandai), grafik win rate & rata-rata peringkat per mode per hari, lintasan kekayaan bersih
  game berjalan (per ronde sejak dashboard dibuka), level & XP tiap akun (+ kenaikan sesi ini).
- **Akun:** tabel semua akun (status, mode, peran `host`/`utama`/`pendukung`/`kejar Negara`, level, XP, pencapaian, game sesi);
  pilih satu untuk detail: kontrol `Jeda bot`/`Lanjutkan bot`, `Muat ulang`, `Restart` (konfirmasi), screenshot (klik untuk
  ukuran penuh; hanya diambil selama dashboard terbuka), status bot, keputusan + alasan, insight, posisi kini, statistik
  sesi, tab **Misi & statistik** (Kerja Bakti dengan progres, statistik profil, per peta/tingkat), **Riwayat match**
  (dari profil game), **Log** (log terakhir + pencapaian terbaru).
- **Meja:** pemain (nick di game + label profil + id pemain, kekayaan, selisih ke pemimpin, **peluang juara & kalah**,
  kas, nilai aset & jumlah kota, utang, piutang, provinsi lengkap, posisi, kartu simpanan, lencana
  giliran/Lapas/lewati/bangkrut/AFK/Auto/putus/bot dijeda/bukan akunmu; Negara ikut diperingkat di mode Ronde), papan 48 petak (bingkai =
  pemilik, `P1–P12` = provinsi, garis kecil = level bangunan, pudar = digadai, token pemain; arahkan kursor untuk detail),
  insight bot per akun (sikap, risiko sewa, posisi terhadap Kas Negara, pemimpin, catatan & strategi, tabel lawan), urutan
  giliran, Kas Negara, gaji & biaya (tol, parkir, denda, jaminan), setelan room (tempo, akses, kursi), pinjaman,
  kejadian game (disusun dari perubahan state antar snapshot, 30 terakhir), klasemen akhir
  (di layar hasil), ruang tunggu (terhubung/AFK, host) dan peringatan pemain asing.
- **Pencapaian:** rencana game berikutnya (fokus, setelan room, yang harus manual, catatan), setelan **Target** (akun utama,
  Kejar kalahkan Negara + peluang, statistik di atas Negara) via `POST /api/achieve`, dan matriks akun × semua pencapaian
  (✓ = selesai dengan tanggal, x/y = progres) dengan pencarian, saringan kategori, `Belum selesai`, kolom akun utama
  disorot, dan baris yang bisa dibuka untuk deskripsi/syarat/XP/cara (otomatis atau manual).
- **Riwayat & log:** riwayat lintas sesi dari semua rekaman `.runner-logs` (game & menang hari ini, total, win rate,
  rata-rata peringkat, game/jam = median jeda antar game, perkiraan ke level berikutnya), kisi menang/main per hari
  (10 hari terakhir), **Unduh CSV** (per akun per hari), dan penampil log semua akun (saring per akun, hanya peringatan &
  error, cari teks).
- **Pengaturan:** lihat di bawah.
- **Peringatan:** judul tab menampilkan jumlah akun bermasalah. Tombol lonceng = notifikasi browser sekali per masalah
  serius baru (error, browser mati, pemain asing, akun diam lama); pilihan disimpan di browser.

Data meja diambil dari snapshot ringkas yang dikirim bot (`status.table`, dari state game yang sudah dibersihkan dari seed/rng, paling sering tiap 1,5 dtk dan hanya bila berubah). AFK/Auto/terputus dan setelan room dibaca dari data room yang juga dipakai layar game. Semua akun melihat meja yang sama; dashboard memakai snapshot terbaru.

**Peluang juara** adalah perkiraan sederhana, bukan prediksi: bobot tiap pemain = (kekayaan bersih ÷ kekayaan pemimpin)^k, dengan k naik dari 1 di awal game ke 5 di ronde terakhir. Di layar hasil, pemenang = 100%.

**Kontrol** (per akun di halaman Akun, untuk semua akun di menu `Kontrol runner`). Ini hanya mengendalikan runner/loop bot; dashboard **tidak** pernah melakukan aksi di game.

| Tombol                                                    | Efek                                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `Jeda bot`                                                | Loop bot berhenti, browser tetap terbuka. Bertahan saat halaman dimuat ulang atau browser restart |
| `Lanjutkan bot`                                           | Loop bot jalan lagi                                                                               |
| `Muat ulang` / `Muat ulang halaman game`                  | Membuka ulang beranda game                                                                        |
| `Restart` / `Restart browser…`                            | Menutup dan membuka ulang browser akun itu (seperti pemulihan crash; ada konfirmasi)              |
| `Mulai bot`                                               | Menjalankan akun yang dicentang "Ikut main" (muncul saat bot belum/tidak jalan)                   |
| `Hentikan bot setelah game selesai` / `Batalkan berhenti` | Tunggu game selesai, lalu tutup browser bot; dashboard tetap jalan                                |
| `Hentikan bot sekarang`                                   | Tutup browser bot sekarang; dashboard tetap jalan (ada konfirmasi)                                |
| `Tutup runner & dashboard`                                | Sama dengan `Ctrl+C` kedua (ada konfirmasi)                                                       |

**Pengaturan** (halaman sendiri) mengubah `runner.config.json` tanpa mengedit file:

- Room (untuk host): akses (hanya `Privat`/`Teman` dari dashboard), mode Survival/Ronde, batas ronde (saat Ronde), tingkat, modal awal, maks. pemain, tempo, peta, malam penghargaan, atur room menurut pencapaian.
- Preset akun: `Semua akun bot`, `1 bot jadi host`, `1 bot jadi tamu` (lihat [Jalankan](#3-jalankan)).
- `Tampilkan jendela browser bot` (`headless`): nyala = jendela Chromium terlihat dan screenshot dashboard dimatikan (screenshot berkala membuat jendela berkedip); mati = tanpa jendela, pantau lewat screenshot. Berlaku saat `Mulai bot` atau restart akun. Flag `--headful` selalu menampilkan jendela.
- Per akun: ikut main (roster, 1 sampai 8), mode (`Arena`, `Pencapaian`, `Grinding XP`, `Normal`; akun tidak dicentang = `Main manual`) dan host (tepat satu; boleh akun manual). `Pemenang (grinding)` muncul bila ada akun grind.
- `Minimal pemain untuk mulai` (`timing.minStartPlayers`, 2 sampai Maks. pemain room; pemain manual ikut dihitung).

`Simpan` memvalidasi persis seperti saat runner start; bila salah, pesan tampil di panel dan file tidak diubah. Bila valid, file ditulis atomik (field lain dipertahankan): mode per akun disimpan di `accountModes`, `mode` = mode terbanyak, `smartAccounts` = akun arena. Saat bot dihentikan, pengaturan yang disimpan langsung dipakai pada `Mulai bot` berikutnya. Saat bot jalan, perubahan **tidak pernah** diterapkan di tengah game dan tidak mengganggu akun lain: akun yang config-nya berubah diberi status `perlu restart`. Tombol `Terapkan` (spanduk, atau bar Simpan) me-restart **hanya akun yang berubah**, di antara game; kalau game sedang berjalan, penerapan ditunda sampai layar hasil (`game_over`). Pemulihan crash/watchdog tetap memakai config lama. Ganti host = semua akun berubah, jadi semuanya di-restart dan host baru membuat room baru.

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

| Field               | Arti                                                                                                                                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lowGraphics`       | `true` (bawaan): browser runner memakai grafis **Ringan** game (tanpa bayangan/antialias, resolusi 1x, lingkungan diam), ±30% CPU lebih hemat per akun. `false` = grafis normal                                                                                                                 |
| `headless`          | `true` (bawaan) tanpa jendela; bisa diubah di Pengaturan dashboard; `--headful` menimpa                                                                                                                                                                                                         |
| `accounts`          | nick milikmu (akun bot dan akun yang dimainkan manual); dijalankan semua bila `roster` tidak ada                                                                                                                                                                                                |
| `knownAccounts`     | opsional: nick milikmu lain yang boleh ada di room tanpa menjeda bot (tidak dijalankan, tidak diundang)                                                                                                                                                                                         |
| `hostName`          | nick host; akun ini jadi `host`, sisanya `guest`                                                                                                                                                                                                                                                |
| `winnerName`        | akun pemenang untuk mode `grind`                                                                                                                                                                                                                                                                |
| `mode`              | `grind` (Grinding XP), `arena` (Arena pintar), atau `normal` (lawan biasa setara Autopilot, tanpa kirim uang)                                                                                                                                                                                   |
| `smartAccounts`     | opsional: nick dari `accounts` yang main `arena` (policy pintar) walau `mode` = `grind`/`normal`; tidak boleh berisi `winnerName` (grind)                                                                                                                                                       |
| `roster`            | opsional: subset `accounts` yang dijalankan & diundang (centang "Ikut main" di dashboard). Akun lain di `accounts` tetap dianggap akun sendiri oleh pengaman. Nama di sini = **nama profil**; nick asli dibaca otomatis dari kartu profil game (boleh berganti, termasuk karakter tak terlihat) |
| `accountModes`      | opsional: `{ nick: mode }` per akun, mengalahkan `smartAccounts` dan `mode` (ditulis oleh panel Pengaturan dashboard)                                                                                                                                                                           |
| `room`              | `access` (`privat`/`teman`), `mode`, `difficulty`, `startingCash` (5/10/15), `maxPlayers` (4/6/8), `map`, `awards`, `autoByAchievement`                                                                                                                                                         |
| `achievements`      | `enabled`, `targets` (id pencapaian; kosong = otomatis)                                                                                                                                                                                                                                         |
| `strategy`          | `riskTolerance` 0 sampai 1, `reserveRounds`, `lendInterest`, `usePinjol`                                                                                                                                                                                                                        |
| `chat`              | `enabled`, `stickers`, `quickPhrases`, `customPhrases`                                                                                                                                                                                                                                          |
| `timing`            | `tickMs`, `actionDelayMs` [min, maks], `buildDelayPerTileMs`, `watchdogMs`, `minStartPlayers`, `inviteRetryMs`, `rematchDelayMs` [min, maks]                                                                                                                                                    |
| `achieveTarget`     | mode `achieve` (Kejar Pencapaian): akun utama yang pencapaiannya dikejar; wajib ikut main dan bermode `achieve`. Akun `achieve` lain = support                                                                                                                                                  |
| `beatNegaraAccount` | akun bermode `arena` yang per game diundi untuk "Kejar kalahkan Negara" (biaya ke Kas Negara dihitung 2×); kosong = mati                                                                                                                                                                        |
| `beatNegaraChance`  | peluang undian per game, 0 sampai 1 (bawaan 0,35)                                                                                                                                                                                                                                               |
| `debug`             | log lebih rinci                                                                                                                                                                                                                                                                                 |

`myName`, `role`, dan `achieveRole` (`main` untuk `achieveTarget`, `support` untuk akun achieve lain) diisi otomatis per akun.

### Mode Kejar Pencapaian & Kejar kalahkan Negara

Setiap `game_over` (sekali per game) runner menghitung rencana game berikutnya:

- **achieve:** `planAchieveRun` dari pencapaian yang sudah dicap di profil `achieveTarget` terbaru → fokus pencapaian,
  setelan room (peta, mode, ronde, tingkat, modal, penghargaan; akses tetap dari `room.access`) dan flag `{main, support}`.
  Host memasang setelan room itu; bila berbeda dari game sebelumnya host membuat room baru (Main lagi memakai setelan lama).
- **beatNegara:** undian `Math.random() < beatNegaraChance` untuk `beatNegaraAccount`; bila kena, akun itu main dengan flag
  `beatNegara` di game berikutnya. Game yang kena dicatat (`game_over.beatNegara`, `GET /api/profiles` → `beatLog`).

Target & Kejar Negara bisa diganti dari dashboard (`POST /api/achieve`) tanpa restart; berlaku mulai game berikutnya.

Profil (`profile`) dan pencapaian (`achievement`) terbaru tiap akun disimpan di `.runner-logs/profiles.json` (bertahan saat
runner di-restart), bersama nomor game rencana.

### API JSON dashboard

Semua `GET` tanpa token; `POST` wajib header `x-w62-token`.

| Endpoint                                | Isi                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/state`                        | status semua akun, meja (`table`, lihat snapshot), feed log                                                                                                                                                                                                                                                                |
| `GET /api/history`                      | ringkasan riwayat lintas sesi                                                                                                                                                                                                                                                                                              |
| `GET /api/config`                       | `runner.config.json` + `nicks`                                                                                                                                                                                                                                                                                             |
| `GET /api/achievements`                 | `{ target, targetName, plan: {gameIndex, focus[], room, manual[], notes[], at}\|null, catalog: [{id, name, category, description, xp, automatable, note, focus, manual, accounts: {label: {done, progress, total, date, xp}\|null}}] }`                                                                                    |
| `GET /api/profiles`                     | `{ config: {achieveTarget, beatNegaraAccount, beatNegaraChance}, beatLog: [{ts, gameIndex, nick}], accounts: [{nick, name, at, level, job, xp, xpNext, xpTotal, missions[], stats, history[], achievementsDone, achievementsTotal, recent[], beatNegara: {games, judged, above, active: {games, judged, above}}\|null}] }` |
| `POST /api/config`                      | isian Pengaturan (lihat di atas), juga menerima `achieveTarget`, `beatNegaraAccount`, `beatNegaraChance`                                                                                                                                                                                                                   |
| `POST /api/achieve`                     | hanya `{achieveTarget?, beatNegaraAccount?, beatNegaraChance?}` → `{ok, errors[]}`                                                                                                                                                                                                                                         |
| `POST /api/control/<nick\|semua>/<cmd>` | kontrol runner/bot                                                                                                                                                                                                                                                                                                         |

`beatNegara.above` = game selesai dengan peringkat di atas Negara (nama "Negara" dikenali walau ditulis huruf mirip);
bila Negara tidak ada di peringkat, kekayaan bersih akun dibandingkan Kas Negara akhir. `judged` = game yang bisa dinilai.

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

| OS      | Perintah                                                                                           |
| ------- | -------------------------------------------------------------------------------------------------- |
| macOS   | `caffeinate -i npm run runner -- run --dashboard` (atau `caffeinate -i npm run accounts -- start`) |
| Linux   | `systemd-inhibit --what=idle:sleep --why=warga62 npm run accounts -- start`                        |
| Windows | lihat di bawah (pakai `npm run runner -- run --config runner.config.json --dashboard` langsung)    |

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
