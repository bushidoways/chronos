import { describe, expect, it } from 'vitest';
import { createCareerTransitionPreset } from '../../data/presets';
import type { StressShock, TimelineEvent } from '../../types/chronos';
import { mulberry32 } from '../prng';
import { simulateScenario } from '../simulation';
import { applyShocks } from './shocks';

const preset = createCareerTransitionPreset();
const { snapshot } = preset;
const [stay, resign] = preset.scenarios;

function shock(partial: Partial<StressShock> & Pick<StressShock, 'kind'>): StressShock {
  return {
    id: `s-${partial.kind}`,
    label: 'Uji shock',
    probabilityPct: 100,
    startMonthMin: 1,
    startMonthMax: 1,
    magnitude: { min: 0, mode: 0, max: 0 },
    ...partial,
  };
}

describe('applyShocks', () => {
  it('never fires at 0% and always fires at 100%', () => {
    const never = applyShocks(
      snapshot,
      stay,
      [shock({ kind: 'unexpected_expense', probabilityPct: 0 })],
      mulberry32(1)
    );
    expect(never.firedShockIds).toEqual([]);
    expect(never.scenario).toEqual(stay);

    for (let seed = 1; seed <= 50; seed += 1) {
      const always = applyShocks(
        snapshot,
        stay,
        [shock({ kind: 'unexpected_expense', magnitude: { min: 1, mode: 1, max: 1 } })],
        mulberry32(seed)
      );
      expect(always.firedShockIds).toEqual(['s-unexpected_expense']);
    }
  });

  it('turns an unexpected expense into an exact one-off hit on the ending balance', () => {
    const base = simulateScenario(snapshot, stay);
    const { scenario } = applyShocks(
      snapshot,
      stay,
      [
        shock({
          kind: 'unexpected_expense',
          startMonthMin: 4,
          startMonthMax: 4,
          magnitude: { min: 2_000_000, mode: 2_000_000, max: 2_000_000 },
        }),
      ],
      mulberry32(5)
    );
    const hit = simulateScenario(snapshot, scenario);
    expect(hit.endingBalance).toBe(base.endingBalance - 2_000_000);
    expect(scenario.events.find((e) => e.startMonth === 4)?.category).toBe('emergency');
  });

  const jobLoss = (id: string, start: number, months: number) =>
    shock({
      id,
      kind: 'job_loss',
      startMonthMin: start,
      startMonthMax: start,
      magnitude: { min: months, mode: months, max: months },
    });
  const runShocks = (scenario: typeof stay, shocks: StressShock[], snap = snapshot) => {
    const applied = applyShocks(snap, scenario, shocks, mulberry32(5));
    return simulateScenario(snap, applied.scenario, {
      suspendedIncomeMonths: applied.suspendedIncomeMonths,
    });
  };

  it('models job loss as N months without the base income', () => {
    const sim = runShocks(stay, [jobLoss('a', 2, 3)]);
    expect(sim.points.slice(1, 6).map((p) => p.baseIncome)).toEqual([
      6_000_000, 0, 0, 0, 6_000_000,
    ]);
    expect(sim.points[2].totalExpense).toBe(sim.points[1].totalExpense);
    expect(sim.endingBalance).toBe(simulateScenario(snapshot, stay).endingBalance - 18_000_000);
  });

  it('only takes living costs out before payday during a job loss', () => {
    const late = {
      ...snapshot,
      incomeSchedule: { ...snapshot.incomeSchedule, paydayDay: 25 },
    };
    const month = runShocks(stay, [jobLoss('a', 2, 1)], late).points[2];
    // No salary and no events: the month simply ends one living expense lower.
    expect(month.intraMonthLowBalance).toBe(month.startingBalance - month.livingExpense);
  });

  it('does not take the same salary away twice when two job losses overlap', () => {
    const once = runShocks(stay, [jobLoss('a', 2, 3)]);
    const twice = runShocks(stay, [jobLoss('a', 2, 3), jobLoss('b', 3, 2)]);
    expect(twice.endingBalance).toBe(once.endingBalance);
  });

  it('does not double-count a job loss that lands inside an existing no-salary gap', () => {
    const base = simulateScenario(snapshot, resign);
    expect(runShocks(resign, [jobLoss('a', 1, 3)]).endingBalance).toBe(base.endingBalance);
  });

  it('clamps start months and durations to the horizon without throwing', () => {
    const short = { ...snapshot, horizonMonths: 3 };
    for (let seed = 1; seed <= 200; seed += 1) {
      const { scenario, suspendedIncomeMonths } = applyShocks(
        short,
        stay,
        [
          shock({
            kind: 'job_loss',
            startMonthMin: 1,
            startMonthMax: 12,
            magnitude: { min: 1, mode: 6, max: 6 },
          }),
          shock({ kind: 'inflation_spike', startMonthMin: 1, startMonthMax: 12, magnitude: { min: 5, mode: 10, max: 20 } }),
          shock({ kind: 'unexpected_expense', startMonthMin: 1, startMonthMax: 12, magnitude: { min: 1, mode: 2, max: 3 } }),
        ],
        mulberry32(seed)
      );
      for (const month of suspendedIncomeMonths) {
        expect(month).toBeGreaterThanOrEqual(1);
        expect(month).toBeLessThanOrEqual(3);
      }
      for (const e of scenario.events) {
        expect(e.startMonth).toBeGreaterThanOrEqual(1);
        expect(e.startMonth).toBeLessThanOrEqual(3);
        if (e.recurrence === 'monthly') expect(e.endMonth).toBeLessThanOrEqual(3);
      }
    }
  });

  it('treats a start sampled beyond the horizon as happening after it instead of piling onto the last month', () => {
    const short = { ...snapshot, horizonMonths: 3 };
    const trials = 3000;
    let fired = 0;
    let inLastMonth = 0;
    for (let seed = 1; seed <= trials; seed += 1) {
      const { scenario } = applyShocks(
        short,
        stay,
        [
          shock({
            kind: 'unexpected_expense',
            startMonthMin: 1,
            startMonthMax: 12,
            magnitude: { min: 1, mode: 1, max: 1 },
          }),
        ],
        mulberry32(seed)
      );
      const added = scenario.events.filter((e) => e.id.startsWith('stress-'));
      if (added.length > 0) {
        fired += 1;
        if (added[0].startMonth === 3) inLastMonth += 1;
      }
    }
    // starts are uniform over 1..12, so only 3 of 12 months fall inside the horizon
    expect(fired / trials).toBeGreaterThan(0.2);
    expect(fired / trials).toBeLessThan(0.3);
    expect(inLastMonth / fired).toBeGreaterThan(0.28);
    expect(inLastMonth / fired).toBeLessThan(0.39);
  });

  it('adds a monthly living-cost spike from its start month to the horizon', () => {
    const { scenario } = applyShocks(
      snapshot,
      stay,
      [
        shock({
          kind: 'inflation_spike',
          startMonthMin: 5,
          startMonthMax: 5,
          magnitude: { min: 10, mode: 10, max: 10 },
        }),
      ],
      mulberry32(5)
    );
    const ev = scenario.events.find((e) => e.id.startsWith('stress-')) as TimelineEvent;
    expect([ev.kind, ev.recurrence, ev.startMonth, ev.endMonth, ev.amount, ev.category]).toEqual([
      'expense',
      'monthly',
      5,
      snapshot.horizonMonths,
      450_000,
      'living',
    ]);
  });

  it('stops side income from the failure month onward and keeps earlier income', () => {
    const side = (id: string, startMonth: number, recurrence: 'once' | 'monthly'): TimelineEvent => ({
      id,
      title: id,
      kind: 'income',
      amount: 1_000_000,
      startMonth,
      recurrence,
      endMonth: 12,
      category: 'side_income',
    });
    const withSide = {
      ...stay,
      events: [side('before-once', 1, 'once'), side('running', 1, 'monthly'), side('later', 6, 'monthly')],
    };
    const { scenario } = applyShocks(
      snapshot,
      withSide,
      [shock({ kind: 'side_income_failure', startMonthMin: 4, startMonthMax: 4 })],
      mulberry32(5)
    );
    expect(scenario.events.map((e) => [e.id, e.endMonth])).toEqual([
      ['before-once', 12],
      ['running', 3],
    ]);
  });

  it('does not mutate the input scenario', () => {
    const before = structuredClone(stay);
    applyShocks(
      snapshot,
      stay,
      [shock({ kind: 'unexpected_expense', magnitude: { min: 1, mode: 1, max: 1 } })],
      mulberry32(9)
    );
    expect(stay).toEqual(before);
  });

  it('fires a superset of shocks when probabilities rise under a fixed seed', () => {
    const build = (p: number) =>
      (['unexpected_expense', 'job_loss', 'inflation_spike'] as const).map((kind, i) =>
        shock({
          id: `s${i}`,
          kind,
          probabilityPct: p,
          startMonthMin: 1,
          startMonthMax: 12,
          magnitude: { min: 1, mode: 2, max: 3 },
        })
      );
    for (let seed = 1; seed <= 100; seed += 1) {
      const low = applyShocks(snapshot, stay, build(20), mulberry32(seed)).firedShockIds;
      const high = applyShocks(snapshot, stay, build(60), mulberry32(seed)).firedShockIds;
      for (const id of low) expect(high).toContain(id);
    }
  });
});
