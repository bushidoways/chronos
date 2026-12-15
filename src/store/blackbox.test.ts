import { beforeEach, describe, expect, it } from 'vitest';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { ChronosWorkspaceSchema } from '../types/chronos';
import { useChronosStore } from './useChronosStore';

function lock(reasoning = 'Alasan fiktif.') {
  const { workspace } = useChronosStore.getState();
  const chosen = workspace.scenarios[0];
  return useChronosStore.getState().lockDecision({
    chosenScenarioId: chosen.id,
    title: 'Keputusan uji',
    reasoning,
    startMonth: '2026-09',
    stressConfig: getEffectiveStressConfig(workspace, chosen),
    stressResult: null,
  });
}

const decisionsOf = () => useChronosStore.getState().workspace.decisions ?? [];

describe('decision store actions', () => {
  beforeEach(() => {
    useChronosStore.getState().loadCareerPreset();
    useChronosStore.setState({ historyPast: [], historyFuture: [], toast: null });
  });

  it('locking in the case-study preset creates a copy', () => {
    const presetTitle = useChronosStore.getState().workspace.title;
    const id = lock();
    const { workspace } = useChronosStore.getState();
    expect(id).not.toBeNull();
    expect(workspace.id).not.toBe('preset-career-transition');
    expect(workspace.isExampleData).toBe(false);
    expect(workspace.title).toBe(`${presetTitle} (salinan)`);
    expect(decisionsOf().map((d) => d.id)).toEqual([id]);
  });

  it('the copy survives reloading the case study', () => {
    lock();
    const copyId = useChronosStore.getState().workspace.id;
    useChronosStore.getState().loadCareerPreset();
    const copy = useChronosStore.getState().savedWorkspaces.find((w) => w.id === copyId);
    expect(copy?.decisions).toHaveLength(1);
  });

  it('locking in an edited preset still creates a copy', () => {
    useChronosStore.getState().updateWorkspaceMeta({ title: 'X' });
    expect(useChronosStore.getState().workspace.isExampleData).toBe(false);
    lock();
    expect(useChronosStore.getState().workspace.id).not.toBe('preset-career-transition');
  });

  it('locking in a user workspace appends in place', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    const id = useChronosStore.getState().workspace.id;
    lock();
    lock();
    expect(useChronosStore.getState().workspace.id).toBe(id);
    expect(decisionsOf()).toHaveLength(2);
  });

  it('refuses a 13th decision', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    for (let i = 0; i < 12; i += 1) expect(lock()).not.toBeNull();
    expect(lock()).toBeNull();
    expect(decisionsOf()).toHaveLength(12);
  });

  it('updateDecisionActual stores, clears and removes rows', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    const id = lock()!;
    const store = useChronosStore.getState();
    store.updateDecisionActual(id, 1, { income: 8_000_000 });
    expect(decisionsOf()[0].actuals).toEqual([{ month: 1, income: 8_000_000, expense: null }]);
    useChronosStore.getState().updateDecisionActual(id, 1, { expense: 5_000_000 });
    expect(decisionsOf()[0].actuals).toEqual([{ month: 1, income: 8_000_000, expense: 5_000_000 }]);
    useChronosStore.getState().updateDecisionActual(id, 1, { income: null, expense: null });
    expect(decisionsOf()[0].actuals).toEqual([]);
  });

  it('updateDecisionNotes changes title and lessons but not reasoning', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    const id = lock('Alasan awal.')!;
    useChronosStore.getState().updateDecisionNotes(id, { title: 'Judul baru', lessons: 'Pelajaran.' });
    const decision = decisionsOf()[0];
    expect(decision.title).toBe('Judul baru');
    expect(decision.lessons).toBe('Pelajaran.');
    expect(decision.reasoning).toBe('Alasan awal.');
  });

  it('deleteDecision removes it and undo restores it', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    const id = lock()!;
    useChronosStore.getState().deleteDecision(id);
    expect(decisionsOf()).toHaveLength(0);
    useChronosStore.getState().undo();
    expect(decisionsOf().map((d) => d.id)).toEqual([id]);
  });

  it('locking an extreme but schema-valid snapshot keeps the workspace loadable', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    useChronosStore.getState().updateSnapshot({
      initialSavings: 10_000_000_000_000,
      baseMonthlyIncome: 1_000_000_000_000,
      horizonMonths: 60,
      annualIncomeGrowthPct: 50,
    });
    expect(ChronosWorkspaceSchema.safeParse(useChronosStore.getState().workspace).success).toBe(true);
    expect(lock()).not.toBeNull();
    expect(ChronosWorkspaceSchema.safeParse(useChronosStore.getState().workspace).success).toBe(true);
  });

  it('refuses a lock whose workspace would fail to load again', () => {
    useChronosStore.getState().createNewBlankWorkspace();
    const { workspace } = useChronosStore.getState();
    const id = useChronosStore.getState().lockDecision({
      chosenScenarioId: workspace.scenarios[0].id,
      title: 'x'.repeat(101),
      reasoning: '',
      startMonth: '2026-09',
      stressConfig: getEffectiveStressConfig(workspace, workspace.scenarios[0]),
      stressResult: null,
    });
    expect(id).toBeNull();
    expect(decisionsOf()).toHaveLength(0);
    expect(useChronosStore.getState().toast?.tone).toBe('warn');
  });
});
