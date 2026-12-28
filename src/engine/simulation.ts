import type {
  AppliedEventDetail,
  FinancialSnapshot,
  IncomeSchedule,
  MonthlySimulationPoint,
  ReserveHealthStatus,
  ScenarioColorKey,
  ScenarioSimulationResult,
  SeededRangeBandPoint,
  TimelineEvent,
  TimelineScenario,
  TimelineSegment,
} from '../types/chronos';
import {
  buildTrunk,
  continueStrategy,
  lastActiveMonth,
  mapSegments,
  ownStartMonth,
  segmentAt,
} from './branching';
import { generateDeterministicSeed, mulberry32, sampleTriangularUnit } from './prng';
import { roundRupiah } from './rounding';

const COLOR_ORDER: ScenarioColorKey[] = [
  'blue',
  'amber',
  'emerald',
  'violet',
  'cyan',
  'rose',
];

const SHORT_CODES = ['A', 'B', 'C', 'D', 'E', 'F'];

export function isEventActiveInMonth(event: TimelineEvent, month: number): boolean {
  if (month < 1) return false;
  if (event.recurrence === 'once') {
    return event.startMonth === month;
  }
  return month >= event.startMonth && month <= lastActiveMonth(event);
}

export function getMonthlyBaseRate(
  snapshot: FinancialSnapshot,
  segment: TimelineSegment,
  month: number
): { amount: number; phaseLabel: string; isZeroGap: boolean } {
  const yearIndex = Math.floor((month - 1) / 12);
  const growthFactor = Math.pow(1 + snapshot.annualIncomeGrowthPct / 100, yearIndex);
  const { strategy } = segment;

  if (strategy.incomePhaseMode === 'keep_current') {
    return {
      amount: roundRupiah(snapshot.baseMonthlyIncome * growthFactor),
      phaseLabel: 'Gaji saat ini',
      isZeroGap: false,
    };
  }

  if (strategy.incomePhaseMode === 'gap_then_new') {
    const gapMonth = month - segment.startMonth + 1;
    if (gapMonth <= strategy.gapMonths) {
      return {
        amount: 0,
        phaseLabel: `Masa jeda tanpa gaji (${gapMonth}/${strategy.gapMonths})`,
        isZeroGap: true,
      };
    }
    return {
      amount: roundRupiah(strategy.targetNewSalary * growthFactor),
      phaseLabel: 'Gaji peran baru',
      isZeroGap: false,
    };
  }

  if (month < strategy.transitionStartMonth) {
    return {
      amount: roundRupiah(snapshot.baseMonthlyIncome * growthFactor),
      phaseLabel: 'Gaji lama (masa transisi)',
      isZeroGap: false,
    };
  }

  return {
    amount: roundRupiah(strategy.targetNewSalary * growthFactor),
    phaseLabel: 'Gaji peran baru',
    isZeroGap: false,
  };
}

export function getMonthLivingExpense(
  snapshot: FinancialSnapshot,
  segment: TimelineSegment,
  month: number
): number {
  const yearIndex = Math.floor((month - 1) / 12);
  const inflationFactor = Math.pow(1 + snapshot.annualInflationPct / 100, yearIndex);
  const scenarioMultiplier = 1 + segment.strategy.livingCostDeltaPct / 100;
  return Math.max(
    0,
    roundRupiah(snapshot.baseMonthlyExpense * inflationFactor * scenarioMultiplier)
  );
}

/**
 * Computes the fraction of monthly expenses incurred before main income lands,
 * explicitly derived from user-chosen `incomeSchedule` (zero hidden schedule assumptions).
 */
export function computePreIncomeExpenseFraction(schedule: IncomeSchedule): number {
  if (schedule.expenseTiming === 'end_of_month') {
    return 0;
  }

  const anchorDay =
    schedule.profileType === 'employee'
      ? schedule.paydayDay
      : schedule.entrepreneurCadence === 'split_mid_end'
        ? 15
        : schedule.entrepreneurCadence === 'monthly'
          ? schedule.paydayDay
          : 28;

  if (anchorDay <= 1) return 0;

  if (schedule.expenseTiming === 'front_loaded') {
    return anchorDay > 5 ? 0.75 : 0.25;
  }

  // uniform_monthly
  return Math.min(1, Math.max(0, (anchorDay - 1) / 30));
}

export function describeIncomeSchedule(schedule: IncomeSchedule): string {
  if (schedule.profileType === 'employee') {
    return `Pekerja · Gajian Tgl ${schedule.paydayDay}`;
  }
  if (schedule.entrepreneurCadence === 'split_mid_end') {
    return 'Pengusaha · Split Tgl 15 & Akhir Bln';
  }
  if (schedule.entrepreneurCadence === 'milestone_interval') {
    return `Pengusaha · Termin per ${schedule.intervalMonths} Bln`;
  }
  return `Pengusaha · Masuk Tgl ${schedule.paydayDay}`;
}

export interface SimulateOptions {
  /** Months whose main income never arrives (e.g. a job-loss shock). Events are unaffected. */
  suspendedIncomeMonths?: ReadonlySet<number>;
}

export function simulateScenario(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  options: SimulateOptions = {}
): ScenarioSimulationResult {
  const points: MonthlySimulationPoint[] = [];
  const schedule = snapshot.incomeSchedule;
  const prePaydayFraction = computePreIncomeExpenseFraction(schedule);

  const initialLiving = getMonthLivingExpense(snapshot, segmentAt(scenario, 1), 1);
  const initialEmergencyTarget = snapshot.emergencyFundMonths * initialLiving;
  const initialDeficit = snapshot.initialSavings < 0;
  const initialBelowReserve =
    !initialDeficit && snapshot.initialSavings < initialEmergencyTarget;
  const initialStatus: ReserveHealthStatus = initialDeficit
    ? 'deficit'
    : initialBelowReserve
      ? 'below_reserve'
      : 'safe';

  points.push({
    month: 0,
    baseIncome: 0,
    eventIncome: 0,
    totalIncome: 0,
    livingExpense: 0,
    eventExpense: 0,
    totalExpense: 0,
    netCashFlow: 0,
    startingBalance: snapshot.initialSavings,
    endingBalance: snapshot.initialSavings,
    intraMonthLowBalance: snapshot.initialSavings,
    isIntraMonthCrunch: initialDeficit,
    emergencyTarget: initialEmergencyTarget,
    reserveGap: Math.max(0, initialEmergencyTarget - snapshot.initialSavings),
    isDeficit: initialDeficit,
    isBelowReserve: initialBelowReserve,
    status: initialStatus,
    activeEvents: [],
    causeNote: 'Titik keputusan awal (saldo hari ini)',
  });

  let runningBalance = snapshot.initialSavings;
  let accruedEntrepreneurPool = 0;

  let lowestBalance = snapshot.initialSavings;
  let lowestBalanceMonth = 0;
  let lowestIntraMonthBalance = snapshot.initialSavings;
  let lowestIntraMonthMonth = 0;
  let hasIntraMonthCrunch = initialDeficit;

  let highestBalance = snapshot.initialSavings;
  let highestBalanceMonth = 0;
  let firstDeficitMonth: number | null = initialDeficit ? 0 : null;
  let deficitMonthsCount = initialDeficit ? 1 : 0;
  let firstReserveSafeMonth: number | null = initialStatus === 'safe' ? 0 : null;
  let monthsBelowReserveCount = initialStatus !== 'safe' ? 1 : 0;
  let totalIncomeSum = 0;
  let totalExpenseSum = 0;

  for (let month = 1; month <= snapshot.horizonMonths; month += 1) {
    const startingBalance = runningBalance;
    const segment = segmentAt(scenario, month);
    const rate = options.suspendedIncomeMonths?.has(month)
      ? { amount: 0, phaseLabel: 'Kehilangan pekerjaan', isZeroGap: true }
      : getMonthlyBaseRate(snapshot, segment, month);
    const livingExpense = getMonthLivingExpense(snapshot, segment, month);
    const emergencyTarget = snapshot.emergencyFundMonths * livingExpense;

    // Resolve actual cash received in month `m` per user's income schedule convention
    let realizedBaseIncome = rate.amount;
    let scheduleNote = rate.phaseLabel;

    if (
      schedule.profileType === 'entrepreneur' &&
      schedule.entrepreneurCadence === 'milestone_interval' &&
      schedule.intervalMonths > 1
    ) {
      if (!rate.isZeroGap) {
        accruedEntrepreneurPool += rate.amount;
      }
      const isPayoutMonth =
        month % schedule.intervalMonths === 0 || month === snapshot.horizonMonths;
      if (isPayoutMonth && accruedEntrepreneurPool > 0) {
        realizedBaseIncome = accruedEntrepreneurPool;
        accruedEntrepreneurPool = 0;
        scheduleNote = `${rate.phaseLabel} (termin ke-${month})`;
      } else {
        realizedBaseIncome = 0;
        if (!rate.isZeroGap) {
          scheduleNote = `Akumulasi proyek (menunggu termin bln ${Math.min(
            snapshot.horizonMonths,
            Math.ceil(month / schedule.intervalMonths) * schedule.intervalMonths
          )})`;
        }
      }
    }

    const activeEvents: AppliedEventDetail[] = [];
    let eventIncome = 0;
    let eventExpense = 0;

    for (const ev of segment.events) {
      if (isEventActiveInMonth(ev, month)) {
        activeEvents.push({
          id: ev.id,
          title: ev.title,
          kind: ev.kind,
          amount: ev.amount,
          category: ev.category,
        });
        if (ev.kind === 'income') {
          eventIncome += ev.amount;
        } else {
          eventExpense += ev.amount;
        }
      }
    }

    const totalIncome = realizedBaseIncome + eventIncome;
    const totalExpense = livingExpense + eventExpense;
    const netCashFlow = totalIncome - totalExpense;
    const endingBalance = startingBalance + netCashFlow;

    // Intra-month low cash balance before main income lands
    let preIncomeOutflow = roundRupiah(totalExpense * prePaydayFraction);
    if (
      schedule.profileType === 'entrepreneur' &&
      schedule.entrepreneurCadence === 'split_mid_end'
    ) {
      // Half of base income arrives mid-month; expenses up to day 15 hit before split
      const halfBase = roundRupiah(realizedBaseIncome * 0.5);
      const preMidLow = startingBalance - preIncomeOutflow;
      const postMidBeforeEnd =
        startingBalance + halfBase - totalExpense;
      const intraMonthLowBalance = Math.min(
        startingBalance,
        endingBalance,
        preMidLow,
        postMidBeforeEnd
      );
      preIncomeOutflow = startingBalance - intraMonthLowBalance;
    }

    const preIncomeBalance = startingBalance - preIncomeOutflow;
    const intraMonthLowBalance = Math.min(
      startingBalance,
      endingBalance,
      preIncomeBalance
    );
    const isIntraMonthCrunch = intraMonthLowBalance < 0;

    const isDeficit = endingBalance < 0;
    const isBelowReserve = !isDeficit && endingBalance < emergencyTarget;
    const status: ReserveHealthStatus = isDeficit
      ? 'deficit'
      : isBelowReserve
        ? 'below_reserve'
        : 'safe';

    const reasons: string[] = [scheduleNote];
    if (activeEvents.length > 0) {
      reasons.push(
        activeEvents
          .map((e) => `${e.title} (${e.kind === 'income' ? '+' : '-'})`)
          .join(', ')
      );
    }
    if (isDeficit) {
      reasons.push('Saldo akhir negatif: butuh dana tambahan');
    } else if (isIntraMonthCrunch) {
      reasons.push(
        `Tekanan likuiditas sebelum tgl ${schedule.paydayDay} (sempat negatif)`
      );
    } else if (isBelowReserve && emergencyTarget > 0) {
      reasons.push('Di bawah target dana darurat');
    }

    points.push({
      month,
      baseIncome: realizedBaseIncome,
      eventIncome,
      totalIncome,
      livingExpense,
      eventExpense,
      totalExpense,
      netCashFlow,
      startingBalance,
      endingBalance,
      intraMonthLowBalance,
      isIntraMonthCrunch,
      emergencyTarget,
      reserveGap: Math.max(0, emergencyTarget - endingBalance),
      isDeficit,
      isBelowReserve,
      status,
      activeEvents,
      causeNote: reasons.join(' · '),
    });

    runningBalance = endingBalance;
    totalIncomeSum += totalIncome;
    totalExpenseSum += totalExpense;

    if (endingBalance < lowestBalance) {
      lowestBalance = endingBalance;
      lowestBalanceMonth = month;
    }
    if (intraMonthLowBalance < lowestIntraMonthBalance) {
      lowestIntraMonthBalance = intraMonthLowBalance;
      lowestIntraMonthMonth = month;
    }
    if (isIntraMonthCrunch) {
      hasIntraMonthCrunch = true;
    }
    if (endingBalance > highestBalance) {
      highestBalance = endingBalance;
      highestBalanceMonth = month;
    }
    if (isDeficit) {
      if (firstDeficitMonth === null) firstDeficitMonth = month;
      deficitMonthsCount += 1;
    }
    if (status === 'safe' && firstReserveSafeMonth === null) {
      firstReserveSafeMonth = month;
    }
    if (status !== 'safe') {
      monthsBelowReserveCount += 1;
    }
  }

  return {
    scenario,
    points,
    endingBalance: runningBalance,
    lowestBalance,
    lowestBalanceMonth,
    lowestIntraMonthBalance,
    lowestIntraMonthMonth,
    hasIntraMonthCrunch,
    highestBalance,
    highestBalanceMonth,
    firstDeficitMonth,
    deficitMonthsCount,
    firstReserveSafeMonth,
    monthsBelowReserveCount,
    totalIncome: totalIncomeSum,
    totalExpense: totalExpenseSum,
    totalNetFlow: totalIncomeSum - totalExpenseSum,
    hasAnyDeficit: firstDeficitMonth !== null,
  };
}

export function simulateWorkspace(
  snapshot: FinancialSnapshot,
  scenarios: TimelineScenario[]
): Record<string, ScenarioSimulationResult> {
  const results: Record<string, ScenarioSimulationResult> = {};
  for (const scenario of scenarios) {
    results[scenario.id] = simulateScenario(snapshot, scenario);
  }
  return results;
}

/**
 * Generates a reproducible P10/P50/P90 exploratory band strictly from `scenario.monteCarloSeed`.
 */
export function simulateSeededRangeBand(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  iterations = 100
): SeededRangeBandPoint[] {
  const rand = mulberry32(scenario.monteCarloSeed);
  const horizon = snapshot.horizonMonths;
  const buckets: number[][] = Array.from({ length: horizon + 1 }, () => []);

  for (let i = 0; i < iterations; i += 1) {
    const expenseFactor = 1 + sampleTriangularUnit(rand) * 0.15;
    const salaryFactor = 1 + sampleTriangularUnit(rand) * 0.15;

    const sampledSnapshot: FinancialSnapshot = {
      ...snapshot,
      baseMonthlyExpense: Math.max(
        0,
        roundRupiah(snapshot.baseMonthlyExpense * expenseFactor)
      ),
      baseMonthlyIncome: Math.max(
        0,
        roundRupiah(snapshot.baseMonthlyIncome * salaryFactor)
      ),
    };
    const sampledScenario = mapSegments(scenario, ({ strategy }) => ({
      strategy: {
        ...strategy,
        targetNewSalary: Math.max(0, roundRupiah(strategy.targetNewSalary * salaryFactor)),
      },
    }));

    const sim = simulateScenario(sampledSnapshot, sampledScenario);
    for (let m = 0; m <= horizon; m += 1) {
      buckets[m].push(sim.points[m]?.endingBalance ?? 0);
    }
  }

  return buckets.map((vals, month) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const p10Idx = Math.floor((sorted.length - 1) * 0.1);
    const p50Idx = Math.floor((sorted.length - 1) * 0.5);
    const p90Idx = Math.floor((sorted.length - 1) * 0.9);
    return {
      month,
      p10: sorted[p10Idx] ?? 0,
      p50: sorted[p50Idx] ?? 0,
      p90: sorted[p90Idx] ?? 0,
    };
  });
}

export function getNextScenarioIdentity(existing: TimelineScenario[]): {
  shortCode: string;
  colorKey: ScenarioColorKey;
} {
  const usedCodes = new Set(existing.map((s) => s.shortCode));
  const usedColors = new Set(existing.map((s) => s.colorKey));

  const shortCode =
    SHORT_CODES.find((c) => !usedCodes.has(c)) ?? `S${existing.length + 1}`;
  const colorKey =
    COLOR_ORDER.find((c) => !usedColors.has(c)) ??
    COLOR_ORDER[existing.length % COLOR_ORDER.length];

  return { shortCode, colorKey };
}

/**
 * Creates a branch that shares every month before `forkAtMonth` with `parent` and decides for
 * itself from that month on. Until it is edited it yields exactly the parent's numbers.
 * A parent that is itself a fork can only be branched from its own fork month onward.
 */
export function forkScenario(
  parent: TimelineScenario,
  existingScenarios: TimelineScenario[],
  forkAtMonth: number,
  customName?: string
): TimelineScenario {
  const { shortCode, colorKey } = getNextScenarioIdentity(existingScenarios);
  const id = `tl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const forkMonth = Math.max(ownStartMonth(parent), forkAtMonth);
  const clonedEvents: TimelineEvent[] = parent.events
    .filter((ev) => lastActiveMonth(ev) >= forkMonth)
    .map((ev, idx) => ({
      ...ev,
      startMonth: Math.max(ev.startMonth, forkMonth),
      id: `${ev.id}-fork-${idx}-${Date.now().toString(36)}`,
    }));

  return {
    id,
    shortCode,
    name: customName ?? `Cabang ${shortCode} (dari ${parent.shortCode} Bln ${forkMonth})`,
    description: `Percabangan dari ${parent.name} pada bulan ke-${forkMonth}.`,
    colorKey,
    parentId: parent.id,
    forkedAtMonth: forkMonth,
    monteCarloSeed: generateDeterministicSeed(existingScenarios.length + 7),
    strategy: continueStrategy(parent, forkMonth),
    events: clonedEvents,
    trunk: structuredClone(buildTrunk(parent, forkMonth)),
  };
}

export function computeEventButterflyImpact(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  eventId: string
): {
  endingDelta: number;
  deficitAvoidedIfRemoved: boolean;
  triggersDeficit: boolean;
} {
  const withEvent = simulateScenario(snapshot, scenario);
  const withoutScenario: TimelineScenario = {
    ...scenario,
    events: scenario.events.filter((e) => e.id !== eventId),
  };
  const withoutEvent = simulateScenario(snapshot, withoutScenario);

  return {
    endingDelta: withEvent.endingBalance - withoutEvent.endingBalance,
    deficitAvoidedIfRemoved: withEvent.hasAnyDeficit && !withoutEvent.hasAnyDeficit,
    triggersDeficit: withEvent.hasAnyDeficit && !withoutEvent.hasAnyDeficit,
  };
}
