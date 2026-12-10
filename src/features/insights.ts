// The insights file (data/insights.json, built by pipeline/build-insights.mjs): every country-level layer's
// latest value and a baseline from years ago, in one small file. Compare mode, the progress view, why links
// and the planet-vs-people chart all read it, so they never need to load dozens of layer files.
import { dataUrl } from '../layers/data';

export interface InsightLayer {
  latestYear: number;
  /** The year most countries' baseline comes from (usually 2000), or null if the series is too short. */
  baseYear: number | null;
  /** ISO3 → [value, year] */
  latest: Record<string, [number, number]>;
  /** ISO3 → [value, year], about `baseYear` (only countries with 5+ years between the two). */
  base?: Record<string, [number, number]>;
  /** The typical (median) country's value each year since `baseYear`: [[year, value], ...]. */
  trend?: [number, number][];
}

export interface Insights {
  generated: string;
  layers: Record<string, InsightLayer>;
}

let promise: Promise<Insights | null> | null = null;

export function loadInsights(): Promise<Insights | null> {
  promise ??= fetch(dataUrl('insights.json'))
    .then((r) => (r.ok ? (r.json() as Promise<Insights>) : null))
    .catch(() => null);
  return promise;
}

/** Ranks (1..n, ties averaged) of a list of numbers. */
function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k][1]] = r;
    i = j + 1;
  }
  return out;
}

/**
 * Spearman rank correlation between two layers across every country that has both.
 * Returns r in [-1, 1] and n, or null with fewer than 20 countries.
 */
export function rankCorrelation(a: InsightLayer, b: InsightLayer): { r: number; n: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [iso, [v]] of Object.entries(a.latest)) {
    const w = b.latest[iso]?.[0];
    if (w === undefined || !Number.isFinite(v) || !Number.isFinite(w)) continue;
    xs.push(v);
    ys.push(w);
  }
  const n = xs.length;
  if (n < 20) return null;
  const rx = ranks(xs);
  const ry = ranks(ys);
  const mean = (n + 1) / 2;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (rx[i] - mean) * (ry[i] - mean);
    dx += (rx[i] - mean) ** 2;
    dy += (ry[i] - mean) ** 2;
  }
  return { r: dx && dy ? num / Math.sqrt(dx * dy) : 0, n };
}

/** Where a country sits among all countries for a layer: 0 = lowest, 1 = highest. */
export function percentile(l: InsightLayer, iso: string): number | null {
  const v = l.latest[iso]?.[0];
  if (v === undefined) return null;
  const all = Object.values(l.latest).map((x) => x[0]);
  let below = 0, equal = 0;
  for (const w of all) {
    if (w < v) below++;
    else if (w === v) equal++;
  }
  return all.length > 1 ? (below + (equal - 1) / 2) / (all.length - 1) : 0.5;
}

/** Plain-English strength of a correlation. */
export function strengthWord(r: number): string {
  const a = Math.abs(r);
  return a >= 0.7 ? 'strong' : a >= 0.45 ? 'clear' : a >= 0.25 ? 'weak' : 'little or no';
}

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
