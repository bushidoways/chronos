import type {
  FinancialSnapshot,
  StressShock,
  TimelineEvent,
  TimelineScenario,
} from '../../types/chronos';
import { mapSegments } from '../branching';
import { roundRupiah } from '../rounding';
import { sampleIntInRange, sampleTriangular } from './sampling';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Rolls every shock and materialises the ones that fire as plain TimelineEvents
 * on a copy of the scenario, so the deterministic engine does all the arithmetic.
 * Job loss is the exception: it returns the months without a salary. Booking the lost
 * salary as an expense would inflate the pre-payday outflow and, when two job losses
 * overlap, subtract the same salary twice.
 *
 * Random draws per shock are fixed (occurrence, start month, magnitude) whether or
 * not the shock fires, so raising a probability only ever adds fired shocks.
 */
export function applyShocks(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario,
  shocks: StressShock[],
  rand: () => number
): {
  scenario: TimelineScenario;
  firedShockIds: string[];
  suspendedIncomeMonths: Set<number>;
} {
  const horizon = snapshot.horizonMonths;
  const added: TimelineEvent[] = [];
  let sideIncomeStop = Infinity;
  const firedShockIds: string[] = [];
  const suspendedIncomeMonths = new Set<number>();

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
    const eventId = `stress-${shock.id}`;

    switch (shock.kind) {
      case 'job_loss': {
        const duration = Math.max(1, Math.round(magnitude));
        const last = Math.min(horizon, start + duration - 1);
        for (let month = start; month <= last; month += 1) {
          suspendedIncomeMonths.add(month);
        }
        break;
      }
      case 'unexpected_expense': {
        added.push({
          id: eventId,
          title: shock.label,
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
        added.push({
          id: eventId,
          title: shock.label,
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
        sideIncomeStop = Math.min(sideIncomeStop, start);
        break;
      }
    }
  }

  const stopSideIncome = (event: TimelineEvent): TimelineEvent[] => {
    if (event.category !== 'side_income' || event.kind !== 'income') return [event];
    if (event.startMonth >= sideIncomeStop) return [];
    if (event.recurrence === 'monthly' && event.endMonth >= sideIncomeStop) {
      return [{ ...event, endMonth: sideIncomeStop - 1 }];
    }
    return [event];
  };

  return {
    // A shock can hit before or after the fork, and each month reads only its own segment.
    scenario: mapSegments(scenario, ({ events }) => ({
      events: [...events.flatMap(stopSideIncome), ...added],
    })),
    firedShockIds,
    suspendedIncomeMonths,
  };
}
