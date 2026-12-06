import { roundRupiah } from '../rounding';
import type {
  ChronosWorkspace,
  FinancialSnapshot,
  StressConfig,
  StressShock,
  StressShockKind,
  TimelineScenario,
} from '../../types/chronos';

export const STRESS_SHOCK_KIND_LABEL: Record<StressShockKind, string> = {
  unexpected_expense: 'Pengeluaran mendadak',
  job_loss: 'Kehilangan pekerjaan',
  inflation_spike: 'Lonjakan inflasi',
  side_income_failure: 'Penghasilan sampingan gagal',
};

export const STRESS_SHOCK_UNIT: Record<StressShockKind, string> = {
  unexpected_expense: 'Rp',
  job_loss: 'bulan',
  inflation_spike: '% biaya hidup',
  side_income_failure: '',
};

const DEFAULT_SHOCK_KINDS: StressShockKind[] = [
  'unexpected_expense',
  'job_loss',
  'inflation_spike',
];

/** Starting point for a shock of `kind`; defaults are placeholders, not data. */
export function createShockTemplate(
  kind: StressShockKind,
  snapshot: FinancialSnapshot,
  overrides: Partial<Pick<StressShock, 'id' | 'label'>> = {}
): StressShock {
  const horizon = snapshot.horizonMonths;
  const expense = snapshot.baseMonthlyExpense;
  const common = {
    id: overrides.id ?? `shock-${kind.replaceAll('_', '-')}`,
    kind,
    label: overrides.label ?? STRESS_SHOCK_KIND_LABEL[kind],
    startMonthMin: 1,
    startMonthMax: horizon,
  };
  switch (kind) {
    case 'unexpected_expense':
      return {
        ...common,
        probabilityPct: 30,
        magnitude: {
          min: roundRupiah(expense * 0.5),
          mode: roundRupiah(expense),
          max: roundRupiah(expense * 2),
        },
      };
    case 'job_loss':
      return { ...common, probabilityPct: 10, magnitude: { min: 1, mode: 3, max: 6 } };
    case 'inflation_spike':
      return { ...common, probabilityPct: 20, magnitude: { min: 5, mode: 10, max: 20 } };
    case 'side_income_failure':
      return { ...common, probabilityPct: 10, magnitude: { min: 0, mode: 0, max: 0 } };
  }
}

/**
 * Default assumptions are exploratory placeholders, not data:
 * the UI labels them as such until the user edits something (`userEdited`).
 */
export function createDefaultStressConfig(
  snapshot: FinancialSnapshot,
  _scenario?: TimelineScenario
): StressConfig {
  return {
    iterations: 2000,
    assumptions: {
      incomePct: { min: 85, mode: 100, max: 115 },
      expensePct: { min: 85, mode: 100, max: 115 },
      newSalaryPct: { min: 85, mode: 100, max: 115 },
      gapMonths: { min: 0, mode: 0, max: 0 },
    },
    shocks: DEFAULT_SHOCK_KINDS.map((kind) => createShockTemplate(kind, snapshot)),
    userEdited: false,
  };
}

export function getEffectiveStressConfig(
  workspace: ChronosWorkspace,
  scenario: TimelineScenario
): StressConfig {
  return workspace.stressTest ?? createDefaultStressConfig(workspace.snapshot, scenario);
}
