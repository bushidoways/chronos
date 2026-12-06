<!--
DRAF AWAL. Struktur dan angka sudah benar (angka dikunci oleh src/engine/stress/caseStudy.test.ts
dan src/engine/simulation.test.ts), tapi nadanya masih netral. Tulis ulang dengan suaramu sendiri
sebelum dipakai buat melamar kerja.
-->

# Studi kasus: apakah resign untuk pindah karier itu masuk akal?

> Semua angka di sini berasal dari **data contoh fiktif** bawaan Chronos, bukan data keuangan siapa pun.
> Hasil stress test adalah konsekuensi dari asumsi bawaan yang belum disesuaikan, bukan prediksi.

## Pertanyaan keputusan

Seorang pekerja bergaji Rp6 juta per bulan ingin pindah ke bidang data analytics. Tiga pilihan:

| Jalur | Rencana |
|---|---|
| **A. Bertahan** | Tetap di pekerjaan sekarang, tidak belajar. |
| **B. Resign dan fokus belajar** | Berhenti kerja, 3 bulan tanpa gaji, pelatihan Rp3 juta, gaji baru Rp8 juta mulai bulan ke-4. |
| **C. Transisi bertahap** | Tetap bekerja sambil belajar, pelatihan Rp3 juta, gaji baru Rp8 juta mulai bulan ke-7. |

Kondisi awal: tabungan Rp15 juta, biaya hidup Rp4,5 juta per bulan, dana darurat yang diinginkan 6 bulan biaya hidup (Rp27 juta), horizon 12 bulan.

![Proyeksi saldo tiga jalur](img/timeline-chart.jpg)

## Temuan 1: simulasi deterministik

Tanpa ketidakpastian apa pun, hasilnya:

| Saldo | A | B | C |
|---|---|---|---|
| Bulan ke-3 | Rp19,5 juta | **-Rp1,5 juta** | Rp16,5 juta |
| Bulan ke-6 | Rp24 juta | Rp9 juta | Rp21 juta |
| Bulan ke-12 | Rp33 juta | Rp30 juta | Rp42 juta |

Jalur B sudah menyentuh saldo negatif di bulan ke-3. Angka akhir Rp30 juta tidak berarti jalur ini layak: untuk sampai ke sana, defisit Rp1,5 juta itu harus ditutup dari sumber lain, dan Chronos sengaja tidak menyembunyikannya.

## Temuan 2: titik balik (switching point)

- Modal awal minimum agar B tidak pernah negatif: **Rp16,5 juta**, kurang Rp1,5 juta dari tabungan yang ada.
- Gaji baru yang membuat saldo akhir B menyamai A: **Rp8.333.334 per bulan**.
- Masa jeda tanpa gaji terpanjang yang masih aman: **2 bulan** (rencana B memakai 3).

## Temuan 3: stress test

Stress test menjalankan 2.000 variasi dengan seed tetap. Setiap variasi mengubah gaji, biaya hidup, dan gaji baru dalam rentang 85–115%, lalu melempar tiga event krisis dengan peluang bawaan: pengeluaran mendadak (30%), kehilangan pekerjaan 1–6 bulan (10%), dan lonjakan inflasi (20%).

| | A. Bertahan | B. Resign | C. Transisi |
|---|---|---|---|
| Probabilitas pernah defisit | 1,95% | **97,65%** | 2,6% |
| Margin galat simulasi (95%) | ± 0,6 poin | ± 0,7 poin | ± 0,7 poin |
| Saldo akhir di bawah dana darurat | 38,25% | 50,05% | **9,75%** |
| Tambahan kas awal agar risiko ≤ 5% | Rp0 | **Rp8.781.782** | Rp0 |
| Median saldo bulan ke-12 | Rp29,9 juta | Rp27,1 juta | Rp39,3 juta |

![Ringkasan stress test](img/stress-summary.jpg)

![Rentang saldo dan bulan defisit pertama](img/stress-fan-histogram.jpg)

## Apa artinya

1. **Jalur C unggul di semua ukuran.** Risiko defisit rendah, saldo akhir tertinggi, dan paling kecil kemungkinannya berakhir di bawah dana darurat. Syaratnya: belajar sambil bekerja benar-benar jalan dan gaji baru mulai bulan ke-7.
2. **Jalur B hampir pasti defisit, dan jumlah kekurangannya lebih besar dari kesan awal.** Simulasi tunggal hanya menunjukkan kurang Rp1,5 juta. Begitu gaji, biaya, dan kejadian tak terduga ikut bervariasi, kas tambahan yang dibutuhkan agar risikonya turun ke 5% naik menjadi sekitar Rp8,8 juta. Defisit hampir selalu pertama kali terjadi di bulan ke-3.
3. **Jalur A aman tanpa kejutan, tapi tidak kebal.** Tanpa event krisis, peluang defisitnya 0%. Dengan event krisis bawaan menjadi sekitar 2%, dan hampir seluruhnya datang dari kehilangan pekerjaan: PHK sendirian menyumbang 1,1%, pengeluaran mendadak atau lonjakan inflasi sendirian 0%, sisanya terjadi ketika PHK bertemu salah satu dari keduanya. Hampir 4 dari 10 variasi juga berakhir di bawah target dana darurat, karena tabungan awal memang belum mencapai target itu.

## Batasan yang harus dibaca bersama angka di atas

- Rentang 85–115% dan peluang event krisis adalah **placeholder** bawaan, bukan hasil estimasi dari data. Mengubahnya mengubah hasil.
- Semua variabel disampel **independen**. Dalam kenyataan, PHK dan lonjakan inflasi bisa saling berkaitan.
- Distribusinya segitiga. Kejadian ekstrem di luar rentang yang kamu masukkan tidak ikut dihitung.
- 2.000 variasi bukan 2.000 masa depan yang nyata; margin galat di atas hanya menggambarkan noise simulasi, bukan ketidakpastian model.

## Cara memeriksa sendiri

```bash
npm ci
npm test
```

`src/engine/stress/caseStudy.test.ts` mengunci seluruh angka di tabel stress test, dan `src/engine/simulation.test.ts` mengunci angka deterministik dan switching point. Kalau mesin atau data contoh berubah, tes gagal dan dokumen ini perlu diperbarui.
