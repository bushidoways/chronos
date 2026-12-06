import type { TriangularRange } from '../../types/chronos';

/**
 * Triangular distribution via inverse CDF. Always consumes exactly one uniform
 * draw (even for a degenerate range) so the random stream never shifts.
 */
export function sampleTriangular(rand: () => number, range: TriangularRange): number {
  const u = rand();
  const { min, mode, max } = range;
  if (max === min) return mode;
  const split = (mode - min) / (max - min);
  if (u < split) {
    return min + Math.sqrt(u * (max - min) * (mode - min));
  }
  return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}

/** Uniform integer in [min, max], inclusive. Always consumes exactly one draw. */
export function sampleIntInRange(rand: () => number, min: number, max: number): number {
  const u = rand();
  return min + Math.floor(u * (max - min + 1));
}
