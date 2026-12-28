import { describe, expect, it } from 'vitest';
import { LIFE_SCENARIO_PRESETS, createCareerTransitionPreset } from '../data/presets';
import type { StressConfig, TimelineScenario } from '../types/chronos';
import { TimelineScenarioSchema } from '../types/chronos';
import { ownStartMonth, syncTrunks } from './branching';
import { forkScenario, simulateScenario } from './simulation';
import { createShockTemplate } from './stress/defaults';
import { runStressTest } from './stress/run';
import { analyzeSwitchingPoints } from './switching';

const { snapshot, scenarios } = createCareerTransitionPreset();
const [stay, resign, transition] = scenarios;

const balances = (s: TimelineScenario, snap = snapshot) =>
  simulateScenario(snap, s).points.map((p) => p.endingBalance);
const fork = (parent: TimelineScenario, month: number) => forkScenario(parent, scenarios, month);
const withStrategy = (
  s: TimelineScenario,
  patch: Partial<TimelineScenario['strategy']>
): TimelineScenario => ({ ...s, strategy: { ...s.strategy, ...patch } });

const fixed = (v: number) => ({ min: v, mode: v, max: v });
const certain: StressConfig = {
  iterations: 500,
  assumptions: {
    incomePct: fixed(100),
    expensePct: fixed(100),
    newSalaryPct: fixed(100),
    gapMonths: fixed(0),
  },
  shocks: [],
  userEdited: true,
};

describe('forking at month N', () => {
  it('an unedited fork equals its parent, for every preset path and every month', () => {
    for (const preset of LIFE_SCENARIO_PRESETS) {
      const ws = preset.create();
      for (const parent of ws.scenarios) {
        const expected = simulateScenario(ws.snapshot, parent).points;
        for (let month = 1; month <= ws.snapshot.horizonMonths; month += 1) {
          const child = forkScenario(parent, ws.scenarios, month);
          expect(TimelineScenarioSchema.safeParse(child).success).toBe(true);
          const actual = simulateScenario(ws.snapshot, child).points;
          const money = (p: (typeof actual)[number]) => [
            p.totalIncome,
            p.totalExpense,
            p.endingBalance,
            p.intraMonthLowBalance,
          ];
          expect(actual.map(money)).toEqual(expected.map(money));
        }
      }
    }
  });

  it('only changes months from the fork onward', () => {
    const child = withStrategy(fork(stay, 6), { livingCostDeltaPct: -20 });
    const parent = balances(stay);
    expect(balances(child).slice(0, 6)).toEqual(parent.slice(0, 6));
    expect(balances(child)[6]).toBe(parent[6] + 900_000);
    expect(balances(child)[12]).toBe(parent[12] + 7 * 900_000);
  });

  it('models "resign in month 6" with a gap that starts at the fork', () => {
    const child = withStrategy(fork(stay, 6), {
      incomePhaseMode: 'gap_then_new',
      gapMonths: 3,
      targetNewSalary: 8_000_000,
    });
    const income = simulateScenario(snapshot, child).points.map((p) => p.totalIncome);
    expect(income.slice(4, 11)).toEqual([6e6, 6e6, 0, 0, 0, 8e6, 8e6]);

    const analysis = analyzeSwitchingPoints(snapshot, child, stay);
    const longest = analysis.maxResilientGapMonths!;
    const survives = (gapMonths: number) =>
      !simulateScenario(snapshot, withStrategy(child, { gapMonths })).hasIntraMonthCrunch;
    expect([survives(longest), survives(longest + 1)]).toEqual([true, false]);

    // the solved break-even salary must really bring both paths level
    const solved = withStrategy(child, { targetNewSalary: analysis.breakEvenSalary.value! });
    expect(Math.abs(balances(solved)[12] - balances(stay)[12])).toBeLessThan(12);
  });

  it('keeps past events in the trunk and lets later ones be removed without touching the past', () => {
    const salaryLike = {
      id: 'sampingan',
      title: 'Sampingan',
      kind: 'income' as const,
      amount: 1_000_000,
      startMonth: 1,
      recurrence: 'monthly' as const,
      endMonth: 12,
      category: 'side_income' as const,
    };
    const parent = { ...transition, events: [...transition.events, salaryLike] };
    const child = fork(parent, 6);
    expect(child.events.map((e) => [e.title, e.startMonth])).toEqual([['Sampingan', 6]]);
    const stopped = { ...child, events: [] };
    expect(balances(stopped).slice(0, 6)).toEqual(balances(parent).slice(0, 6));
    expect(balances(stopped)[12]).toBe(balances(parent)[12] - 7_000_000);
  });

  it('supports a fork of a fork, and never forks before the parent has its own history', () => {
    const child = { ...withStrategy(fork(stay, 4), { livingCostDeltaPct: 20 }), id: 'anak' };
    const grandchild = withStrategy(fork(child, 8), { livingCostDeltaPct: -20 });
    expect(balances(grandchild).slice(0, 4)).toEqual(balances(stay).slice(0, 4));
    expect(balances(grandchild).slice(0, 8)).toEqual(balances(child).slice(0, 8));
    expect(balances(grandchild)[8]).toBeGreaterThan(balances(child)[8]);
    expect(fork(child, 2).forkedAtMonth).toBe(4);
  });

  it('leaves forks saved before trunks existed exactly as they were', () => {
    const { trunk: _trunk, ...legacy } = fork(stay, 6);
    const edited = withStrategy(legacy, { livingCostDeltaPct: -20 });
    expect(ownStartMonth(edited)).toBe(1);
    expect(balances(edited)[1]).toBe(balances(stay)[1] + 900_000);
    expect(syncTrunks([stay, edited])[1]).toBe(edited);
  });
});

describe('stress test on a fork', () => {
  it('matches the plain simulation when nothing is uncertain', () => {
    const child = withStrategy(fork(resign, 3), { livingCostDeltaPct: 10 });
    expect(runStressTest(snapshot, child, certain).band.map((b) => b.p50)).toEqual(balances(child));
  });

  it('applies shocks and salary uncertainty to the shared months too', () => {
    const child = fork(transition, 9);
    const config: StressConfig = {
      ...certain,
      assumptions: { ...certain.assumptions, newSalaryPct: { min: 80, mode: 90, max: 110 } },
      shocks: [
        {
          ...createShockTemplate('unexpected_expense', snapshot),
          probabilityPct: 100,
          startMonthMin: 2,
          startMonthMax: 2,
        },
      ],
    };
    const sameSeed = { ...child, monteCarloSeed: transition.monteCarloSeed };
    expect(runStressTest(snapshot, sameSeed, config).band).toEqual(
      runStressTest(snapshot, transition, config).band
    );
  });
});

describe('syncTrunks', () => {
  it('passes a parent edit on to the shared past of children and grandchildren only', () => {
    const child = { ...fork(stay, 4), id: 'anak' };
    const grandchild = { ...fork(child, 8), id: 'cucu' };
    const edited = withStrategy(stay, { livingCostDeltaPct: 10 });
    // listed out of order on purpose: a parent may come after its fork
    const [g, c, p] = syncTrunks([grandchild, child, edited]);
    expect(balances(c).slice(0, 4)).toEqual(balances(p).slice(0, 4));
    expect(balances(g).slice(0, 8)).toEqual(balances(c).slice(0, 8));
    expect(c.strategy).toEqual(child.strategy);
  });

  it('keeps the last known trunk when the parent is gone', () => {
    const child = fork(stay, 6);
    expect(syncTrunks([child])).toEqual([child]);
  });

  it('survives a parent cycle from an imported file', () => {
    const a = { ...fork(stay, 6), id: 'a', parentId: 'b' };
    const b = { ...fork(stay, 6), id: 'b', parentId: 'a' };
    const synced = syncTrunks([a, b]);
    expect(synced.map((s) => s.id)).toEqual(['a', 'b']);
    for (const s of synced) expect(TimelineScenarioSchema.safeParse(s).success).toBe(true);
  });
});

describe('trunk schema', () => {
  const child = fork(resign, 5);
  it.each([
    ['a trunk without a fork month', { forkedAtMonth: null }],
    ['a trunk that does not start in month 1', { trunk: [{ ...child.trunk![0], startMonth: 2 }] }],
    ['an empty trunk for a later fork', { trunk: [] }],
    ['segments out of order', { trunk: [child.trunk![0], child.trunk![0]] }],
    ['a segment at or after the fork', { forkedAtMonth: 1 }],
  ])('rejects %s', (_label, patch) => {
    expect(TimelineScenarioSchema.safeParse({ ...child, ...patch }).success).toBe(false);
  });
});
