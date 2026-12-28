import { describe, expect, it } from 'vitest';
import {
  createBlankWorkspacePreset,
  createCareerTransitionPreset,
  createMarriageAndHomePreset,
  createResilienceStressPreset,
  createSmallBusinessPreset,
} from '../data/presets';
import { simulateWorkspace } from '../engine/simulation';
import { createDefaultStressConfig } from '../engine/stress/defaults';
import { parseWorkspaceFromJson, serializeWorkspaceToJson } from '../storage/db';
import {
  ChronosWorkspaceSchema,
  StressConfigSchema,
  TriangularRangeSchema,
  type ChronosWorkspace,
} from './chronos';

function endingBalances(ws = createCareerTransitionPreset()) {
  const sims = simulateWorkspace(ws.snapshot, ws.scenarios);
  return Object.fromEntries(
    Object.entries(sims).map(([id, r]) => [id, r.endingBalance])
  );
}

describe('workspace schema v0.2 with optional stress test config', () => {
  it('still parses a legacy v0.1 JSON file and keeps deterministic results identical', () => {
    const preset = createCareerTransitionPreset();
    const legacy = JSON.parse(serializeWorkspaceToJson(preset));
    legacy.schemaVersion = 'chronos.genesis.v0.1';
    delete legacy.stressTest;

    const parsed = parseWorkspaceFromJson(JSON.stringify(legacy));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.stressTest).toBeUndefined();
    expect(endingBalances(parsed.data)).toEqual(endingBalances(preset));
  });

  it('parses a v0.2 workspace carrying a stress config and round-trips it', () => {
    const preset = createCareerTransitionPreset();
    const config = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    const withConfig = { ...preset, stressTest: config };
    const parsed = parseWorkspaceFromJson(serializeWorkspaceToJson(withConfig));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.stressTest).toEqual(config);
  });

  it('rejects an unknown schema version with a readable error', () => {
    const legacy = JSON.parse(serializeWorkspaceToJson(createCareerTransitionPreset()));
    legacy.schemaVersion = 'chronos.genesis.v9';
    const parsed = parseWorkspaceFromJson(JSON.stringify(legacy));
    expect(parsed.ok).toBe(false);
  });

  it('rejects a corrupted stress config on import instead of crashing', () => {
    const preset = createCareerTransitionPreset();
    const config = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    const broken = JSON.parse(
      serializeWorkspaceToJson({ ...preset, stressTest: config })
    );
    broken.stressTest.assumptions.incomePct = { min: 120, mode: 100, max: 80 };
    const parsed = parseWorkspaceFromJson(JSON.stringify(broken));
    expect(parsed.ok).toBe(false);
  });
});

describe('stress config validation', () => {
  it('requires min <= mode <= max in a triangular range', () => {
    expect(TriangularRangeSchema.safeParse({ min: 5, mode: 3, max: 9 }).success).toBe(false);
    expect(TriangularRangeSchema.safeParse({ min: 1, mode: 3, max: 9 }).success).toBe(true);
    expect(TriangularRangeSchema.safeParse({ min: 4, mode: 4, max: 4 }).success).toBe(true);
  });

  it('rejects out-of-range iterations and probabilities', () => {
    const preset = createCareerTransitionPreset();
    const base = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    expect(StressConfigSchema.safeParse({ ...base, iterations: 100 }).success).toBe(false);
    expect(StressConfigSchema.safeParse({ ...base, iterations: 10_001 }).success).toBe(false);
    const badShock = { ...base.shocks[0], probabilityPct: 101 };
    expect(
      StressConfigSchema.safeParse({ ...base, shocks: [badShock] }).success
    ).toBe(false);
  });

  it('rejects a shock whose start month range is inverted', () => {
    const preset = createCareerTransitionPreset();
    const base = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    const inverted = { ...base.shocks[0], startMonthMin: 9, startMonthMax: 2 };
    expect(
      StressConfigSchema.safeParse({ ...base, shocks: [inverted] }).success
    ).toBe(false);
  });

  it('builds a valid default config flagged as not user-edited', () => {
    const preset = createCareerTransitionPreset();
    const config = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    expect(StressConfigSchema.parse(config)).toEqual(config);
    expect(config.userEdited).toBe(false);
    expect(config.iterations).toBe(2000);
    expect(config.shocks.map((s) => s.kind)).toEqual([
      'unexpected_expense',
      'job_loss',
      'inflation_spike',
    ]);
    for (const shock of config.shocks) {
      expect(shock.startMonthMax).toBeLessThanOrEqual(preset.snapshot.horizonMonths);
    }
  });

  it('bounds percent assumptions to 0..500 so absurd imports are rejected', () => {
    const preset = createCareerTransitionPreset();
    const base = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    const huge = { ...base.assumptions, incomePct: { min: 85, mode: 100, max: 100_000 } };
    expect(StressConfigSchema.safeParse({ ...base, assumptions: huge }).success).toBe(false);
    const negative = { ...base.assumptions, expensePct: { min: -5, mode: 100, max: 110 } };
    expect(StressConfigSchema.safeParse({ ...base, assumptions: negative }).success).toBe(false);
  });

  it('rejects duplicate shock ids', () => {
    const preset = createCareerTransitionPreset();
    const base = createDefaultStressConfig(preset.snapshot, preset.scenarios[1]);
    const dup = { ...base, shocks: [base.shocks[0], { ...base.shocks[1], id: base.shocks[0].id }] };
    expect(StressConfigSchema.safeParse(dup).success).toBe(false);
  });
});

function makeDecision(ws: ChronosWorkspace, overrides: Record<string, unknown> = {}) {
  const scenario = ws.scenarios[0];
  return {
    id: 'dec-1',
    title: 'Pindah karier',
    lockedAt: '2026-12-01T09:00:00.000Z',
    startMonth: '2027-01',
    chosenScenarioId: scenario.id,
    reasoning: 'Alasan fiktif.',
    frozenInputs: {
      snapshot: ws.snapshot,
      scenarios: [scenario],
      stressConfig: createDefaultStressConfig(ws.snapshot, scenario),
    },
    projections: [
      {
        scenarioId: scenario.id,
        points: [
          { month: 0, totalIncome: 0, totalExpense: 0, endingBalance: 20_000_000 },
          { month: 1, totalIncome: 10_000_000, totalExpense: 6_000_000, endingBalance: 24_000_000 },
        ],
      },
    ],
    stressBand: {
      band: [{ month: 1, p10: 22_000_000, p50: 24_000_000, p90: 26_000_000 }],
      deficitProbability: 0.1,
    },
    engineVersion: '0.3.0+test',
    actuals: [{ month: 1, income: 5_000_000, expense: null }],
    lessons: '',
    ...overrides,
  };
}

describe('workspace schema v0.3 with decisions', () => {
  const presets = [
    createCareerTransitionPreset,
    createBlankWorkspacePreset,
    createSmallBusinessPreset,
    createMarriageAndHomePreset,
    createResilienceStressPreset,
  ];

  it('parses every preset written as v0.2 or v0.3 (stored-data regression)', () => {
    for (const create of presets) {
      const stored = { ...create(), schemaVersion: 'chronos.genesis.v0.2', decisions: undefined };
      expect(ChronosWorkspaceSchema.safeParse(stored).success).toBe(true);
      const v03 = { ...create(), schemaVersion: 'chronos.genesis.v0.3' };
      expect(ChronosWorkspaceSchema.safeParse(v03).success).toBe(true);
    }
  });

  it('parses a v0.3 workspace with a decision and round-trips it through JSON', () => {
    const ws = createBlankWorkspacePreset();
    const withDecision = {
      ...ws,
      schemaVersion: 'chronos.genesis.v0.3',
      decisions: [makeDecision(ws)],
    } as unknown as ChronosWorkspace;
    const parsed = parseWorkspaceFromJson(serializeWorkspaceToJson(withDecision));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.decisions).toEqual(withDecision.decisions);
  });

  it('rejects invalid decisions', () => {
    const ws = createBlankWorkspacePreset();
    const parse = (decisions: unknown[]) =>
      ChronosWorkspaceSchema.safeParse({ ...ws, schemaVersion: 'chronos.genesis.v0.3', decisions })
        .success;
    expect(parse([makeDecision(ws)])).toBe(true);
    expect(parse([makeDecision(ws, { startMonth: '2027-13' })])).toBe(false);
    expect(parse([makeDecision(ws, { actuals: [{ month: 1, income: -1, expense: null }] })])).toBe(false);
    expect(
      parse([
        makeDecision(ws, {
          actuals: [
            { month: 1, income: 1, expense: 1 },
            { month: 1, income: 2, expense: 2 },
          ],
        }),
      ])
    ).toBe(false);
    expect(
      parse([makeDecision(ws, { actuals: [{ month: ws.snapshot.horizonMonths + 1, income: 1, expense: 1 }] })])
    ).toBe(false);
    expect(parse([makeDecision(ws, { chosenScenarioId: 'missing' })])).toBe(false);
    expect(parse(Array.from({ length: 13 }, (_, i) => makeDecision(ws, { id: `dec-${i}` })))).toBe(false);
    expect(parse([makeDecision(ws), makeDecision(ws)])).toBe(false);
  });
});
