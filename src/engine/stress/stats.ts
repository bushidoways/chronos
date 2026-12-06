/** Percentile of an ascending-sorted array using the floor-index convention. */
export function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.floor((sorted.length - 1) * q)] ?? 0;
}

/** 95% normal-approximation margin of error for a simulated proportion. */
export function binomialMarginOfError(p: number, n: number): number {
  if (n <= 0) return 0;
  return 1.96 * Math.sqrt((p * (1 - p)) / n);
}
