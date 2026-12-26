// "Colour by rank": the same layer, but each country coloured by which fifth of the world it falls in
// (bottom fifth … top fifth) instead of its exact value. Five clearly different colours are much easier
// to tell apart on a small screen than a smooth ramp, and towers step up in five clear heights.
// The numbers themselves never change: only the colours and heights.
import type { LoadedLayer } from './types';

const cache = new WeakMap<LoadedLayer, LoadedLayer>();
export const BANDS = 5;
export const BAND_NAMES = ['Bottom fifth', 'Lower fifth', 'Middle fifth', 'Upper fifth', 'Top fifth'];

/** Which fifth a value is in: 0 = lowest values, 4 = highest. */
export function bandOf(bands: number[], v: number): number {
  let b = 0;
  for (let i = 1; i < bands.length; i++) if (v >= bands[i]) b = i;
  return b;
}

export function byRank(l: LoadedLayer): LoadedLayer {
  // One number per world region: each region gets its own colour, because fifths of the countries would mean nothing.
  if (l.data.regions) return byWorldRegion(l);
  // Events and flows aren't one value per country.
  if (l.data.events || l.flows || l.ranked.length < BANDS * 2) return l;
  const hit = cache.get(l);
  if (hit) return hit;
  const asc = l.ranked.map((r) => r.value).filter((v) => l.def.minValue === undefined || v >= l.def.minValue).sort((a, b) => a - b);
  if (asc.length < BANDS * 2) return l;
  const bands = Array.from({ length: BANDS }, (_, i) => asc[Math.floor((i / BANDS) * asc.length)]);
  const t = (v: number) => (bandOf(bands, v) + 0.5) / BANDS;
  const out: LoadedLayer = { ...l, t, color: (v: number) => l.def.scale.palette(t(v)), bands };
  cache.set(l, out);
  return out;
}

/** The bands are the regions' own values, lowest first. With five regions, that's one of the five colours each. */
function byWorldRegion(l: LoadedLayer): LoadedLayer {
  const bands = [...new Set(l.data.regions!.list.map((r) => r.value))].sort((a, b) => a - b);
  if (bands.length < 2 || bands.length > BANDS) return l;
  const hit = cache.get(l);
  if (hit) return hit;
  const t = (v: number) => (bandOf(bands, v) + 0.5) / bands.length;
  const out: LoadedLayer = { ...l, t, color: (v: number) => l.def.scale.palette(t(v)), bands };
  cache.set(l, out);
  return out;
}
