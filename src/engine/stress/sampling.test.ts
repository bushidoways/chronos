import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../prng';
import { binomialMarginOfError, percentile } from './stats';
import { sampleIntInRange, sampleTriangular } from './sampling';

describe('sampleTriangular', () => {
  it('returns the single value of a degenerate range and still consumes exactly one draw', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect(sampleTriangular(a, { min: 7, mode: 7, max: 7 })).toBe(7);
    b();
    expect(a()).toBe(b());
  });

  it('stays inside [min, max] and centres on the mean of a symmetric range', () => {
    const rand = mulberry32(2026);
    let sum = 0;
    const n = 10_000;
    for (let i = 0; i < n; i += 1) {
      const v = sampleTriangular(rand, { min: 0, mode: 5, max: 10 });
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(10);
      sum += v;
    }
    expect(Math.abs(sum / n - 5)).toBeLessThan(0.1);
  });

  it('never goes below min when the mode sits on the lower edge', () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 2000; i += 1) {
      const v = sampleTriangular(rand, { min: 0, mode: 0, max: 10 });
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(10);
    }
  });
});

describe('sampleIntInRange', () => {
  it('is inclusive on both ends and handles a single-value range', () => {
    expect(sampleIntInRange(mulberry32(1), 3, 3)).toBe(3);
    const rand = mulberry32(99);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) seen.add(sampleIntInRange(rand, 1, 4));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('stats helpers', () => {
  it('percentile uses the floor index convention and tolerates empty input', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([], 0.9)).toBe(0);
  });

  it('binomial margin of error is zero at p=0 and p=1 and positive in between', () => {
    expect(binomialMarginOfError(0, 100)).toBe(0);
    expect(binomialMarginOfError(1, 100)).toBe(0);
    expect(binomialMarginOfError(0.5, 100)).toBeCloseTo(0.098, 3);
  });
});
