import { z } from 'zod';

export const ScenarioColorKeySchema = z.enum([
  'blue',
  'amber',
  'emerald',
  'violet',
  'cyan',
  'rose',
]);

export type ScenarioColorKey = z.infer<typeof ScenarioColorKeySchema>;

export const EventKindSchema = z.enum(['income', 'expense']);
export type EventKind = z.infer<typeof EventKindSchema>;

export const EventRecurrenceSchema = z.enum(['once', 'monthly']);
export type EventRecurrence = z.infer<typeof EventRecurrenceSchema>;

export const EventCategorySchema = z.enum([
  'training',
  'emergency',
  'bonus',
  'side_income',
  'living',
  'other',
]);
export type EventCategory = z.infer<typeof EventCategorySchema>;

export const TimelineEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(80),
  kind: EventKindSchema,
  amount: z.number().int().min(0).max(1_000_000_000_000),
  startMonth: z.number().int().min(1).max(60),
  recurrence: EventRecurrenceSchema,
  endMonth: z.number().int().min(1).max(60),
  category: EventCategorySchema,
});

export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const IncomeScheduleSchema = z.object({
  profileType: z.enum(['employee', 'entrepreneur']),
  paydayDay: z.number().int().min(1).max(31),
  expenseTiming: z.enum(['uniform_monthly', 'front_loaded', 'end_of_month']),
  entrepreneurCadence: z.enum(['monthly', 'split_mid_end', 'milestone_interval']),
  intervalMonths: z.number().int().min(1).max(12),
});

export type IncomeSchedule = z.infer<typeof IncomeScheduleSchema>;

export const IncomePhaseModeSchema = z.enum([
  'keep_current',
  'gap_then_new',
  'transition_at_month',
]);
export type IncomePhaseMode = z.infer<typeof IncomePhaseModeSchema>;

export const MAX_GAP_MONTHS = 36;

export const ScenarioStrategySchema = z.object({
  incomePhaseMode: IncomePhaseModeSchema,
  gapMonths: z.number().int().min(0).max(MAX_GAP_MONTHS),
  transitionStartMonth: z.number().int().min(1).max(60),
  targetNewSalary: z.number().int().min(0).max(1_000_000_000_000),
  livingCostDeltaPct: z.number().int().min(-80).max(200),
});

export type ScenarioStrategy = z.infer<typeof ScenarioStrategySchema>;

/** Far above hand-entered use; keeps a crafted JSON file from freezing every simulation run. */
export const MAX_EVENTS_PER_SCENARIO = 200;

const hasUniqueIds = (list: Array<{ id: string }>) =>
  new Set(list.map((item) => item.id)).size === list.length;

const ScenarioEventsSchema = z
  .array(TimelineEventSchema)
  .max(MAX_EVENTS_PER_SCENARIO, {
    message: `Maksimal ${MAX_EVENTS_PER_SCENARIO} event per jalur`,
  })
  .refine(hasUniqueIds, { message: 'Id event harus unik di dalam satu jalur' });

/** The rules a path follows from `startMonth` until the next segment starts. */
export const TimelineSegmentSchema = z.object({
  startMonth: z.number().int().min(1).max(60),
  strategy: ScenarioStrategySchema,
  events: ScenarioEventsSchema,
});
export type TimelineSegment = z.infer<typeof TimelineSegmentSchema>;

const MAX_TRUNK_SEGMENTS = 10;

export const TimelineScenarioSchema = z.object({
  id: z.string().min(1),
  shortCode: z.string().min(1).max(4),
  name: z.string().min(1).max(80),
  description: z.string().max(240),
  colorKey: ScenarioColorKeySchema,
  parentId: z.string().nullable(),
  forkedAtMonth: z.number().int().min(0).max(60).nullable(),
  monteCarloSeed: z.number().int().min(1).max(2_147_483_647),
  strategy: ScenarioStrategySchema,
  events: ScenarioEventsSchema,
  /**
   * What the parent does before `forkedAtMonth`. Stored with the path so it can be simulated,
   * exported or locked on its own. Absent on root paths and on forks saved before v0.4.
   */
  trunk: z.array(TimelineSegmentSchema).max(MAX_TRUNK_SEGMENTS).optional(),
}).refine(
  ({ trunk, forkedAtMonth }) =>
    !trunk ||
    (forkedAtMonth !== null &&
      forkedAtMonth >= 1 &&
      (forkedAtMonth === 1 ? trunk.length === 0 : trunk[0]?.startMonth === 1) &&
      trunk.every((s, i) => s.startMonth < (trunk[i + 1]?.startMonth ?? forkedAtMonth))),
  { message: 'Riwayat cabang harus urut dari bulan 1 sampai sebelum bulan fork', path: ['trunk'] }
);

export type TimelineScenario = z.infer<typeof TimelineScenarioSchema>;

const MAX_SCENARIOS = 6;

// Simulation results are keyed by scenario id, so a duplicate would silently hide a path.
const ScenarioListSchema = z
  .array(TimelineScenarioSchema)
  .min(1)
  .max(MAX_SCENARIOS)
  .refine(hasUniqueIds, { message: 'Id jalur harus unik' });

export const FinancialSnapshotSchema = z.object({
  initialSavings: z.number().int().min(0).max(10_000_000_000_000),
  baseMonthlyIncome: z.number().int().min(0).max(1_000_000_000_000),
  baseMonthlyExpense: z.number().int().min(0).max(1_000_000_000_000),
  emergencyFundMonths: z.number().int().min(0).max(24),
  horizonMonths: z.number().int().min(3).max(60),
  annualIncomeGrowthPct: z.number().min(0).max(50),
  annualInflationPct: z.number().min(0).max(30),
  incomeSchedule: IncomeScheduleSchema,
});

export type FinancialSnapshot = z.infer<typeof FinancialSnapshotSchema>;

export const TriangularRangeSchema = z
  .object({
    min: z.number().finite(),
    mode: z.number().finite(),
    max: z.number().finite(),
  })
  .refine((r) => r.min <= r.mode && r.mode <= r.max, {
    message: 'Rentang harus memenuhi min <= paling mungkin <= maks',
  });
export type TriangularRange = z.infer<typeof TriangularRangeSchema>;

export const StressShockKindSchema = z.enum([
  'job_loss',
  'unexpected_expense',
  'inflation_spike',
  'side_income_failure',
]);
export type StressShockKind = z.infer<typeof StressShockKindSchema>;

export const StressShockSchema = z
  .object({
    id: z.string().min(1),
    kind: StressShockKindSchema,
    label: z.string().min(1).max(60),
    probabilityPct: z.number().int().min(0).max(100),
    startMonthMin: z.number().int().min(1).max(60),
    startMonthMax: z.number().int().min(1).max(60),
    /** Bulan (job_loss), rupiah (unexpected_expense), persen biaya hidup (inflation_spike), 0 (side_income_failure). */
    magnitude: TriangularRangeSchema,
  })
  .refine((s) => s.startMonthMax >= s.startMonthMin, {
    message: 'Bulan mulai maksimum harus >= bulan mulai minimum',
  });
export type StressShock = z.infer<typeof StressShockSchema>;

export const STRESS_PERCENT_MAX = 500;

const PercentRangeSchema = TriangularRangeSchema.refine(
  (r) => r.min >= 0 && r.max <= STRESS_PERCENT_MAX,
  { message: `Persen harus di antara 0 dan ${STRESS_PERCENT_MAX}` }
);

export const StressAssumptionsSchema = z.object({
  /** Persen terhadap nilai sekarang (100 = tidak berubah). */
  incomePct: PercentRangeSchema,
  expensePct: PercentRangeSchema,
  newSalaryPct: PercentRangeSchema,
  /** Tambahan (+/-) bulan jeda tanpa gaji di atas rencana tiap jalur; hanya berlaku pada fase gap_then_new. */
  gapMonths: TriangularRangeSchema,
});
export type StressAssumptions = z.infer<typeof StressAssumptionsSchema>;

export const StressConfigSchema = z.object({
  iterations: z.number().int().min(500).max(10_000),
  assumptions: StressAssumptionsSchema,
  shocks: z.array(StressShockSchema).max(8),
  userEdited: z.boolean(),
}).refine((c) => new Set(c.shocks.map((shock) => shock.id)).size === c.shocks.length, {
  message: 'Id event krisis harus unik',
});
export type StressConfig = z.infer<typeof StressConfigSchema>;

export const CURRENT_SCHEMA_VERSION = 'chronos.genesis.v0.4' as const;

// Projected balances can outgrow the snapshot's own input caps (60 months of growth), so only
// require a safe integer: a tighter bound would make a locked workspace fail to load.
const RupiahSchema = z.number().int().safe();

/** Month 0 plus the longest horizon. */
const MAX_MONTH_POINTS = 61;

export const CalendarMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Bulan kalender harus berformat YYYY-MM' });

export const ProjectionPointSchema = z.object({
  month: z.number().int().min(0).max(60),
  totalIncome: RupiahSchema,
  totalExpense: RupiahSchema,
  endingBalance: RupiahSchema,
});
export type ProjectionPoint = z.infer<typeof ProjectionPointSchema>;

export const SeededRangeBandPointSchema = z.object({
  month: z.number().int().min(0).max(60),
  p10: RupiahSchema,
  p50: RupiahSchema,
  p90: RupiahSchema,
});

const ActualAmountSchema = z.number().int().min(0).max(1_000_000_000_000).nullable();

export const DecisionActualSchema = z.object({
  month: z.number().int().min(1).max(60),
  income: ActualAmountSchema,
  expense: ActualAmountSchema,
});
export type DecisionActual = z.infer<typeof DecisionActualSchema>;

export const DecisionRecordSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1).max(100),
    lockedAt: z.string().min(1),
    startMonth: CalendarMonthSchema,
    chosenScenarioId: z.string().min(1),
    reasoning: z.string().max(1000),
    frozenInputs: z.object({
      snapshot: FinancialSnapshotSchema,
      scenarios: ScenarioListSchema,
      stressConfig: StressConfigSchema,
    }),
    projections: z
      .array(
        z.object({
          scenarioId: z.string().min(1),
          points: z.array(ProjectionPointSchema).max(MAX_MONTH_POINTS),
        })
      )
      .max(MAX_SCENARIOS),
    stressBand: z
      .object({
        band: z.array(SeededRangeBandPointSchema).max(MAX_MONTH_POINTS),
        deficitProbability: z.number().min(0).max(1),
      })
      .nullable(),
    engineVersion: z.string().max(60),
    actuals: z.array(DecisionActualSchema).max(60),
    lessons: z.string().max(2000),
  })
  .refine((d) => d.frozenInputs.scenarios.some((s) => s.id === d.chosenScenarioId), {
    message: 'Jalur yang dipilih harus ada di input yang dibekukan',
  })
  .refine((d) => new Set(d.actuals.map((a) => a.month)).size === d.actuals.length, {
    message: 'Bulan aktual tidak boleh dobel',
  })
  .refine((d) => d.actuals.every((a) => a.month <= d.frozenInputs.snapshot.horizonMonths), {
    message: 'Bulan aktual melewati horizon',
  });
export type DecisionRecord = z.infer<typeof DecisionRecordSchema>;

export const ChronosWorkspaceSchema = z.object({
  schemaVersion: z.enum([
    'chronos.genesis.v0.1',
    'chronos.genesis.v0.2',
    'chronos.genesis.v0.3',
    CURRENT_SCHEMA_VERSION,
  ]),
  id: z.string().min(1),
  title: z.string().min(1).max(100),
  decisionQuestion: z.string().max(240),
  isExampleData: z.boolean(),
  updatedAt: z.string(),
  snapshot: FinancialSnapshotSchema,
  scenarios: ScenarioListSchema,
  stressTest: StressConfigSchema.optional(),
  decisions: z
    .array(DecisionRecordSchema)
    .max(12)
    .refine((list) => new Set(list.map((d) => d.id)).size === list.length, {
      message: 'Id keputusan harus unik',
    })
    .optional(),
});

export type ChronosWorkspace = z.infer<typeof ChronosWorkspaceSchema>;

export interface AppliedEventDetail {
  id: string;
  title: string;
  kind: EventKind;
  amount: number;
  category: EventCategory;
}

export type ReserveHealthStatus = 'safe' | 'below_reserve' | 'deficit';

export interface MonthlySimulationPoint {
  month: number;
  baseIncome: number;
  eventIncome: number;
  totalIncome: number;
  livingExpense: number;
  eventExpense: number;
  totalExpense: number;
  netCashFlow: number;
  startingBalance: number;
  endingBalance: number;
  intraMonthLowBalance: number;
  isIntraMonthCrunch: boolean;
  emergencyTarget: number;
  reserveGap: number;
  isDeficit: boolean;
  isBelowReserve: boolean;
  status: ReserveHealthStatus;
  activeEvents: AppliedEventDetail[];
  causeNote: string;
}

export interface ScenarioSimulationResult {
  scenario: TimelineScenario;
  points: MonthlySimulationPoint[];
  endingBalance: number;
  lowestBalance: number;
  lowestBalanceMonth: number;
  lowestIntraMonthBalance: number;
  lowestIntraMonthMonth: number;
  hasIntraMonthCrunch: boolean;
  highestBalance: number;
  highestBalanceMonth: number;
  firstDeficitMonth: number | null;
  deficitMonthsCount: number;
  firstReserveSafeMonth: number | null;
  monthsBelowReserveCount: number;
  totalIncome: number;
  totalExpense: number;
  totalNetFlow: number;
  hasAnyDeficit: boolean;
}

export interface SeededRangeBandPoint {
  month: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface SwitchingPointAnalysis {
  testScenarioId: string;
  referenceScenarioId: string;
  minCapitalNoDeficit: number;
  capitalShortfall: number;
  minCapitalForEmergencyReserve: number;
  reserveCapitalShortfall: number;
  breakEvenSalary: {
    applicable: boolean;
    value: number | null;
    deltaFromCurrent: number | null;
    alreadyAhead: boolean;
    reason: string;
  };
  maxSustainableMonthlyExpense: number;
  maxResilientGapMonths: number | null;
}

export interface SensitivityBar {
  variableKey: string;
  label: string;
  lowLabel: string;
  highLabel: string;
  lowEndingBalance: number;
  highEndingBalance: number;
  baselineEndingBalance: number;
  swing: number;
}

export interface StressTestResult {
  scenarioId: string;
  iterations: number;
  seed: number;
  /** Share of iterations whose cash ever went negative, including mid-month before payday (0..1). */
  deficitProbability: number;
  /** 95% margin of error of `deficitProbability` from simulation noise alone. */
  deficitMarginOfError: number;
  /** Share of iterations that end the horizon below the emergency reserve target or in deficit. */
  belowReserveProbability: number;
  band: SeededRangeBandPoint[];
  firstDeficitHistogram: Array<{ month: number; count: number }>;
  /** Months until first deficit among failing iterations; null when none failed. */
  runwayPercentiles: { p10: number; p50: number; p90: number } | null;
  /** Extra starting cash so that 95% of iterations avoid a deficit. */
  extraBufferFor5Pct: number;
  firedShockCounts: Record<string, number>;
}
