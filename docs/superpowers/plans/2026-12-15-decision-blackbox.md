# Decision Blackbox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pengguna bisa mengunci keputusan beserta proyeksinya, mengisi pemasukan dan pengeluaran aktual per bulan, lalu melihat deviasi, bias asumsi, dan cakupan pita stress test.

**Architecture:** Keputusan disimpan sebagai `decisions[]` opsional di dalam workspace JSON (skema v0.3), jadi Dexie, ekspor/impor, dan undo ikut jalan tanpa jalur baru. Logika murni (kalender, pembekuan, metrik) ada di `src/engine/blackbox/` tanpa React. UI berupa satu dialog kunci dan satu sub-tab "Blackbox" di `TrajectoryZone`.

**Tech Stack:** React 19, TypeScript 5.7, Zustand 5, Zod 3, ECharts 5 (lewat `EChartView`), Vitest 3 + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-15-decision-blackbox-design.md`

## Global Constraints

- Semua nominal integer rupiah. Nominal hasil hitung lewat `roundRupiah` (`src/engine/rounding.ts`). Persentase dibulatkan hanya saat ditampilkan, pakai `formatProbability` (`src/engine/formatters.ts`).
- Skema baru `chronos.genesis.v0.3`. v0.1 dan v0.2 tetap harus lolos parse. Setiap workspace yang di-commit lewat store ditulis sebagai v0.3.
- Maksimal 12 keputusan per workspace. `reasoning` maks 1.000 karakter dan terkunci; `title` (maks 100) dan `lessons` (maks 2.000) bisa diubah.
- Bulan kalender format `YYYY-MM`. Label bulan Indonesia singkat: `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des` (contoh `Jan 2027`).
- Copy UI memakai bahasa asumsi, tidak menghakimi pengguna. Teks persis ada di Task 8.
- Data contoh fiktif saja. Tidak ada dependency baru.
- `npm test` dan `npm run build` harus hijau di akhir setiap task. Angka di `src/engine/stress/caseStudy.test.ts` tidak boleh berubah.

## Review Focus

1. Workspace v0.2 yang sudah tersimpan di IndexedDB harus tetap ter-load setelah skema v0.3; `loadAllWorkspacesLocal` membuang diam-diam yang gagal parse. Tes di Task 1.
2. Input aktual dikosongkan atau diisi teks bukan angka harus tersimpan sebagai `null`, bukan `0` atau `NaN`. Tes di Task 8.
3. Tombol "Kunci" diklik dua kali saat stress test sedang jalan harus menghasilkan satu keputusan saja. Tes di Task 7.
4. Jalur yang dipilih dihapus dari workspace setelah dikunci; panel tetap tampil dari data beku. Tes di Task 8.
5. Bulan kalender melewati pergantian tahun (Des ke Jan) harus benar. Tes di Task 2.

---

### Task 1: Skema v0.3 dan `DecisionRecord`

**Files:**
- Modify: `src/types/chronos.ts`
- Modify: `src/store/useChronosStore.ts` (`commitWorkspaceChange`, `setStressConfig`, literal v0.2 di sekitar baris 423)
- Modify: `src/data/presets.ts` (semua literal `'chronos.genesis.v0.2'`)
- Modify: `src/components/StressTestPanel.test.tsx:100` (ekspektasi jadi v0.3)
- Test: `src/types/chronos.test.ts`

**Interfaces:**
- Produces:
  - `CURRENT_SCHEMA_VERSION = 'chronos.genesis.v0.3' as const`
  - `CalendarMonthSchema` (regex `^\d{4}-(0[1-9]|1[0-2])$`)
  - `ProjectionPoint { month: number (int 0..60); totalIncome: number; totalExpense: number; endingBalance: number }` (titik simulasi dimulai dari bulan 0)
  - `SeededRangeBandPointSchema` untuk tipe `SeededRangeBandPoint` yang sudah ada (`month` int ≥ 0, `p10/p50/p90` int)
  - `DecisionActual { month: number (int 1..60); income: number | null; expense: number | null }` (int 0..1e12 atau null)
  - `DecisionRecord { id; title (1..100); lockedAt (ISO string); startMonth (CalendarMonth); chosenScenarioId; reasoning (maks 1000); frozenInputs: { snapshot: FinancialSnapshot; scenarios: TimelineScenario[] (1..6); stressConfig: StressConfig }; projections: Array<{ scenarioId: string; points: ProjectionPoint[] }>; stressBand: { band: SeededRangeBandPoint[]; deficitProbability: number (0..1) } | null; engineVersion: string (maks 60); actuals: DecisionActual[]; lessons: string (maks 2000) }`
  - `DecisionRecordSchema` dengan refine: `chosenScenarioId` ada di `frozenInputs.scenarios`; `actuals[].month` unik dan `<= frozenInputs.snapshot.horizonMonths`.
  - `ChronosWorkspaceSchema.schemaVersion` menerima v0.1, v0.2, v0.3; field baru `decisions: z.array(DecisionRecordSchema).max(12).optional()` dengan refine id keputusan unik.

- [ ] **Step 1: Tulis tes yang gagal** di `src/types/chronos.test.ts`, `describe('workspace schema v0.3 with decisions')`:
  - `parses every preset written as v0.2 (stored-data regression)`: untuk setiap preset dari `src/data/presets.ts`, `{ ...preset, schemaVersion: 'chronos.genesis.v0.2', decisions: undefined }` lolos `ChronosWorkspaceSchema.safeParse`.
  - `parses a v0.3 workspace with a decision and round-trips it through JSON`: fixture keputusan minimal dibuat manual di file tes (1 jalur, titik bulan 0 dan 1, 1 actual `{ month: 1, income: 5_000_000, expense: null }`); `parseWorkspaceFromJson(serializeWorkspaceToJson(ws))` mengembalikan `ok: true` dan `data.decisions` sama persis.
  - `rejects invalid decisions`: masing-masing gagal parse: `startMonth: '2027-13'`, actual `income: -1`, dua actual dengan `month: 1`, actual `month` lebih dari horizon, `chosenScenarioId` yang tidak ada di `frozenInputs.scenarios`, 13 keputusan, dua keputusan dengan id sama.
- [ ] **Step 2: Jalankan** `npx vitest run src/types/chronos.test.ts`. Expected: FAIL (v0.3 ditolak / `decisions` hilang setelah parse).
- [ ] **Step 3: Implementasikan skema** di `src/types/chronos.ts` sesuai Interfaces.
- [ ] **Step 4: Stempel versi di store.** `commitWorkspaceChange` menulis `schemaVersion: CURRENT_SCHEMA_VERSION` ke `stamped`. Hapus literal v0.2 di `setStressConfig` dan di sekitar baris 423. Ganti literal di `presets.ts` dengan `CURRENT_SCHEMA_VERSION`. Ubah `StressTestPanel.test.tsx:100` jadi `'chronos.genesis.v0.3'`.
- [ ] **Step 5: Jalankan** `npm test`. Expected: semua PASS.
- [ ] **Step 6: Commit** `feat: add v0.3 workspace schema with decision records`.

### Task 2: Helper bulan kalender

**Files:**
- Create: `src/engine/blackbox/calendar.ts`
- Test: `src/engine/blackbox/calendar.test.ts`

**Interfaces:**
- Produces:
  - `calendarMonthOf(startMonth: string, month: number): string` (bulan 1 = `startMonth`)
  - `formatCalendarMonth(calendarMonth: string): string`
  - `toCalendarMonth(date: Date): string` (waktu lokal)
  - `nextCalendarMonth(today: Date): string`
  - `isMonthEnded(startMonth: string, month: number, today: Date): boolean` (true kalau bulan kalendernya lebih awal dari `toCalendarMonth(today)`)
  - `isLateLock(lockedAt: string, startMonth: string): boolean` (true kalau `startMonth` lebih awal dari `toCalendarMonth(new Date(lockedAt))`)

- [ ] **Step 1: Tulis tes yang gagal:**
  - `calendarMonthOf('2026-11', 1) === '2026-11'`, `calendarMonthOf('2026-11', 3) === '2027-01'`, `calendarMonthOf('2026-12', 13) === '2027-12'`.
  - `formatCalendarMonth('2027-01') === 'Jan 2027'`, `formatCalendarMonth('2026-08') === 'Agu 2026'`.
  - `nextCalendarMonth(new Date(2026, 11, 15)) === '2027-01'`.
  - Dengan `today = new Date(2026, 11, 15)`: `isMonthEnded('2026-11', 1, today) === true`, `isMonthEnded('2026-11', 2, today) === false` (Desember belum selesai).
  - Dengan `lockedAt = new Date(2026, 11, 15).toISOString()`: `isLateLock(lockedAt, '2026-08') === true`, `isLateLock(lockedAt, '2026-12') === false`, `isLateLock(lockedAt, '2027-01') === false`.
- [ ] **Step 2: Jalankan** `npx vitest run src/engine/blackbox/calendar.test.ts`. Expected: FAIL (modul tidak ada).
- [ ] **Step 3: Implementasikan** di `calendar.ts`. Perbandingan bulan cukup perbandingan string `YYYY-MM`.
- [ ] **Step 4: Jalankan ulang.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: add calendar month helpers for decision blackbox`.

### Task 3: Pembekuan keputusan

**Files:**
- Create: `src/engine/blackbox/freeze.ts`
- Modify: `tsconfig.app.json` (tambah `"resolveJsonModule": true`)
- Test: `src/engine/blackbox/freeze.test.ts`

**Interfaces:**
- Consumes: `DecisionRecord`, `DecisionRecordSchema` (Task 1); `simulateWorkspace` (`src/engine/simulation.ts`); `StressTestResult`, `StressConfig`.
- Produces:
  - `ENGINE_VERSION: string` = `` `${packageJson.version}+${CHRONOS_ROUNDING_SPEC.id}` `` (import default `package.json`)
  - `interface LockDecisionInput { workspace: ChronosWorkspace; chosenScenarioId: string; title: string; reasoning: string; startMonth: string; now: Date; stressConfig: StressConfig; stressResult: StressTestResult | null; id?: string }`
  - `createDecisionRecord(input: LockDecisionInput): DecisionRecord` (id = `input.id ?? \`dec-${crypto.randomUUID()}\``, `actuals: []`, `lessons: ''`, `lockedAt: now.toISOString()`, `engineVersion: ENGINE_VERSION`; `frozenInputs` dan `stressConfig` disalin lewat `structuredClone`)

- [ ] **Step 1: Tulis tes yang gagal** memakai `createCareerTransitionPreset()` (setelah Task 6, preset membawa `decisions`; tes ini tidak bergantung pada itu):
  - `freezes projections for every scenario`: `projections.length === workspace.scenarios.length`; untuk tiap jalur, `points` sama dengan `simulateWorkspace(...)[id].points` yang dipetakan ke `{ month, totalIncome, totalExpense, endingBalance }`, termasuk bulan 0.
  - `stays unchanged when the workspace is edited afterwards`: ubah `workspace.snapshot.initialSavings` dan `workspace.scenarios[0].name` setelah membuat record; `record.frozenInputs` dan `record.projections` tidak berubah.
  - `keeps the band and deficit probability of the chosen scenario`: dengan `stressResult = runStressTest(...)` untuk jalur terpilih, `record.stressBand.band` sama dengan `stressResult.band` dan `deficitProbability` sama.
  - `stores null band when the stress test failed`: `stressResult: null` menghasilkan `stressBand: null`.
  - `generates distinct ids for two records made in the same millisecond`.
  - `produces a record that passes DecisionRecordSchema`.
- [ ] **Step 2: Jalankan** `npx vitest run src/engine/blackbox/freeze.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** `freeze.ts` dan aktifkan `resolveJsonModule`.
- [ ] **Step 4: Jalankan** `npm test && npm run build`. Expected: PASS, build sukses.
- [ ] **Step 5: Commit** `feat: freeze decision projections and stress band`.

### Task 4: Metrik proyeksi vs aktual

**Files:**
- Create: `src/engine/blackbox/metrics.ts`
- Test: `src/engine/blackbox/metrics.test.ts`

**Interfaces:**
- Consumes: `DecisionRecord` (Task 1), `calendarMonthOf` (Task 2).
- Produces:
  - `interface BlackboxMonthRow { month: number; calendarMonth: string; projectedIncome: number; actualIncome: number | null; projectedExpense: number; actualExpense: number | null; projectedBalance: number; actualBalance: number | null; balanceDelta: number | null; inBand: boolean | null }`
  - `interface BlackboxMetrics { rows: BlackboxMonthRow[]; completeMonths: number; contiguousMonths: number; lastBalanceDelta: number | null; incomeWape: number | null; expenseWape: number | null; incomeBias: number | null; expenseBias: number | null; bandCoverage: { inside: number; total: number } | null; enoughData: boolean }`
  - `computeBlackboxMetrics(decision: DecisionRecord): BlackboxMetrics`

Aturan yang tidak ditentukan oleh signature:
- Proyeksi diambil dari `projections` jalur `chosenScenarioId`. Satu baris per bulan 1..horizon (bulan 0 diabaikan).
- Baris separuh terisi: pemasukan dihitung di metrik pemasukan kalau `income !== null`, pengeluaran begitu juga. Bulan masuk `completeMonths` kalau keduanya terisi.
- `actualBalance` hanya untuk awalan bulan lengkap berurutan dari bulan 1: `frozenInputs.snapshot.initialSavings + Σ(income − expense)`. `contiguousMonths` = panjang awalan itu.
- WAPE = Σ|aktual − proyeksi| / Σproyeksi; bias = (Σaktual − Σproyeksi) / Σproyeksi; keduanya `null` kalau tidak ada bulan terisi atau Σproyeksi = 0.
- `inBand` = `p10 <= actualBalance <= p90` memakai titik band dengan `month` yang sama; `bandCoverage` `null` kalau `stressBand` `null`.
- `enoughData = completeMonths >= 3`.

- [ ] **Step 1: Tulis tes yang gagal** dengan fixture buatan tangan: horizon 4, `initialSavings 20_000_000`, proyeksi tiap bulan pemasukan `10_000_000`, pengeluaran `6_000_000`, saldo bulan 0..4 `20/24/28/32/36 juta`; band bulan 1 `p10 22_000_000, p90 26_000_000`, bulan 2 `p10 26_000_000, p90 30_000_000`; actuals: bulan 1 `10_000_000 / 7_000_000`, bulan 2 `10_000_000 / 7_500_000`, bulan 4 `9_000_000 / 6_000_000`.
  - `actualBalance` bulan 1 `23_000_000`, bulan 2 `25_500_000`, bulan 3 dan 4 `null`; `contiguousMonths === 2`; `lastBalanceDelta === -2_500_000`; `rows.length === 4`.
  - `incomeWape ≈ 1/30`, `incomeBias ≈ -1/30`, `expenseWape ≈ 2.5/18`, `expenseBias ≈ 2.5/18` (`toBeCloseTo`, 6 digit).
  - `bandCoverage` `{ inside: 1, total: 2 }`; `completeMonths === 3`; `enoughData === true`.
  - `returns null income metrics when every projected income is zero`.
  - `counts a half-filled month only for the filled side`: tambah bulan 3 `{ income: 10_000_000, expense: null }`; metrik pemasukan memakai 4 bulan, `contiguousMonths` tetap 2.
  - `returns null band coverage without a stress band`.
- [ ] **Step 2: Jalankan** `npx vitest run src/engine/blackbox/metrics.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** `metrics.ts`.
- [ ] **Step 4: Jalankan ulang.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: compute blackbox deviation, WAPE, bias and band coverage`.

### Task 5: Aksi store dan perlindungan dari tertimpa

**Files:**
- Modify: `src/store/useChronosStore.ts`
- Test: `src/store/blackbox.test.ts` (baru)

**Interfaces:**
- Consumes: `createDecisionRecord`, `LockDecisionInput` (Task 3).
- Produces (di `ChronosState`):
  - `lockDecision(input: Omit<LockDecisionInput, 'workspace' | 'now' | 'id'>): string | null` (mengembalikan id keputusan, `null` kalau sudah 12)
  - `updateDecisionActual(decisionId: string, month: number, patch: { income?: number | null; expense?: number | null }): void` (baris dihapus kalau keduanya `null`)
  - `updateDecisionNotes(decisionId: string, patch: { title?: string; lessons?: string }): void`
  - `deleteDecision(decisionId: string): void`
  - `lockDecisionOpen: boolean`, `setLockDecisionOpen(open: boolean): void`

Aturan `lockDecision`: kalau `workspace.isExampleData || workspace.id.startsWith('preset-')`, buat salinan dengan id `ws-${Date.now().toString(36)}`, `title` + `' (salinan)'` (dipotong agar tetap ≤ 100), `isExampleData: false`, `decisions: []` (keputusan demo tidak ikut), lalu tambahkan keputusan ke salinan itu. Toast `'Keputusan dikunci di salinan workspace supaya tidak tertimpa studi kasus'`. Kalau sudah 12, toast warn `'Maksimal 12 keputusan per workspace'` dan kembalikan `null`. Semua aksi lewat `commitWorkspaceChange` (ikut undo). Aksi keputusan tidak mengubah `isExampleData`.

- [ ] **Step 1: Tulis tes yang gagal** (pakai `loadCareerPreset()` di `beforeEach`, `stressResult: null`, config dari `getEffectiveStressConfig`):
  - `locking in the case-study preset creates a copy`: id workspace aktif bukan `preset-career-transition`, `isExampleData === false`, `decisions.length === 1`, judul berakhiran `(salinan)`.
  - `the copy survives reloading the case study`: setelah `loadCareerPreset()`, `savedWorkspaces` masih berisi salinan dengan 1 keputusan.
  - `locking in an edited preset still creates a copy`: `updateWorkspaceMeta({ title: 'X' })` dulu (membuat `isExampleData` false), lalu lock; id tetap berubah.
  - `locking in a user workspace appends in place`: setelah `createNewBlankWorkspace()`, id tidak berubah.
  - `refuses a 13th decision`: setelah 12 lock di workspace yang sama, lock ke-13 mengembalikan `null` dan `decisions.length === 12`.
  - `updateDecisionActual stores, clears and removes rows`: set income lalu expense, cek baris; set keduanya `null`, baris hilang.
  - `deleteDecision removes it and undo restores it`.
- [ ] **Step 2: Jalankan** `npx vitest run src/store/blackbox.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** aksi di store.
- [ ] **Step 4: Jalankan** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add decision store actions and protect preset workspaces`.

### Task 6: Keputusan demo di preset Transisi Karier

**Files:**
- Modify: `src/data/presets.ts`
- Test: `src/engine/blackbox/demo.test.ts` (baru)

**Interfaces:**
- Consumes: `createDecisionRecord` (Task 3), `runStressTest`, `getEffectiveStressConfig`, `computeBlackboxMetrics` (Task 4).
- Produces: `createCareerTransitionPreset()` mengembalikan `decisions` berisi 1 keputusan demo dengan id `dec-demo-career`.

Nilai tetap: `now = new Date('2026-05-20T09:00:00+07:00')`, `startMonth '2026-06'`, jalur terpilih `scenarios[2]` (Jalur C: Transisi Bertahap), judul dari `decisionQuestion`, alasan fiktif satu-dua kalimat. Aktual bulan 1..6: pemasukan = proyeksi × `[1, 1, 0.97, 1, 1, 1]`, pengeluaran = proyeksi × `[1.08, 1.15, 1.10, 1.18, 1.12, 1.14]`, lewat `roundRupiah`. Keputusan demo dihitung sekali dan di-cache di level modul, lalu `structuredClone` per pemanggilan, supaya `loadCareerPreset` dan tes tidak menjalankan stress test 2.000 iterasi berulang kali.

- [ ] **Step 1: Tulis tes yang gagal:**
  - `ships one demo decision with six months of actuals` dan lolos `ChronosWorkspaceSchema`.
  - `demo shows expenses consistently above the assumption`: `computeBlackboxMetrics(...).expenseBias > 0.05`, `enoughData === true`, `bandCoverage !== null`.
  - `two calls return independent copies`: mengubah `decisions[0].lessons` di hasil pertama tidak mengubah hasil kedua.
- [ ] **Step 2: Jalankan** `npx vitest run src/engine/blackbox/demo.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** di `presets.ts`.
- [ ] **Step 4: Jalankan** `npm test`. Expected: PASS, termasuk `caseStudy.test.ts` tanpa perubahan angka.
- [ ] **Step 5: Commit** `feat: add fictional demo decision to the career transition preset`.

### Task 7: Dialog "Kunci keputusan"

**Files:**
- Create: `src/components/LockDecisionModal.tsx`
- Modify: `src/App.tsx` (render modal), `src/components/HeaderBar.tsx` (tombol "Kunci keputusan"), `src/components/CommandPalette.tsx` (perintah "Kunci keputusan")
- Test: `src/components/LockDecisionModal.test.tsx`

**Interfaces:**
- Consumes: `lockDecisionOpen`, `setLockDecisionOpen`, `lockDecision`, `setTrajectorySubTab` (Task 5; `'blackbox'` ditambahkan ke `TrajectorySubTab` di task ini); `handleStressRequest` (`src/engine/stress/messages.ts`); `getEffectiveStressConfig`; `nextCalendarMonth`, `toCalendarMonth` (Task 2); `useDialogLifecycle`.

Isi dialog: select jalur (default `activeScenarioId`), judul (default `decisionQuestion`, maks 100), textarea alasan (maks 1.000), `<input type="month">` bulan mulai (default `nextCalendarMonth(new Date())`). Kalau bulan mulai lebih awal dari bulan ini, tampilkan peringatan `Bulan mulai sudah lewat. Keputusan ini akan diberi label "dikunci terlambat".` Tombol `Kunci` disabled selama proses dan saat judul kosong.

Saat submit: set busy (guard lewat ref supaya klik kedua sebelum render diabaikan), `await new Promise((r) => setTimeout(r, 0))` supaya status sibuk tampil, jalankan `handleStressRequest` di main thread, `stressResult = response.ok ? response.result : null`, panggil `lockDecision`, tutup dialog, pindah ke sub-tab `blackbox`. Kalau stress gagal, toast warn `Pita stress test gagal dihitung. Keputusan tetap dikunci tanpa pita.` Tambahkan komentar `// shortcut: stress test jalan di main thread saat mengunci, pindah ke worker kalau terasa macet di horizon 60 bulan.`

- [ ] **Step 1: Tulis tes yang gagal** (pola `beforeEach` sama dengan `StressTestPanel.test.tsx`):
  - `locks a decision from the header and opens the Blackbox sub-tab`: klik tombol `Kunci keputusan`, isi alasan, klik `Kunci`; tunggu workspace aktif (salinan) punya 1 keputusan dan `trajectorySubTab === 'blackbox'`.
  - `shows the late-lock warning for a past start month`: ubah input bulan ke `2026-01`; teks `dikunci terlambat` muncul.
  - `a double click locks only once`: dua `fireEvent.click` beruntun pada `Kunci`; hasil akhir tepat 1 keputusan baru.
- [ ] **Step 2: Jalankan** `npx vitest run src/components/LockDecisionModal.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** modal, tipe `'blackbox'` di `TrajectorySubTab`, dan entri di header/command palette.
- [ ] **Step 4: Jalankan** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add lock decision dialog`.

### Task 8: Sub-tab Blackbox

**Files:**
- Create: `src/components/BlackboxPanel.tsx`
- Modify: `src/components/TrajectoryZone.tsx` (entri `{ id: 'blackbox', label: 'Blackbox' }` dan render `<BlackboxPanel />`, tidak lebih dari itu)
- Test: `src/components/BlackboxPanel.test.tsx`

**Interfaces:**
- Consumes: `computeBlackboxMetrics`, `BlackboxMetrics` (Task 4); `isMonthEnded`, `isLateLock`, `formatCalendarMonth` (Task 2); `updateDecisionActual`, `updateDecisionNotes`, `deleteDecision`, `setLockDecisionOpen` (Task 5); `EChartView`; `formatIDR`, `formatSignedIDR`, `formatProbability`, `roundRupiah`.

Isi panel, urut dari atas:
- Kosong: teks `Belum ada keputusan yang dikunci.` dan tombol `Kunci keputusan`.
- Pemilih keputusan (select, default keputusan terakhir) kalau lebih dari satu; badge `Dikunci terlambat` kalau `isLateLock`; label `Pita dari asumsi stress test default` kalau `frozenInputs.stressConfig.userEdited === false`.
- Kartu ringkasan, satu kalimat per metrik:
  - pengeluaran: bias > 0 `Asumsi pengeluaran {p} di bawah kenyataan`, bias < 0 `Asumsi pengeluaran {p} di atas kenyataan`;
  - pemasukan: bias < 0 `Asumsi pemasukan {p} di atas kenyataan`, bias > 0 `Asumsi pemasukan {p} di bawah kenyataan`;
  - |bias| < 0,005: `Asumsi pemasukan pas dengan kenyataan` / `Asumsi pengeluaran pas dengan kenyataan`; bias `null`: `Tidak bisa dihitung`;
  - `{p}` = `formatProbability(Math.abs(bias))`; WAPE ditampilkan sebagai `Rata-rata meleset {formatProbability(wape)}`;
  - band (hanya kalau `bandCoverage !== null`): `Saldo aktual di dalam pita P10–P90 di {inside} dari {total} bulan`;
  - kalau `!enoughData`: `Data belum cukup untuk menyimpulkan pola (minimal 3 bulan terisi)`.
- Grafik `EChartView`: saldo proyeksi jalur terpilih, saldo aktual, P10 dan P90 garis putus (pola sama dengan `StressResults.tsx`), jalur lain garis tipis lewat legend yang bisa di-toggle. Sumbu X `formatCalendarMonth`.
- Tabel per bulan: bulan kalender, proyeksi/aktual pemasukan, proyeksi/aktual pengeluaran, saldo proyeksi, saldo aktual, selisih (`formatSignedIDR`). Input aktual `type="number" inputMode="numeric"` seperti `BaseSnapshotRail.tsx`, disabled kalau `!isMonthEnded(startMonth, month, new Date())`. Nilai kosong, bukan angka, atau negatif disimpan `null`; angka valid lewat `roundRupiah`. `aria-label` input: `Pemasukan aktual {bulan}` dan `Pengeluaran aktual {bulan}` dengan `{bulan}` dari `formatCalendarMonth`.
- Input `Judul keputusan` (maks 100, tidak boleh kosong; nilai kosong tidak disimpan) dan alasan saat dikunci sebagai teks read-only.
- Textarea `Catatan pelajaran` (maks 2.000) dan tombol `Hapus keputusan` dengan `window.confirm('Hapus keputusan ini? Data aktualnya ikut terhapus.')`.

- [ ] **Step 1: Tulis tes yang gagal** dengan `vi.useFakeTimers({ toFake: ['Date'] })` dan `vi.setSystemTime(new Date('2026-12-15T10:00:00+07:00'))`, preset demo dari Task 6:
  - `shows demo metrics in assumption language`: buka tab `Blackbox`; teks `/Asumsi pengeluaran .* di bawah kenyataan/` dan `/di dalam pita P10–P90 di \d+ dari 6 bulan/` muncul.
  - `disables actual inputs for months that have not ended`: `Pemasukan aktual Nov 2026` enabled, `Pemasukan aktual Des 2026` disabled.
  - `stores an emptied input as null`: kosongkan `Pengeluaran aktual Jun 2026`; actual bulan 1 di store punya `expense === null` dan `income` tetap.
  - `ignores non-numeric input`: `fireEvent.change` dengan nilai `'abc'`; nilai di store `null`, bukan `0` atau `NaN`.
  - `still renders after the chosen scenario is deleted`: `deleteScenario(scenarios[2].id)`; panel tetap menampilkan tabel dan kalimat ringkasan.
  - `shows the not-enough-data note`: kunci keputusan baru lewat store di workspace kosong (`stressResult: null`, `startMonth '2026-09'`) dan isi 2 bulan; teks `Data belum cukup` muncul dan kalimat pita tidak muncul.
- [ ] **Step 2: Jalankan** `npx vitest run src/components/BlackboxPanel.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** panel dan sub-tab.
- [ ] **Step 4: Jalankan** `npm test && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add Blackbox sub-tab with projection vs actual`.

### Task 9: Konfirmasi impor dan README

**Files:**
- Modify: `src/components/JsonTransferModal.tsx` (sebelum `importWorkspaceData` di sekitar baris 66)
- Modify: `README.md` (daftar fitur, roadmap)
- Test: `src/components/JsonTransferModal.test.tsx` (baru)

Aturan: kalau `savedWorkspaces` punya workspace dengan id sama dengan `parsed.data.id` dan `decisions?.length > 0`, panggil `window.confirm('Workspace ini sudah punya keputusan yang dikunci. Impor akan menimpanya. Lanjutkan?')`; batal berarti tidak mengimpor dan modal tetap terbuka.

- [ ] **Step 1: Tulis tes yang gagal:** `asks before overwriting a workspace that has decisions` (`vi.spyOn(window, 'confirm').mockReturnValue(false)`, impor JSON dengan id sama, workspace tidak berubah) dan `imports without asking when there are no decisions` (`confirm` tidak dipanggil).
- [ ] **Step 2: Jalankan** `npx vitest run src/components/JsonTransferModal.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementasikan** konfirmasi. Tambah poin **Decision Blackbox** di "Apa yang bisa dilakukan" README dan hapus Decision Blackbox dari kalimat "Yang belum dikerjakan" di Roadmap. Tulis dengan gaya README yang ada, tanpa em dash.
- [ ] **Step 4: Jalankan** `npm test && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: confirm before importing over locked decisions` lalu README di commit yang sama atau terpisah `docs: mention Decision Blackbox`.
