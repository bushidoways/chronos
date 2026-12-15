import { roundRupiah } from '../engine/rounding';
import { createDecisionRecord } from '../engine/blackbox/freeze';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { runStressTest } from '../engine/stress/run';
import { CURRENT_SCHEMA_VERSION } from '../types/chronos';
import type { ChronosWorkspace, DecisionRecord, TimelineEvent } from '../types/chronos';

export interface EventTemplate {
  key: string;
  title: string;
  kind: TimelineEvent['kind'];
  amount: number;
  recurrence: TimelineEvent['recurrence'];
  category: TimelineEvent['category'];
  description: string;
}

export interface PresetCatalogItem {
  key: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  create: () => ChronosWorkspace;
}

export type QuickStartGoalKey =
  | 'career'
  | 'business'
  | 'milestone'
  | 'resilience';

export interface QuickStartInput {
  goalKey: QuickStartGoalKey;
  title: string;
  decisionQuestion: string;
  initialSavings: number;
  monthlyIncome: number;
  monthlyExpense: number;
  horizonMonths: number;
  emergencyFundMonths: number;
  paydayDay: number;
}

export const EVENT_TEMPLATES: EventTemplate[] = [
  {
    key: 'training',
    title: 'Biaya Pelatihan / Sertifikasi',
    kind: 'expense',
    amount: 3_000_000,
    recurrence: 'once',
    category: 'training',
    description: 'Investasi bootcamp atau kursus satu kali untuk transisi keahlian.',
  },
  {
    key: 'emergency',
    title: 'Kebutuhan Mendadak / Servis',
    kind: 'expense',
    amount: 2_500_000,
    recurrence: 'once',
    category: 'emergency',
    description: 'Uji ketahanan saat kendaraan rusak atau ada pengeluaran tak terduga.',
  },
  {
    key: 'side_income',
    title: 'Proyek Sampingan / Freelance',
    kind: 'income',
    amount: 1_500_000,
    recurrence: 'monthly',
    category: 'side_income',
    description: 'Tambahan pemasukan bulanan selama masa transisi.',
  },
  {
    key: 'bonus',
    title: 'Bonus / THR / Penjualan Aset',
    kind: 'income',
    amount: 5_000_000,
    recurrence: 'once',
    category: 'bonus',
    description: 'Suntikan likuiditas satu kali pada bulan tertentu.',
  },
  {
    key: 'living_bump',
    title: 'Kenaikan Sewa / Cicilan Baru',
    kind: 'expense',
    amount: 750_000,
    recurrence: 'monthly',
    category: 'living',
    description: 'Penambahan beban biaya tetap bulanan.',
  },
];

function buildCareerTransitionBase(): ChronosWorkspace {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'preset-career-transition',
    title: 'Transisi Karier Data Analytics',
    decisionQuestion:
      'Bertahan, langsung resign untuk belajar penuh waktu, atau transisi bertahap sambil bekerja?',
    isExampleData: true,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: 15_000_000,
      baseMonthlyIncome: 6_000_000,
      baseMonthlyExpense: 4_500_000,
      emergencyFundMonths: 6,
      horizonMonths: 12,
      annualIncomeGrowthPct: 0,
      annualInflationPct: 0,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: 1,
        expenseTiming: 'uniform_monthly',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-a-stay',
        shortCode: 'A',
        name: 'Jalur A: Bertahan di Peran Saat Ini',
        description:
          'Stabil tanpa risiko jeda gaji, tidak ada biaya pelatihan, pendapatan tetap Rp6 jt/bulan.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 104729,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 6_000_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-b-resign',
        shortCode: 'B',
        name: 'Jalur B: Resign & Fokus Belajar',
        description:
          'Resign di awal (3 bulan tanpa gaji + Rp3 jt pelatihan), mulai gaji baru Rp8 jt pada bulan ke-4.',
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 204733,
        strategy: {
          incomePhaseMode: 'gap_then_new',
          gapMonths: 3,
          transitionStartMonth: 4,
          targetNewSalary: 8_000_000,
          livingCostDeltaPct: 0,
        },
        events: [
          {
            id: 'ev-b-training',
            title: 'Biaya Pelatihan',
            kind: 'expense',
            amount: 3_000_000,
            startMonth: 1,
            recurrence: 'once',
            endMonth: 1,
            category: 'training',
          },
        ],
      },
      {
        id: 'tl-c-transition',
        shortCode: 'C',
        name: 'Jalur C: Transisi Bertahap',
        description:
          'Tetap bekerja dengan gaji Rp6 jt sambil belajar (Rp3 jt), pindah ke gaji Rp8 jt pada bulan ke-7.',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 304741,
        strategy: {
          incomePhaseMode: 'transition_at_month',
          gapMonths: 0,
          transitionStartMonth: 7,
          targetNewSalary: 8_000_000,
          livingCostDeltaPct: 0,
        },
        events: [
          {
            id: 'ev-c-training',
            title: 'Biaya Pelatihan',
            kind: 'expense',
            amount: 3_000_000,
            startMonth: 1,
            recurrence: 'once',
            endMonth: 1,
            category: 'training',
          },
        ],
      },
    ],
  };
}

const DEMO_EXPENSE_FACTORS = [1.08, 1.15, 1.1, 1.18, 1.12, 1.14];
const DEMO_INCOME_FACTORS = [1, 1, 0.97, 1, 1, 1];
let demoDecisionCache: DecisionRecord | null = null;

/**
 * Fictional locked decision with six months of made-up actuals, so the Blackbox demo
 * has something to show. Computed once: it runs a full stress test.
 */
function getDemoDecision(base: ChronosWorkspace): DecisionRecord {
  if (demoDecisionCache) return demoDecisionCache;
  const chosen = base.scenarios[2];
  const stressConfig = getEffectiveStressConfig(base, chosen);
  const record = createDecisionRecord({
    id: 'dec-demo-career',
    workspace: base,
    chosenScenarioId: chosen.id,
    title: base.decisionQuestion,
    reasoning:
      'Contoh fiktif: transisi bertahap dipilih karena saldo tetap aman sambil belajar, tanpa jeda gaji.',
    startMonth: '2026-06',
    now: new Date('2026-05-20T09:00:00+07:00'),
    stressConfig,
    stressResult: runStressTest(base.snapshot, chosen, stressConfig),
  });
  const points = record.projections.find((p) => p.scenarioId === chosen.id)!.points;
  record.actuals = DEMO_EXPENSE_FACTORS.map((expenseFactor, i) => {
    const point = points.find((p) => p.month === i + 1)!;
    return {
      month: i + 1,
      income: roundRupiah(point.totalIncome * DEMO_INCOME_FACTORS[i]),
      expense: roundRupiah(point.totalExpense * expenseFactor),
    };
  });
  demoDecisionCache = record;
  return record;
}

export function createCareerTransitionPreset(): ChronosWorkspace {
  const base = buildCareerTransitionBase();
  return { ...base, decisions: [structuredClone(getDemoDecision(base))] };
}

export function createBlankWorkspacePreset(): ChronosWorkspace {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: `ws-${Date.now().toString(36)}`,
    title: 'Simulasi Keputusan Baru',
    decisionQuestion: 'Bandingkan beberapa pilihan finansial atau langkah karier Anda.',
    isExampleData: false,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: 20_000_000,
      baseMonthlyIncome: 8_000_000,
      baseMonthlyExpense: 5_500_000,
      emergencyFundMonths: 6,
      horizonMonths: 24,
      annualIncomeGrowthPct: 0,
      annualInflationPct: 0,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: 25,
        expenseTiming: 'uniform_monthly',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-a-base',
        shortCode: 'A',
        name: 'Jalur A: Kondisi Awal (Baseline)',
        description: 'Mempertahankan kondisi pendapatan dan pengeluaran saat ini.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 404759,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 8_000_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-b-alt1',
        shortCode: 'B',
        name: 'Jalur B: Opsi Ekspansi',
        description: 'Mengambil jeda 2 bulan lalu beralih ke pendapatan target baru.',
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 504763,
        strategy: {
          incomePhaseMode: 'gap_then_new',
          gapMonths: 2,
          transitionStartMonth: 3,
          targetNewSalary: 11_000_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-c-alt2',
        shortCode: 'C',
        name: 'Jalur C: Opsi Bertahap',
        description: 'Transisi tanpa jeda penghasilan mulai bulan ke-6.',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 604771,
        strategy: {
          incomePhaseMode: 'transition_at_month',
          gapMonths: 0,
          transitionStartMonth: 6,
          targetNewSalary: 10_500_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
    ],
  };
}

export function createSmallBusinessPreset(): ChronosWorkspace {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'preset-small-business',
    title: 'Rencana Buka Usaha Pertama',
    decisionQuestion:
      'Resign dan buka usaha penuh waktu, mulai merintis di akhir pekan, atau tetap bekerja dulu?',
    isExampleData: true,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: 35_000_000,
      baseMonthlyIncome: 7_500_000,
      baseMonthlyExpense: 4_500_000,
      emergencyFundMonths: 6,
      horizonMonths: 18,
      annualIncomeGrowthPct: 0,
      annualInflationPct: 0,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: 25,
        expenseTiming: 'uniform_monthly',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-biz-stay',
        shortCode: 'A',
        name: 'Jalur A: Tetap Bekerja Penuh',
        description: 'Menjaga stabilitas gaji Rp7,5 jt/bln tanpa mengeluarkan modal usaha.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 704789,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 7_500_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-biz-allin',
        shortCode: 'B',
        name: 'Jalur B: Resign & Buka Penuh Waktu',
        description: 'Keluar kerja, modal sewa & alat Rp22 jt di Bln 1, masa sepi 3 bln lalu omzet bersih Rp11 jt.',
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 704801,
        strategy: {
          incomePhaseMode: 'gap_then_new',
          gapMonths: 3,
          transitionStartMonth: 4,
          targetNewSalary: 11_000_000,
          livingCostDeltaPct: 0,
        },
        events: [
          {
            id: 'ev-biz-capex',
            title: 'Modal Sewa Tempat & Peralatan',
            kind: 'expense',
            amount: 22_000_000,
            startMonth: 1,
            recurrence: 'once',
            endMonth: 1,
            category: 'training',
          },
        ],
      },
      {
        id: 'tl-biz-side',
        shortCode: 'C',
        name: 'Jalur C: Rintis Sambil Kerja',
        description: 'Gaji tetap jalan + modal awal hemat Rp10 jt; omzet usaha mulai Bln 7 menggantikan gaji (Rp10,5 jt).',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 704813,
        strategy: {
          incomePhaseMode: 'transition_at_month',
          gapMonths: 0,
          transitionStartMonth: 7,
          targetNewSalary: 10_500_000,
          livingCostDeltaPct: 0,
        },
        events: [
          {
            id: 'ev-biz-mini',
            title: 'Modal Peralatan Rintisan',
            kind: 'expense',
            amount: 10_000_000,
            startMonth: 1,
            recurrence: 'once',
            endMonth: 1,
            category: 'training',
          },
        ],
      },
    ],
  };
}

export function createMarriageAndHomePreset(): ChronosWorkspace {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'preset-marriage-home',
    title: 'Persiapan Nikah & Rumah Pertama',
    decisionQuestion:
      'Gelar acara besar + ambil KPR tahun ini, atau mulai sederhana agar cadangan darurat tetap utuh?',
    isExampleData: true,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: 55_000_000,
      baseMonthlyIncome: 10_000_000,
      baseMonthlyExpense: 5_500_000,
      emergencyFundMonths: 6,
      horizonMonths: 24,
      annualIncomeGrowthPct: 5,
      annualInflationPct: 4,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: 25,
        expenseTiming: 'uniform_monthly',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-home-save',
        shortCode: 'A',
        name: 'Jalur A: Fokus Menabung Rutin',
        description: 'Menunda pengeluaran besar selama 24 bulan untuk menebalkan kas.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 804791,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 10_000_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-home-rush',
        shortCode: 'B',
        name: 'Jalur B: Acara Penuh & Cicilan Cepat',
        description: 'Biaya acara Rp45 jt di Bln 4 dan tambahan beban cicilan +35% sepanjang horizon.',
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 804803,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 10_000_000,
          livingCostDeltaPct: 35,
        },
        events: [
          {
            id: 'ev-wedding-full',
            title: 'Biaya Acara & DP Awal',
            kind: 'expense',
            amount: 45_000_000,
            startMonth: 4,
            recurrence: 'once',
            endMonth: 4,
            category: 'other',
          },
        ],
      },
      {
        id: 'tl-home-balanced',
        shortCode: 'C',
        name: 'Jalur C: Konsep Intim & Cicilan Terukur',
        description: 'Biaya acara efisien Rp20 jt di Bln 4, kenaikan cicilan ringan +15%, pendapatan gabungan Bln 10.',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 804821,
        strategy: {
          incomePhaseMode: 'transition_at_month',
          gapMonths: 0,
          transitionStartMonth: 10,
          targetNewSalary: 13_000_000,
          livingCostDeltaPct: 15,
        },
        events: [
          {
            id: 'ev-wedding-intimate',
            title: 'Biaya Akad & Syukuran Intim',
            kind: 'expense',
            amount: 20_000_000,
            startMonth: 4,
            recurrence: 'once',
            endMonth: 4,
            category: 'other',
          },
        ],
      },
    ],
  };
}

export function createResilienceStressPreset(): ChronosWorkspace {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'preset-resilience-phk',
    title: 'Uji Ketahanan Dana Darurat & Jeda',
    decisionQuestion:
      'Berapa bulan tabungan mampu bertahan jika penghasilan berhenti mendadak tanpa dukungan freelance?',
    isExampleData: true,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: 24_000_000,
      baseMonthlyIncome: 8_000_000,
      baseMonthlyExpense: 5_000_000,
      emergencyFundMonths: 6,
      horizonMonths: 12,
      annualIncomeGrowthPct: 0,
      annualInflationPct: 0,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: 25,
        expenseTiming: 'front_loaded',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-res-normal',
        shortCode: 'A',
        name: 'Jalur A: Kondisi Normal',
        description: 'Penghasilan tetap berjalan normal tanpa gangguan.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 904799,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: 8_000_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-res-shock',
        shortCode: 'B',
        name: 'Jalur B: Jeda 4 Bulan Tanpa Pemasukan',
        description: 'Kehilangan gaji selama 4 bulan penuh lalu kembali bekerja dengan gaji Rp7,5 jt.',
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 904811,
        strategy: {
          incomePhaseMode: 'gap_then_new',
          gapMonths: 4,
          transitionStartMonth: 5,
          targetNewSalary: 7_500_000,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-res-agile',
        shortCode: 'C',
        name: 'Jalur C: Jeda 4 Bulan + Hemat 15% & Freelance',
        description: 'Pangkas gaya hidup -15% dan ambil proyek freelance Rp2,5 jt/bln selama masa jeda.',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 904829,
        strategy: {
          incomePhaseMode: 'gap_then_new',
          gapMonths: 4,
          transitionStartMonth: 5,
          targetNewSalary: 8_000_000,
          livingCostDeltaPct: -15,
        },
        events: [
          {
            id: 'ev-res-freelance',
            title: 'Proyek Freelance Jembatan',
            kind: 'income',
            amount: 2_500_000,
            startMonth: 1,
            recurrence: 'monthly',
            endMonth: 4,
            category: 'side_income',
          },
        ],
      },
    ],
  };
}

export const LIFE_SCENARIO_PRESETS: PresetCatalogItem[] = [
  {
    key: 'career',
    title: 'Transisi Karier & Resign Belajar',
    subtitle: 'Tabungan Rp15 jt · Gaji Rp6 jt · Uji jeda 3 bulan vs transisi bertahap',
    categoryLabel: 'Karier',
    create: createCareerTransitionPreset,
  },
  {
    key: 'business',
    title: 'Rencana Buka Usaha / UMKM Pertama',
    subtitle: 'Tabungan Rp35 jt · Modal Rp22 jt · Uji buka penuh waktu vs rintisan akhir pekan',
    categoryLabel: 'Usaha',
    create: createSmallBusinessPreset,
  },
  {
    key: 'milestone',
    title: 'Persiapan Nikah & Rumah Pertama',
    subtitle: 'Tabungan Rp55 jt · Gaji Rp10 jt · Uji acara besar vs konsep intim + KPR terukur',
    categoryLabel: 'Keluarga & Properti',
    create: createMarriageAndHomePreset,
  },
  {
    key: 'resilience',
    title: 'Uji Ketahanan Dana Darurat & Jeda',
    subtitle: 'Tabungan Rp24 jt · Pengeluaran awal bulan · Uji bertahan 4 bulan tanpa gaji',
    categoryLabel: 'Ketahanan Kas',
    create: createResilienceStressPreset,
  },
];

export function createPersonalizedWorkspace(
  input: QuickStartInput
): ChronosWorkspace {
  const safeSavings = Math.max(0, roundRupiah(input.initialSavings));
  const safeIncome = Math.max(0, roundRupiah(input.monthlyIncome));
  const safeExpense = Math.max(100_000, roundRupiah(input.monthlyExpense));
  const safeHorizon = Math.max(6, Math.min(60, Math.round(input.horizonMonths)));
  const safeEmergency = Math.max(0, Math.min(24, Math.round(input.emergencyFundMonths)));
  const safePayday = Math.max(1, Math.min(31, Math.round(input.paydayDay)));
  const transitionMonth = Math.min(safeHorizon, Math.max(3, Math.round(safeHorizon * 0.45)));
  const targetBumpIncome = roundRupiah(safeIncome * 1.3);

  const isBusiness = input.goalKey === 'business';
  const isMilestone = input.goalKey === 'milestone';
  const isResilience = input.goalKey === 'resilience';

  const gapMonths = isResilience ? 4 : isMilestone ? 0 : 3;
  const upfrontCost = isBusiness
    ? roundRupiah(Math.max(5_000_000, safeSavings * 0.6))
    : isMilestone
      ? roundRupiah(Math.max(10_000_000, safeSavings * 0.7))
      : isResilience
        ? 0
        : roundRupiah(Math.min(5_000_000, Math.max(1_500_000, safeIncome * 0.4)));

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: `ws-custom-${Date.now().toString(36)}`,
    title: input.title.trim() || 'Simulasi Keuangan Pribadi',
    decisionQuestion:
      input.decisionQuestion.trim() ||
      'Jalur mana yang paling aman sekaligus memberi hasil akhir terbaik untuk kondisi saya?',
    isExampleData: false,
    updatedAt: new Date().toISOString(),
    snapshot: {
      initialSavings: safeSavings,
      baseMonthlyIncome: safeIncome,
      baseMonthlyExpense: safeExpense,
      emergencyFundMonths: safeEmergency,
      horizonMonths: safeHorizon,
      annualIncomeGrowthPct: 0,
      annualInflationPct: 0,
      incomeSchedule: {
        profileType: 'employee',
        paydayDay: safePayday,
        expenseTiming: 'uniform_monthly',
        entrepreneurCadence: 'monthly',
        intervalMonths: 1,
      },
    },
    scenarios: [
      {
        id: 'tl-custom-a',
        shortCode: 'A',
        name: 'Jalur A: Kondisi Saat Ini (Bertahan)',
        description: 'Menjaga pendapatan dan pengeluaran rutin saat ini tanpa perubahan besar.',
        colorKey: 'blue',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 414719,
        strategy: {
          incomePhaseMode: 'keep_current',
          gapMonths: 0,
          transitionStartMonth: 1,
          targetNewSalary: safeIncome,
          livingCostDeltaPct: 0,
        },
        events: [],
      },
      {
        id: 'tl-custom-b',
        shortCode: 'B',
        name: isBusiness
          ? 'Jalur B: Langkah Cepat & Modal Penuh'
          : isMilestone
            ? 'Jalur B: Eksekusi Cepat Anggaran Penuh'
            : isResilience
              ? 'Jalur B: Uji Jeda 4 Bulan Tanpa Gaji'
              : 'Jalur B: Langkah Cepat (Jeda Lalu Target Baru)',
        description: isMilestone
          ? 'Mengambil komitmen biaya besar di awal horizon dengan beban bulanan lebih tinggi.'
          : `Menguji dampak ${gapMonths} bulan tanpa gaji utama sebelum masuk ke target pendapatan baru.`,
        colorKey: 'amber',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 514727,
        strategy: {
          incomePhaseMode: isMilestone ? 'keep_current' : 'gap_then_new',
          gapMonths: isMilestone ? 0 : gapMonths,
          transitionStartMonth: isMilestone ? 1 : gapMonths + 1,
          targetNewSalary: isResilience ? safeIncome : targetBumpIncome,
          livingCostDeltaPct: isMilestone ? 25 : 0,
        },
        events:
          upfrontCost > 0
            ? [
                {
                  id: 'ev-custom-upfront-b',
                  title: isBusiness
                    ? 'Modal Awal Usaha'
                    : isMilestone
                      ? 'Pengeluaran Utama / DP'
                      : 'Biaya Persiapan / Pelatihan',
                  kind: 'expense',
                  amount: upfrontCost,
                  startMonth: isMilestone ? Math.min(3, safeHorizon) : 1,
                  recurrence: 'once',
                  endMonth: isMilestone ? Math.min(3, safeHorizon) : 1,
                  category: isBusiness || !isMilestone ? 'training' : 'other',
                },
              ]
            : [],
      },
      {
        id: 'tl-custom-c',
        shortCode: 'C',
        name: isResilience
          ? 'Jalur C: Jeda + Hemat 15% & Freelance'
          : 'Jalur C: Transisi Bertahap & Terkendali',
        description: isResilience
          ? 'Memangkas pengeluaran -15% dan mencari proyek sampingan selama masa jeda.'
          : 'Menjaga arus kas tetap jalan sambil bertahap beralih atau mengefisienkan biaya.',
        colorKey: 'emerald',
        parentId: null,
        forkedAtMonth: null,
        monteCarloSeed: 614737,
        strategy: {
          incomePhaseMode: isResilience ? 'gap_then_new' : 'transition_at_month',
          gapMonths: isResilience ? gapMonths : 0,
          transitionStartMonth: isResilience ? gapMonths + 1 : transitionMonth,
          targetNewSalary: isResilience ? safeIncome : roundRupiah(safeIncome * 1.25),
          livingCostDeltaPct: isResilience ? -15 : 0,
        },
        events:
          isResilience
            ? [
                {
                  id: 'ev-custom-side-c',
                  title: 'Proyek Sampingan Jembatan',
                  kind: 'income',
                  amount: roundRupiah(Math.max(1_000_000, safeExpense * 0.4)),
                  startMonth: 1,
                  recurrence: 'monthly',
                  endMonth: gapMonths,
                  category: 'side_income',
                },
              ]
            : upfrontCost > 0
              ? [
                  {
                    id: 'ev-custom-upfront-c',
                    title: isBusiness ? 'Modal Rintisan Hemat' : 'Biaya Persiapan Hemat',
                    kind: 'expense',
                    amount: roundRupiah(upfrontCost * 0.55),
                    startMonth: 1,
                    recurrence: 'once',
                    endMonth: 1,
                    category: isBusiness ? 'training' : 'other',
                  },
                ]
              : [],
      },
    ],
  };
}
