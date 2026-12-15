import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCareerTransitionPreset } from '../../data/presets';
import { DecisionRecordSchema } from '../../types/chronos';
import { simulateWorkspace } from '../simulation';
import { getEffectiveStressConfig } from '../stress/defaults';
import { runStressTest } from '../stress/run';
import { createDecisionRecord, type LockDecisionInput } from './freeze';

function makeInput(overrides: Partial<LockDecisionInput> = {}): LockDecisionInput {
  const workspace = createCareerTransitionPreset();
  const chosen = workspace.scenarios[2];
  return {
    workspace,
    chosenScenarioId: chosen.id,
    title: 'Pindah karier',
    reasoning: 'Alasan fiktif.',
    startMonth: '2027-01',
    now: new Date('2026-12-15T10:00:00+07:00'),
    stressConfig: getEffectiveStressConfig(workspace, chosen),
    stressResult: null,
    ...overrides,
  };
}

describe('createDecisionRecord', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('freezes projections for every scenario', () => {
    const input = makeInput();
    const record = createDecisionRecord(input);
    const sims = simulateWorkspace(input.workspace.snapshot, input.workspace.scenarios);
    expect(record.projections).toHaveLength(input.workspace.scenarios.length);
    for (const projection of record.projections) {
      expect(projection.points).toEqual(
        sims[projection.scenarioId].points.map((p) => ({
          month: p.month,
          totalIncome: p.totalIncome,
          totalExpense: p.totalExpense,
          endingBalance: p.endingBalance,
        }))
      );
      expect(projection.points[0].month).toBe(0);
    }
  });

  it('stays unchanged when the workspace is edited afterwards', () => {
    const input = makeInput();
    const record = createDecisionRecord(input);
    const frozenBefore = structuredClone(record.frozenInputs);
    const projectionsBefore = structuredClone(record.projections);
    input.workspace.snapshot.initialSavings += 1_000_000;
    input.workspace.scenarios[0].name = 'Diubah';
    input.stressConfig.iterations = 500;
    expect(record.frozenInputs).toEqual(frozenBefore);
    expect(record.projections).toEqual(projectionsBefore);
  });

  it('keeps the band and deficit probability of the chosen scenario', () => {
    const base = makeInput();
    const chosen = base.workspace.scenarios[2];
    const stressResult = runStressTest(base.workspace.snapshot, chosen, {
      ...base.stressConfig,
      iterations: 500,
    });
    const record = createDecisionRecord({ ...base, stressResult });
    expect(record.stressBand?.band).toEqual(stressResult.band);
    expect(record.stressBand?.deficitProbability).toBe(stressResult.deficitProbability);
  });

  it('stores null band when the stress test failed', () => {
    expect(createDecisionRecord(makeInput()).stressBand).toBeNull();
  });

  it('generates distinct ids for two records made in the same millisecond', () => {
    const input = makeInput();
    expect(createDecisionRecord(input).id).not.toBe(createDecisionRecord(input).id);
    expect(createDecisionRecord({ ...input, id: 'dec-fixed' }).id).toBe('dec-fixed');
  });

  it('still generates distinct ids where crypto.randomUUID is missing (plain-http LAN)', () => {
    vi.stubGlobal('crypto', {});
    const input = makeInput();
    const a = createDecisionRecord(input).id;
    const b = createDecisionRecord(input).id;
    expect(a).toMatch(/^dec-/);
    expect(a).not.toBe(b);
  });

  it('produces a record that passes DecisionRecordSchema', () => {
    const record = createDecisionRecord(makeInput());
    expect(DecisionRecordSchema.safeParse(record).success).toBe(true);
    expect(record.actuals).toEqual([]);
    expect(record.lessons).toBe('');
    expect(record.lockedAt).toBe(new Date('2026-12-15T10:00:00+07:00').toISOString());
    expect(record.engineVersion).toMatch(/^\d+\.\d+\.\d+\+/);
  });
});
