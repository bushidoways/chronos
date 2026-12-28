import { describe, expect, it } from 'vitest';
import { createCareerTransitionPreset } from '../data/presets';
import type { ChronosWorkspace, FinancialSnapshot } from '../types/chronos';
import { computeExecutiveSummary } from './insights';
import { simulateWorkspace } from './simulation';

const preset = createCareerTransitionPreset();
const stay = preset.scenarios[0];

function summarize(patch: Partial<FinancialSnapshot>, scenarios: ChronosWorkspace['scenarios']) {
  const snapshot = { ...preset.snapshot, ...patch };
  const workspace = { ...preset, snapshot, scenarios };
  return computeExecutiveSummary(workspace, simulateWorkspace(snapshot, scenarios))!;
}

const tight: Partial<FinancialSnapshot> = {
  initialSavings: 2_000_000,
  baseMonthlyExpense: 5_000_000,
  incomeSchedule: { ...preset.snapshot.incomeSchedule, paydayDay: 25 },
};

describe('computeExecutiveSummary', () => {
  it('does not call a path safe when it goes negative before payday', () => {
    const summary = summarize(tight, [stay]);
    expect(summary).toMatchObject({ safeCount: 0, intraCrunchCount: 1, deficitCount: 0 });
    expect(summary.headlineVerdict).toContain('Belum ada jalur yang sepenuhnya aman');
    expect(summary.actionAdvice).toContain('Rp2 jt');
  });

  it('prefers a truly safe path over a richer one that dips negative before payday', () => {
    const frugal = {
      ...stay,
      id: 'hemat',
      strategy: { ...stay.strategy, livingCostDeltaPct: -60 },
      events: [
        {
          id: 'biaya',
          title: 'Biaya akhir',
          kind: 'expense' as const,
          amount: 40_000_000,
          startMonth: 12,
          recurrence: 'once' as const,
          endMonth: 12,
          category: 'other' as const,
        },
      ],
    };
    const summary = summarize({ ...tight, initialSavings: 3_900_000 }, [stay, frugal]);
    expect(summary).toMatchObject({ safeCount: 1, intraCrunchCount: 1, deficitCount: 0 });
    expect(summary.bestSim.endingBalance).toBeLessThan(summary.baselineSim.endingBalance);
    expect(summary.bestScenario.id).toBe('hemat');
  });
});
