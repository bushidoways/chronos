import { describe, expect, it } from 'vitest';
import { createCareerTransitionPreset } from '../data/presets';
import { simulateWorkspace } from '../engine/simulation';
import { createDefaultStressConfig } from '../engine/stress/defaults';
import { parseWorkspaceFromJson, serializeWorkspaceToJson } from '../storage/db';
import { StressConfigSchema, TriangularRangeSchema } from './chronos';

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
