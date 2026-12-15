import type { DecisionRecord } from '../../types/chronos';
import { calendarMonthOf } from './calendar';

export interface BlackboxMonthRow {
  month: number;
  calendarMonth: string;
  projectedIncome: number;
  actualIncome: number | null;
  projectedExpense: number;
  actualExpense: number | null;
  projectedBalance: number;
  actualBalance: number | null;
  balanceDelta: number | null;
  inBand: boolean | null;
}

export interface BlackboxMetrics {
  rows: BlackboxMonthRow[];
  completeMonths: number;
  contiguousMonths: number;
  lastBalanceDelta: number | null;
  incomeWape: number | null;
  expenseWape: number | null;
  incomeBias: number | null;
  expenseBias: number | null;
  bandCoverage: { inside: number; total: number } | null;
  enoughData: boolean;
}

const MIN_MONTHS_FOR_PATTERN = 3;

/** WAPE instead of MAPE: gap months can project zero income, which MAPE divides by. */
function errorStats(pairs: Array<{ projected: number; actual: number }>) {
  const projectedSum = pairs.reduce((sum, p) => sum + p.projected, 0);
  if (pairs.length === 0 || projectedSum === 0) return { wape: null, bias: null };
  const absError = pairs.reduce((sum, p) => sum + Math.abs(p.actual - p.projected), 0);
  const actualSum = pairs.reduce((sum, p) => sum + p.actual, 0);
  return { wape: absError / projectedSum, bias: (actualSum - projectedSum) / projectedSum };
}

export function computeBlackboxMetrics(decision: DecisionRecord): BlackboxMetrics {
  const { snapshot } = decision.frozenInputs;
  const points =
    decision.projections.find((p) => p.scenarioId === decision.chosenScenarioId)?.points ?? [];
  const pointByMonth = new Map(points.map((p) => [p.month, p]));
  const actualByMonth = new Map(decision.actuals.map((a) => [a.month, a]));
  const bandByMonth = new Map((decision.stressBand?.band ?? []).map((b) => [b.month, b]));

  const rows: BlackboxMonthRow[] = [];
  const incomePairs: Array<{ projected: number; actual: number }> = [];
  const expensePairs: Array<{ projected: number; actual: number }> = [];
  let balance: number | null = snapshot.initialSavings;
  let completeMonths = 0;
  let contiguousMonths = 0;

  for (let month = 1; month <= snapshot.horizonMonths; month += 1) {
    const point = pointByMonth.get(month);
    const actual = actualByMonth.get(month);
    const projectedIncome = point?.totalIncome ?? 0;
    const projectedExpense = point?.totalExpense ?? 0;
    const projectedBalance = point?.endingBalance ?? 0;
    const actualIncome = actual?.income ?? null;
    const actualExpense = actual?.expense ?? null;

    if (actualIncome !== null) incomePairs.push({ projected: projectedIncome, actual: actualIncome });
    if (actualExpense !== null) {
      expensePairs.push({ projected: projectedExpense, actual: actualExpense });
    }

    const complete = actualIncome !== null && actualExpense !== null;
    if (complete) completeMonths += 1;
    // Balance chains month to month, so it stops at the first month that is not complete.
    balance = balance !== null && complete ? balance + actualIncome - actualExpense : null;
    if (balance !== null) contiguousMonths = month;

    const band = bandByMonth.get(month);
    rows.push({
      month,
      calendarMonth: calendarMonthOf(decision.startMonth, month),
      projectedIncome,
      actualIncome,
      projectedExpense,
      actualExpense,
      projectedBalance,
      actualBalance: balance,
      balanceDelta: balance === null ? null : balance - projectedBalance,
      inBand:
        balance === null || !decision.stressBand || !band
          ? null
          : band.p10 <= balance && balance <= band.p90,
    });
  }

  const income = errorStats(incomePairs);
  const expense = errorStats(expensePairs);
  const bandRows = rows.filter((r) => r.inBand !== null);

  return {
    rows,
    completeMonths,
    contiguousMonths,
    lastBalanceDelta: contiguousMonths > 0 ? rows[contiguousMonths - 1].balanceDelta : null,
    incomeWape: income.wape,
    expenseWape: expense.wape,
    incomeBias: income.bias,
    expenseBias: expense.bias,
    bandCoverage: decision.stressBand
      ? { inside: bandRows.filter((r) => r.inBand).length, total: bandRows.length }
      : null,
    enoughData: completeMonths >= MIN_MONTHS_FOR_PATTERN,
  };
}
