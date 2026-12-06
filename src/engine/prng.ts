/**
 * Deterministic 32-bit PRNG (Mulberry32) so identical Monte Carlo seeds
 * paired with identical inputs always reproduce identical output.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDeterministicSeed(salt = 0): number {
  const base = (Date.now() ^ (salt * 2654435761)) >>> 0;
  return (base % 2_147_483_646) + 1;
}

/**
 * Symmetric triangular sample in [-1, +1] using two uniform draws.
 */
export function sampleTriangularUnit(rand: () => number): number {
  return rand() - rand();
}
