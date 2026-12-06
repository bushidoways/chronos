const idrFullFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatIDR(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = idrFullFormatter.format(Math.abs(rounded));
  return rounded < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
}

export function formatSignedIDR(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = idrFullFormatter.format(Math.abs(rounded));
  if (rounded > 0) return `+Rp${absFormatted}`;
  if (rounded < 0) return `-Rp${absFormatted}`;
  return 'Rp0';
}

export function formatCompactIDR(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(abs % 1_000_000_000 === 0 ? 0 : 2).replace('.', ',');
    return `${sign}Rp${val.replace(/,00$/, '').replace(/(,\d)0$/, '$1')} M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(2).replace('.', ',');
    return `${sign}Rp${val.replace(/,00$/, '').replace(/(,\d)0$/, '$1')} jt`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toFixed(1).replace('.', ',');
    return `${sign}Rp${val.replace(/,0$/, '')} rb`;
  }
  return `${sign}Rp${abs}`;
}

export function formatMonthLabel(month: number): string {
  if (month === 0) return 'Bulan 0 (Awal)';
  return `Bulan ke-${month}`;
}

export function formatShortMonth(month: number): string {
  if (month === 0) return 'Bln 0';
  return `Bln ${month}`;
}

export function formatProbability(value: number): string {
  return `${(value * 100).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}
