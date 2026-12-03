# Chrome extension

Extension ini menjalankan bot langsung di tab `https://mainwarga62.id` pada Chrome milikmu. Cocok kalau kamu ingin mengawasi permainan sambil jalan.

> **Gunakan dengan bijak.** Hanya untuk akun milikmu sendiri di room **Privat** atau **Teman**. Jangan dipakai di room publik.

## 1. Dapatkan extension

### Opsi A: dari file zip (paling mudah)

1. Unduh `warga62-autoplay-extension-v<versi>.zip` dari halaman Releases di GitHub, atau buat sendiri dengan `npm run build` (hasilnya ada di folder `dist/`).
2. Ekstrak zip ke sebuah folder tetap, misalnya `~/warga62-extension`. Jangan hapus folder ini setelah dipasang.

### Opsi B: build dari sumber

```bash
npm ci
npm run build
```

Folder siap pakai ada di `dist/extension/`.

## 2. Pasang di Chrome (macOS, Windows, Linux)

1. Buka `chrome://extensions`.
2. Nyalakan **Developer mode** (pojok kanan atas).
3. Klik **Load unpacked** lalu pilih folder hasil ekstrak (atau `dist/extension`).
4. Klik ikon puzzle di toolbar Chrome, lalu **pin** "Warga +62 Autoplay".

Setelah memperbarui kode atau menimpa folder dengan versi baru, klik tombol muat ulang pada kartu extension di `chrome://extensions`.

## 3. Pakai

Satu profil Chrome = satu akun game. Untuk 2 sampai 8 akun, buat satu profil Chrome per akun (menu profil di pojok kanan atas Chrome), login ke akun masing-masing, dan pasang extension di tiap profil.

1. Buka **Pengaturan lengkap** (dari popup). Di tab **Akun** isi:
   - nick akun di browser ini,
   - peran: **Host** untuk satu browser pembuat room, **Guest** untuk sisanya,
   - **Daftar akun milikmu**: semua nick milikmu (maks. 30). Ini pengaman: bot dijeda bila ada pemain di luar daftar
     ini. Hapus nick lama yang sudah tidak dipakai dengan tombol `x`.
   - **Akun yang ikut main**: centang akun yang main di sesi ini (maks. sama dengan **Maks. pemain** di tab Room,
     termasuk dirimu). Host hanya mengundang dan menunggu akun yang dicentang. Nick sendiri, host, dan pemenang
     selalu ikut. Bila kurang dari 3 akun muncul catatan: papan peringkat hanya menghitung game ≥10 ronde dengan ≥3
     pemain.
   - nick host, dan nick pemenang untuk mode Grinding XP.
2. Pilih **Mode** (Grinding XP, Arena pintar, atau Normal), atur **Aturan room**, **Strategi**, dan lainnya. Tekan **Simpan**.
3. Buka `https://mainwarga62.id` di tab biasa.
4. Klik ikon extension lalu tombol **MULAI**. Badge berubah menjadi `ON`.
5. Ulangi di profil Chrome lain. Host membuat room dan mengundang akunmu yang lain; guest menerima undangan hanya dari nick host.

Popup menampilkan status (state, handler, ronde, fase, kas), pilihan cepat peran dan mode, serta 20 baris log terakhir.
Bila ada pemain yang belum terdaftar, bot dijeda dan popup menawarkan **Semua pemain ini akun saya**: nama itu hanya
ditambahkan ke **Daftar akun milikmu** (bukan ke Akun yang ikut main), nama yang ditambahkan ditampilkan, dan bisa
dibatalkan dengan **Batalkan**. Log lengkap, ekspor log, impor/ekspor konfigurasi, dan reset ada di halaman pengaturan.

## Mode Kejar Pencapaian & Kejar kalahkan Negara

- **Kejar Pencapaian** (`achieve`): pilih mode ini di **semua** browser dan isi **Akun target pencapaian** yang sama.
  Browser akun target = `main`, sisanya `support`. Setiap game selesai, extension (bridge) menghitung rencana game
  berikutnya dari profil akun ini (dibaca otomatis dari halaman `/profil`): fokus pencapaian, setelan room (host
  memasangnya; akses tetap dari tab Room) dan flag main/support. Ganti target berlaku mulai game berikutnya.
- **Kejar kalahkan Negara**: isi nick akun bermode Arena pintar dan peluangnya (0–1, bawaan 0,35). Per game diundi;
  bila kena, akun itu menghitung biaya ke Kas Negara 2× di game berikutnya.
- Rencana disimpan di `chrome.storage.local` (`w62.plan`, `w62.profile`).

## Catatan

- Tab game harus tetap terbuka. Bot tidak bergantung pada visibilitas tab: timer berjalan lewat Web Worker (tidak
  di-throttle Chrome di tab latar) dan service worker MV3 hanya dipakai untuk badge, jadi tidak masalah bila ia tidur.
  Matikan **Memory Saver** untuk `mainwarga62.id` (Settings → Performance → "Always keep these sites active") supaya
  tab tidak dibuang. Di Mac, cegah sistem tidur dengan `caffeinate -i` selama bot jalan (mis. `caffeinate -i` di
  Terminal, `Ctrl+C` untuk berhenti); layar boleh mati, lid jangan ditutup. Untuk latar belakang penuh, pakai
  [runner Playwright](runner.md).
- Pengaturan disimpan di `chrome.storage.local`, status di `chrome.storage.session`. Tidak ada data yang dikirim ke server lain; extension hanya punya izin untuk `mainwarga62.id`.
- Kalau bot macet, tekan **BERHENTI** lalu **MULAI** lagi, atau muat ulang tab game.
