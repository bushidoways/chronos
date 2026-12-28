# Chronos

**Personal Decision Intelligence.** Explore the future before you commit to it.

> **EN, in short:** Chronos is a local-first simulator for personal career and finance decisions. It compares parallel
> timelines with a deterministic integer-rupiah engine, finds switching points, and stress-tests each plan with a
> seeded Monte Carlo that reports how often a plan runs out of money. No backend, no account, no AI required.

**Demo:** https://bushidoways.github.io/chronos/

![Proyeksi saldo tiga jalur](docs/img/timeline-chart.jpg)

## Kenapa dibuat

Keputusan seperti "resign dulu atau belajar sambil kerja?" biasanya dijawab dengan perasaan atau satu angka di spreadsheet.
Chronos menguji keputusan itu sebelum dijalani: berapa saldonya tiap bulan, di titik mana pilihan lain jadi lebih baik, dan
seberapa kuat rencana itu kalau keadaan memburuk. Fondasinya matematika yang bisa diperiksa, bukan narasi dari AI.

## Apa yang bisa dilakukan

- **Percabangan timeline.** Bandingkan sampai enam jalur dengan event pemasukan dan pengeluaran sendiri, lalu buat cabang dari jalur yang sudah ada mulai bulan mana pun. Bulan sebelum titik cabang selalu mengikuti jalur induk, dan mengubah cabang tidak pernah mengubah induknya. Masa jeda tanpa gaji dihitung dari bulan cabang, jadi "resign di bulan 6" bisa dimodelkan.
- **Simulasi arus kas bulanan** dengan jadwal gajian, biaya hidup, inflasi, kenaikan gaji, dan deteksi saldo negatif, termasuk saldo yang sempat negatif di tengah bulan sebelum gaji masuk.
- **Switching point.** Modal minimum agar jalur tidak pernah negatif, gaji baru yang membuat dua jalur impas, dan masa jeda tanpa gaji terpanjang yang masih aman.
- **Analisis sensitivitas** berbentuk diagram tornado.
- **Stress test.** Atur rentang asumsi dan event krisis, lalu lihat probabilitas defisit tiap jalur (termasuk saldo yang minus di tengah bulan sebelum gajian), rentang saldo P10/P50/P90, kapan defisit pertama terjadi, dan berapa kas tambahan yang dibutuhkan agar risikonya turun ke 5%.
- **Decision Blackbox.** Kunci keputusan beserta proyeksinya, lalu isi pemasukan dan pengeluaran yang benar-benar terjadi tiap bulan. Chronos menunjukkan selisih saldo, seberapa jauh asumsi pemasukan dan pengeluaran meleset (WAPE dan bias), dan berapa bulan saldo aktual masih di dalam pita P10–P90 stress test. Proyeksi yang dikunci tidak ikut berubah walau workspace diedit.
- **Lokal penuh.** Data tersimpan di IndexedDB, bisa diekspor dan diimpor sebagai JSON, dan dilengkapi service worker untuk mode offline. Data tersimpan yang tidak bisa dibuka tidak dibuang diam-diam: aplikasi memberi tahu dan menyediakan unduhan cadangannya.

![Ringkasan stress test](docs/img/stress-summary.jpg)

## Cara kerja

| Bagian | Pendekatan |
|---|---|
| Uang | Integer rupiah. Nilai turunan persentase dibulatkan dengan satu aturan (*half away from zero*) di seluruh mesin. |
| Determinisme | Input sama menghasilkan output sama. Acak memakai `mulberry32` dengan seed yang disimpan per jalur dan ikut diekspor. |
| Stress test | Tiap iterasi mengambil sampel asumsi (distribusi segitiga min / paling mungkin / maks) dan melempar event krisis. Event yang terjadi ditambahkan ke salinan jalur sebagai event biasa (khusus kehilangan pekerjaan: gajinya dihentikan selama beberapa bulan), lalu **mesin deterministik yang sama** menghitung hasilnya. |
| Performa | Stress test berjalan di Web Worker, jadi UI tetap responsif. Worker dan fallback di thread utama memakai handler yang sama (`handleStressRequest`), dan tes memverifikasi handler itu terhadap `runStressTest`; pembuatan Worker sungguhan belum diuji otomatis. |
| Defisit | Tidak pernah dianggap otomatis tertutup. Saldo negatif ditampilkan apa adanya. |

## Keterbatasan

Bagian ini sengaja ditulis jelas, karena hasil simulasi gampang terlihat lebih meyakinkan daripada seharusnya.

- Hasil stress test **bersyarat pada asumsi yang kamu masukkan**. Asumsi bawaan adalah placeholder, dan aplikasi menandainya sampai kamu mengubahnya.
- Variabel disampel **independen**; tidak ada korelasi antar kejadian (misalnya PHK dan resesi).
- Distribusi segitiga adalah pilihan pemodelan, bukan hasil estimasi dari data nyata, dan kejadian ekstrem di luar rentang tidak tercakup.
- 2.000 iterasi bukan 2.000 masa depan. Margin galat yang ditampilkan hanya menggambarkan noise simulasi.
- Cabang yang dibuat sebelum versi 0.3.0 tetap memakai aturannya sendiri sejak bulan 1 supaya angkanya tidak berubah. Buat ulang cabangnya untuk memakai perilaku baru.
- Model baru mencakup dimensi finansial. Waktu, kesehatan, dan hubungan sosial belum disimulasikan.

## Studi kasus

[Apakah resign untuk pindah karier itu masuk akal?](docs/case-study.md) menjalankan tiga jalur dengan data contoh fiktif.
Semua angkanya dikunci oleh tes, jadi bisa kamu cek sendiri dengan `npm test`.

## Menjalankan

Butuh Node.js 22.

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # tes mesin, skema, worker, dan komponen
npm run build    # output di dist/
```

Untuk build di subpath (misalnya GitHub Pages), set `VITE_BASE`:

```bash
VITE_BASE=/chronos/ npm run build
```

Deploy otomatis lewat `.github/workflows/pages.yml`. Aktifkan **Settings → Pages → Source: GitHub Actions** di repo.

## Struktur proyek

```
src/
  engine/            mesin simulasi, switching point, sensitivitas
    stress/          sampling, event krisis, runStressTest, worker
  components/        UI (timeline, panel stress test, modal)
  hooks/             useStressTest dan hook UI lain
  store/             state Zustand dengan undo/redo
  storage/           IndexedDB (Dexie) dan ekspor/impor JSON
  types/             skema Zod dan tipe
  data/              preset contoh
docs/
  vision.md          visi produk dan roadmap
  case-study.md      studi kasus
  superpowers/       desain dan rencana implementasi
```

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, Zod, Dexie, Apache ECharts, Motion, Vitest dan Testing Library.

## Roadmap

Visi lengkap ada di [docs/vision.md](docs/vision.md). Yang belum dikerjakan: anggaran waktu mingguan (Time Economy), pencarian mundur dari target (Reverse Engineering), dan aplikasi desktop.

## Lisensi

MIT. Lihat [LICENSE](LICENSE).
