import { describe, expect, it } from 'vitest';
import { createCareerTransitionPreset } from '../../data/presets';
import { ChronosWorkspaceSchema } from '../../types/chronos';
import { computeBlackboxMetrics } from './metrics';

describe('career transition demo decision', () => {
  it('ships one demo decision with six months of actuals', () => {
    const preset = createCareerTransitionPreset();
    expect(ChronosWorkspaceSchema.safeParse(preset).success).toBe(true);
    expect(preset.decisions).toHaveLength(1);
    const [decision] = preset.decisions!;
    expect(decision.id).toBe('dec-demo-career');
    expect(decision.startMonth).toBe('2026-06');
    expect(decision.chosenScenarioId).toBe(preset.scenarios[2].id);
    expect(decision.actuals.map((a) => a.month)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('shows expenses consistently above the assumption', () => {
    const metrics = computeBlackboxMetrics(createCareerTransitionPreset().decisions![0]);
    expect(metrics.expenseBias).toBeGreaterThan(0.05);
    expect(metrics.enoughData).toBe(true);
    expect(metrics.bandCoverage).not.toBeNull();
  });

  it('two calls return independent copies', () => {
    const first = createCareerTransitionPreset();
    first.decisions![0].lessons = 'diubah';
    expect(createCareerTransitionPreset().decisions![0].lessons).not.toBe('diubah');
  });
});
