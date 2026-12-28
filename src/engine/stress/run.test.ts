import { describe, expect, it } from 'vitest';
import { createBlankWorkspacePreset, createCareerTransitionPreset } from '../../data/presets';
import type { StressConfig, StressShock, TimelineScenario } from '../../types/chronos';
import { simulateScenario } from '../simulation';
import { analyzeSwitchingPoints } from '../switching';
import { createDefaultStressConfig } from './defaults';
import { runStressTest } from './run';

const preset = createCareerTransitionPreset();
const { snapshot } = preset;
const [stay, resign, transition] = preset.scenarios;

function degenerate(_scenario: TimelineScenario, iterations = 500): StressConfig {
  const fixed = (v: number) => ({ min: v, mode: v, max: v });
  return {
    iterations,
    assumptions: {
      incomePct: fixed(100),
      expensePct: fixed(100),
      newSalaryPct: fixed(100),
      gapMonths: fixed(0),
    },
    shocks: [],
    userEdited: true,
  };
}

function jobLossShock(probabilityPct: number): StressShock {
  return {
    id: 'loss',
    kind: 'job_loss',
    label: 'PHK',
    probabilityPct,
    startMonthMin: 1,
    startMonthMax: 6,
    magnitude: { min: 6, mode: 6, max: 6 },
  };
}

describe('runStressTest', () => {
  it('reproduces the deterministic engine exactly when nothing is uncertain', () => {
    const det = simulateScenario(snapshot, resign);
    const result = runStressTest(snapshot, resign, degenerate(resign));
    expect(result.deficitProbability).toBe(1);
    expect(result.runwayPercentiles).toEqual({
      p10: det.firstDeficitMonth,
      p50: det.firstDeficitMonth,
      p90: det.firstDeficitMonth,
    });
    result.band.forEach((pt, m) => {
      expect(pt.p10).toBe(det.points[m].endingBalance);
      expect(pt.p50).toBe(det.points[m].endingBalance);
      expect(pt.p90).toBe(det.points[m].endingBalance);
    });
  });

  it('treats gapMonths as extra months on top of each scenario\'s own gap', () => {
    const config = degenerate(resign);
    const longer: StressConfig = {
      ...config,
      assumptions: { ...config.assumptions, gapMonths: { min: 2, mode: 2, max: 2 } },
    };
    const detLonger = simulateScenario(snapshot, {
      ...resign,
      strategy: { ...resign.strategy, gapMonths: resign.strategy.gapMonths + 2 },
    });
    const result = runStressTest(snapshot, resign, longer);
    result.band.forEach((pt, m) => expect(pt.p50).toBe(detLonger.points[m].endingBalance));
    // scenarios that are not in a gap phase ignore the delta
    const staySame = runStressTest(snapshot, stay, longer);
    const stayDet = simulateScenario(snapshot, stay);
    staySame.band.forEach((pt, m) => expect(pt.p50).toBe(stayDet.points[m].endingBalance));
  });

  it('reports zero risk and no runway for a safe plan with no uncertainty', () => {
    const result = runStressTest(snapshot, stay, degenerate(stay));
    expect(result.deficitProbability).toBe(0);
    expect(result.runwayPercentiles).toBeNull();
    expect(result.extraBufferFor5Pct).toBe(0);
    expect(result.deficitMarginOfError).toBe(0);
    // a plan that ends above the emergency target is not 'below reserve' just because it started below it
    expect(result.belowReserveProbability).toBe(0);
  });

  it('counts cash that goes negative before payday even when every month ends positive', () => {
    const tight = {
      ...snapshot,
      initialSavings: 2_000_000,
      baseMonthlyExpense: 5_000_000,
      incomeSchedule: {
        ...snapshot.incomeSchedule,
        paydayDay: 25,
        expenseTiming: 'uniform_monthly' as const,
      },
    };
    const det = simulateScenario(tight, stay);
    expect(det.hasAnyDeficit).toBe(false);
    expect(det.lowestIntraMonthBalance).toBe(-2_000_000);

    const result = runStressTest(tight, stay, degenerate(stay));
    expect(result.deficitProbability).toBe(1);
    expect(result.runwayPercentiles).toEqual({ p10: 1, p50: 1, p90: 1 });
    expect(result.extraBufferFor5Pct).toBe(2_000_000);
    // the suggested buffer must agree with the switching-point solver and actually work
    expect(analyzeSwitchingPoints(tight, stay, stay).capitalShortfall).toBe(2_000_000);
    const funded = { ...tight, initialSavings: 4_000_000 };
    expect(runStressTest(funded, stay, degenerate(stay)).deficitProbability).toBe(0);
  });

  it('is reproducible from the seed, including after a JSON round-trip, and seed-sensitive', () => {
    const config = createDefaultStressConfig(snapshot, transition);
    const first = runStressTest(snapshot, transition, config);
    const second = runStressTest(snapshot, transition, config);
    expect(second).toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(first.seed).toBe(transition.monteCarloSeed);

    const other = runStressTest(snapshot, { ...transition, monteCarloSeed: transition.monteCarloSeed + 1 }, config);
    expect(other.band).not.toEqual(first.band);
  });

  it('never lowers deficit probability when shock probability rises (fixed seed)', () => {
    const at = (p: number) =>
      runStressTest(snapshot, stay, { ...degenerate(stay, 1000), shocks: [jobLossShock(p)] });
    const [low, mid, high] = [at(10), at(50), at(90)];
    expect(mid.deficitProbability).toBeGreaterThanOrEqual(low.deficitProbability);
    expect(high.deficitProbability).toBeGreaterThanOrEqual(mid.deficitProbability);
    expect(high.deficitProbability).toBeGreaterThan(low.deficitProbability);
    expect(mid.deficitMarginOfError).toBeGreaterThan(0);
  });

  it('counts fired shocks close to iterations x probability', () => {
    const result = runStressTest(snapshot, stay, {
      ...degenerate(stay, 2000),
      shocks: [jobLossShock(50)],
    });
    expect(Math.abs(result.firedShockCounts.loss / 2000 - 0.5)).toBeLessThan(0.05);
  });

  it('keeps the first-deficit histogram consistent with the deficit probability', () => {
    const config = { ...degenerate(stay, 1000), shocks: [jobLossShock(50)] };
    const result = runStressTest(snapshot, stay, config);
    expect(result.firstDeficitHistogram.map((h) => h.month)).toEqual(
      Array.from({ length: snapshot.horizonMonths }, (_, i) => i + 1)
    );
    const total = result.firstDeficitHistogram.reduce((sum, h) => sum + h.count, 0);
    expect(total).toBe(Math.round(result.deficitProbability * 1000));
    expect(result.extraBufferFor5Pct).toBeGreaterThan(0);
    expect(result.belowReserveProbability).toBeGreaterThanOrEqual(0);
    expect(result.belowReserveProbability).toBeLessThanOrEqual(1);
  });

  it('stays finite and within bounds on an empty (all-zero) workspace', () => {
    const blank = createBlankWorkspacePreset();
    const zero = { ...blank.snapshot, initialSavings: 0, baseMonthlyIncome: 0, baseMonthlyExpense: 0 };
    const scenario = blank.scenarios[0];
    const result = runStressTest(zero, scenario, createDefaultStressConfig(zero, scenario));
    const numbers = [
      result.deficitProbability,
      result.deficitMarginOfError,
      result.belowReserveProbability,
      result.extraBufferFor5Pct,
      ...result.band.flatMap((b) => [b.p10, b.p50, b.p90]),
    ];
    for (const n of numbers) expect(Number.isFinite(n)).toBe(true);
    expect(result.deficitProbability).toBeGreaterThanOrEqual(0);
    expect(result.deficitProbability).toBeLessThanOrEqual(1);
  });

  it.each([500, 10_000])('finishes %i iterations in under 5 seconds', (iterations) => {
    const config = { ...createDefaultStressConfig(snapshot, transition), iterations };
    const started = performance.now();
    const result = runStressTest(snapshot, transition, config);
    expect(performance.now() - started).toBeLessThan(5000);
    expect(result.iterations).toBe(iterations);
  });
});
