# Changelog

Semua perubahan penting pada proyek ini dicatat di berkas ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/), dan proyek ini memakai [Semantic Versioning](https://semver.org/lang/id/).

## [2.14.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.13.0...v2.14.0) (2026-12-05)


### Features

* **grind:** feeder tidak bangkrut/kabur sebelum ronde 5, ronde feed diacak per akun ([#71](https://github.com/ilramdhan/warga62-autoplay/issues/71)) ([68b9841](https://github.com/ilramdhan/warga62-autoplay/commit/68b984181cdf42acf2c03921bc8d4f6bd422706a))


### Bug Fixes

* **engine:** watchdog di tengah game memuat ulang room setelah 60 dtk ([#69](https://github.com/ilramdhan/warga62-autoplay/issues/69)) ([de13b70](https://github.com/ilramdhan/warga62-autoplay/commit/de13b705f65fd0da285b15d1309e3c8ce367c331))

## [2.13.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.12.0...v2.13.0) (2026-12-03)


### Features

* **dashboard:** Mulai/Hentikan bot, preset akun, perbaikan simpan Pengaturan ([#60](https://github.com/ilramdhan/warga62-autoplay/issues/60)) ([7c48f77](https://github.com/ilramdhan/warga62-autoplay/commit/7c48f776ea75ccc8d489cc280f2d42ad4b555509))
* **dashboard:** preset 1 bot jadi host / jadi tamu ([#62](https://github.com/ilramdhan/warga62-autoplay/issues/62)) ([39b815b](https://github.com/ilramdhan/warga62-autoplay/commit/39b815be5bfeb47a9660275f52adf1f30bc1be8d))
* **dashboard:** sakelar tampilkan jendela browser; tanpa screenshot saat jendela tampil ([#64](https://github.com/ilramdhan/warga62-autoplay/issues/64)) ([b9ba30b](https://github.com/ilramdhan/warga62-autoplay/commit/b9ba30bca248e1b3ef9d3157e0cf53114c1a7f91))


### Bug Fixes

* **dashboard:** target pencapaian tidak kembali ke nilai lama; ganti mode akun Kejar Negara tidak ditolak ([#66](https://github.com/ilramdhan/warga62-autoplay/issues/66)) ([e4c1790](https://github.com/ilramdhan/warga62-autoplay/commit/e4c17909c8b013169138d7de1e2a773b2055181f))
* **host-plan:** kursi room mode achieve tidak lagi terpotong ke 4 ([#67](https://github.com/ilramdhan/warga62-autoplay/issues/67)) ([b884856](https://github.com/ilramdhan/warga62-autoplay/commit/b884856cb3bdad8eeb3fd42b773f0ddad89eba8e))
* **runner:** satu browser per akun; cegah pengawas ganda (ProcessSingleton) ([#65](https://github.com/ilramdhan/warga62-autoplay/issues/65)) ([357eb86](https://github.com/ilramdhan/warga62-autoplay/commit/357eb866da94e3155ec3b4df17303ab878047792))

## [2.12.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.11.1...v2.12.0) (2026-12-03)


### Features

* **dashboard:** nick asli + id pemain, peluang juara, host dimainkan manual ([#58](https://github.com/ilramdhan/warga62-autoplay/issues/58)) ([5c81057](https://github.com/ilramdhan/warga62-autoplay/commit/5c8105770c3eb49124ea24a6df5f9b158ad1c98d))

## [2.11.1](https://github.com/ilramdhan/warga62-autoplay/compare/v2.11.0...v2.11.1) (2026-12-03)


### Bug Fixes

* **dashboard:** isi AFK/Auto/terputus, tempo, akses, gaji, dan kejadian game di Meja ([#56](https://github.com/ilramdhan/warga62-autoplay/issues/56)) ([3b4ef98](https://github.com/ilramdhan/warga62-autoplay/commit/3b4ef982eb95711ef210c633bb4a908d1f41bb43))

## [2.11.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.10.2...v2.11.0) (2026-12-03)


### Features

* **dashboard:** level akun, statistik & riwayat lintas sesi, notifikasi, filter log, CSV ([#50](https://github.com/ilramdhan/warga62-autoplay/issues/50)) ([0008e8c](https://github.com/ilramdhan/warga62-autoplay/commit/0008e8c20431797927183291c1fb3d3d4a29c0e1))
* mode Kejar Pencapaian, kejar kalahkan Negara, profil akun, dashboard React ([#54](https://github.com/ilramdhan/warga62-autoplay/issues/54)) ([64633fe](https://github.com/ilramdhan/warga62-autoplay/commit/64633feed8a711c689e452973553eb72f1efb6de))
* **runner:** nick dibaca otomatis dari game, pilih akun ikut main di dashboard ([#53](https://github.com/ilramdhan/warga62-autoplay/issues/53)) ([6f6d48a](https://github.com/ilramdhan/warga62-autoplay/commit/6f6d48a1bf4a148406413824bd3ae4339f986a07))


### Bug Fixes

* **upgrade:** bot akhirnya membangun + tuning smart segala medan ([#51](https://github.com/ilramdhan/warga62-autoplay/issues/51)) ([3a51943](https://github.com/ilramdhan/warga62-autoplay/commit/3a519430be20fa0fe283a431b0b251f7aadf6098))

## [2.10.2](https://github.com/ilramdhan/warga62-autoplay/compare/v2.10.1...v2.10.2) (2026-12-01)


### Bug Fixes

* **lobby:** undang ulang cepat setelah room dibuat ulang, host utama keluar bila room pindah pemilik ([#48](https://github.com/ilramdhan/warga62-autoplay/issues/48)) ([e777c9f](https://github.com/ilramdhan/warga62-autoplay/commit/e777c9fb78bb3072457af3679240e1d28db9e476))

## [2.10.1](https://github.com/ilramdhan/warga62-autoplay/compare/v2.10.0...v2.10.1) (2026-11-30)


### Bug Fixes

* **endgame:** host bukan pemilik keluar, guest ikut keluar saat host pergi ([#47](https://github.com/ilramdhan/warga62-autoplay/issues/47)) ([2aed434](https://github.com/ilramdhan/warga62-autoplay/commit/2aed4340b69aaa25fb96cdf891fa9608523d20dd))
* **lobby:** jangan loop pulang-rejoin saat host bukan pemilik room ([#45](https://github.com/ilramdhan/warga62-autoplay/issues/45)) ([58a3d5e](https://github.com/ilramdhan/warga62-autoplay/commit/58a3d5edf55b51c758a7000f5e09474a52baf9fc))

## [2.10.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.9.0...v2.10.0) (2026-11-30)


### Features

* **endgame:** jeda acak Main lagi dan buat ulang room secara acak ([#43](https://github.com/ilramdhan/warga62-autoplay/issues/43)) ([5404b8b](https://github.com/ilramdhan/warga62-autoplay/commit/5404b8ba356f9074c0da59102436f3cd2127b597))
* **runner:** catat net worth semua pemain di game_over ([#42](https://github.com/ilramdhan/warga62-autoplay/issues/42)) ([cfcac7b](https://github.com/ilramdhan/warga62-autoplay/commit/cfcac7b0d0119a7b5adef8f2dfd0dd5f77f24dee))

## [2.9.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.8.0...v2.9.0) (2026-11-29)


### Features

* **runner:** desain ulang dashboard + screenshot README ([#36](https://github.com/ilramdhan/warga62-autoplay/issues/36)) ([feaaaa1](https://github.com/ilramdhan/warga62-autoplay/commit/feaaaa121a64098ffca1d0bde52c1c082cd55b19))
* **strategy:** smart membangun di provinsi belum lengkap dengan cadangan 35% ([#40](https://github.com/ilramdhan/warga62-autoplay/issues/40)) ([faf979e](https://github.com/ilramdhan/warga62-autoplay/commit/faf979ebb02214a84dd3f119f5b28636177de030))


### Bug Fixes

* jangan tinggalkan game berjalan saat koneksi putus; kembali ke meja ([#39](https://github.com/ilramdhan/warga62-autoplay/issues/39)) ([c8e6df9](https://github.com/ilramdhan/warga62-autoplay/commit/c8e6df9feefc5bf80333db00e55346b3de2e15ee))
* **runner:** route kontrol dashboard terima perintah camelCase ([#41](https://github.com/ilramdhan/warga62-autoplay/issues/41)) ([fb31713](https://github.com/ilramdhan/warga62-autoplay/commit/fb3171327cba8626833405f3afae6af807195b40))


### Performance Improvements

* **runner:** pakai grafis Ringan bawaan game di browser headless ([#38](https://github.com/ilramdhan/warga62-autoplay/issues/38)) ([9913e7c](https://github.com/ilramdhan/warga62-autoplay/commit/9913e7c37e7f5deccf20a2f480e51bf44fe30aac))

## [2.8.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.7.0...v2.8.0) (2026-11-29)


### Features

* **runner:** panel Pengaturan + berhenti setelah game selesai ([#35](https://github.com/ilramdhan/warga62-autoplay/issues/35)) ([16a1f84](https://github.com/ilramdhan/warga62-autoplay/commit/16a1f84da4f64ceaa4f0907629a9e5161ca2149c))
* **runner:** rekam sesi ke .runner-logs/*.jsonl untuk analisis & tuning ([#34](https://github.com/ilramdhan/warga62-autoplay/issues/34)) ([07abc61](https://github.com/ilramdhan/warga62-autoplay/commit/07abc616ccf8dd8e2d22bf6aca502594553f1a53))


### Bug Fixes

* **runner:** pakai Chromium penuh saat run supaya cookie login tidak terhapus ([#31](https://github.com/ilramdhan/warga62-autoplay/issues/31)) ([1df5a2a](https://github.com/ilramdhan/warga62-autoplay/commit/1df5a2a5ce8139a97999a03c1187dbd0957b80fe))

## [2.7.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.6.0...v2.7.0) (2026-11-29)


### Features

* **runner:** dashboard v2 (papan, pemain, log gabungan) + kontrol jeda/restart ([#29](https://github.com/ilramdhan/warga62-autoplay/issues/29)) ([012c8e3](https://github.com/ilramdhan/warga62-autoplay/commit/012c8e3d1a06090d138ec294e96e3992888c49a7))

## [2.6.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.5.0...v2.6.0) (2026-11-29)


### Features

* main lagi hanya bila semua akun siap, room baru bila ada yang hilang ([#26](https://github.com/ilramdhan/warga62-autoplay/issues/26)) ([2b235b3](https://github.com/ilramdhan/warga62-autoplay/commit/2b235b32696fca62986faac02b1bed3100b64f9d))
* mode normal (lawan biasa setara Autopilot, tanpa kolusi) + rekomendasi room ([#27](https://github.com/ilramdhan/warga62-autoplay/issues/27)) ([f07c4cd](https://github.com/ilramdhan/warga62-autoplay/commit/f07c4cd1ea2514b84d8832de9ab105993b410f24))

## [2.5.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.4.0...v2.5.0) (2026-11-29)


### Features

* **runner:** smartAccounts, dashboard pemantau, helper login + fitur room settings ([#24](https://github.com/ilramdhan/warga62-autoplay/issues/24)) ([2781830](https://github.com/ilramdhan/warga62-autoplay/commit/278183053f75c51d30b43e04cf6d86d1f53832cf))

## [2.4.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.3.0...v2.4.0) (2026-11-28)


### Features

* aturan main sama persis dengan game, mulai otomatis, strategi dinamis ([#21](https://github.com/ilramdhan/warga62-autoplay/issues/21)) ([3865930](https://github.com/ilramdhan/warga62-autoplay/commit/38659305148773852b8265f3fd53a1c0de7cc8ca))
* simulator aturan game + fine-tune strategi dari hasil sweep ([#23](https://github.com/ilramdhan/warga62-autoplay/issues/23)) ([35fbc40](https://github.com/ilramdhan/warga62-autoplay/commit/35fbc40adaf0c73038680e7a89b16a9c7a70701c))

## [2.3.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.2.1...v2.3.0) (2026-11-24)


### Features

* strategi sesuai aturan resmi, pinjaman aman, engine lebih tahan, UI/UX & tooling ([#17](https://github.com/ilramdhan/warga62-autoplay/issues/17)) ([cda1bd1](https://github.com/ilramdhan/warga62-autoplay/commit/cda1bd114bf0478dbe5259ec7df0dd020cf5c368))

## [2.2.1](https://github.com/ilramdhan/warga62-autoplay/compare/v2.2.0...v2.2.1) (2026-11-12)


### Bug Fixes

* **arena:** beli kota pertama provinsi, tetap bangun saat cadangan membengkak ([9346ef6](https://github.com/ilramdhan/warga62-autoplay/commit/9346ef68c5c613944a9f698f2814877ef6dfd59a))
* host undang otomatis (scope modal Undang teman, bukan BODY) ([ef6c523](https://github.com/ilramdhan/warga62-autoplay/commit/ef6c523670bab78b3c61e78c10fd2f9e90bd1f2f))
* host undang otomatis (scope modal Undang teman, bukan BODY) ([f09fb55](https://github.com/ilramdhan/warga62-autoplay/commit/f09fb556af9b38c0cf7449429cc87bb9bb92bbfd))
* kirim uang tidak macet (re-fetch Tambah + verifikasi pilih via aria-pressed) ([51b0d78](https://github.com/ilramdhan/warga62-autoplay/commit/51b0d78f4d21bf5c70f01c8dbea864eaed7288f7))

## [2.2.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.5...v2.2.0) (2026-11-12)


### Features

* aktifkan bot di tengah game tanpa mengetik semua nick ([92c3f98](https://github.com/ilramdhan/warga62-autoplay/commit/92c3f98218a9e3a9229c7b89cac026f10179c61d))
* **arena:** strategi pintar fokus bangun, likuiditas, dan pinjaman ([dffa399](https://github.com/ilramdhan/warga62-autoplay/commit/dffa399178fe9eddf5a347a9edd669b4219bbfa4))


### Bug Fixes

* Joki Dadu dipakai, modal kirim uang tidak macet, monitor strategi ([853816b](https://github.com/ilramdhan/warga62-autoplay/commit/853816b6019fb6066ca1b6416d2fef573724ed1d))
* regresi undang, terima undangan, dan kirim uang ([be03812](https://github.com/ilramdhan/warga62-autoplay/commit/be03812b1ed1712eae3b1e07e7c4e96b6dd111b7))

## [2.1.5](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.4...v2.1.5) (2026-11-12)


### Bug Fixes

* **lobby:** deteksi kehadiran dari daftar pemain, bukan teks body ([290e2a9](https://github.com/ilramdhan/warga62-autoplay/commit/290e2a905553b528cd8ad6d47a93256ec73ace1d))

## [2.1.4](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.3...v2.1.4) (2026-11-12)


### Bug Fixes

* role selalu tersimpan di popup; default grind = Survival cepat ([d52b1f5](https://github.com/ilramdhan/warga62-autoplay/commit/d52b1f50d5474632773e8ca4c59147af3050cefb))

## [2.1.3](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.2...v2.1.3) (2026-11-12)


### Bug Fixes

* **lobby:** tunggu daftar teman termuat sebelum mengundang (race) ([953072c](https://github.com/ilramdhan/warga62-autoplay/commit/953072c6eee528c54d36631e07689691b1de8573))

## [2.1.2](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.1...v2.1.2) (2026-11-12)


### Bug Fixes

* **lobby:** label "N ronde" untuk Batas ronde; retry invite 20s ([317f678](https://github.com/ilramdhan/warga62-autoplay/commit/317f6785ea2410727fd5c07f648115d5b70dfdc8))

## [2.1.1](https://github.com/ilramdhan/warga62-autoplay/compare/v2.1.0...v2.1.1) (2026-11-12)


### Bug Fixes

* **lobby:** atur room via label radio, bukan button; klik Selesai andal ([98ddd71](https://github.com/ilramdhan/warga62-autoplay/commit/98ddd7190a8e36dcc52161f9fbe161f0d2e80b2e))

## [2.1.0](https://github.com/ilramdhan/warga62-autoplay/compare/v2.0.0...v2.1.0) (2026-11-12)


### Features

* bot auto-play Warga +62 (extension + runner + strategi) ([e726ed7](https://github.com/ilramdhan/warga62-autoplay/commit/e726ed73c0dac45e542c05ad417758b12868af8c))


### Bug Fixes

* sambungkan perencana pencapaian & cegah loop Gali Lubang ([f863854](https://github.com/ilramdhan/warga62-autoplay/commit/f863854fd9b329cbf2a6da91081af279fa17fa98))

## [Unreleased]

Belum ada perubahan.

## [2.0.0]

Chrome extension (MV3), runner Playwright, dan mesin strategi.

### Added

- Chrome extension MV3 dengan popup dan halaman opsi. Bot berjalan di halaman game.
- Runner Playwright (`warga62-runner`) dengan satu profil browser per akun.
- Mesin strategi untuk mode grind (satu pemenang) dan mode arena (setiap akun bermain untuk diri sendiri).
- Planner pencapaian yang memilih preset room.
- Pembatasan room hanya ke Privat dan Teman.

### Changed

- Dibangun ulang dari userscript Tampermonkey menjadi modul ES yang dipakai bersama oleh extension dan runner, lalu dibundel dengan esbuild.

## [1.5.0]

### Added

- Penanganan layar kartu pilihan (choice cards).

## [1.4.0]

### Added

- Fitur Joki Dadu.

## [1.3.0]

### Added

- Kirim seluruh uang sebelum melempar dadu.
- Penanganan pembayaran tol.

## [1.2.0]

### Fixed

- Perbaikan tautan Main Online.

## [1.1.0]

### Added

- Penanganan gadai dan kebangkrutan.
- Penanganan layar akhir permainan.
- Watchdog untuk mendeteksi bot yang macet.

## [1.0.0]

### Added

- Alur dasar permainan otomatis.
