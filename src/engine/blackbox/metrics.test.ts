import { describe, expect, it } from 'vitest';
import { createBlankWorkspacePreset } from '../../data/presets';
import type { DecisionActual, DecisionRecord } from '../../types/chronos';
import { createDefaultStressConfig } from '../stress/defaults';
import { computeBlackboxMetrics } from './metrics';

const M = 1_000_000;

function makeDecision(
  actuals: DecisionActual[],
  options: { projectedIncome?: number; withBand?: boolean } = {}
): DecisionRecord {
  const ws = createBlankWorkspacePreset();
  const scenario = ws.scenarios[0];
  const income = options.projectedIncome ?? 10 * M;
  const expense = 6 * M;
  const snapshot = { ...ws.snapshot, horizonMonths: 4, initialSavings: 20 * M };
  const points = [0, 1, 2, 3, 4].map((month) => ({
    month,
    totalIncome: month === 0 ? 0 : income,
    totalExpense: month === 0 ? 0 : expense,
    endingBalance: 20 * M + month * (income - expense),
  }));
  return {
    id: 'dec-1',
    title: 'Uji',
    lockedAt: '2026-12-01T00:00:00.000Z',
    startMonth: '2027-01',
    chosenScenarioId: scenario.id,
    reasoning: '',
    frozenInputs: {
      snapshot,
      scenarios: [scenario],
      stressConfig: createDefaultStressConfig(snapshot, scenario),
    },
    projections: [
      { scenarioId: 'other', points: points.map((p) => ({ ...p, endingBalance: 0 })) },
      { scenarioId: scenario.id, points },
    ],
    stressBand:
      options.withBand === false
        ? null
        : {
            band: [
              { month: 0, p10: 20 * M, p50: 20 * M, p90: 20 * M },
              { month: 1, p10: 22 * M, p50: 24 * M, p90: 26 * M },
              { month: 2, p10: 26 * M, p50: 28 * M, p90: 30 * M },
            ],
            deficitProbability: 0,
          },
    engineVersion: 'test',
    actuals,
    lessons: '',
  };
}

const baseActuals: DecisionActual[] = [
  { month: 1, income: 10 * M, expense: 7 * M },
  { month: 2, income: 10 * M, expense: 7.5 * M },
  { month: 4, income: 9 * M, expense: 6 * M },
];

describe('computeBlackboxMetrics', () => {
  it('computes actual balances only over the contiguous prefix of complete months', () => {
    const m = computeBlackboxMetrics(makeDecision(baseActuals));
    expect(m.rows).toHaveLength(4);
    expect(m.rows.map((r) => r.actualBalance)).toEqual([23 * M, 25.5 * M, null, null]);
    expect(m.rows[0].calendarMonth).toBe('2027-01');
    expect(m.rows[1].balanceDelta).toBe(-2.5 * M);
    expect(m.contiguousMonths).toBe(2);
    expect(m.lastBalanceDelta).toBe(-2.5 * M);
  });

  it('computes WAPE and bias for income and expense separately', () => {
    const m = computeBlackboxMetrics(makeDecision(baseActuals));
    expect(m.incomeWape).toBeCloseTo(1 / 30, 6);
    expect(m.incomeBias).toBeCloseTo(-1 / 30, 6);
    expect(m.expenseWape).toBeCloseTo(2.5 / 18, 6);
    expect(m.expenseBias).toBeCloseTo(2.5 / 18, 6);
  });

  it('measures band coverage and whether there is enough data', () => {
    const m = computeBlackboxMetrics(makeDecision(baseActuals));
    expect(m.bandCoverage).toEqual({ inside: 1, total: 2 });
    expect(m.rows.map((r) => r.inBand)).toEqual([true, false, null, null]);
    expect(m.completeMonths).toBe(3);
    expect(m.enoughData).toBe(true);
  });

  it('returns null income metrics when every projected income is zero', () => {
    const m = computeBlackboxMetrics(makeDecision(baseActuals, { projectedIncome: 0 }));
    expect(m.incomeWape).toBeNull();
    expect(m.incomeBias).toBeNull();
    expect(m.expenseBias).not.toBeNull();
  });

  it('counts a half-filled month only for the filled side', () => {
    const m = computeBlackboxMetrics(
      makeDecision([...baseActuals, { month: 3, income: 10 * M, expense: null }])
    );
    expect(m.incomeWape).toBeCloseTo(1 / 40, 6);
    expect(m.expenseWape).toBeCloseTo(2.5 / 18, 6);
    expect(m.contiguousMonths).toBe(2);
    expect(m.completeMonths).toBe(3);
  });

  it('returns null band coverage without a stress band', () => {
    const m = computeBlackboxMetrics(makeDecision(baseActuals, { withBand: false }));
    expect(m.bandCoverage).toBeNull();
    expect(m.rows[0].inBand).toBeNull();
  });

  it('reports no metrics and not enough data before any actual is entered', () => {
    const m = computeBlackboxMetrics(makeDecision([]));
    expect(m.incomeWape).toBeNull();
    expect(m.lastBalanceDelta).toBeNull();
    expect(m.enoughData).toBe(false);
  });
});
