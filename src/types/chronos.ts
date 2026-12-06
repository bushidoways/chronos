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

export const ScenarioStrategySchema = z.object({
  incomePhaseMode: IncomePhaseModeSchema,
  gapMonths: z.number().int().min(0).max(36),
  transitionStartMonth: z.number().int().min(1).max(60),
  targetNewSalary: z.number().int().min(0).max(1_000_000_000_000),
  livingCostDeltaPct: z.number().int().min(-80).max(200),
});

export type ScenarioStrategy = z.infer<typeof ScenarioStrategySchema>;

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
  events: z.array(TimelineEventSchema),
});

export type TimelineScenario = z.infer<typeof TimelineScenarioSchema>;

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

export const ChronosWorkspaceSchema = z.object({
  schemaVersion: z.literal('chronos.genesis.v0.1'),
  id: z.string().min(1),
  title: z.string().min(1).max(100),
  decisionQuestion: z.string().max(240),
  isExampleData: z.boolean(),
  updatedAt: z.string(),
  snapshot: FinancialSnapshotSchema,
  scenarios: z.array(TimelineScenarioSchema).min(1).max(6),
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
