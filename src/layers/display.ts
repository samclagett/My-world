// Display styles: different ways of showing the same numbers on the globe, so you can pick the one that's easiest
// to read (especially on a phone, where slight differences in colour or height are hard to see).
// A style changes only how the top country layer is drawn, never the numbers.
//   colour   – the layer's own look (country colour, height or hotspots)
//   traffic  – five bold colours from worst (red) to best (green), by rank; flat, so nothing hides behind anything
//   spikes   – tall thin spikes on plain countries: compare heights, like a bar chart on the globe
//   bubbles  – a circle per country, its area showing the value: big numbers jump out
//   numbers  – flat colours plus each country's number written on it, at every zoom
import type { LoadedLayer } from './types';
import { BANDS, byRank } from './rank';

export type DisplayStyle = 'colour' | 'traffic' | 'spikes' | 'bubbles' | 'numbers';

export const DISPLAY_STYLES: { id: DisplayStyle; label: string; hint: string }[] = [
  { id: 'traffic', label: 'Good / bad', hint: 'Five bold colours, red = worst, green = best' },
  { id: 'colour', label: 'Colour', hint: 'Each layer’s own look' },
  { id: 'spikes', label: 'Spikes', hint: 'Taller spike = bigger number' },
  { id: 'bubbles', label: 'Bubbles', hint: 'Bigger circle = bigger number' },
  { id: 'numbers', label: 'Numbers', hint: 'Every country’s number on the globe' },
];

/** Worst → best, for layers where higher or lower is better. */
const GOOD_BAD = ['#ff3b4f', '#ff9533', '#ffd84a', '#9be15d', '#22c55e'];
/** Low → high, for layers with no better or worse (population, median age…). */
const LOW_HIGH = ['#2b4bd8', '#2fa8ff', '#33e0c8', '#ffd84a', '#ff7a3d'];

function stepped(colors: string[]) {
  return (t: number) => colors[Math.max(0, Math.min(colors.length - 1, Math.floor(t * colors.length)))];
}

/** The id of the layer a display style applies to: the top (most recently added) one-number-per-country layer. */
export function displayTarget(layers: LoadedLayer[]): string | null {
  for (let i = layers.length - 1; i >= 0; i--) if (!layers[i].data.events && !layers[i].flows) return layers[i].def.id;
  return null;
}

export function applyDisplay(l: LoadedLayer, style: DisplayStyle): LoadedLayer {
  if (l.data.events || l.flows) return l;
  // Raised countries: height stretches from the lowest country to the highest (Sam wanted them more extreme).
  if (style === 'colour') return l.def.style === 'extruded' ? { ...l, t: stretch(l), stretched: true } : l;
  const flat = l.def.style === 'extruded' ? 'extruded' : 'choropleth';
  if (style === 'traffic' || style === 'numbers') {
    const ranked = byRank(l);
    if (!ranked.bands) return { ...l, def: { ...l.def, style: flat } };
    // Worst fifth red … best fifth green. Bands go lowest value → highest, so flip when lower is better.
    let colors = l.def.higherIsBetter === undefined ? LOW_HIGH : GOOD_BAD;
    if (l.def.higherIsBetter === false) colors = [...colors].reverse();
    const palette = stepped(colors);
    return { ...ranked, def: { ...l.def, style: flat, scale: { ...l.def.scale, palette } }, color: (v: number) => palette(ranked.t(v)) };
  }
  // Spikes and bubbles stretch from the lowest country to the highest, so differences show even when every
  // country is, say, between 55 and 85 years. The legend says so.
  const t = stretch(l);
  if (style === 'spikes') return { ...l, t, def: { ...l.def, style: 'bars' }, towerScale: 1.6, towerRadius: 0.3, stretched: true };
  if (style === 'bubbles') return { ...l, t, def: { ...l.def, style: 'bubbles' }, stretched: true };
  return l;
}

/** 0 for the lowest country (ignoring the 2% most extreme), 1 for the highest. Log layers stay on a log scale. */
function stretch(l: LoadedLayer): (v: number) => number {
  const vals = l.ranked.map((r) => r.value).filter((v) => Number.isFinite(v) && (l.def.minValue === undefined || v >= l.def.minValue));
  if (vals.length < 5) return l.t;
  const asc = [...vals].sort((a, b) => a - b);
  const q = (p: number) => asc[Math.min(asc.length - 1, Math.max(0, Math.round(p * (asc.length - 1))))];
  const log = l.def.scale.type === 'log' && asc[0] > 0;
  const f = (v: number) => (log ? Math.log10(Math.max(v, 1e-9)) : v);
  const lo = f(q(0.02)), hi = f(q(0.98));
  if (hi <= lo) return l.t;
  return (v: number) => 0.06 + 0.94 * Math.max(0, Math.min(1, (f(v) - lo) / (hi - lo)));
}

export { BANDS };
