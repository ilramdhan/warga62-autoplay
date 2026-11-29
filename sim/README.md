# Simulator Warga +62

Port aturan game (bundle publik mainwarga62.id, 28 Nov 2026) untuk menguji strategi bot tanpa menyentuh game asli.
`data/rules.json` dan `data/cards.json` = data papan, tingkat, dan 116 kartu persis dari game.

```bash
npm run sim:quick            # sampel kecil
npm run sim -- --games 200   # sweep penuh: tingkat × modal × mode × 2–8 pemain × campuran lawan × varian bot
npm run sim -- --normal --games 300  # meja nyata: 1 smart vs (n−1) normal, semua tingkat × modal × mode × 4/6/8 pemain
```

Hasil: `sim/out/report.md` (dan `results.json`). Tiap konfigurasi dimainkan dua kali dengan seed sama: kursi `me` =
bot, lalu `me` = Autopilot game sebagai baseline. Laporan memuat uji χ² peluang kembar dan dadu tunggal.

Disarankan dijalankan di mesin cloud (mis. sesi Claude Code di claude.ai/code): sweep penuh memakai semua core.
