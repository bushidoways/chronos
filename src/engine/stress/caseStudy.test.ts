import { describe, expect, it } from 'vitest';
import { createCareerTransitionPreset } from '../../data/presets';
import { createDefaultStressConfig } from './defaults';
import { runStressTest } from './run';

/**
 * These numbers are quoted in docs/case-study.md. If the engine, the preset or the
 * default assumptions change, this test fails and the case study must be updated.
 * They are consequences of the example data and the default (placeholder) assumptions,
 * not predictions about anyone's real life.
 */
const EXPECTED = {
  A: {
    deficitProbability: 0.0195,
    belowReserveProbability: 0.3825,
    extraBufferFor5Pct: 0,
    runway: { p10: 4, p50: 7, p90: 10 },
    p50End: 29_872_406,
  },
  B: {
    deficitProbability: 0.9765,
    belowReserveProbability: 0.5005,
    extraBufferFor5Pct: 8_781_782,
    runway: { p10: 3, p50: 3, p90: 3 },
    p50End: 27_111_129,
  },
  C: {
    deficitProbability: 0.026,
    belowReserveProbability: 0.0975,
    extraBufferFor5Pct: 0,
    runway: { p10: 3, p50: 6, p90: 9 },
    p50End: 39_336_378,
  },
} as const;

describe('case study: career transition preset with default stress assumptions', () => {
  const preset = createCareerTransitionPreset();
  const config = createDefaultStressConfig(preset.snapshot, preset.scenarios[0]);

  for (const scenario of preset.scenarios) {
    it(`pins the published figures for scenario ${scenario.shortCode}`, () => {
      const r = runStressTest(preset.snapshot, scenario, config);
      expect({
        deficitProbability: r.deficitProbability,
        belowReserveProbability: r.belowReserveProbability,
        extraBufferFor5Pct: r.extraBufferFor5Pct,
        runway: r.runwayPercentiles,
        p50End: r.band[r.band.length - 1].p50,
      }).toEqual(EXPECTED[scenario.shortCode as 'A' | 'B' | 'C']);
    });
  }
});
