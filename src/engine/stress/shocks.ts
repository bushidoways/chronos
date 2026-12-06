import type {
  FinancialSnapshot,
  StressShock,
  TimelineEvent,
  TimelineScenario,
} from '../../types/chronos';
import { roundRupiah } from '../rounding';
import { getMonthlyBaseRate } from '../simulation';
import { sampleIntInRange, sampleTriangular } from './sampling';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Rolls every shock and materialises the ones that fire as plain TimelineEvents
 * on a copy of the scenario, so the deterministic engine does all the arithmetic.
 *
 * Random draws per shock are fixed (occurrence, start month, magnitude) whether or
 * not the shock fires, so raising a probability only ever adds fired shocks.
 */
export function applyShocks(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  shocks: StressShock[],
  rand: () => number
): { scenario: TimelineScenario; firedShockIds: string[] } {
  const horizon = snapshot.horizonMonths;
  let events: TimelineEvent[] = [...scenario.events];
  const firedShockIds: string[] = [];

  for (const shock of shocks) {
    const occurrence = rand();
    const rawStart = sampleIntInRange(rand, shock.startMonthMin, shock.startMonthMax);
    const magnitude = sampleTriangular(rand, shock.magnitude);
    if (occurrence >= shock.probabilityPct / 100) continue;
    // A start sampled past the horizon means the shock happens after the window we
    // simulate. Clamping it instead would pile that probability onto the last month.
    if (rawStart > horizon) continue;

    firedShockIds.push(shock.id);
    const start = clamp(rawStart, 1, horizon);
    const makeId = (n: number) => `stress-${shock.id}-${n}`;
    const title = (suffix = '') => `${shock.label}${suffix}`.slice(0, 80);

    switch (shock.kind) {
      case 'job_loss': {
        const duration = Math.max(1, Math.round(magnitude));
        const last = Math.min(horizon, start + duration - 1);
        for (let month = start; month <= last; month += 1) {
          events.push({
            id: makeId(month),
            title: title(` (bln ${month})`),
            kind: 'expense',
            amount: getMonthlyBaseRate(snapshot, scenario, month).amount,
            startMonth: month,
            recurrence: 'once',
            endMonth: month,
            category: 'other',
          });
        }
        break;
      }
      case 'unexpected_expense': {
        events.push({
          id: makeId(0),
          title: title(),
          kind: 'expense',
          amount: Math.max(0, roundRupiah(magnitude)),
          startMonth: start,
          recurrence: 'once',
          endMonth: start,
          category: 'emergency',
        });
        break;
      }
      case 'inflation_spike': {
        events.push({
          id: makeId(0),
          title: title(),
          kind: 'expense',
          amount: Math.max(0, roundRupiah((snapshot.baseMonthlyExpense * magnitude) / 100)),
          startMonth: start,
          recurrence: 'monthly',
          endMonth: horizon,
          category: 'living',
        });
        break;
      }
      case 'side_income_failure': {
        events = events.flatMap((event) => {
          if (event.category !== 'side_income' || event.kind !== 'income') return [event];
          if (event.startMonth >= start) return [];
          if (event.recurrence === 'monthly' && event.endMonth >= start) {
            return [{ ...event, endMonth: start - 1 }];
          }
          return [event];
        });
        break;
      }
    }
  }

  return { scenario: { ...scenario, events }, firedShockIds };
}
