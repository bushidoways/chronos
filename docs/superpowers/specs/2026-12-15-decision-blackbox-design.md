# Chronos: Decision Blackbox (Design)

Tanggal: 2026-12-15 · Status: menunggu persetujuan Nang

## 1. Tujuan dan alasan

Sampai v0.2, Chronos hanya bisa bilang "kalau kamu begini, saldomu akan segini". Proyeksi itu tidak pernah dicek terhadap kenyataan. Decision Blackbox menutup loop itu: pengguna mengunci keputusan beserta proyeksinya, lalu tiap bulan mengisi angka yang benar-benar terjadi, dan Chronos menunjukkan di mana proyeksinya meleset.

Dua pemakai, keduanya sah:

- **Nang sendiri**, untuk keputusan sungguhan (misalnya pindah karier), sebagai alat belajar dari asumsinya sendiri.
- **Pembaca portofolio** (rekruter Data Analyst/BA/MIS). Fitur ini adalah cerita "forecast vs actual" dengan metrik error yang bisa dijelaskan di wawancara, dan nyambung dengan pekerjaan rekonsiliasi Nang.

Sumber konsep: `docs/vision.md` bagian 0.8 Decision Blackbox (roadmap V0.5 "Memory").

## 2. Kondisi sekarang (hasil baca kode)

- Simulasi hanya mengenal bulan relatif `1..horizonMonths`. Tidak ada tanggal kalender di `FinancialSnapshotSchema` (`src/types/chronos.ts`). Blackbox butuh jangkar kalender.
- Workspace bisa diedit kapan saja dan setiap perubahan masuk undo history (`useChronosStore`). Karena itu proyeksi harus dibekukan sebagai **angka hasil**, bukan input yang dihitung ulang.
- `runStressTest` (`src/engine/stress/run.ts`) deterministik: hasilnya ditentukan oleh snapshot, jalur (termasuk `monteCarloSeed`), dan `StressConfig`. `band` berisi P10/P50/P90 saldo akhir per bulan. Pita bisa dihitung saat penguncian tanpa pengguna membuka tab Stress Test.
- `schemaVersion` hanya enum `['chronos.genesis.v0.1', 'chronos.genesis.v0.2']` tanpa logika migrasi. Menambah v0.3 dengan field opsional tidak merusak data lama.
- Sub-tab di `TrajectoryZone` (`chart | compare | ledger | tornado | stress`) adalah pola yang dipakai untuk panel analisis.
- `simulateScenario` mengembalikan `points[]` dengan `totalIncome`, `totalExpense`, `endingBalance` per bulan, cukup untuk proyeksi yang dibekukan.

## 3. Goals, non-goals, anti-goals

**Goals**
- Mengunci keputusan: jalur yang diambil, alasan, bulan kalender mulai, dan proyeksi saat itu, secara read-only.
- Mengisi pemasukan dan pengeluaran aktual per bulan kalender. Saldo aktual dihitung otomatis.
- Menunjukkan deviasi proyeksi vs aktual, bias asumsi (pemasukan dan pengeluaran dipisah), dan apakah kenyataan masih di dalam pita stress test.
- Semua data ikut ekspor/impor JSON dan tersimpan lokal.

**Non-goals (tidak dikerjakan sekarang)**
Impor mutasi bank atau CSV, kategori pengeluaran detail, input saldo bank untuk rekonsiliasi, interpretasi AI, notifikasi pengingat bulanan, analisis pola lintas banyak keputusan, memasukkan Blackbox ke ReportModal atau laporan teks.

**Anti-goals (dianggap gagal walau secara teknis jalan)**
- Proyeksi lama yang berubah diam-diam karena mesin atau workspace berubah.
- Metrik yang terdengar menghakimi orangnya. Bahasanya tentang asumsi ("asumsi biaya hidup terlalu rendah 14%"), bukan tentang pengguna.
- Persentase yang menyesatkan dari sampel kecil atau pembagian dengan nol.
- Data keuangan pribadi Nang sungguhan ikut ter-commit. Contoh data harus fiktif.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Trade-off | Hasil |
|---|---|---|
| A. Keputusan disimpan di dalam workspace JSON (field opsional `decisions`) | Ekspor/impor, Dexie, dan validasi Zod langsung jalan. JSON membesar puluhan KB. Keputusan ikut terhapus bersama workspace. | **Dipilih Nang** |
| B. Tabel Dexie terpisah `decisions` | Workspace ramping, keputusan bertahan walau workspace dihapus. Ekspor/impor harus dibangun ulang, dua skema harus sinkron. | Tidak dipilih |
| C. Simpan input saja, hitung ulang proyeksi saat dibuka | Paling hemat tempat. Perubahan mesin menggeser proyeksi lama diam-diam, melanggar anti-goal pertama. | Dibuang |

Input aktual: Nang memilih **pemasukan dan pengeluaran per bulan** (bukan hanya saldo akhir), supaya deviasi bisa dipecah ke sumbernya.

## 5. Model data (skema v0.3)

`ChronosWorkspaceSchema` mendapat:
- `schemaVersion` menerima `chronos.genesis.v0.3`. Workspace baru dan workspace yang disimpan ulang ditulis sebagai v0.3. v0.1 dan v0.2 tetap bisa dibaca.
- `decisions` opsional, array maksimal 12 (call saya).

Satu `DecisionRecord`:

| Field | Isi | Bisa diubah setelah dikunci? |
|---|---|---|
| `id` | id unik | tidak |
| `title` | judul singkat, default dari `decisionQuestion` workspace | ya |
| `lockedAt` | timestamp ISO saat dikunci | tidak |
| `startMonth` | bulan kalender untuk "bulan 1", format `YYYY-MM` | tidak |
| `chosenScenarioId` | jalur yang diambil | tidak |
| `reasoning` | alasan saat itu (teks, maks 1.000 karakter) | tidak |
| `frozenInputs` | salinan `snapshot`, `scenarios`, `stressTest` saat dikunci | tidak |
| `projections` | per jalur: deret per bulan `{ month, totalIncome, totalExpense, endingBalance }` | tidak |
| `stressBand` | `band` (P10/P50/P90 per bulan) dan `deficitProbability` jalur terpilih, atau `null` | tidak |
| `engineVersion` | penanda versi mesin (versi app dan `CHRONOS_ROUNDING_SPEC.id`) | tidak |
| `actuals` | array `{ month, income, expense }`, `month` relatif 1..horizon, integer rupiah >= 0 | ya |
| `lessons` | catatan pelajaran (teks, maks 2.000 karakter) | ya |

Alasan `reasoning` tidak bisa diubah: Blackbox merekam apa yang dipikirkan saat itu. Kalau ada yang mau ditambahkan belakangan, tempatnya di `lessons`.

Pita stress dihitung untuk jalur terpilih saja (jalur lain tidak punya data aktual). Kalau workspace tidak punya `stressTest`, pakai config default yang sama dengan tab Stress Test, dan tandai bahwa pita itu dari asumsi default.

## 6. Alur pengguna

**Mengunci keputusan.** Tombol "Kunci keputusan" (di header atau di sub-tab Blackbox). Dialog berisi: pilih jalur, judul, alasan, bulan mulai (default bulan kalender berikutnya). Saat dikonfirmasi: simulasi semua jalur dibekukan, stress test jalur terpilih dijalankan, lalu record ditambahkan ke workspace. Selama stress test berjalan, dialog menunjukkan status sibuk. Kalau stress test gagal, keputusan tetap dikunci dengan `stressBand: null` dan pesan yang jelas.

**Bulan mulai di masa lalu (keputusan Nang).** Boleh, untuk keputusan yang sudah berjalan. Keputusan yang `startMonth`-nya lebih awal dari bulan kalender `lockedAt` diberi label **"dikunci terlambat"** yang terlihat di panel dan pemilih keputusan, karena proyeksinya dibuat dengan hindsight. Label ini diturunkan dari `lockedAt` dan `startMonth`, bukan field tersendiri.

**Aktual hanya untuk bulan yang sudah selesai.** Sel input aktif hanya untuk bulan kalender yang sudah lewat (sebelum bulan kalender hari ini), supaya rencana tidak masuk sebagai aktual. "Hari ini" harus bisa disuntikkan untuk tes.

**Melindungi data dari tertimpa (keputusan Nang).** Preset (`preset-career-transition` dan lainnya) selalu memakai id yang sama, dan `loadCareerPreset` dipanggil dari HeaderBar, CommandPalette, dan OnboardingTour. Tanpa perlindungan, keputusan sungguhan di workspace contoh akan tertimpa data demo, dan undo hanya bertahan dalam satu sesi. Aturannya:
- Mengunci keputusan di workspace dengan `isExampleData: true` **atau id berawalan `preset-`** otomatis membuat **salinan** workspace dengan id baru, `isExampleData: false`, dan judul bertanda salinan. Cek id diperlukan karena setiap edit di store mengubah `isExampleData` jadi `false` tanpa mengganti id preset. Salinan tidak membawa keputusan demo yang sudah ada di preset. Keputusan baru masuk ke salinan itu, dan salinan menjadi workspace aktif. Toast memberi tahu pengguna.
- Impor JSON yang id-nya sama dengan workspace tersimpan yang punya keputusan meminta konfirmasi sebelum menimpa.

**Mengisi aktual.** Sub-tab baru **Blackbox** di `TrajectoryZone`. Kalau ada lebih dari satu keputusan, ada pemilih keputusan. Tabel per bulan kalender (label "Jan 2027", dst.) dengan kolom: proyeksi pemasukan, aktual pemasukan (input), proyeksi pengeluaran, aktual pengeluaran (input), saldo proyeksi, saldo aktual, selisih saldo. Input menerima format rupiah yang sama dengan input lain di app.

**Melihat hasil.** Di atas tabel:
- Grafik garis ECharts: saldo proyeksi jalur terpilih, saldo aktual, pita P10–P90 di belakang. Jalur lain yang tidak diambil tampil tipis sebagai konteks (bisa disembunyikan).
- Kartu metrik (lihat bagian 7).
- Kolom catatan pelajaran.

**Mengelola.** Keputusan bisa dihapus dengan konfirmasi. Semua perubahan lewat store sehingga ikut undo/redo seperti edit lain.

## 7. Metrik

Saldo aktual bulan m = `frozenInputs.snapshot.initialSavings` + Σ(income − expense) bulan 1..m. Saldo aktual hanya dihitung untuk **awalan bulan yang terisi berurutan** mulai bulan 1. Kalau bulan 3 kosong, saldo aktual berhenti di bulan 2, sementara metrik pemasukan dan pengeluaran tetap memakai semua bulan yang terisi.

| Metrik | Rumus | Catatan |
|---|---|---|
| Selisih saldo per bulan | aktual − proyeksi | ditampilkan di tabel dan grafik |
| Deviasi saldo terakhir | selisih pada bulan terakhir awalan berurutan | |
| WAPE pemasukan | Σ\|aktual − proyeksi\| / Σ proyeksi | dipakai sebagai pengganti MAPE karena bulan jeda bisa berproyeksi pemasukan 0 |
| WAPE pengeluaran | sama, untuk pengeluaran | |
| Bias pemasukan | (Σ aktual − Σ proyeksi) / Σ proyeksi | negatif = asumsi pemasukan terlalu tinggi |
| Bias pengeluaran | sama | positif = asumsi pengeluaran terlalu rendah |
| Cakupan pita | jumlah bulan dengan P10 ≤ saldo aktual ≤ P90, dari bulan yang punya saldo aktual | hanya kalau `stressBand` ada |

Aturan kejujuran:
- Kalau Σ proyeksi = 0 untuk sebuah metrik, persentasenya ditampilkan sebagai "tidak bisa dihitung", bukan 0% atau tak hingga.
- Di bawah 3 bulan terisi, kartu metrik memberi label "data belum cukup untuk menyimpulkan pola".
- Kalimat ringkasan memakai bahasa asumsi, contoh: "Asumsi pengeluaran 14% di bawah kenyataan" dan "Saldo aktual masih di dalam pita P10–P90 di 5 dari 6 bulan".

Semua hitungan integer rupiah lewat `roundRupiah` untuk nominal. Persentase dibulatkan hanya saat ditampilkan.

## 8. Contoh data

Preset transisi karier mendapat satu keputusan terkunci dengan tanggal tetap di masa lalu (bukan relatif ke hari ini) dan 6 bulan aktual fiktif, supaya demo GitHub Pages langsung menunjukkan grafik dan metrik. Angka aktualnya dibuat masuk akal tapi meleset dengan pola yang jelas (misalnya pengeluaran konsisten di atas asumsi). Menambah `decisions` tidak mengubah hasil simulasi, jadi angka di `docs/case-study.md` dan tes `caseStudy.test.ts` tetap sama. Tes itu harus tetap hijau.

## 9. Pengujian

- Engine metrik murni (fungsi tanpa React) dengan tes unit: awalan berurutan, bulan kosong di tengah, Σ proyeksi = 0, cakupan pita, tanda bias.
- Skema: v0.2 lama lolos parse, v0.3 dengan `decisions` lolos, field ilegal ditolak, round-trip ekspor/impor JSON mempertahankan keputusan.
- Regresi penyimpanan: `loadAllWorkspacesLocal` (`src/storage/db.ts`) membuang diam-diam workspace yang gagal parse Zod. Tes harus membuktikan workspace v0.2 yang sudah tersimpan di Dexie tetap ter-load setelah skema v0.3. Ini risiko kehilangan data terbesar di pekerjaan ini.
- Perlindungan: mengunci di workspace contoh membuat salinan, dan memuat ulang preset tidak menyentuh salinan itu.
- Bulan: label "dikunci terlambat" muncul hanya kalau `startMonth` lebih awal dari bulan `lockedAt`, dan sel aktual bulan yang belum selesai tidak bisa diisi.
- Pembekuan: mengedit workspace setelah dikunci tidak mengubah `projections` maupun `frozenInputs`.
- Komponen: mengunci keputusan, mengisi aktual, metrik muncul. Mengikuti pola tes `StressTestPanel.test.tsx`.

## 10. Call yang dibuat Claude (bisa diganti Nang)

- Maksimal 12 keputusan per workspace.
- `reasoning` terkunci, `title` dan `lessons` bisa diubah.
- WAPE dipakai sebagai pengganti MAPE (bulan jeda punya proyeksi pemasukan 0).
- Saldo aktual hanya dihitung untuk awalan bulan yang terisi berurutan.
- Pita stress hanya untuk jalur terpilih.
- Di bawah 3 bulan terisi, metrik diberi label "data belum cukup".

## 11. Diserahkan ke builder

- Nama file dan pembagian komponen, dengan catatan file besar yang ada (`TrajectoryZone.tsx` sekitar 1.000 baris) sebaiknya tidak ditambah banyak. Panel Blackbox jadi komponen sendiri.
- Cara memicu stress test saat penguncian (worker yang sudah ada atau `handleStressRequest` langsung), asal UI tidak membeku lama.
- Cara mengambil versi app untuk `engineVersion`.
- Letak persis tombol "Kunci keputusan" dan entri di CommandPalette.
- Tata letak tabel di layar sempit.
- Pembaruan README (fitur dan roadmap) dan `docs/vision.md` tidak wajib, tapi README sebaiknya menyebut fitur ini.
- Cara menangani baris yang baru terisi separuh (pemasukan ada, pengeluaran kosong), asal tidak dihitung sebagai 0.
- Granularitas undo untuk pengisian aktual.
