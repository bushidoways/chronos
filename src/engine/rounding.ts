export const CHRONOS_ROUNDING_SPEC = {
  id: 'HALF_AWAY_FROM_ZERO',
  label: 'Pembulatan Setengah Menjauhi Nol (Half Away From Zero)',
  description:
    'Seluruh nominal uang disimpan sebagai integer rupiah. Nilai turunan persentase dibulatkan simetris menjauhi nol pada pecahan >= 0,5.',
} as const;

/**
 * Single deterministic rounding rule across all percentage-derived Rupiah amounts.
 * Symmetric for positive and negative numbers (avoids asymmetric -0 or JS banker drift).
 */
export function roundRupiah(value: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded = sign * Math.round(Math.abs(value));
  return rounded === 0 ? 0 : rounded;
}
