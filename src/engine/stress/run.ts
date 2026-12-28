import type {
  FinancialSnapshot,
  StressConfig,
  StressTestResult,
  TimelineScenario,
} from '../../types/chronos';
import { mulberry32 } from '../prng';
import { roundRupiah } from '../rounding';
import { simulateScenario } from '../simulation';
import { sampleTriangular } from './sampling';
import { applyShocks } from './shocks';
import { binomialMarginOfError, percentile } from './stats';

const ascending = (a: number, b: number) => a - b;

/**
 * Seeded Monte Carlo over user-approved assumption ranges and crisis shocks.
 * Every iteration is a plain deterministic `simulateScenario` run on sampled inputs.
 * Results are conditional on the assumptions in `config`, never a forecast.
 *
 * A deficit is any moment cash goes negative, including mid-month before payday, the same
 * rule `analyzeSwitchingPoints` uses for its minimum capital.
 */
export function runStressTest(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  config: StressConfig
): StressTestResult {
  const rand = mulberry32(scenario.monteCarloSeed);
  const horizon = snapshot.horizonMonths;
  const iterations = config.iterations;
  const { assumptions } = config;

  const balancesByMonth: number[][] = Array.from({ length: horizon + 1 }, () => []);
  const histogram = new Array<number>(horizon + 1).fill(0);
  const firstDeficitMonths: number[] = [];
  const shortfalls: number[] = [];
  const firedShockCounts: Record<string, number> = Object.fromEntries(
    config.shocks.map((s) => [s.id, 0])
  );
  let belowReserveCount = 0;

  for (let i = 0; i < iterations; i += 1) {
    const incomeFactor = sampleTriangular(rand, assumptions.incomePct) / 100;
    const expenseFactor = sampleTriangular(rand, assumptions.expensePct) / 100;
    const salaryFactor = sampleTriangular(rand, assumptions.newSalaryPct) / 100;
    const gapDelta = Math.round(sampleTriangular(rand, assumptions.gapMonths));

    const sampledSnapshot: FinancialSnapshot = {
      ...snapshot,
      baseMonthlyIncome: Math.max(0, roundRupiah(snapshot.baseMonthlyIncome * incomeFactor)),
      baseMonthlyExpense: Math.max(0, roundRupiah(snapshot.baseMonthlyExpense * expenseFactor)),
    };
    const sampledScenario: TimelineScenario = {
      ...scenario,
      strategy: {
        ...scenario.strategy,
        gapMonths:
          scenario.strategy.incomePhaseMode === 'gap_then_new'
            ? Math.min(36, Math.max(0, scenario.strategy.gapMonths + gapDelta))
            : scenario.strategy.gapMonths,
        targetNewSalary: Math.max(
          0,
          roundRupiah(scenario.strategy.targetNewSalary * salaryFactor)
        ),
      },
    };

    const shocked = applyShocks(sampledSnapshot, sampledScenario, config.shocks, rand);
    for (const id of shocked.firedShockIds) firedShockCounts[id] += 1;

    const sim = simulateScenario(sampledSnapshot, shocked.scenario, {
      suspendedIncomeMonths: shocked.suspendedIncomeMonths,
    });
    for (let m = 0; m <= horizon; m += 1) {
      balancesByMonth[m].push(sim.points[m]?.endingBalance ?? 0);
    }
    // `isIntraMonthCrunch` covers the month-end balance too, so it is the full deficit test.
    const firstNegative = sim.points.find((p) => p.isIntraMonthCrunch);
    if (firstNegative) {
      const month = Math.min(horizon, Math.max(1, firstNegative.month));
      histogram[month] += 1;
      firstDeficitMonths.push(month);
    }
    const finalPoint = sim.points[horizon];
    if (finalPoint && (finalPoint.isBelowReserve || finalPoint.isDeficit)) {
      belowReserveCount += 1;
    }
    shortfalls.push(Math.max(0, -sim.lowestIntraMonthBalance));
  }

  const deficitProbability = iterations > 0 ? firstDeficitMonths.length / iterations : 0;
  const sortedFirst = [...firstDeficitMonths].sort(ascending);

  return {
    scenarioId: scenario.id,
    iterations,
    seed: scenario.monteCarloSeed,
    deficitProbability,
    deficitMarginOfError: binomialMarginOfError(deficitProbability, iterations),
    belowReserveProbability: iterations > 0 ? belowReserveCount / iterations : 0,
    band: balancesByMonth.map((values, month) => {
      const sorted = [...values].sort(ascending);
      return {
        month,
        p10: percentile(sorted, 0.1),
        p50: percentile(sorted, 0.5),
        p90: percentile(sorted, 0.9),
      };
    }),
    firstDeficitHistogram: Array.from({ length: horizon }, (_, i) => ({
      month: i + 1,
      count: histogram[i + 1],
    })),
    runwayPercentiles:
      sortedFirst.length === 0
        ? null
        : {
            p10: percentile(sortedFirst, 0.1),
            p50: percentile(sortedFirst, 0.5),
            p90: percentile(sortedFirst, 0.9),
          },
    extraBufferFor5Pct: percentile([...shortfalls].sort(ascending), 0.95),
    firedShockCounts,
  };
}
