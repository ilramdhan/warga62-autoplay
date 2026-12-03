<p align="center">
  <img src="docs/images/banner.png" alt="Warga +62 Autoplay — bot auto-play" width="100%" />
</p>

# Warga +62 Autoplay

[![CI](https://github.com/ilramdhan/warga62-autoplay/actions/workflows/ci.yml/badge.svg)](https://github.com/ilramdhan/warga62-autoplay/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ilramdhan/warga62-autoplay)](https://github.com/ilramdhan/warga62-autoplay/releases)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-blue)
![Node 20+](https://img.shields.io/badge/node-%3E%3D20-green)
![License MIT](https://img.shields.io/badge/license-MIT-lightgrey)

Bot auto-play untuk **[Warga +62](https://mainwarga62.id)**, game monopoli satir Indonesia. Bot ini mengurus satu pertandingan penuh: membuat room, mengundang akun-akunmu, mengocok dadu tepat di zona ★ Perfect, mengambil keputusan beli/bangun/gadai/pinjam, hingga memulai game berikutnya.

> [!WARNING]
> **Gunakan dengan bijak.** Proyek ini tidak berafiliasi dengan developer Warga +62. Bot bisa melanggar ketentuan game dan berisiko membuat akun diblokir, dan risiko itu ditanggung sendiri. Dukung developernya: game ini dibuat oleh developer indie dan dibiayai donasi. Baca [docs/responsible-use.md](docs/responsible-use.md) dan [DISCLAIMER.md](DISCLAIMER.md) (penafian lengkap: tidak berafiliasi, risiko ditanggung pengguna, tanpa jaminan, privasi, dan permintaan dari developer game).

## Daftar isi

- [Fitur](#fitur)
- [Tampilan](#tampilan)
- [Mulai cepat](#mulai-cepat)
- [Dokumentasi](#dokumentasi)
- [Struktur](#struktur)
- [Kontribusi](#kontribusi)

## Fitur

### Mode bermain

| Mode             | Untuk apa                           | Cara kerja                                                                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Grinding XP**  | Mengumpulkan XP & menang cepat      | Satu akun ditetapkan sebagai pemenang. Akun lain (pengumpan) mengirim kasnya ke pemenang, tidak membeli, lalu bangkrut sehingga game selesai cepat dan langsung diulang. Bawaan: Survival cepat.                                                                                                  |
| **Arena pintar** | Semua akun main untuk menang        | Tiap akun bermain sendiri-sendiri tanpa kerja sama: menjaga cadangan kas dari risiko sewa, melengkapi provinsi lalu membangun, ambil alih hanya untuk melengkapi/menggagalkan provinsi, pinjaman/Pinjol saat Gali Lubang. Mendukung semua tingkat (Santai–Krismon), Survival & Ronde, dan Krisis. |
| **Normal**       | Lawan biasa untuk meja akun sendiri | Setara Autopilot game: beli bila sisa kas ≥ Rp2 jt, bangun bila ≥ Rp4 jt, kocok Biasa, tanpa ambil alih. Tidak mengirim/meminjamkan uang dan tidak memperlakukan akun sendiri secara khusus. Cocok sebagai 7 lawan untuk 1 akun Arena pintar.                                                     |

Mode bisa diganti di tengah pertandingan. Penjelasan lengkap heuristiknya ada di [docs/strategy.md](docs/strategy.md).

### Otomatisasi permainan

- **Kocok ★ Perfect**: membaca posisi jarum di setiap frame dan melepas tepat di zona Perfect, tidak bergantung ukuran layar.
- **Semua modal ditangani**: kartu Takdir/Musibah/Krisis, kartu pilihan, gerbang tol, pengadilan, Lapas, bangun saat gajian, ambil alih, tukar tanah, permintaan uang, layar akhir (`Lewati N/M` → `Lanjut` → `Mulai lagi`).
- **Kartu simpanan**: Joki Dadu (ubah satu dadu bila hasilnya lebih baik), Pengacara, Orang Dalam, Voucher Tol, Flash Sale, Restu Ibu, dan lainnya dipakai sesuai situasi.
- **Keuangan**: kirim/minta uang, gadai & tebus gadai, bayar jaminan, bayar utang lebih awal, Gali Lubang (jual bangunan → gadai → pinjaman pemain → Pinjol → bangkrut hanya bila tak ada jalan lain), serta menawarkan pinjaman dengan bunga 0/10/25/50%.

### Room & undangan

- **Buat & atur room otomatis** lewat tombol _Atur_: akses, mode, batas ronde, tingkat, modal, jumlah pemain, peta, malam penghargaan.
- **Undang akun sendiri**: host membuka _Undang teman_, menunggu daftar teman termuat, lalu mengundang akun di daftarmu yang belum hadir. Guest menerima undangan hanya dari host.
- **Mulai otomatis** setelah semua akun hadir (atau setelah jendela undangan lewat).
- **Gabung di tengah game**: nyalakan bot kapan saja; cukup isi nick sendiri. Bot berhenti bila ada pemain yang bukan akunmu.

### Monitor & kontrol

- **Popup**: tombol MULAI/BERHENTI, status (handler, ronde, fase, kas), peran & mode, ringkasan lawan, dan log terakhir.
- **Monitor strategi**: posisi kas & cadangan, sikap bot (agresif/seimbang/bertahan), strategi yang sedang dipakai, kondisi tiap lawan (kas, kota, bangunan, provinsi, ancaman sewa, gaya main, tren), dan 15 keputusan terakhir beserta alasannya.
- **Perencana pencapaian** (opsional): memilih aturan room & perilaku untuk mengejar pencapaian di halaman Profil.
- **Chat & stiker** (opsional) di room sendiri.

### Dashboard runner

- **Mulai bot dari dashboard**: runner dengan `--dashboard` tidak langsung membuka browser. Pilih preset di Pengaturan (_Semua akun bot_, _1 bot jadi host_, _1 bot jadi tamu_), lalu tekan **Mulai bot**. Jumlah jendela = jumlah akun yang dicentang. **Hentikan bot** menutup browser bot tanpa menutup dashboard.
- **Main bareng manual**: satu akun dijalankan bot (mis. Arena pintar), akun lain kamu mainkan sendiri dari browser/HP. Host boleh bot atau akun manual. Dashboard tetap menganalisa semua pemain di meja.
- **Meja live**: nick di game + label profil + id pemain, perkiraan **peluang juara & kalah** tiap pemain (Negara ikut dihitung di mode Ronde), lencana AFK/Auto/putus/Lapas, kejadian game (beli, ambil alih, bangun, gadai, pinjaman, bangkrut, lewat START), pinjaman, gaji & biaya, setelan room.
- **Tahan banting**: watchdog, pemulihan error, penanganan AFK, modal macet ditutup otomatis.

### Dua cara menjalankan

- **Extension Chrome** (juga browser berbasis Chromium): popup kecil dan halaman Pengaturan.
- **Runner Playwright**: banyak akun sekaligus di latar belakang, tetap jalan walau jendela tertutup atau kamu memakai komputer untuk hal lain.

## Tampilan

> Tangkapan layar memakai data contoh (`npm run screenshots`).

### Runner: dashboard & terminal

**Dashboard runner** (`--dashboard`, `http://127.0.0.1:6262`): kesehatan semua akun sekilas, akun bermasalah muncul paling atas, win rate & peringkat per mode, kekayaan bersih game berjalan, level & XP.

<img src="docs/images/dashboard.png" alt="Dashboard runner: ringkasan status akun, win rate per mode, kekayaan bersih, level dan XP" />

**Meja**: peluang juara & kalah, AFK/Auto/putus, id pemain, papan, insight bot, pinjaman, dan kejadian game.

<img src="docs/images/dashboard-meja.png" alt="Halaman Meja: tabel pemain dengan peluang juara, papan, insight bot, pinjaman, dan kejadian game" />

<table>
  <tr>
    <td width="62%" valign="top">
      <b>Pengaturan</b>: preset akun, mode tiap akun, host, aturan room. Disimpan ke <code>runner.config.json</code>, diterapkan di antara game.<br /><br />
      <img src="docs/images/dashboard-preset.png" alt="Pengaturan akun dengan preset 1 bot jadi tamu: satu akun bot Arena, akun lain main manual" />
    </td>
    <td valign="top">
      <b>Di ponsel</b> (390 px)<br /><br />
      <img src="docs/images/dashboard-mobile.png" alt="Dashboard runner di layar ponsel" />
    </td>
  </tr>
</table>

**Terminal** saat runner jalan headless (contoh sintetis):

<img src="docs/images/runner-terminal.png" alt="Contoh keluaran terminal runner headless dengan 8 akun" />

### Extension

<table>
  <tr>
    <td width="34%" valign="top">
      <b>Popup</b><br />
      Mulai/berhenti, status, peran & mode, ringkasan lawan, log.<br /><br />
      <img src="docs/images/popup.png" alt="Popup extension" />
    </td>
    <td valign="top">
      <b>Monitor strategi</b><br />
      Posisi saya, strategi saat ini, kondisi lawan, keputusan terakhir.<br /><br />
      <img src="docs/images/options-monitor.png" alt="Tab Monitor" />
    </td>
  </tr>
</table>

<details>
<summary><b>Halaman Pengaturan (klik untuk melihat semua tab)</b></summary>

| Tab                                                                                                                              | Isi                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Akun** — nick akun ini, peran, daftar akunmu, host, pemenang<br /><img src="docs/images/options-akun.png" alt="Tab Akun" />    | **Mode** — Grinding XP atau Arena pintar<br /><img src="docs/images/options-mode.png" alt="Tab Mode" />               |
| **Aturan room** — preset yang diterapkan host lewat _Atur_<br /><img src="docs/images/options-room.png" alt="Tab Aturan room" /> | **Pencapaian** — target pencapaian (opsional)<br /><img src="docs/images/options-capaian.png" alt="Tab Pencapaian" /> |
| **Strategi** — toleransi risiko, cadangan, bunga, Pinjol<br /><img src="docs/images/options-strategi.png" alt="Tab Strategi" />  | **Log** — riwayat log bot<br /><img src="docs/images/options-log.png" alt="Tab Log" />                                |

</details>

## Mulai cepat

### Opsi A: Extension Chrome

1. Unduh `warga62-autoplay-extension-v*.zip` dari [Releases](https://github.com/ilramdhan/warga62-autoplay/releases) (atau `npm run build`), lalu ekstrak.
2. Buka `chrome://extensions`, nyalakan **Developer mode**, klik **Load unpacked**, lalu pilih folder hasil ekstrak.
3. Ulangi di setiap profil Chrome. Satu profil berisi satu akun.
4. Klik ikon extension: isi **Nick saya**, pilih **Peran** (Host/Guest) dan **Mode**. Nick sendiri, host, dan pemenang otomatis ikut terdaftar sebagai akunmu; akun lain bisa ditambah di **Pengaturan lengkap**.
5. Buka mainwarga62.id di setiap profil, lalu tekan **MULAI** di popup. Mulai dari akun guest, baru host.

> Chrome menghentikan halaman yang di-minimize atau berada di tab belakang. Letakkan tiap jendela game di desktop terpisah dan jangan di-minimize, atau pakai Opsi B. Lihat [docs/troubleshooting.md](docs/troubleshooting.md).

Detail: [docs/extension.md](docs/extension.md)

### Opsi B: Runner Playwright (direkomendasikan untuk jalan di latar belakang)

```bash
git clone https://github.com/ilramdhan/warga62-autoplay.git
cd warga62-autoplay
npm ci
npx playwright install chromium
npm run build
cp src/runner/runner.config.example.json runner.config.json   # lalu edit nick akun
npm run accounts -- login-all                                # login manual sekali per akun (Cmd+Q tiap selesai)
npm run accounts -- status                                   # cek semua profil
caffeinate -i npm run accounts -- start                      # dashboard http://127.0.0.1:6262, Mac tidak tidur
```

Buka dashboard, pilih preset di **Pengaturan**, lalu tekan **Mulai bot**. Satu akun bisa main mode pintar sementara sisanya Grinding XP atau Normal (lawan biasa setara Autopilot, tanpa kirim uang), atau kamu mainkan sendiri secara manual. Linux/Windows: lihat [cara mencegah komputer tidur](docs/runner.md#mencegah-komputer-tidur).

Detail: [docs/runner.md](docs/runner.md). Pemula dengan banyak akun: [docs/panduan-8-akun.md](docs/panduan-8-akun.md) (`npm run accounts`).

## Dokumentasi

| Dokumen                                            | Isi                                   |
| -------------------------------------------------- | ------------------------------------- |
| [docs/architecture.md](docs/architecture.md)       | Arsitektur & kontrak modul            |
| [docs/strategy.md](docs/strategy.md)               | Cara bot mengambil keputusan          |
| [docs/achievements.md](docs/achievements.md)       | Pencapaian yang bisa diotomatisasi    |
| [docs/ui-labels.md](docs/ui-labels.md)             | Label tombol & fakta DOM game         |
| [docs/handlers.md](docs/handlers.md)               | Daftar handler modal                  |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Masalah umum                          |
| [docs/responsible-use.md](docs/responsible-use.md) | Gunakan dengan bijak                  |
| [CLAUDE.md](CLAUDE.md)                             | Konteks proyek untuk AI & kontributor |

## Struktur

```text
src/core/        logika bot (dipakai extension & runner)
  handlers/      satu file per situasi layar
  strategy/      keputusan: grind, smart, risk, planner, insight (monitor)
  state/         baca state game & data turunan
  data/          data papan, kartu, pencapaian
src/extension/   Chrome extension MV3 (popup, options, bridge)
src/runner/      CLI Playwright
scripts/         build, validasi, ikon, screenshot
test/            node:test
docs/            dokumentasi & gambar
```

## Kontribusi

Lihat [CONTRIBUTING.md](CONTRIBUTING.md). Modal baru yang belum ditangani? Buka issue **New game modal** dan sertakan teks modal serta baris log `[W62]`. Semua kontribusi wajib mematuhi [aturan integritas](.claude/rules/game-integrity.md).

## Penafian

Proyek independen, tidak berafiliasi dengan developer Warga +62. Disediakan "sebagaimana adanya" tanpa jaminan; seluruh
risiko pemakaian (termasuk sanksi akun) ditanggung pengguna. Pemilik game yang keberatan dapat menghubungi lewat
[Issues](https://github.com/ilramdhan/warga62-autoplay/issues). Selengkapnya: [DISCLAIMER.md](DISCLAIMER.md).

## Lisensi

[MIT](LICENSE) © 2026 ilramdhan
