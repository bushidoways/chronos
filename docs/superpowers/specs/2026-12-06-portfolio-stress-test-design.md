# Chronos: Paket Portofolio + Stress Test Engine — Design

Tanggal: 2026-12-06 · Status: menunggu persetujuan Nang

## 1. Tujuan dan alasan

Nang membangun Chronos sebagai **portofolio GitHub** untuk melamar Junior Data Analyst / Business Analyst / MIS. Pembaca utamanya rekruter dan hiring manager yang membuka repo selama beberapa menit, bukan pengguna harian.

Yang harus mereka lihat dalam urutan itu: (1) demo yang bisa diklik, (2) README yang bercerita tentang masalah dan temuan, (3) bukti paham statistik dan storytelling with data, (4) kode yang diuji dan bisa direproduksi.

Dua pekerjaan, berurutan:

- **Bagian 1 (kecil): Paket repo.** Repo, README, demo online, studi kasus.
- **Bagian 2 (proyek): Chaos Engine + stress test.** Fitur headline: "dari 2.000 kemungkinan, berapa persen rencana ini kehabisan uang?"

## 2. Kondisi sekarang (hasil baca kode)

- Folder ini **belum git repository**. Tidak ada README, LICENSE, `.gitignore`. `dist/` dan `node_modules/` ada di folder.
- `simulateSeededRangeBand` (`src/engine/simulation.ts:401`) hanya 100 iterasi, hanya mengalikan gaji dan biaya hidup dengan faktor segitiga ±15% yang di-hardcode, dan hanya mengeluarkan P10/P50/P90. Tidak ada shock, tidak ada probabilitas defisit, dan rentang asumsinya tidak bisa diatur pengguna (padahal `chronos.md` menyebut rentang min/paling mungkin/maks yang disetujui pengguna).
- Path absolut di `index.html` (`/icons/...`, `/manifest.webmanifest`), `manifest.webmanifest` (`start_url: "/"`), dan `public/sw.js` (`APP_SHELL`). Ini akan rusak kalau di-deploy di subpath GitHub Pages (`/nama-repo/`).
- `schemaVersion` di Zod adalah literal `chronos.genesis.v0.1`; Dexie masih `version(1)`. Menambah field berarti perlu migrasi.
- Mesin sudah deterministik dengan PRNG `mulberry32`, integer rupiah, dan tes yang mereproduksi angka `chronos.md`. Ini fondasi bagus dan dipertahankan.

## 3. Goals, non-goals, anti-goals

**Goals**
- Repo yang bisa dinilai dalam 3 menit: demo live, GIF/screenshot, narasi, tes hijau.
- Stress test yang jujur secara statistik, reproducible dari seed, dan bisa dijelaskan Nang di wawancara.

**Non-goals (tidak dikerjakan sekarang)**
Time Economy, Decision Blackbox, Reverse Engineering, Decision Arena/AI, Tauri/desktop, korelasi antar variabel, data bank asli.

**Anti-goals (dianggap gagal walau secara teknis jalan)**
- Angka probabilitas yang tampil seolah fakta tentang masa depan. Setiap hasil harus berlabel "bersyarat pada asumsi yang kamu masukkan".
- Defisit yang disembunyikan atau dianggap otomatis terdanai.
- Data keuangan pribadi Nang sungguhan ikut ter-commit.
- README yang terdengar seperti brosur AI. Narasinya harus terdengar seperti Nang.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Nilai buat portofolio | Biaya | Hasil |
|---|---|---|---|
| A. Chaos Engine + stress test | Tinggi: statistik, visualisasi, pengujian | Besar, di engine dan tes | **Dipilih sebagai fitur utama** |
| B. Time Economy | Sedang: visual menarik tapi bukan analisis data | Sedang, banyak UI | Ditunda |
| C. Hanya poles repo | Rendah sendirian | Kecil | **Dipilih sebagai langkah pertama** |

Nang memilih urutan: C tipis dulu, lalu A, B belakangan.

Keputusan di dalam A: ada dua cara memasukkan ketidakpastian. (i) Mesin `simulateScenario` dibuat stokastik, atau (ii) tiap iterasi *mengambil sampel* event konkret lalu memanggil `simulateScenario` yang sudah ada. **Dipilih (ii)** (call saya): inti tetap deterministik dan sudah teruji, dan sampel di tiap iterasi bisa diperiksa sebagai event biasa.

## 5. Bagian 1 — Paket repo (kecil)

1. `git init`, `.gitignore` (`node_modules`, `dist`, `.DS_Store`, `*.log`). Commit pertama dibuat setelah Nang setuju; **push ke GitHub dilakukan Nang sendiri**.
2. `README.md` berisi: satu paragraf masalah dan kenapa ada, GIF/screenshot, link demo, cara menjalankan, ringkasan metode (cash flow integer rupiah, switching point, tornado, Monte Carlo), keterbatasan model, struktur proyek. Bahasa: Indonesia dengan ringkasan 3 baris English di atas (call saya, bisa diganti).
3. `LICENSE` MIT (call saya, sesuai niat open-source di `chronos.md`).
4. Deploy GitHub Pages lewat GitHub Actions (`npm ci`, `npm test`, `npm run build`, publish `dist`). Tes harus lolos sebelum deploy.
5. Perbaikan subpath: `base` Vite dibaca dari env (`/` untuk lokal, `/<nama-repo>/` untuk Pages); `index.html`, `manifest.webmanifest`, dan `sw.js` memakai path relatif atau mengikuti base; nama cache SW dinaikkan versinya.
6. `docs/case-study.md`: studi kasus transisi karier memakai **preset contoh** (`isExampleData: true`, angka dari `chronos.md` yang sudah direproduksi tes). Format: pertanyaan, asumsi, temuan, switching point, keterbatasan.

## 6. Bagian 2 — Chaos Engine + stress test

### Model

**Asumsi variabel** (menggantikan ±15% hardcode): untuk gaji awal, biaya hidup, gaji baru, dan lama jeda cari kerja, pengguna mengatur `min / paling mungkin / maks` (distribusi segitiga, sesuai tabel di `chronos.md`). Default diambil dari preset dan diberi label "asumsi default, bukan data".

**Katalog shock** (aturan eksplisit, tanpa AI):

| Shock | Efek yang disampel |
|---|---|
| Kehilangan pekerjaan | Pendapatan berhenti N bulan (N dari min/mode/maks) |
| Pengeluaran mendadak | Expense sekali, nominal dari min/mode/maks |
| Lonjakan inflasi | Biaya hidup naik x% mulai bulan m |
| Penghasilan sampingan gagal | Income bulanan tambahan tidak datang |

Tiap shock punya: **probabilitas terjadi** (0–100%, diisi pengguna), **bulan mulai** (tetap atau rentang), dan **besaran** (min/mode/maks). Di tiap iterasi shock "dilempar": kalau terjadi, ia menjadi `TimelineEvent` biasa yang ditambahkan ke salinan skenario, lalu `simulateScenario` dipanggil. Semua nominal lewat `roundRupiah`.

**Reproducibility:** satu aliran `mulberry32(scenario.monteCarloSeed)` dipakai berurutan. Input dan seed sama menghasilkan output sama persis. Default **2.000 iterasi** (call saya; dapat diubah 500–10.000).

**Eksekusi:** dijalankan di Web Worker agar UI tetap responsif. Modul engine yang sama diimpor di worker dan di tes, sehingga hasil tes di main thread identik dengan hasil di worker.

### Output (`StressTestResult` per skenario)

- **Probabilitas defisit** (persen iterasi yang pernah saldo negatif) beserta margin galat simulasi (± dari standard error binomial), supaya jelas bahwa angkanya punya ketidakpastian.
- **Probabilitas jatuh di bawah dana darurat.**
- Pita P10/P50/P90 saldo per bulan (fan chart ECharts yang sudah ada).
- **Histogram bulan defisit pertama** (di antara iterasi yang gagal) dan persentil runway.
- **Dana cadangan tambahan** yang dibutuhkan agar probabilitas defisit ≤ 5% (persentil ke-95 dari kekurangan terbesar).
- Perbandingan probabilitas defisit antar skenario berdampingan.

### Antarmuka

Sub-tab baru **Stress Test** di `TrajectoryZone` (di samping chart / compare / ledger / tornado). Panel kiri: asumsi dan daftar shock (input angka dan slider bulan; drag-and-drop di timeline adalah *stretch*, bukan syarat). Panel kanan: fan chart, histogram, kartu probabilitas defisit. Jika pengguna belum mengubah asumsi default, tampil banner "Hasil eksploratif: asumsi masih default". Setiap kartu hasil memuat kalimat "bersyarat pada asumsi".

### Penyimpanan dan migrasi

Workspace mendapat field opsional `stressTest` (asumsi, shock, jumlah iterasi). `schemaVersion` menerima `chronos.genesis.v0.1` dan `v0.2`; `stressTest` opsional dan default dibuat saat dipakai, jadi file v0.1 lama terbaca tanpa perubahan. Dexie **tidak** perlu naik versi (skema index sama; payload divalidasi Zod saat dimuat) — dikoreksi saat menyusun rencana. Export/import JSON memuat konfigurasi stress test dan seed.

### Pengujian (bagian dari definisi selesai)

- Distribusi degenerate (min = mode = maks) dan semua probabilitas shock 0 menghasilkan jalur **identik** dengan `simulateScenario`.
- Probabilitas shock 100% selalu memunculkan event; 0% tidak pernah.
- Seed sama dan input sama menghasilkan hasil identik, termasuk setelah round-trip JSON.
- Probabilitas defisit naik (tidak turun) ketika probabilitas shock dinaikkan, dengan seed tetap.
- Hasil worker sama dengan hasil main thread.
- Import workspace v0.1 lama tetap berhasil dan tidak mengubah hasil deterministiknya.
- Tes komponen: sub-tab Stress Test tampil, banner asumsi default muncul.

## 7. Keterbatasan yang wajib ditulis di README

- Variabel disampel **independen** (tidak ada korelasi, misalnya PHK dan resesi tidak saling menaikkan peluang).
- Distribusi segitiga adalah pilihan modeling, bukan hasil estimasi dari data nyata; ekor ekstrem (fat tail) tidak tercakup.
- Hasil = konsekuensi dari asumsi, bukan prediksi.

## 8. Dikerjakan builder (tidak dikunci di sini)

Nilai default tiap distribusi per preset, gaya visual chart dan histogram, cara bundling worker di Vite, nama file dan struktur modul baru di `src/engine/`, copy UI.

## 9. Keputusan yang diambil Claude (Nang bisa koreksi)

1. README Indonesia dengan ringkasan English.
2. Lisensi MIT.
3. Pendekatan sampling event (bukan engine stokastik).
4. 2.000 iterasi default, dalam Web Worker.
5. Input angka/slider dulu, drag-and-drop belakangan.
6. Studi kasus memakai preset contoh, bukan data pribadi.

## 10. Pertanyaan terbuka untuk Nang

1. Nama repo dan URL Pages yang diinginkan (menentukan `base`). Atau pakai domain sendiri?
2. Studi kasus: cukup preset contoh, atau mau skenario fiktif yang terinspirasi situasimu (tanpa angka asli)?
