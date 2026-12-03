# Pemecahan masalah

## Extension atau panel tidak berjalan

- Pastikan **Developer mode** aktif di `chrome://extensions`.
- Muat folder `dist/extension/` hasil `npm run build` dengan **Load unpacked**.
- Klik **Reload** pada extension di `chrome://extensions`, lalu muat ulang tab game dengan **Cmd+R** (Mac) atau **Ctrl+R** (Windows/Linux).

## Game berhenti saat tab tidak terlihat atau diminimalkan

Chrome memperlambat timer di tab yang tidak terlihat, sehingga bot ikut melambat atau berhenti. Ada dua pilihan:

- Gunakan runner Playwright, yang berjalan di jendela browser sendiri.
- Gunakan desktop macOS terpisah dan biarkan jendela Chrome tetap terlihat. Jalankan Chrome dengan flag berikut:

```bash
open -na "Google Chrome" --args --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows
```

Flag ini hanya mengatur throttling browser. Flag ini tidak menyembunyikan apa pun dari game.

## Bot macet di modal

1. Buka DevTools (Cmd+Option+I di Mac, Ctrl+Shift+I di Windows/Linux), lalu buka tab **Console**.
2. Filter dengan teks `[W62]`.
3. Salin baris log yang muncul, dan ambil screenshot modal.
4. Buka issue [Modal game baru](https://github.com/ilramdhan/warga62-autoplay/issues/new?template=new_game_modal.yml) dan isi formulirnya.

## Undangan tidak diterima

- Akun harus sudah berteman di dalam game.
- Akun penerima harus sedang online.
- Nama host di konfigurasi (`hostName`) harus sama persis dengan nama akun host.

## Dua host bentrok di profil Chrome yang sama

Satu profil browser hanya boleh menjalankan satu peran, yaitu host atau guest. Buat profil Chrome terpisah untuk setiap akun.

## Mengaktifkan bot di tengah game

Bot boleh dinyalakan kapan saja, termasuk setelah game dimulai, dan mode (Grinding XP ↔ Arena pintar) boleh diganti
di tengah pertandingan: keputusan berikutnya langsung memakai mode baru.

- Guest cukup isi **nick sendiri** di popup. Nick sendiri, host, dan pemenang otomatis masuk daftar akun.
- Bila ada pemain lain di game yang belum terdaftar, bot **dijeda** (bot hanya main melawan akun milikmu sendiri).
  Popup menampilkan nama-namanya; klik **Semua pemain ini akun saya** bila memang semuanya akunmu.

## Runner: akun terlihat logout, profil terkunci, atau dashboard kosong

- Semua akun terlihat logout padahal sudah login (runner versi ≤ 2.7): runner lama memakai `chrome-headless-shell` yang menghapus cookie profil. Perbarui (`git pull && npm run build`), lalu login ulang tiap akun.
- Akun terlihat logout: `npm run accounts -- login <nick>`, login lagi, lalu keluar dengan **Cmd+Q** (bukan hanya tutup jendela).
- `ProcessSingleton`/profil sedang dipakai: pastikan Chromium login sebelumnya benar-benar sudah keluar, lalu jalankan ulang.
- Dashboard terbuka tapi tidak ada browser bot: memang begitu sejak runner versi terbaru. Pilih akun di **Pengaturan**, lalu tekan **Mulai bot** (atau jalankan dengan `--now`).
- Preset atau tombol baru tidak muncul di dashboard: build lama. Jalankan `git pull && npm run build`, restart runner, lalu muat ulang tab dashboard (Cmd+Shift+R).
- Bot tetap membuat room padahal ingin jadi tamu: host masih akun bot. Pilih preset **1 bot jadi tamu** atau pilih akun manual di kolom Host.
- Jendela Chromium bot berkedip terus: versi lama mengambil screenshot berkala juga saat jendela tampil. Perbarui (`git pull && npm run build`); kini screenshot dimatikan bila jendela tampil.
- Dashboard tidak memuat gambar: tunggu beberapa detik (screenshot baru diambil setelah tab dashboard dibuka) dan pastikan runner dijalankan dengan `--dashboard`. Port lain: `--dashboard 7000`.
- Error `smartAccounts`: nick harus ada di `accounts` dan tidak boleh sama dengan `winnerName` di mode grind.
