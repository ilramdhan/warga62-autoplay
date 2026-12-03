# Strategi bot

Lapisan strategi ada di `src/core/strategy/` dan `src/core/state/view.js`. Semua fungsinya murni dan sinkron:
tidak menyentuh DOM, tidak memakai API Chrome/Node, dan tidak pernah melempar error (kalau ada yang aneh, kembali
ke pilihan aman). Bot **tidak** membaca `game.seed` / `game.rng` dan tidak menebak dadu; semua peluang di sini
adalah hitungan biasa yang juga bisa dilakukan pemain manusia.

## API

```js
import { buildView } from './state/view.js';
import { createPolicy, planAchievements } from './strategy/index.js';

const plan = planAchievements(ACHIEVEMENTS, progress, cfg); // { targetIds, roomPreset, policyFlags, ... }
const policy = createPolicy({ ...cfg, policyFlags: plan.policyFlags });
const view = buildView(game, meId, cfg);
policy.shouldBuy(view, { tile: 5, price: 500_000 }); // true/false
policy.lastReason; // alasan keputusan terakhir (untuk log)
```

`cfg.explain(reason)` (opsional) dipanggil setiap kali policy membuat keputusan.

### View (`buildView(game, meId, cfg)`)

Selain field di `docs/architecture.md`, View juga menyediakan: `gameMode` (`survival`/`ronde`), `roundsLeft`,
`difficultyKey`, `fees` (pajak, tol, parkir, denda Razia, jaminan — sudah dikali tingkat & Krisis), `loans`,
`player(idAtauNama)`, `idOf`, `ownsProvince`, `provinceCount`, `completeProvinces`, `isTakeoverSafe`,
`takeoverPrice`, `debtOf`, `tilesOf`, `isJailed`, `pinjolAvailable`, `winner`.

- `mode` = mode bot (`grind`/`arena`/`normal`), bukan mode game. Mode game ada di `gameMode` / `settings.mode`.
- `rentAt(i, level?, asOwner?)`: tanpa argumen tambahan = sewa nyata (0 kalau digadai/tak bertuan). Dengan
  `level`/`asOwner` = sewa hipotetis (dipakai untuk menilai beli/bangun).
- `netWorth(id)` = kas + harga tanah + biaya bangunan + piutang (`receivablesOf`: pinjaman aktif ke pemain lain,
  jumlah tagihan) − utang, sesuai rumus peringkat mode Ronde di "Cara Main". Tanah gadai dihitung
  `harga × (1 − rasio tebus)`; aturan hanya menyebut "harga tanah", jadi apakah game menilai tanah gadai dengan
  harga penuh **perlu verifikasi di game** (valuasi konservatif ini sengaja dipertahankan).
- `treasury` = Kas Negara (`game.stateTreasury`). `turn` = `{ dice, doubles, salary }` giliran berjalan, dibaca dari
  `game.lastRoll|lastDice|dice` dan `game.salaryThisTurn|passedStartThisTurn|pending.salaryTurn` (bentuk **perlu
  verifikasi di game**; tanpa data semuanya `undefined`/`null`).
- `startingCash` (rupiah; dari `settings.startingCash`, fallback setelan room bot) dan `playerCount` (pemain aktif).
- Cadangan kas dikali `tableScale(view)` (`risk.js`, 0,65–1,25): jumlah pemain, sisa kota kosong, modal awal,
  dan selisih kekayaan dengan lawan terkaya. Ambang beli kota di `smart.js` ikut `investWeight` (sisa ronde di mode
  Ronde, dipercepat Krisis): menjelang akhir, kota harus balik modal sendiri.
- Tingkat bisa ditulis `easy/medium/hard/extreme` atau `santai/normal/inflasi/krismon`.

## Model peluang (`risk.js`)

- 2d6. Zona **Perfect** menggandakan peluang kembar, **Cupu** membaginya dua; sisa peluang dibagi rata ke hasil
  non-kembar. Kembar tidak memberi giliran tambahan, jadi satu giliran = satu gerakan.
- Mendarat di Gerbang Tol dianggap pindah ke gerbang lain.
- **Lemparan satu dadu** (Razia, Pengadilan; `singleDieOdds(target, rolls)`): Biasa/Cupu satu dadu; **Perfect**
  melempar dua dadu dan mengambil yang **tertinggi** (P(maks ≤ k) = (k/6)²). Razia: Lapas (1–2) 1/3 Biasa/Cupu,
  **1/9** Perfect; denda (3–6) 2/3 vs **8/9**. Pengadilan: menang (5–6) 1/3 vs **5/9**, Lapas + denda (3–4) 1/3 vs
  **1/3**, Lapas + sita (1–2) 1/3 vs **1/9**. `visitProbabilities` dan `landingCost(view, id, t, target)` memakai zona
  lempar pemain. Lama tinggal di Lapas tidak dimodelkan di gerak (keluar Lapas langsung di giliran berikut).
- **Biaya masuk Lapas** (`jailCost`) = jaminan + ekspektasi sewa kota kita (tak tergadai) yang masuk Negara selama
  satu putaran lawan. Razia = P(Lapas) × biaya Lapas + P(denda) × denda; Pengadilan menambahkan biaya Lapas ke
  hasil denda dan sita.
- `visitProbabilities(from, turns)` = ekspektasi berapa kali tiap petak didarati dalam N giliran.
- `expectedRentExposure(view, id, turns)` = ekspektasi pengeluaran (sewa + pajak/tol/parkir/Razia/Pengadilan/
  Musibah) dan `worst` = biaya terbesar yang peluangnya ≥ 2%.
- `recommendedReserve` = ekspektasi + (1 − riskTolerance) × kasus terburuk.
- `policyReserve(view, { riskTolerance, reserveRounds, flags, target })` = cadangan yang dipakai policy smart **dan**
  Monitor (lihat "Cadangan kas" di bawah), supaya angka di Monitor sama dengan yang dipakai keputusan.
- **Zona lempar**: bot melempar Perfect (default `rollTarget`), jadi cadangan, ekspektasi biaya, kunjungan lawan,
  dan pemasukan sewa (`expectedRentIncome(..., { target })`) dihitung dengan distribusi `rollTarget`. Lawan di
  arena juga bot milik pengguna dengan default yang sama, jadi gerak lawan memakai distribusi yang sama.
- Kerugian rata-rata kartu Musibah diasumsikan Rp300 rb × pengali biaya tingkat (`MUSIBAH_EXPECTED_LOSS`), karena
  isi dek tidak dicatat.
- Pengadilan: −menang × P(5–6) + (denda + Lapas) × P(3–4) + (sita + Lapas) × P(1–2). **Pengacara** (lempar dua
  kali, ambil terbaik) menggandakan jumlah dadu yang diambil maksimumnya (Biasa: 5/9, 1/3, 1/9; Perfect: maks empat
  dadu). Dengan **Orang Dalam** putusan buruk dibatalkan, tinggal −menang × P(5–6).

## Mode grind (`grind.js`)

Satu akun (`winnerName`) dibuat menang; akun lain jadi feeder. Peran dicek setiap keputusan dari View.

**Feeder**: sebelum lempar mengirim seluruh kas ke pemenang (minimal Rp100 rb), tidak beli/bangun/ambil alih,
memilih opsi "bayar" di kartu pilihan, menerima permintaan uang & tawaran tukar hanya dari pemenang, tol & Joki
Dadu diarahkan ke kota pemenang. Saat Gali Lubang: jual → gadai → bangkrut. Kalau flag
`holdBankruptUntilRound` aktif dan ronde belum sampai, feeder menyisakan kas cadangan (kelipatan Rp100 rb),
minta pinjaman, lalu Pinjol sebelum bangkrut. Kalau pemenang tidak ada di meja, feeder main normal (smart).

**Pemenang**: memakai otak smart dengan toleransi risiko tinggi, beli & bangun semua yang terjangkau (sisakan
cadangan kecil; kota tergadai tidak dibangun), ambil alih kota yang tidak aman, tidak pernah membayar permintaan uang
feeder, meminjamkan ke feeder hanya bila flag meminta (0% saat menahan bangkrut, atau bunga tetap untuk pencapaian
Koperasi). Sebelum lempar: bayar jaminan, lunasi utang mahal/hampir jatuh tempo (aturan sama dengan smart), lalu
gadai kota lepas untuk melengkapi provinsi (sama dengan smart, lihat Mode arena), lalu tebus gadai dengan urutan
provinsi lengkap dulu. Pembelian yang melengkapi provinsi cukup menyisakan 35% cadangan. Gali Lubang: kalau flag
`wantPinjol` → Pinjol; selain itu memakai `debtStep` smart (kerugian per rupiah terkecil), jadi kota lepas digadai
sebelum bangunan provinsi lengkap dijual.

Feeder menawarkan pinjaman 0% kalau peminjamnya pemenang (jumlah harus diketahui dan sisa kas feeder ≥ ekspektasi
pengeluaran 1 giliran); ke pemain lain tidak meminjamkan. Pemenang meminjamkan ke feeder hanya kalau sisa kas ≥ 1,5×
cadangan pemenang dan pemenang tidak berutang.

## Mode arena (`smart.js`)

Setiap akun main sendiri untuk menang, tanpa kerja sama.

- **Cadangan kas**: `recommendedReserve` (ekspektasi biaya 2 giliran + (1 − toleransi) × kasus terburuk), minimal
  `(1,3 − toleransi) ×` sewa terbesar yang mungkin didarati, ditambah setengah eskalasi Krisis kalau Krisis aktif
  (dan game tidak mengirim pengali sewa aktual), ditambah utang yang jatuh tempo ≤ 2 giliran. Semua dari tabel
  tingkat (Santai/Normal/Inflasi/Krismon). Implementasinya `policyReserve` di `risk.js`.
- **Beli**: harga tanah tetap dihitung di kekayaan bersih, jadi biaya sebenarnya likuiditas + Pajak Tahunan (dihitung
  per properti). Syarat sisa kas: **melengkapi provinsi** 35% cadangan, **menggagalkan provinsi lawan** 70%,
  provinsi yang masih bisa kita lengkapi = cadangan + **dana bangun**, kota di provinsi yang sudah dimiliki lawan =
  1,5× cadangan + dana bangun. Dana bangun = biaya satu putaran bangun di provinsi lengkap kita (atau setengah
  biaya bangun kalau belum punya provinsi lengkap). Tanpa dana ini kas habis untuk tanah dan bot tidak pernah bisa
  membangun, padahal tambahan sewa per rupiah bangunan ~4× tanah.
- **Bangun**: kota di provinsi lengkap selalu didahulukan dan boleh memakai kas sampai
  `max(35% cadangan, min(75% cadangan, ½ kekayaan bersih + utang jatuh tempo))` (bangunan bisa dijual lagi saat
  Gali Lubang); kota lain sampai 35% cadangan (`BUILD_OTHER_RESERVE`; dulu 100%, lihat "Tuning 2026-11"). Kalau utang > kas, tidak membangun sama sekali. Di dalam kelompok, urut skor = tambahan sewa ×
  ekspektasi kunjungan lawan ÷ biaya, dikali bonus hotspot (2–12 langkah setelah START, Lapas, gerbang tol) dan
  Perumahan Elit ×1,25 (aman dari ambil alih). Kota tergadai tidak dibangun.
- **Ambil alih**: premi (harga − nilai kota) hilang permanen, jadi hanya dipertimbangkan kalau kota itu
  **melengkapi provinsi kita** atau **menggagalkan provinsi lawan** (pemilik punya 2/3 dan kota ketiga masih
  kosong). Syarat: sisa kas ≥ 1,2× cadangan (+ biaya satu bangunan kalau melengkapi), dan manfaat (sewa kota ini +
  sewa KPR Subsidi dua kota lain di provinsi selama ≤ 20 giliran, bonus menggagalkan) ≥ premi ×
  (1,3 + 0,6 × (1 − toleransi)) × k. Premi dibayar ke pemilik, jadi k = 1,5 kalau pemilik pemimpin kekayaan bersih,
  0,8 kalau pemilik paling lemah, selain itu 1. Kota aman (Elit, provinsi penuh, gadai, Negara)
  ditolak; di mode Ronde ≤ 3 ronde terakhir tidak ambil alih.
- **Tol**: tiap gerbang dinilai dari ekspektasi biaya 2 giliran berikut, peluang gajian, dan peluang mendarat di
  kota kosong. Gerbang yang melompati START dikurangi satu gaji (lewat tol tidak gajian).
- **Kartu pilihan**: tiap opsi diberi biaya: nominal bayar, "lewati N giliran" (tempo hilang dikurangi sewa yang
  terhindar), atau "kota termurah disita" (nilai kota termurah, ×3 kalau kota itu bagian provinsi lengkap kita,
  sama seperti `chooseTile`; 0 kalau tak punya kota).
- **Gali Lubang**: dari semua opsi jual/gadai pilih kerugian per rupiah terkecil. Jual bangunan rugi
  (biaya − refund) + sewa yang hilang (8 giliran); gadai rugi selisih tebus + sewa yang hilang, ×1,5 kalau bagian
  provinsi lengkap. Selama masih ada bangunan untuk dijual atau kota untuk digadai, game belum menawarkan Pinjol
  maupun pinjaman pemain (jawaban lain dianggap tidak sah dan game menjual/menggadai sembarang), jadi bot selalu
  memilih jual/gadai termurah. Setelah aset habis: pinjam pemain (kalau ada yang kasnya cukup) → Pinjol → Pinjol
  walau kurang → bangkrut **hanya** kalau tidak ada pinjaman maupun Pinjol (Krismon tidak punya Pinjol).
- **Lunasi utang** (`preRoll` → `{type:'repay'}`, tombol `Bayar utang`): kalau ada pinjaman/Pinjol dengan
  `turnsLeft ≤ 1` dan kas ≥ utang, **selalu** dilunasi tanpa melihat cadangan (telat Pinjol = semua tanah disita
  Negara; telat pinjaman pemain = ditagih paksa dari kas, bangunan, lalu tanah). Sama untuk pemenang grind. Selain
  itu: kalau kas − utang ≥ cadangan dan utangnya
  mahal (Pinjol atau bunga ≥ 25%) atau jatuh tempo ≤ 1 giliran. Kalau rincian pinjaman tidak diketahui, hanya
  kalau kas − utang ≥ 1,5× cadangan.
- **Tebus gadai**: kota di provinsi lengkap kalau kas sisa ≥ 1,5× cadangan; kota lain baru kalau ≥ 2,5× cadangan
  (tebus lebih mahal dari hasil gadai). Tidak menebus di ronde terakhir, dan tidak memakai kas yang sedang
  disiapkan untuk melengkapi provinsi (lihat poin berikut).
- **Gadai untuk melengkapi provinsi** (`completionMortgage`, `preRoll` → `{type:'mortgage'}`, tombol `Gadai kota`):
  gadai hanya bisa lewat dok sebelum kocok, sedangkan modal beli muncul setelah mendarat (dok sudah hilang, modal
  beli tidak punya jalur gadai), jadi kas disiapkan di depan. Syarat: kita punya 2 dari 3 kota sebuah provinsi, kota
  ketiganya belum dimiliki siapa pun (bukan Negara), peluang mendarat di sana giliran ini ≥ 8% (`visitProbabilities`
  dengan `rollTarget`), tidak di Lapas, bukan ronde terakhir, dan kas (+ gaji kalau lewat START) < harga + 50%
  cadangan. Yang digadai: kota "lepas" (tanpa bangunan, satu-satunya milik kita di provinsi yang sudah dimiliki
  pemain lain/Negara), sewa terendah dulu, satu per panggilan `preRoll`, dan hanya kalau total nilai gadai kota lepas
  menutup kekurangan. Kota di provinsi lengkap, provinsi yang masih terbuka, atau set 2-dari-3 tidak pernah digadai.
  Pemenang grind memakai langkah yang sama (feeder tidak).
- **Meminjamkan** (`assessLoan` + `loanDefaultProbability` di `risk.js`): tolak kalau peminjam tidak dikenal,
  bangkrut, atau masih punya utang lain; jumlah pinjaman tidak diketahui; kita sendiri berutang; sisa ronde
  ≤ tempo pinjaman + 1; kas − jumlah < 1,5× cadangan; jumlah > 25% kas di atas cadangan; atau peminjam lebih kaya.
  Peluang gagal bayar = 1,25 − 0,4 × cakupan (5–95%), cakupan = (kas peminjam setelah pinjaman + gaji selama tempo
  - ½ nilai cair kota tak tergadai − ekspektasi sewa selama tempo − utang lain) ÷ tagihan. Pinjaman yang tidak
    menutup kekurangan kas peminjam dianggap gagal bayar 95%. EV = tagihan × (1 − pDefault) − jumlah. Bunga dipilih
    dari opsi dengan EV > margin (maks(Rp50 rb, 5%)) dan pDefault ≤ 35%; EV yang hampir sama memilih bunga lebih
    rendah (bunga tinggi menaikkan risiko gagal bayar). `strategy.lendInterest` angka tetap dipakai hanya kalau EV-nya
    positif. Utang/piutang pemain bangkrut hangus, jadi View membuang pinjaman yang peminjam/pemberinya bangkrut.
- **Handler pemberi** (`loan-offer`): peminjam dibaca dari `game.pending` (`borrowerId|borrower|requester|playerId|from`),
  lalu satu nama pemain lain di modal, lalu `currentPlayer` saat fase `awaiting_loan`/`debt`; jumlah dari
  `pending.amount`, lalu teks berlabel (pinjam/butuh/kurang/jumlah) atau satu-satunya nominal di modal. Salah satu tidak
  diketahui atau policy `null` → tolak (`Tolak`/`Batal`/`Tutup`/`Nanti`/X/Escape). **Tidak pernah** mengklik `Tawarkan`
  tanpa persetujuan policy; tanpa tombol tolak tawaran dibiarkan kedaluwarsa.
- **Terima pinjaman**: bunga terendah. Tawaran ditolak demi Pinjol hanya kalau Pinjol lebih murah, tombol Pinjol di
  layar Gali Lubang memang aktif (`canPinjol !== false`), dan plafon Pinjol ≥ kekurangan (`owe`).
- **Permintaan uang**: default tolak; hanya terima ≤ Rp100 rb, peminjam bukan pemimpin, kas tetap ≥ 2× cadangan.
- **Tukar tanah**: langsung tolak kalau kota yang diminta bukan milik kita atau kota yang ditawarkan bukan milik
  pengusul. Kota tergadai dinilai harga × (1 − rasio tebus). Bonus provinsi lengkap = sewa KPR Subsidi × 3 kota ×
  kunjungan lawan per kota per giliran × horizon (≤ 20). Penalti ½ bonus provinsi lawan kalau tukar membuat lawan
  tinggal butuh satu kota di suatu provinsi. Terima kalau (nilai masuk − nilai keluar + bonus kita − bonus lawan −
  penalti) > 0, kas tetap aman, dan lawan tidak mendapat provinsi lengkap lebih bernilai dari kita.
- **Kartu simpanan**: Voucher Tol, Juru Parkir, Surat RT, Pengacara langsung dipakai. Orang Dalam: dipakai untuk
  membatalkan putusan Pengadilan yang buruk (hanya kalau putusan sudah diketahui; tanpa putusan kartu disimpan), atau keluar Lapas di game menengah/akhir (ronde ≥ 6), saat sewa kita
  sedang mengalir ke Negara, atau kas tidak cukup untuk jaminan. Restu Ibu/Asuransi: kerugian besar
  (≥ Rp500 rb atau ≥ 20% kas). Numpang Dulu: sewa tinggi. Flash Sale: dinilai seperti beli setengah harga.
- **Joki Dadu** (efek kartu resmi): coba semua kemungkinan mengubah satu dadu, nilai petak tujuan (petak sendiri,
  kota kosong bagus, hindari sewa lawan/pajak/Pengadilan, bonus gajian), pakai kalau lebih baik dari hasil asli.
  Bonus kartu Takdir untuk kembar tidak diberikan kalau kembar itu dipakai keluar Lapas (aturan: tidak ada kartu).
- **Beli di giliran gajian**: tawaran bangun datang di akhir giliran dan hangus kalau giliran itu Gali Lubang. Kalau
  giliran gajian dan kembar (kartu Takdir di akhir giliran), pembelian yang menyisakan kas < Rp300 rb × pengali biaya
  dilewati, kecuali melengkapi provinsi. Info gajian/kembar dari `view.turn` atau argumen `{ salaryTurn, doubles }`;
  tanpa info tidak berpengaruh.
- **Lapas**: selama di Lapas, sewa kota kita masuk ke Negara dan kita tidak gajian, tapi juga tidak membayar biaya
  mendarat. Pada giliran Lapas ke-3 jaminan **wajib** dibayar. Asumsi (**perlu verifikasi di game**): `jailTurns` =
  giliran Lapas ke-berapa, mulai 1 (konsisten dengan `inJail = jailTurns > 0`), jadi sisa percobaan kembar gratis
  `a = maxTurns − jailTurns` (jailTurns dibatasi 1..3; tanpa data dianggap 1). Kalau ternyata `jailTurns` = sisa
  giliran, rumus ini perlu dibalik. Dengan p_kembar dari `rollTarget` dan stay = 1 − p_kembar: bertahan menghemat
  rata-rata `jaminan × (1 − stay^a)` (keluar lewat kembar sebelum wajib bayar) dan merugikan
  `Σ_{k=1..a} stay^k × (sewa hilang per giliran + gaji ÷ giliran per putaran − ekspektasi biaya 1 giliran)`. Bot
  membayar sekarang kalau `a = 0`, di awal game (masih ≥ 6 kota kosong), atau kerugian bertahan > penghematan, dan
  sisa kas ≥ ½ cadangan. Kalau memegang Orang Dalam yang akan dipakai, jaminan tidak dibayar.
- **Negara sebagai pesaing**: Kas Negara (`view.treasury`) = semua uang yang dibayar ke Negara, dan Negara ikut
  diperingkat. Monitor menampilkan `me.vsNegara` ("di atas/di bawah Kas Negara") dan catatan kekayaan vs Kas Negara.
  Mode Ronde ≤ 2 ronde terakhir: jaminan sukarela tidak dibayar kalau kekayaan bersih kita masih di atas Kas Negara
  tapi selisihnya < 2× jaminan (membayar memindahkan uang ke Negara dua kali lipat secara relatif), kecuali sewa yang
  mengalir ke Negara selama di Lapas lebih besar dari jaminan.
- **Beli di mode Ronde**: peringkat memakai kekayaan bersih dengan tanah dihitung harga penuh, jadi membeli tidak
  mengurangi kekayaan. Selain ronde terakhir, kota dibeli kalau nilai sewa ≥ −5% harga (provinsi masih terbuka:
  ≥ −(35% × `investWeight`)), asal syarat cadangan kas di atas terpenuhi. Hasil simulasi (`npm run sim`): juara 1
  di Ronde 10/15/20 naik ±1–3 poin dibanding ambang Survival.
- **Mode Ronde**: horizon nilai = sisa ronde. Di ronde terakhir bot tidak membangun dan tidak menebus gadai (netral
  untuk kekayaan bersih tapi mengurangi likuiditas), dan ambil alih otomatis tidak menarik karena sewanya kecil.
- **Tingkat**: gaji, pengali sewa/biaya, jaminan, rasio gadai/tebus/refund, pengali ambil alih, dan Pinjol semua
  dibaca dari tabel `DIFFICULTY`.
- `rollTarget` default **Perfect** (peluang kembar 2× untuk keluar Lapas, lemparan satu dadu ambil yang terbaik).

## Mode normal (`normal.js`)

Lawan biasa setara Autopilot game, untuk mengisi meja dengan akun sendiri tanpa kolusi. Tidak membaca
`accounts`/`winnerName` dan mengabaikan flag pencapaian, jadi akun sendiri diperlakukan sama dengan pemain lain.

- Beli kota bila sisa kas setelah beli ≥ Rp2 jt; bangun bila sisa kas ≥ Rp4 jt (urut kandidat). Tanpa ambil alih.
- Kocok selalu **Biasa**. Di Lapas bayar jaminan bila kas > Rp2 jt + jaminan.
- Tidak meminjamkan, menolak semua permintaan uang & tukar tanah, tidak pernah mengirim uang.
- Gali Lubang: jual bangunan → gadai → Pinjol → minta pinjaman pemain (sekali) → bangkrut; tawaran pinjaman diterima
  yang bunganya terendah.
- Kartu pilihan, pilih petak/pemain, tol, kartu Simpanan, Joki Dadu: heuristik smart (pemain wajar memilih opsi
  yang masuk akal).

## Rekomendasi room

Simulasi `1 smart (kursi "me") vs 7 normal`, 8 pemain, 300 game per baris (baseline = Autopilot di kursi yang sama,
seed sama). "Menang" = peringkat 1 di antara pemain = **Juara 2** (Juara 1 selalu Negara). Sebelum/sesudah =
tuning 2026-11 (lihat bawah). Jalankan ulang: `node sim/run.js --normal --games 300`.

| Tingkat | Modal | Mode     | Smart sebelum | Smart sesudah | Autopilot |
| ------- | ----- | -------- | ------------: | ------------: | --------: |
| Normal  | 5 jt  | Survival |           79% |           82% |        9% |
| Normal  | 5 jt  | Ronde 20 |           62% |           63% |       11% |
| Normal  | 5 jt  | Ronde 15 |           45% |           47% |       11% |
| Normal  | 5 jt  | Ronde 10 |           30% |           30% |       12% |
| Santai  | 5 jt  | Survival |           69% |           69% |       12% |
| Inflasi | 5 jt  | Survival |           60% |           67% |        8% |
| Inflasi | 5 jt  | Ronde 20 |           46% |           52% |        8% |
| Krismon | 5 jt  | Ronde 20 |           35% |           38% |       13% |
| Normal  | 10 jt | Ronde 20 |           31% |           32% |       12% |
| Normal  | 15 jt | Ronde 20 |           19% |           19% |       12% |

### Tuning 2026-11: semua setelan vs lawan `normal`

`node sim/run.js --normal --games 300`: 1 smart vs (n−1) normal, 4 tingkat × modal 5/10/15 jt × Survival/Ronde
10/15/20 × 4/6/8 pemain (144 setelan, 43.200 game per sisi). Juara 2 (peringkat 1 di antara warga):

| Tingkat | Sebelum | Sesudah | Autopilot | 8 pemain sebelum → sesudah |
| ------- | ------: | ------: | --------: | -------------------------: |
| Santai  |   37,7% |   38,0% |     17,0% |              31,0% → 31,0% |
| Normal  |   41,2% |   42,0% |     16,6% |              34,6% → 35,3% |
| Inflasi |   37,1% |   39,5% |     16,5% |              30,7% → 33,1% |
| Krismon |   31,8% |   34,4% |     16,8% |              25,4% → 27,9% |
| Semua   |   37,0% |   38,5% |     16,7% |              30,4% → 31,8% |

Tidak ada sel (tingkat × modal, tingkat × pemain) yang turun. Yang diubah: syarat bangun di kota yang
provinsinya **belum lengkap** turun dari 100% ke 35% cadangan. Cadangan sudah memuat pengali sewa/biaya tingkat, jadi
di Inflasi/Krismon modal 5 jt syarat lama hampir tak pernah terpenuhi (log game nyata: 21× "Tidak bangun"). Bangunan
bisa dijual lagi saat Gali Lubang, dan sewa per rupiah bangunan jauh di atas tanah.

Tuas lain yang diuji di sim dan **tidak** dipakai (efek ≤ ±0,5 poin atau negatif): cadangan ×0,5–0,8 (termasuk
skala per modal/jumlah pemain di `tableScale`), dana bangun ×0–1,5, syarat beli provinsi terbuka ×0,6–1,3,
ambang nilai beli lebih longgar, cadangan bangun provinsi lengkap lebih tipis, dan ambil alih kota "nyasar"
(−0,8 poin, Krismon −1,7). Jadi "lewati: sisa kas < cadangan" dan "ambil alih tidak: tidak melengkapi" di log
nyata sudah keputusan yang benar menurut sim.

### Tuning 2026-12: log sesi nyata + sweep segala medan

Log runner (`.runner-logs/`, 898 game, 29 Nov–1 Des) menunjukkan **bot tidak pernah membangun**: handler Bangun tidak
menemukan checkbox kota (lihat `docs/ui-labels.md`), jadi `chooseUpgrades` tidak pernah dipanggil dan 99,25% kota di
meja tanpa bangunan. Diperbaiki di handler. Di meja campuran nyata, smart tetap juara 30,5% (n=59) vs normal 11,6%
(n=352), tapi seluruh data itu tanpa bangunan sehingga tidak dipakai untuk menyetel angka.

Tuning memakai sim: smart vs lawan `normal`/`campur`/`agresif`/`hemat`, 4 tingkat × modal 5/10/15 jt × Survival/Ronde
10/15/20 × 2/4/6/8 pemain (768 setelan × 150 game, perbandingan berpasangan seed sama), divalidasi di dua set seed
lain yang tidak dipakai memilih parameter: **+0,59 / +0,60 / +0,68 poin Juara 1** (z ≈ 7–8). Naik di semua tingkat
(Krismon +1,3, Inflasi +0,7, Normal +0,4, Santai datar), semua modal, semua mode (Survival +1,1, Ronde 20 +0,7), semua
jumlah pemain, dan semua jenis lawan. `sim/run.js --normal`: 38,5% → 39,1%, Krismon 34,4% → 36,1%, Krismon 8 pemain
27,9% → 31,0%.

| Tuas                                               | Sebelum                   | Sesudah                               |
| -------------------------------------------------- | ------------------------- | ------------------------------------- |
| Sisa kas beli kota di provinsi terbuka             | 1× cadangan + dana bangun | **2×** cadangan + dana bangun         |
| Dana bangun saat provinsi belum lengkap            | 0,5× biaya bangun         | **1×** biaya bangun                   |
| Bangun di provinsi belum lengkap                   | sisa ≥ 35% cadangan       | sisa ≥ **20%** cadangan               |
| Ronde terakhir                                     | tidak bangun              | **tetap bangun** (dihitung penuh)     |
| Ambil alih kota yang tidak melengkapi/menggagalkan | selalu tolak              | dinilai sewa vs premi (umumnya tolak) |

Diuji dan **tidak** dipakai: `riskTolerance` bawaan 0,3/0,4/0,6 (efek ≤ 0,1 poin, tumpang-tindih dengan tuas di atas),
cadangan beli 2,5–3× (lebih baik di Survival tapi Ronde 10 turun), ambang kota "nyasar" 2,5×, dana bangun 0, sisa kas
bangun provinsi lengkap lebih tipis, bobot investasi Ronde /4 dan /8, beli di ronde terakhir.

Catatan: sim di setelan nyata pengguna (Inflasi, 5 jt, Ronde 20, 8 pemain) memberi 46% → 52%, jauh di atas
hasil nyata 2/9 (sampel kecil; selain itu perilaku game asli bisa berbeda dari port sim). Perlu uji langsung.

- **Modal 5 jt paling menguntungkan smart** di semua tingkat; modal 10/15 jt membuat lawan sulit bangkrut dan
  keunggulan smart menyusut ke 15–30%.
- **Rekomendasi: Normal, modal 5 jt, Ronde 20** (63% Juara 2, 158 giliran, selalu ≥ 10 ronde jadi pencapaian
  Juara 2 terhitung; juga memenuhi preset pencapaian Ronde 20). Ronde 15 setara per waktu (47% / 119 giliran) bila
  ingin game lebih pendek. Survival 5 jt menang paling sering (82%) tapi durasinya 2× lebih panjang dan tidak tentu.
- Ronde 10 terlalu pendek untuk smart (30%). Inflasi 5 jt kini dekat (Ronde 20: 52%, Survival: 67%).
- Tempo tidak disimulasikan; **Kilat** (batas waktu 0,6×) mempercepat game tanpa mengubah aturan.
- `room.autoByAchievement: true` menimpa tingkat/modal/mode sesuai target pencapaian (mis. Krismon + 15 jt, Ronde 10) dan bisa menurunkan peluang smart ke 15–20%. Untuk meja ini biarkan `false` (bawaan) dan nyalakan sementara
  hanya saat mengejar pencapaian tertentu. Akun normal mengabaikan flag pencapaian; hanya akun smart yang terpengaruh.

### Log nyata 2–3 Des 2026 (8 akun, Inflasi, 5 jt, Ronde 20)

Arena 17,5% Juara 2 (n=291) vs normal 7,4% (n=284); bangkrut 8,6% vs 10,6%. Tetap **tidak ada satu pun bangunan
dari bot**: label kota di game menempel dengan provinsi (`banda acehaceh`), sehingga `tileIndexFromText` gagal dan
handler Bangun, Gali Lubang (gadai dipilih sembarang, alasan "tidak ada pilihan lain"), dan Pilih kota ("lewati")
tidak pernah memakai policy. Diperbaiki di `handlers/util.js`. Beli `wantProvinces` kini juga butuh sisa kas ≥ 35%
cadangan (beli target dengan sisa < Rp1 jt: bangkrut 19% vs 8%).

**Tol, cadangan, ambil alih (data tanpa bangunan, n=575 hasil akun):** mendarat di Gerbang Tol 0,66% gerakan arena
vs 0,81% normal; biaya per tol selalu Rp750 rb (Inflasi). Dari satu gerbang pilihan hanya gerbang lain (646 dari 649
keputusan "tol ke …"; 1× kota yang diubah jadi tol), jadi `chooseToll` praktis tidak punya ruang keputusan dan tidak
disetel. Gali Lubang ≤ 30 dtk setelah tol: arena 14/158, normal 10/152 (beda tak signifikan). Cadangan **tidak**
dilonggarkan: arena yang tak pernah melewatkan beli karena cadangan bangkrut 20,5% (n=39) vs 0–5% yang melewatkan
≥ 2×. Ambil alih: 0 dari 1.050 tawaran diterima arena, tapi tanpa bangunan sewa kota tunggal memang kecil; setel
ulang setelah ada data dengan bangunan.

### Kejar kalahkan Negara (`policyFlags.beatNegara` / `cfg.beatNegara`)

"Kalahkan Negara" = lencana di Riwayat game (`docs/ui-labels.md`): kekayaan bersih warga di atas Kas Negara di akhir
game. Log 1–3 Des: terjadi di **4 dari 144 game** (selalu akun arena; 3 dari 4 saat tinggal 2–3 pemain). Kas Negara
akhir rata-rata 22 jt (ronde 10: 11 jt, ronde 15: 16 jt) vs warga terkaya 8 jt. Setoran Negara: tol 18%, jaminan &
sewa selama di Lapas 28%, parkir 15%, pajak 14%, Musibah 7%, Razia 6%. Jadi menurut data, yang bisa diubah bot adalah
memperkecil setoran ke Negara. Dengan flag ini smart menghitung biaya yang masuk Negara **2×** di pemilihan zona
kocok, tol, Joki Dadu, dan opsi bayar kartu pilihan. Di Lapas, "awal game" tidak lagi jadi alasan membayar jaminan
dan penghematan jaminan dihitung 2×. Hasilnya belum diukur (sampel 4 game terlalu kecil); bandingkan lencana
"Kalahkan Negara" akun ber-flag vs tanpa flag.

## Monitor (`strategy/insight.js`)

Dihitung tiap ~1,5 dtk dari View (hanya info yang terlihat pemain): kas, kekayaan bersih, utang, cadangan risiko
(`policyReserve`, sama dengan policy smart, memakai `strategy.riskTolerance`/`reserveRounds` dan `policyFlags`),
perkiraan biaya 2 giliran, sikap (agresif/seimbang/bertahan); per lawan: kota/bangunan/gadai, provinsi lengkap &
hampir lengkap, ancaman sewa ke saya (2 giliran), gaya main (pembangun, kolektor tanah, terjepit utang, menimbun
kas), tren kekayaan, dan perubahan sejak pembaruan sebelumnya. Ditampilkan di tab **Monitor** halaman Pengaturan
dan ringkas di popup, bersama 15 keputusan terakhir beserta alasannya.

## Mode achieve (`achieve.js`)

Kejar semua pencapaian untuk satu akun utama (`cfg.achieveTarget`); `cfg.achieveRole` `'main'`/`'support'`.
Dibangun di atas `grind.js` (utama = pemenang, support = feeder); view diberi peran berdasar nick sehingga engine
boleh membangun view dengan `mode: 'achieve'`. Flag tambahan: `selfBankrupt`, `sendToSupport`, `noFeed`.
Rencana per game: `planAchieveRun` (lihat `docs/achievements.md`).

## Flag policy

Dokumentasi tiap flag ada di `ACHIEVEMENT_FLAGS` (`src/core/strategy/index.js`). Ringkasnya: `rollTarget`,
`holdBankruptUntilRound`/`minRounds`, `wantPinjol`, `wantJail`, `wantBail`, `wantElit`, `wantTakeover`,
`wantProvinces`, `maxBuild`, `neverNegative`, `reserveOverride`, `lendInterest`, `preferPlayerLoan`,
`feederBuyForTakeover`, `payStateWhenChoice`, `useAllKeepCards`, `useKeepCards`, `preferParking`.

## Asumsi terhadap modul lain (handler/engine)

- `debtStep` menerima `triedLoan: true` dari handler setelah pemain memilih "Tidak jadi, pilih lagi" agar tidak
  meminta pinjaman berulang-ulang. Pinjol/minta pinjaman hanya muncul setelah jual/gadai habis; handler mengisi
  `canLoan`/`canPinjol` sesuai tombol yang terlihat.
- `useKeepCard(view, { cardId, situation })`: `situation` boleh string (`'jail'`, `'court'`, `'rent'`, `'toll'`)
  atau objek `{ kind, amount, verdict, tile, dice }`. `cardId` memakai id di `KEEP_CARDS` (`orang-dalam`, dst.).
- `acceptLoan` mengembalikan `lender` persis seperti yang diberikan di `offers` (id atau nama).
- Bentuk `game.loans[]` belum pasti; View membaca `borrower|borrowerId`, `lender|lenderId`,
  `amount|principal`, `interestPercent|interest`, `remaining|owed|total`, `turnsLeft|dueIn|remainingTurns`
  (sisa giliran sampai jatuh tempo, opsional).
- Data papan (`data/board.js`) sama untuk semua peta (pulau, kota-banjir, ibu-kota-baru, desa-sawah); peta hanya
  tampilan. Kalau suatu peta ternyata mengubah harga/sewa, data papan perlu dibuat per peta.
- Bentuk tawaran tukar tanah belum pasti; `normalizeTrade` membaca `offerTiles/offerCash` (yang diberikan
  pengusul) dan `requestTiles/requestCash` (yang diminta), plus beberapa alias.
- Pengali sewa Krisis dibaca dari `game.rules.rentMultiplier` (atau `game.rentMultiplier`) bila ada; kalau tidak,
  memakai pengali tingkat.
- Preset room dari planner berisi field tambahan `rounds` (10/15/20, untuk mode Ronde).
- `node --test test/` tidak menerima folder di Node 22; pakai `node --test` (penemuan otomatis) atau `npm test`
  di Node ≥ 23.

## Zona kocok dinamis (`rollTarget`)

Zona power bar tidak mengubah rata-rata langkah (selalu 7), hanya peluang kembar: Perfect 2×, Cupu ½. Jadi zona
menggeser sebaran petak tujuan, terutama jumlah genap (2, 4, …, 12). `rollTargetScores()` (`risk.js`) menilai
tiap zona dari posisi sekarang: −biaya petak tujuan (sewa, pajak, tol, Razia/Pengadilan, Musibah) + nilai kota
kosong yang terjangkau (dikali sisa horizon) + gaji lewat START + kartu Takdir dari kembar.

- **Arena / pemenang grind**: zona dengan skor tertinggi. Perfect menang kalau selisihnya < Rp25 rb.
- **Di Lapas**: kembar = bebas, jadi Perfect.
- **Lemparan satu dadu** (`phase === 'awaiting_dice'`: Razia, Pengadilan, kartu): Perfect = dua dadu dan game
  memilih angka terbaik, jadi selalu Perfect.
- **Pengumpan grind**: zona dengan ekspektasi sewa terbesar ke kota pemenang.
- Flag `rollTarget` dari pencapaian (mis. "Lempar Cupu") selalu menang.
