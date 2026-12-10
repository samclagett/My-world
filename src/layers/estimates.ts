// Best estimates for missing data, only for layers that allow it (`gapFill`), always marked as estimates.
//
// Two methods, chosen per layer:
// - 'similar' (default): the median of the 5 countries most like this one on income (GDP per person) and
//   health (child mortality), the two measures almost every country reports, preferring the same continent.
//   Most social and economic measures follow income and health closely, so this beats a regional average
//   (Sudan is more like Chad than like Egypt).
// - 'region': the median of the other countries in the same UN sub-region (at least 3 with data). For
//   measures that follow geography rather than wealth: temperature change, forest cover, water stress.
//
// Estimates are never ranked and never used in the progress or compare views. They are drawn faded on the
// globe and always say "≈ estimate", how they were made and which countries they came from.
import type { Estimate, LoadedLayer } from './types';
import type { Insights } from '../features/insights';

export interface PlaceInfo { region: string; continent: string }

let places: Map<string, PlaceInfo> = new Map();
/** Called once at start-up with every country's region. */
export function setPlaceRegions(p: Map<string, PlaceInfo>) {
  places = p;
}

const MIN_REGION = 3;
const K = 5;
/** Two countries need to be this close (sum of rank gaps, 0..2) to count as similar. */
const MAX_DISTANCE = 0.25;
const PREDICTORS = ['gdp-per-capita', 'child-mortality'];

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Each country's position (0..1) among all countries on a measure. */
function percentiles(latest: Record<string, [number, number]>): Map<string, number> {
  const sorted = Object.entries(latest).filter(([, v]) => Number.isFinite(v[0])).sort((a, b) => a[1][0] - b[1][0]);
  const n = sorted.length;
  return new Map(sorted.map(([iso], i) => [iso, n > 1 ? i / (n - 1) : 0.5]));
}

const pctCache = new WeakMap<Insights, Map<string, Map<string, number>>>();
function predictorPct(ins: Insights, id: string): Map<string, number> | null {
  let m = pctCache.get(ins);
  if (!m) pctCache.set(ins, (m = new Map()));
  if (!m.has(id)) {
    const l = ins.layers[id];
    if (!l) return null;
    m.set(id, percentiles(l.latest));
  }
  return m.get(id)!;
}

function byRegion(values: Record<string, [number, number]>): Record<string, Estimate> {
  const groups = new Map<string, { v: number[]; y: number[]; iso: string[] }>();
  for (const [iso, [v, y]] of Object.entries(values)) {
    const r = places.get(iso)?.region;
    if (!r || !Number.isFinite(v)) continue;
    let g = groups.get(r);
    if (!g) groups.set(r, (g = { v: [], y: [], iso: [] }));
    g.v.push(v); g.y.push(y); g.iso.push(iso);
  }
  const out: Record<string, Estimate> = {};
  for (const [iso, p] of places) {
    if (values[iso]) continue;
    const g = groups.get(p.region);
    if (!g || g.v.length < MIN_REGION) continue;
    out[iso] = { value: median(g.v), year: Math.round(median(g.y)), n: g.v.length, region: p.region, method: 'region', basis: g.iso };
  }
  return out;
}

function bySimilar(id: string, values: Record<string, [number, number]>, ins: Insights): Record<string, Estimate> {
  // Don't predict a measure from itself.
  const preds = PREDICTORS.filter((p) => p !== id).map((p) => predictorPct(ins, p)).filter((m): m is Map<string, number> => !!m);
  if (id === 'gdp-per-capita' || preds.length < 2) {
    const extra = predictorPct(ins, 'life-expectancy');
    if (extra) preds.push(extra);
  }
  if (preds.length < 2) return {};
  const known = Object.keys(values).filter((iso) => preds.every((m) => m.has(iso)));
  const out: Record<string, Estimate> = {};
  for (const [iso, p] of places) {
    if (values[iso] || !preds.every((m) => m.has(iso))) continue;
    const near = known
      .map((o) => ({ o, d: preds.reduce((s, m) => s + Math.abs(m.get(o)! - m.get(iso)!), 0) + (places.get(o)?.continent === p.continent ? 0 : 0.08) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, K)
      .filter((x) => x.d <= MAX_DISTANCE);
    if (near.length < 3) continue;
    out[iso] = {
      value: median(near.map((x) => values[x.o][0])),
      year: Math.round(median(near.map((x) => values[x.o][1]))),
      n: near.length,
      region: p.region,
      method: 'similar',
      basis: near.map((x) => x.o),
    };
  }
  return out;
}

const cache = new WeakMap<LoadedLayer, { ins: Insights | null; out: LoadedLayer }>();

/** The layer with best estimates for its gaps (or the layer itself if it doesn't allow them). */
export function withEstimates(l: LoadedLayer, ins: Insights | null): LoadedLayer {
  const mode = l.def.gapFill;
  if (!mode || l.data.events || l.flows || !places.size) return l;
  const hit = cache.get(l);
  if (hit && hit.ins === ins) return hit.out;
  let est: Record<string, Estimate> = {};
  if (mode === 'region') est = byRegion(l.data.values);
  else if (ins) est = bySimilar(l.def.id, l.data.values, ins);
  const out = Object.keys(est).length ? { ...l, estimates: est } : l;
  cache.set(l, { ins, out });
  return out;
}
