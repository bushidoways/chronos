import { roundRupiah } from '../rounding';
import type {
  ChronosWorkspace,
  FinancialSnapshot,
  StressConfig,
  TimelineScenario,
} from '../../types/chronos';

/**
 * Default assumptions are exploratory placeholders, not data:
 * the UI labels them as such until the user edits something (`userEdited`).
 */
export function createDefaultStressConfig(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario
): StressConfig {
  const horizon = snapshot.horizonMonths;
  const expense = snapshot.baseMonthlyExpense;
  const gap = scenario.strategy.gapMonths;
  return {
    iterations: 2000,
    assumptions: {
      incomePct: { min: 85, mode: 100, max: 115 },
      expensePct: { min: 85, mode: 100, max: 115 },
      newSalaryPct: { min: 85, mode: 100, max: 115 },
      gapMonths: { min: gap, mode: gap, max: gap },
    },
    shocks: [
      {
        id: 'shock-unexpected-expense',
        kind: 'unexpected_expense',
        label: 'Pengeluaran mendadak',
        probabilityPct: 30,
        startMonthMin: 1,
        startMonthMax: horizon,
        magnitude: {
          min: roundRupiah(expense * 0.5),
          mode: roundRupiah(expense),
          max: roundRupiah(expense * 2),
        },
      },
      {
        id: 'shock-job-loss',
        kind: 'job_loss',
        label: 'Kehilangan pekerjaan',
        probabilityPct: 10,
        startMonthMin: 1,
        startMonthMax: horizon,
        magnitude: { min: 1, mode: 3, max: 6 },
      },
      {
        id: 'shock-inflation-spike',
        kind: 'inflation_spike',
        label: 'Lonjakan inflasi',
        probabilityPct: 20,
        startMonthMin: 1,
        startMonthMax: horizon,
        magnitude: { min: 5, mode: 10, max: 20 },
      },
    ],
    userEdited: false,
  };
}

export function getEffectiveStressConfig(
  workspace: ChronosWorkspace,
  scenario: TimelineScenario
): StressConfig {
  return workspace.stressTest ?? createDefaultStressConfig(workspace.snapshot, scenario);
}
