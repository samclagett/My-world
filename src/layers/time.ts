// The time machine: turns a loaded layer into the same layer as it was in an earlier year.
// The colour scale stays exactly the same, so colours mean the same thing in every year and changes are easy to see.
import type { LoadedLayer } from './types';
import { flowYearAtOrBefore, flowsFor } from './data';

const DEFAULT_TOLERANCE = 2;
const cache = new WeakMap<LoadedLayer, Map<number, LoadedLayer>>();

/** The years a layer can show: from its first series year to its latest year. */
export function yearRange(l: LoadedLayer): [number, number] | null {
  if (!l.def.timeSeries) return null;
  let min = Infinity;
  for (const s of Object.values(l.data.series)) if (s.length) min = Math.min(min, s[0][0]);
  // Flow layers can only go back as far as their flows do.
  if (l.data.flows) min = Math.max(min, Math.min(...Object.keys(l.data.flows.years).map(Number)));
  if (!Number.isFinite(min) || min >= l.data.latestYear) return null;
  return [min, l.data.latestYear];
}

/** The layer as it was in `year`. Returns the layer itself for the latest year (or later). */
export function atYear(l: LoadedLayer, year: number | null): LoadedLayer {
  if (year === null || !l.def.timeSeries || year >= l.data.latestYear) return l;
  let perYear = cache.get(l);
  if (!perYear) cache.set(l, (perYear = new Map()));
  const hit = perYear.get(year);
  if (hit) return hit;

  const tol = l.def.yearTolerance ?? DEFAULT_TOLERANCE;
  const values: Record<string, [number, number]> = {};
  const series: Record<string, [number, number][]> = {};
  for (const iso of Object.keys(l.data.values)) {
    const s = l.data.series[iso] ?? [[l.data.values[iso][1], l.data.values[iso][0]]];
    // Most recent point at or before `year`, within the tolerance window.
    let pick: [number, number] | null = null;
    for (const p of s) {
      if (p[0] > year) break;
      pick = p;
    }
    if (pick && year - pick[0] <= tol && Number.isFinite(pick[1])) values[iso] = [pick[1], pick[0]];
    // Series up to the chosen year, so sidebar trends read "since 2000" up to then.
    const cut = s.filter((p) => p[0] <= year);
    if (cut.length > 1) series[iso] = cut;
  }
  const entries = Object.entries(values).map(([iso, [value, y]]) => ({ iso, value, year: y }));
  const ranked = entries.sort((a, b) => b.value - a.value);
  const flowYear = l.data.flows ? flowYearAtOrBefore(l.data, year, tol) : undefined;
  const out: LoadedLayer = {
    ...l,
    data: { ...l.data, values, series, latestYear: year, countries: ranked.length },
    ranked,
    rank: new Map(ranked.map((e, i) => [e.iso, i + 1])),
    flows: flowYear !== undefined ? flowsFor(l.data, flowYear) ?? [] : l.data.flows ? [] : undefined,
    flowYear,
  };
  perYear.set(year, out);
  return out;
}
