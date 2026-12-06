# Chronos Portfolio Pack + Stress Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menjadikan Chronos repo portofolio yang siap dinilai (git, demo GitHub Pages, README, studi kasus) dan menambah fitur Stress Test: Monte Carlo dengan shock krisis yang menghasilkan probabilitas defisit.

**Architecture:** Mesin `simulateScenario` tetap deterministik dan tidak diubah. Stress test mengambil sampel asumsi dan event krisis di tiap iterasi, menambahkannya ke salinan skenario sebagai `TimelineEvent` biasa, lalu memanggil `simulateScenario`. Eksekusi di Web Worker; UI baru berupa sub-tab "Stress Test" di `TrajectoryZone`.

**Tech Stack:** React 19, TypeScript, Vite 6, Zustand, Zod, Dexie, ECharts, Vitest + Testing Library (jsdom), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-06-portfolio-stress-test-design.md`

## Global Constraints

- Semua nominal uang integer rupiah; nilai turunan persentase lewat `roundRupiah` (`src/engine/rounding.ts`).
- Input dan seed sama menghasilkan output sama persis (`mulberry32(scenario.monteCarloSeed)`, satu aliran berurutan).
- `simulateScenario` dan `simulateSeededRangeBand` tidak diubah.
- Tanpa AI dan tanpa network call; semua fungsi inti tetap jalan offline.
- Default 2.000 iterasi, rentang yang diizinkan 500–10.000.
- Setiap hasil stress test berlabel "bersyarat pada asumsi yang kamu masukkan"; banner "Hasil eksploratif: asumsi masih default" tampil selama `userEdited === false`.
- Data keuangan pribadi Nang tidak boleh masuk repo; studi kasus hanya dari preset contoh (`isExampleData: true`).
- Commit message diakhiri trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. **Jangan `git push`**; push dilakukan Nang.
- Bahasa UI dan README: Indonesia.

## Review Focus

1. File JSON v0.1 lama dan record IndexedDB lama harus tetap terbaca dan menghasilkan simulasi deterministik yang sama (Task 3).
2. Shock dengan rentang bulan mulai melebihi `horizonMonths` (mis. horizon 3, mulai 1–12) harus di-clamp, tanpa crash dan tanpa event di luar horizon (Task 5).
3. Workspace kosong/nol (`createBlankWorkspacePreset`, pendapatan 0) tidak boleh menghasilkan `NaN`, pembagian nol, atau probabilitas di luar 0–1 (Task 6).
4. `job_loss` saat skenario sudah berada di masa jeda tanpa gaji (`isZeroGap`) tidak boleh menggandakan kehilangan pendapatan (event bernilai 0) (Task 5).
5. Perubahan konfigurasi beruntun saat worker masih jalan: hasil lama (stale) tidak boleh menimpa hasil baru, dan error worker tampil sebagai status, bukan layar kosong (Task 7).

---

### Task 1: Inisialisasi repo dan kebersihan folder

**Files:**
- Create: `.gitignore`, `LICENSE`
- Move: `chronos.md` → `docs/vision.md` (hapus front matter YAML Anytype di baris 1–12)
- Test: tidak ada (verifikasi lewat perintah)

**Interfaces:** Produces: repo git dengan commit dasar; semua task berikutnya commit ke sini.

- [ ] **Step 1: Baseline hijau.** Run: `npm test && npm run build`. Expected: semua tes PASS, build sukses. Kalau gagal, berhenti dan laporkan; jangan lanjut.
- [ ] **Step 2: Buat `.gitignore`** berisi `node_modules`, `dist`, `*.log`, `.DS_Store`, `project-minefield.md`, `schemas/`. (Dua yang terakhir adalah bank ide pribadi dan artefak ekspor Anytype; tetap di disk, tidak masuk repo. Ini keputusan Claude, Nang bisa membatalkan.)
- [ ] **Step 3: Pindahkan `chronos.md` ke `docs/vision.md`** dan buang front matter YAML.
- [ ] **Step 4: Buat `LICENSE` MIT**, pemegang hak cipta "Anang Lesmana", tahun 2026.
- [ ] **Step 5: `git init -b main`, lalu `git status`** dan pastikan `node_modules`, `dist`, `project-minefield.md`, `schemas/` tidak muncul.
- [ ] **Step 6: Commit** `chore: initialise repository` (semua file kecuali yang di-ignore).

### Task 2: Build aman subpath + deploy GitHub Pages

**Files:**
- Modify: `vite.config.ts` (tambah `base: process.env.VITE_BASE ?? '/'`), `index.html` (path `/icons/...` dan `/manifest.webmanifest` → `%BASE_URL%icons/...`, `%BASE_URL%manifest.webmanifest`), `public/manifest.webmanifest`, `public/sw.js`, `src/main.tsx` (registrasi SW)
- Create: `.github/workflows/pages.yml`, `src/pwa.test.ts`

**Interfaces:** Produces: build yang jalan di `/` maupun `/<nama-repo>/`; env `VITE_BASE` dipakai workflow.

- [ ] **Step 1: Tulis tes gagal `src/pwa.test.ts`** (baca file dengan `node:fs`): `manifest start_url === './'`, setiap `icons[].src` tidak diawali `/`, dan `public/sw.js` tidak memuat string `'/index.html'` literal sebagai item `APP_SHELL`.
- [ ] **Step 2: Run** `npx vitest run src/pwa.test.ts`. Expected: FAIL.
- [ ] **Step 3: Ubah manifest** (`start_url: "./"`, icon `icons/chronos-mark.svg`, tambah `scope: "./"`) dan **`sw.js`**: turunkan `APP_SHELL` dari `self.registration.scope` (`new URL(p, self.registration.scope).href` untuk `''`, `index.html`, `manifest.webmanifest`, `icons/chronos-mark.svg`); naikkan `CACHE_NAME` ke `chronos-genesis-v0.2.0`. Di `src/main.tsx` registrasi SW memakai `${import.meta.env.BASE_URL}sw.js`.
- [ ] **Step 4: Ubah `vite.config.ts` dan `index.html`** seperti di bagian Files.
- [ ] **Step 5: Run** `npx vitest run src/pwa.test.ts`. Expected: PASS.
- [ ] **Step 6: Verifikasi build subpath.** Run: `VITE_BASE=/chronos/ npm run build && grep -c "/chronos/" dist/index.html`. Expected: angka ≥ 3 dan `grep -n 'href="/icons' dist/index.html` kosong. Lalu `npx vite preview --base /chronos/`, buka `http://localhost:4173/chronos/` di browser pane, dan pastikan konsol tanpa 404 serta aplikasi tampil.
- [ ] **Step 7: Buat `.github/workflows/pages.yml`**: trigger `push` ke `main`; job build: checkout, setup-node (Node 22, cache npm), `npm ci`, `npm test`, `npm run build` dengan `VITE_BASE: /${{ github.event.repository.name }}/`, `actions/upload-pages-artifact` (path `dist`); job deploy: `actions/deploy-pages`; permissions `pages: write`, `id-token: write`, `contents: read`.
- [ ] **Step 8: Commit** `feat: subpath-safe build and GitHub Pages workflow`.

### Task 3: Skema v0.2 + tipe konfigurasi stress test

**Files:**
- Modify: `src/types/chronos.ts` (skema workspace), `src/data/presets.ts` (6 literal versi), `src/storage/db.ts` tidak perlu diubah
- Create: `src/engine/stress/defaults.ts`
- Test: `src/types/chronos.test.ts`

**Interfaces:**
- Produces (di `types/chronos.ts`):
  - `TriangularRangeSchema` = `{ min: number; mode: number; max: number }` dengan refine `min <= mode <= max`.
  - `StressShockKindSchema` = enum `'job_loss' | 'unexpected_expense' | 'inflation_spike' | 'side_income_failure'`.
  - `StressShockSchema` = `{ id: string; kind; label: string(1..60); probabilityPct: int 0..100; startMonthMin: int 1..60; startMonthMax: int 1..60 (>= startMonthMin); magnitude: TriangularRange }`. Makna `magnitude`: bulan (`job_loss`), rupiah (`unexpected_expense`), persen kenaikan biaya hidup (`inflation_spike`), tidak dipakai/0 (`side_income_failure`).
  - `StressAssumptionsSchema` = `{ incomePct, expensePct, newSalaryPct: TriangularRange (persen terhadap nilai sekarang); gapMonths: TriangularRange }`.
  - `StressConfigSchema` = `{ iterations: int 500..10000; assumptions; shocks: StressShock[] (maks 8); userEdited: boolean }`; `type StressConfig`.
  - `ChronosWorkspaceSchema.schemaVersion` = enum `['chronos.genesis.v0.1','chronos.genesis.v0.2']`; field `stressTest: StressConfigSchema.optional()`.
- Produces (di `defaults.ts`): `createDefaultStressConfig(snapshot: FinancialSnapshot, scenario: TimelineScenario): StressConfig` dengan `userEdited: false`, iterasi 2000, `incomePct/expensePct/newSalaryPct` = 85/100/115, `gapMonths` degenerate di `scenario.strategy.gapMonths`, dan tiga shock default: `unexpected_expense` (p 30%, bulan 1–horizon, magnitude 0.5×/1×/2× `baseMonthlyExpense`), `job_loss` (p 10%, 1–horizon, 1/3/6 bulan), `inflation_spike` (p 20%, 1–horizon, 5/10/20 persen). Fungsi ini dan `getEffectiveStressConfig(workspace, scenario)` (mengembalikan `workspace.stressTest` jika ada, selain itu default) diekspor.

- [ ] **Step 1: Tulis tes gagal `src/types/chronos.test.ts`:** (a) workspace preset v0.1 yang diserialisasi lewat `serializeWorkspaceToJson` dan di-parse `parseWorkspaceFromJson` tetap `ok` dan `simulateWorkspace` menghasilkan `endingBalance` identik dengan sebelum serialisasi; (b) fixture JSON v0.1 tanpa `stressTest` `ok`; (c) `TriangularRangeSchema.safeParse({min:5,mode:3,max:9}).success === false`; (d) `StressConfigSchema` menolak `iterations: 100` dan `probabilityPct: 101`; (e) `createDefaultStressConfig(...)` lolos `StressConfigSchema.parse` dan `userEdited === false`.
- [ ] **Step 2: Run** `npx vitest run src/types/chronos.test.ts`. Expected: FAIL (modul/skema belum ada).
- [ ] **Step 3: Implementasikan skema dan `defaults.ts`** sesuai Interfaces. Ganti 6 literal `'chronos.genesis.v0.1'` di `presets.ts` dengan `'chronos.genesis.v0.2'`.
- [ ] **Step 4: Run** `npm test`. Expected: seluruh tes PASS, termasuk tes lama. Run `npx tsc -b` tanpa error.
- [ ] **Step 5: Commit** `feat: add stress test config schema and v0.2 workspace version`.

### Task 4: Sampling dan statistik

**Files:**
- Create: `src/engine/stress/sampling.ts`, `src/engine/stress/stats.ts`
- Test: `src/engine/stress/sampling.test.ts`

**Interfaces:**
- Produces: `sampleTriangular(rand: () => number, range: TriangularRange): number` (inverse-CDF; **selalu menarik tepat satu angka acak**, termasuk saat `min === max`, supaya urutan aliran acak tidak bergeser), `sampleIntInRange(rand, min: number, max: number): number` (inklusif), `percentile(sorted: number[], q: number): number` (indeks `Math.floor((n - 1) * q)`, sama dengan `simulateSeededRangeBand`; `0` untuk array kosong), `binomialMarginOfError(p: number, n: number): number` (`1.96 * sqrt(p(1-p)/n)`).

- [ ] **Step 1: Tulis tes gagal:** `sampleTriangular` degenerate (`min=mode=max=7`) selalu 7 dan menggeser state aliran tepat satu draw; 10.000 sampel `{0,5,10}` bermean ≈ 5 (toleransi 0,1) dan semuanya di [0,10]; `{0,0,10}` tidak pernah di bawah 0; `sampleIntInRange(rand, 3, 3) === 3`; `percentile([1,2,3,4,5], 0.5) === 3`; `percentile([], 0.9) === 0`; `binomialMarginOfError(0, 100) === 0`.
- [ ] **Step 2: Run** `npx vitest run src/engine/stress/sampling.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** keempat fungsi sesuai Interfaces (jangan duplikasi `mulberry32`; impor dari `../prng`).
- [ ] **Step 4: Run tes yang sama.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: add triangular sampling and percentile helpers for stress test`.

### Task 5: Shock menjadi event

**Files:**
- Create: `src/engine/stress/shocks.ts`
- Test: `src/engine/stress/shocks.test.ts`

**Interfaces:**
- Consumes: `StressShock`, `sampleTriangular`, `sampleIntInRange`, `getMonthlyBaseRate`, `roundRupiah`, `TimelineScenario`, `FinancialSnapshot`.
- Produces: `applyShocks(snapshot: FinancialSnapshot, scenario: TimelineScenario, shocks: StressShock[], rand: () => number): { scenario: TimelineScenario; firedShockIds: string[] }`.

Aturan (menentukan hasil, bukan opsional):
- Untuk **tiap shock, selalu** tarik angka acak dalam urutan tetap: `u` (kejadian), lalu bulan mulai, lalu magnitude, **baik shock terjadi maupun tidak** (common random numbers, supaya menaikkan probabilitas hanya menambah shock yang terjadi). Shock terjadi bila `u < probabilityPct / 100`.
- Bulan mulai di-clamp ke `[1, snapshot.horizonMonths]`.
- `job_loss`: untuk tiap bulan `m` dari mulai sampai `min(horizon, mulai + bulanTerjatuh - 1)`, tambah satu event `once` expense bernilai `getMonthlyBaseRate(snapshot, scenario, m).amount` (0 bila sedang masa jeda), kategori `other`, judul memuat `label`.
- `unexpected_expense`: satu event `once` expense, `roundRupiah(magnitude)`, kategori `emergency`.
- `inflation_spike`: event `monthly` expense dari bulan mulai sampai horizon, nominal `roundRupiah(snapshot.baseMonthlyExpense * pct / 100)`, kategori `living`.
- `side_income_failure`: menghapus event ber-kategori `side_income` yang `startMonth >= mulai` dari salinan skenario.
- Id event unik (`stress-<shockId>-<n>`); judul dipotong ≤ 80 karakter; skenario asli tidak dimutasi.

- [ ] **Step 1: Tulis tes gagal:** (a) probabilitas 0 tidak pernah menembak dan skenario keluar identik (deep-equal) dengan masukan, probabilitas 100 selalu menembak; (b) `unexpected_expense` degenerate Rp 2.000.000 di bulan 4 menurunkan `endingBalance` tepat 2.000.000 vs tanpa shock; (c) `job_loss` 3 bulan di skenario `keep_current` Rp 6.000.000 menambah 3 event ber-nominal 6.000.000 dan `simulateScenario` menunjukkan `baseIncome + eventIncome - eventExpense` = 0 di bulan-bulan itu; (d) **Review Focus 4:** `job_loss` pada skenario `gap_then_new` dengan `gapMonths: 3` mulai bulan 1 menghasilkan event bernilai 0 untuk bulan 1–3 dan saldo akhir sama dengan tanpa shock; (e) **Review Focus 2:** horizon 3, `startMonthMin:1, startMonthMax:12` selama 200 seed tidak pernah menghasilkan event dengan `startMonth > 3` ataupun melempar error; (f) skenario masukan tidak berubah (deep-equal sebelum/sesudah); (g) dengan seed tetap, menaikkan `probabilityPct` dari 20 ke 60 membuat `firedShockIds` hasil 60% adalah superset dari hasil 20%.
- [ ] **Step 2: Run** `npx vitest run src/engine/stress/shocks.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan `applyShocks`** sesuai aturan di atas.
- [ ] **Step 4: Run tes yang sama.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: materialise stress shocks as timeline events`.

### Task 6: Mesin `runStressTest`

**Files:**
- Create: `src/engine/stress/run.ts`
- Modify: `src/types/chronos.ts` (tambah tipe hasil)
- Test: `src/engine/stress/run.test.ts`

**Interfaces:**
- Consumes: `applyShocks`, `sampleTriangular`, `percentile`, `binomialMarginOfError`, `simulateScenario`, `mulberry32`, `StressConfig`.
- Produces: `runStressTest(snapshot: FinancialSnapshot, scenario: TimelineScenario, config: StressConfig): StressTestResult` dan tipe `StressTestResult` = `{ scenarioId: string; iterations: number; seed: number; deficitProbability: number; deficitMarginOfError: number; belowReserveProbability: number; band: SeededRangeBandPoint[]; firstDeficitHistogram: Array<{ month: number; count: number }>; runwayPercentiles: { p10: number; p50: number; p90: number } | null; extraBufferFor5Pct: number; firedShockCounts: Record<string, number> }`.

Urutan tarikan acak per iterasi (tetap): `incomePct`, `expensePct`, `newSalaryPct`, `gapMonths` (dibulatkan ke integer ≥ 0, dipakai hanya bila `incomePhaseMode === 'gap_then_new'`), lalu `applyShocks`. Persen dikonversi ke pengali `pct/100` dan nominal lewat `roundRupiah`, `max(0, …)`. Definisi hasil: iterasi "defisit" bila `hasAnyDeficit`; "di bawah cadangan" bila ada bulan ≥ 1 dengan `isBelowReserve || isDeficit`; kekurangan iterasi = `max(0, -lowestBalance)`; `extraBufferFor5Pct` = `percentile(kekuranganTerurut, 0.95)`; `runwayPercentiles` dari `firstDeficitMonth` iterasi yang defisit (`null` bila tidak ada); `band` P10/P50/P90 saldo akhir per bulan 0..horizon; `firstDeficitHistogram` memuat bulan 1..horizon (nol disertakan).

- [ ] **Step 1: Tulis tes gagal:** (a) konfigurasi degenerate (semua pct 100/100/100, `gapMonths` degenerate, `shocks: []`) pada skenario "resign" preset karier: `deficitProbability === 1`, `band[m].p10 === p50 === p90 === simulateScenario(...).points[m].endingBalance`, `runwayPercentiles.p50` = `firstDeficitMonth` deterministik; pada skenario "bertahan": probabilitas 0, `runwayPercentiles === null`, `extraBufferFor5Pct === 0`; (b) seed sama dan config sama dua kali panggil menghasilkan hasil deep-equal, juga setelah `JSON.parse(JSON.stringify(result))`; seed berbeda menghasilkan `band` berbeda; (c) `deficitProbability` tidak turun ketika `probabilityPct` seluruh shock dinaikkan dari 10 ke 50 ke 90 (seed tetap); (d) `deficitMarginOfError` > 0 untuk probabilitas di antara 0 dan 1; (e) **Review Focus 3:** `createBlankWorkspacePreset()` dengan config default: semua angka finite (`Number.isFinite`), probabilitas ∈ [0,1], tidak melempar; (f) `iterations: 500` dan `10000` selesai di bawah 5 detik masing-masing; (g) jumlah `firstDeficitHistogram.count` = `round(deficitProbability * iterations)`; (h) `firedShockCounts[id]` ≈ `iterations * p` (toleransi 5 poin persen) untuk satu shock p=50%.
- [ ] **Step 2: Run** `npx vitest run src/engine/stress/run.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan `runStressTest` dan tipe `StressTestResult`** sesuai Interfaces (struktur loop seperti `simulateSeededRangeBand`, `src/engine/simulation.ts:401`).
- [ ] **Step 4: Run** `npm test`. Expected: seluruh tes PASS.
- [ ] **Step 5: Commit** `feat: add runStressTest engine with deficit probability and buffer estimate`.

### Task 7: Worker dan hook `useStressTest`

**Files:**
- Create: `src/engine/stress/stress.worker.ts`, `src/engine/stress/messages.ts`, `src/hooks/useStressTest.ts`
- Test: `src/hooks/useStressTest.test.tsx`

**Interfaces:**
- Produces (`messages.ts`): `StressRequest = { requestId: number; snapshot; scenario; config }`, `StressResponse = { requestId: number; ok: true; result: StressTestResult } | { requestId: number; ok: false; error: string }`, `handleStressRequest(req: StressRequest): StressResponse` (murni, membungkus `runStressTest` dengan try/catch).
- Produces (`useStressTest.ts`): `useStressTest(input: { snapshot: FinancialSnapshot; scenarios: TimelineScenario[]; config: StressConfig } | null): { status: 'idle' | 'running' | 'done' | 'error'; results: Record<string, StressTestResult>; error: string | null }` yang menghitung tiap skenario (satu `StressRequest` per skenario, berurutan; `results` diisi per `scenario.id`) dan menjalankan ulang (debounce 400 ms) tiap input berubah; memakai `Worker` bila tersedia (`new Worker(new URL('../engine/stress/stress.worker.ts', import.meta.url), { type: 'module' })`), selain itu menjalankan `handleStressRequest` di main thread; worker lama di-`terminate` dan balasan dengan `requestId` lama diabaikan.

- [ ] **Step 1: Tulis tes gagal:** (a) `handleStressRequest` mengembalikan `result` deep-equal dengan `runStressTest` untuk masukan yang sama (tes kesetaraan worker vs main thread); (b) masukan yang memicu throw (mis. `iterations: 0` yang lolos tipe) menghasilkan `{ ok: false, error }`; (c) **Review Focus 5:** dengan `renderHook`, ubah input dua kali beruntun cepat: hasil akhir yang tampil milik input kedua, dan `status` berakhir `done`; (c2) dengan 3 skenario, `results` memiliki tiga kunci sesuai `scenario.id`; (d) input `null` memberi `status: 'idle'`; (e) status `error` terisi `error` saat respons `ok: false`.
- [ ] **Step 2: Run** `npx vitest run src/hooks/useStressTest.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementasikan ketiga file.** Worker hanya `self.onmessage = e => postMessage(handleStressRequest(e.data))`.
- [ ] **Step 4: Run tes yang sama, lalu** `npm run build` untuk memastikan worker ter-bundle. Expected: PASS dan build sukses.
- [ ] **Step 5: Commit** `feat: run stress test in a web worker with stale-result protection`.

### Task 8: Sub-tab Stress Test (store + UI)

**Files:**
- Modify: `src/store/useChronosStore.ts` (tipe `TrajectorySubTab` tambah `'stress'`; action baru), `src/components/TrajectoryZone.tsx` (array `tabs` di sekitar baris 345 + render panel di blok seperti `tornado` baris ~821)
- Create: `src/components/StressTestPanel.tsx`, `src/components/StressConfigEditor.tsx`, `src/components/StressResults.tsx`
- Test: `src/components/StressTestPanel.test.tsx`

**Interfaces:**
- Consumes: `useStressTest`, `getEffectiveStressConfig`, `createDefaultStressConfig`, `EChartView`.
- Produces: action store `setStressConfig(config: StressConfig): void` (memakai `commitWorkspaceChange`, menyimpan ke `workspace.stressTest`, `schemaVersion: 'chronos.genesis.v0.2'`, masuk undo history); komponen `StressTestPanel` tanpa props (membaca store); label tab `'Stress Test'`.
- `StressConfigEditor` props: `{ config: StressConfig; horizonMonths: number; onChange: (next: StressConfig) => void }`; setiap perubahan mengirim config baru dengan `userEdited: true`. Isi: input iterasi (500–10.000), tiga rentang persen + rentang jeda (min/mode/maks), daftar shock (probabilitas, bulan mulai min/maks, magnitude min/mode/maks, hapus, tambah dari empat jenis), tombol "Reset ke default".
- `StressResults` props: `{ results: Record<string, StressTestResult>; scenarios: TimelineScenario[]; activeScenarioId: string; status; error; horizonMonths: number; isDefaultAssumptions: boolean }`: bagan batang perbandingan probabilitas defisit semua skenario berdampingan (skenario aktif disorot), lalu untuk skenario aktif: kartu probabilitas defisit (persen ± margin), kartu di bawah cadangan, kartu dana cadangan tambahan, runway P10/P50/P90, fan chart P10/P50/P90 (ECharts), histogram bulan defisit pertama, banner default bila `isDefaultAssumptions`, dan kalimat "Hasil ini bersyarat pada asumsi yang kamu masukkan, bukan prediksi." selalu tampil. Teks status `running` ("Menghitung…") dan `error` jelas, bukan layar kosong.

- [ ] **Step 1: Tulis tes gagal `StressTestPanel.test.tsx`** (pola `renderApp` seperti `src/App.test.tsx`): (a) klik tab "Stress Test" menampilkan banner `Hasil eksploratif: asumsi masih default` dan kalimat "bersyarat pada asumsi"; (b) setelah `waitFor` muncul angka `Probabilitas defisit` berformat persen dan bagan perbandingan memuat kode semua skenario; (c) mengubah probabilitas satu shock menghilangkan banner (store `workspace.stressTest.userEdited === true`) dan hasil dihitung ulang; (d) `useChronosStore.getState().setStressConfig(...)` lalu undo memulihkan `workspace.stressTest` sebelumnya; (e) export JSON → import kembali mempertahankan `stressTest` dan seed; (f) tombol "Reset ke default" mengembalikan `userEdited: false`; (g) input iterasi di luar 500–10.000 dijepit ke batas.
- [ ] **Step 2: Run** `npx vitest run src/components/StressTestPanel.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementasikan action `setStressConfig`, tab, dan ketiga komponen** mengikuti gaya `TrajectoryZone` (variabel CSS `--text-muted`, `EChartView`, aksesibilitas: label input, `aria-label` chart seperti tornado).
- [ ] **Step 4: Run** `npm test && npx tsc -b`. Expected: seluruh tes PASS tanpa error tipe.
- [ ] **Step 5: Verifikasi visual.** Run `npm run dev`, buka tab Stress Test di browser pane (tema terang dan gelap, lebar mobile 375), pastikan tidak ada overflow dan konsol bersih.
- [ ] **Step 6: Commit** `feat: add Stress Test sub-tab with assumptions editor and results`.

### Task 9: README, studi kasus, dan finalisasi

**Files:**
- Create: `README.md`, `docs/case-study.md`, `docs/img/*.png`, `src/engine/stress/caseStudy.test.ts`
- Modify: `index.html` (`<title>` dan `description` ke V0.2), `package.json` (`version` `0.2.0`, `name` tetap)

**Interfaces:** Consumes: `createCareerTransitionPreset`, `createDefaultStressConfig`, `runStressTest`.

- [ ] **Step 1: Tulis `caseStudy.test.ts`** yang memegang angka yang akan dikutip di studi kasus: untuk tiap skenario preset karier dengan config default dan seed bawaan, `deficitProbability`, `extraBufferFor5Pct`, dan `runwayPercentiles` (assert nilai persis hasil run pertama; salin angka dari output run, bukan dari perkiraan). Run `npx vitest run src/engine/stress/caseStudy.test.ts`; yang pertama kali akan FAIL, ganti placeholder dengan angka aktual, run lagi sampai PASS.
- [ ] **Step 2: Ambil screenshot** (tema terang, tab Chart dan tab Stress Test) lewat browser pane, simpan ke `docs/img/`.
- [ ] **Step 3: Tulis `docs/case-study.md`** dengan suara Nang (draf kasar boleh diganti Nang): pertanyaan keputusan, asumsi (tegaskan data contoh), temuan per skenario memakai angka dari `caseStudy.test.ts`, switching point, dan keterbatasan.
- [ ] **Step 4: Tulis `README.md`** (Indonesia, ringkasan 3 baris English di atas): masalah, screenshot, link demo (`https://bushidoways.github.io/<nama-repo>/` dengan penanda yang jelas untuk diisi Nang), cara menjalankan (`npm ci`, `npm run dev`, `npm test`), metode (integer rupiah, switching point, tornado, Monte Carlo + shock, seed), **bagian Keterbatasan** (variabel independen, distribusi segitiga pilihan modeling, tanpa fat tail, hasil = konsekuensi asumsi), struktur proyek, lisensi, link ke `docs/vision.md` dan `docs/case-study.md`.
- [ ] **Step 5: Verifikasi akhir.** Run: `npm test && npm run build`. Expected: semua PASS, build sukses. Run `VITE_BASE=/chronos/ npm run build` dan ulangi pemeriksaan subpath Task 2.
- [ ] **Step 6: Commit** `docs: add README, case study and v0.2 metadata`. Lalu beri tahu Nang: repo siap, **push dan aktivasi Pages (Settings → Pages → Source: GitHub Actions) dilakukan Nang**.
