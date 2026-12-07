const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const plain = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });

export function formatNumber(v: number): string {
  if (!Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 100_000) return compact.format(v);
  if (a >= 100) return whole.format(v);
  if (a >= 10) return plain.format(v);
  return new Intl.NumberFormat('en', { maximumSignificantDigits: 2 }).format(v);
}

export function formatMoney(v: number): string {
  return '$' + (Math.abs(v) >= 100_000 ? compact.format(v) : whole.format(v));
}

export function formatPercent(v: number): string {
  return `${v > 0 ? '+' : ''}${plain.format(v)}%`;
}

/** "+1.2" / "−0.4": for changes relative to a baseline. */
export function formatSigned(v: number): string {
  if (!Number.isFinite(v)) return '–';
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}

/** Two decimal places, for 0–1 indexes. */
export function formatIndex(v: number): string {
  return Number.isFinite(v) ? v.toFixed(2) : '–';
}

export function formatWhole(v: number): string {
  return Number.isFinite(v) ? whole.format(v) : '–';
}
