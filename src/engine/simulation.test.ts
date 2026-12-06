import { describe, expect, it } from 'vitest';
import {
  createCareerTransitionPreset,
  createPersonalizedWorkspace,
  LIFE_SCENARIO_PRESETS,
} from '../data/presets';
import { ChronosWorkspaceSchema } from '../types/chronos';
import { buildPlainTextReport, computeExecutiveSummary } from './insights';
import { CHRONOS_ROUNDING_SPEC, roundRupiah } from './rounding';
import {
  computeEventButterflyImpact,
  forkScenario,
  simulateScenario,
  simulateSeededRangeBand,
  simulateWorkspace,
} from './simulation';
import { analyzeSwitchingPoints, computeSensitivityTornado } from './switching';

describe('Chronos Deterministic Simulation Engine (Genesis Spec)', () => {
  it('reproduces exact Career Transition numbers from chronos.md', () => {
    const preset = createCareerTransitionPreset();
    const results = simulateWorkspace(preset.snapshot, preset.scenarios);

    const simA = results['tl-a-stay'];
    const simB = results['tl-b-resign'];
    const simC = results['tl-c-transition'];

    // Month 3
    expect(simA.points[3].endingBalance).toBe(19_500_000);
    expect(simB.points[3].endingBalance).toBe(-1_500_000);
    expect(simB.points[3].isDeficit).toBe(true);
    expect(simC.points[3].endingBalance).toBe(16_500_000);

    // Month 6
    expect(simA.points[6].endingBalance).toBe(24_000_000);
    expect(simB.points[6].endingBalance).toBe(9_000_000);
    expect(simC.points[6].endingBalance).toBe(21_000_000);

    // Month 12
    expect(simA.points[12].endingBalance).toBe(33_000_000);
    expect(simB.points[12].endingBalance).toBe(30_000_000);
    expect(simC.points[12].endingBalance).toBe(42_000_000);

    expect(simB.hasAnyDeficit).toBe(true);
    expect(simB.firstDeficitMonth).toBe(3);
    expect(simB.lowestBalance).toBe(-1_500_000);
  });

  it('enforces one symmetric integer Rupiah rounding rule across calculations', () => {
    expect(CHRONOS_ROUNDING_SPEC.id).toBe('HALF_AWAY_FROM_ZERO');
    expect(roundRupiah(1250.5)).toBe(1251);
    expect(roundRupiah(-1250.5)).toBe(-1251);
    expect(roundRupiah(-0)).toBe(0);
    expect(Object.is(roundRupiah(-0.1), 0)).toBe(true);
  });

  it('detects intra-month liquidity crunch when worker payday is late in month', () => {
    const preset = createCareerTransitionPreset();
    // Low initial savings (Rp2.000.000), salary Rp6M paid on day 25, uniform living cost Rp4.5M
    const latePaydaySnapshot = {
      ...preset.snapshot,
      initialSavings: 2_000_000,
      incomeSchedule: {
        profileType: 'employee' as const,
        paydayDay: 25,
        expenseTiming: 'uniform_monthly' as const,
        entrepreneurCadence: 'monthly' as const,
        intervalMonths: 1,
      },
    };
    const simA = simulateScenario(latePaydaySnapshot, preset.scenarios[0]);

    // End of Month 1 is positive (+3.5M), but before payday day 25, 80% of 4.5M = 3.6M left -> -1.6M intra-month!
    expect(simA.points[1].endingBalance).toBe(3_500_000);
    expect(simA.points[1].intraMonthLowBalance).toBe(-1_600_000);
    expect(simA.points[1].isIntraMonthCrunch).toBe(true);
    expect(simA.hasIntraMonthCrunch).toBe(true);
  });

  it('handles entrepreneur milestone interval payouts without hidden monthly smoothing', () => {
    const preset = createCareerTransitionPreset();
    const entrepreneurSnapshot = {
      ...preset.snapshot,
      initialSavings: 15_000_000,
      incomeSchedule: {
        profileType: 'entrepreneur' as const,
        paydayDay: 28,
        expenseTiming: 'uniform_monthly' as const,
        entrepreneurCadence: 'milestone_interval' as const,
        intervalMonths: 3,
      },
    };
    const simA = simulateScenario(entrepreneurSnapshot, preset.scenarios[0]);

    // Months 1 & 2 collect 0 revenue while accumulating; Month 3 pays 3x6M = 18M
    expect(simA.points[1].baseIncome).toBe(0);
    expect(simA.points[2].baseIncome).toBe(0);
    expect(simA.points[3].baseIncome).toBe(18_000_000);
    expect(simA.points[3].endingBalance).toBe(19_500_000);
  });

  it('preserves deterministic Monte Carlo seed output and round-trips through JSON', () => {
    const preset = createCareerTransitionPreset();
    const scenarioB = preset.scenarios[1];

    const band1 = simulateSeededRangeBand(preset.snapshot, scenarioB, 80);
    const band2 = simulateSeededRangeBand(preset.snapshot, scenarioB, 80);
    expect(band1).toEqual(band2);

    const parsed = ChronosWorkspaceSchema.safeParse(
      JSON.parse(JSON.stringify(preset))
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.scenarios[1].monteCarloSeed).toBe(scenarioB.monteCarloSeed);
    }
  });

  it('computes exact switching points (minimum capital & break-even salary)', () => {
    const preset = createCareerTransitionPreset();
    const scenarioA = preset.scenarios[0];
    const scenarioB = preset.scenarios[1];

    const sw = analyzeSwitchingPoints(preset.snapshot, scenarioB, scenarioA);

    expect(sw.minCapitalNoDeficit).toBe(16_500_000);
    expect(sw.capitalShortfall).toBe(1_500_000);
    expect(sw.breakEvenSalary.applicable).toBe(true);
    expect(sw.breakEvenSalary.value).toBe(8_333_334);
    expect(sw.maxResilientGapMonths).toBe(2);
  });

  it('handles keep_current break-even safely without division by zero', () => {
    const preset = createCareerTransitionPreset();
    const sw = analyzeSwitchingPoints(
      preset.snapshot,
      preset.scenarios[0],
      preset.scenarios[2]
    );
    expect(sw.breakEvenSalary.applicable).toBe(false);
    expect(sw.breakEvenSalary.value).toBeNull();
  });

  it('forks scenarios immutably with distinct seed without modifying parent timeline', () => {
    const preset = createCareerTransitionPreset();
    const parent = preset.scenarios[1];
    const originalJson = JSON.stringify(parent);

    const forked = forkScenario(parent, preset.scenarios, 4, 'Cabang Uji Coba');
    forked.events.push({
      id: 'ev-new-shock',
      title: 'Pengeluaran Tambahan',
      kind: 'expense',
      amount: 2_000_000,
      startMonth: 5,
      recurrence: 'once',
      endMonth: 5,
      category: 'emergency',
    });

    expect(JSON.stringify(parent)).toBe(originalJson);
    expect(forked.parentId).toBe(parent.id);
    expect(forked.forkedAtMonth).toBe(4);
    expect(forked.monteCarloSeed).toBeGreaterThan(0);
  });

  it('computes butterfly impact and sorted sensitivity tornado bars', () => {
    const preset = createCareerTransitionPreset();
    const impact = computeEventButterflyImpact(
      preset.snapshot,
      preset.scenarios[1],
      'ev-b-training'
    );
    expect(impact.endingDelta).toBe(-3_000_000);
    expect(impact.deficitAvoidedIfRemoved).toBe(true);

    const bars = computeSensitivityTornado(preset.snapshot, preset.scenarios[1]);
    expect(bars.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < bars.length; i += 1) {
      expect(bars[i - 1].swing).toBeGreaterThanOrEqual(bars[i].swing);
    }
  });

  it('validates all life scenario presets, personalized generator, and executive summary engine', () => {
    expect(LIFE_SCENARIO_PRESETS.length).toBe(4);
    for (const item of LIFE_SCENARIO_PRESETS) {
      const ws = item.create();
      expect(ChronosWorkspaceSchema.safeParse(ws).success).toBe(true);
      const sims = simulateWorkspace(ws.snapshot, ws.scenarios);
      const summary = computeExecutiveSummary(ws, sims);
      expect(summary).not.toBeNull();
      expect(summary!.headlineVerdict.length).toBeGreaterThan(10);
    }

    const custom = createPersonalizedWorkspace({
      goalKey: 'business',
      title: 'Kopi Sudut',
      decisionQuestion: 'Buka sekarang atau bertahap?',
      initialSavings: 25_000_000,
      monthlyIncome: 7_000_000,
      monthlyExpense: 4_000_000,
      horizonMonths: 18,
      emergencyFundMonths: 6,
      paydayDay: 25,
    });
    expect(ChronosWorkspaceSchema.safeParse(custom).success).toBe(true);
    const customSims = simulateWorkspace(custom.snapshot, custom.scenarios);
    const report = buildPlainTextReport(custom, customSims, custom.scenarios[1].name, null);
    expect(report).toContain('Kopi Sudut');
    expect(report).toContain('Buka sekarang atau bertahap?');
  });
});
