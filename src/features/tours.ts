// Guided tours: short fly-throughs of a story, a few stops each. The words are written by hand; every number
// in them is read live from the data (insights.json), so a tour never goes out of date or makes a number up.
// A stop sets the layers, the country, the camera and the tab, just like a saved view.
import type { LayerDefinition } from '../layers/types';
import type { ViewState } from './saved-views';
import { formatNumber } from '../layers/format';
import { esc } from '../ui/dom';
import type { Insights } from './insights';

export interface TourCtx {
  /** "62.8 % of people (2024)" */
  v: (layer: string, iso: string, opts?: { year?: boolean; unit?: boolean }) => string;
  /** The same, for the baseline (about 2000). */
  base: (layer: string, iso: string) => string;
  name: (iso: string) => string;
}

export interface TourStop {
  title: string;
  text: (c: TourCtx) => string;
  view: Partial<ViewState> & { progressLayer?: string | null };
}

export interface Tour { id: string; title: string; blurb: string; stops: TourStop[] }

const pov = (lat: number, lng: number, altitude: number) => ({ lat, lng, altitude });

export const TOURS: Tour[] = [
  {
    id: 'water',
    title: 'The water crisis in 5 stops',
    blurb: 'Who has safe water, who is running out, and what it does to food.',
    stops: [
      {
        title: 'Safe water is not a given',
        text: (c) => `Bright countries give almost everyone safely managed drinking water: clean, on the premises and available when needed. In Ethiopia it’s ${c.v('safe-drinking-water', 'ETH')}; in Chad, ${c.v('safe-drinking-water', 'TCD')}.`,
        view: { layers: ['safe-drinking-water'], country: null, pov: pov(8, 20, 2.1), view: 'layers' },
      },
      {
        title: 'Running out: water stress',
        text: (c) => `Water stress compares the fresh water a country uses with what nature renews each year. Above 100% means drawing down groundwater or desalinating seawater. Saudi Arabia: ${c.v('water-stress', 'SAU')}. Egypt: ${c.v('water-stress', 'EGY')}.`,
        view: { layers: ['water-stress'], country: 'SAU', pov: pov(25, 42, 1.4), view: 'layers' },
      },
      {
        title: 'Sanitation: the other half',
        text: (c) => `Safe toilets protect drinking water from sewage. In India, ${c.v('safe-sanitation', 'IND')} have safely managed sanitation, after a huge toilet-building drive since 2014.`,
        view: { layers: ['safe-sanitation'], country: 'IND', pov: pov(22, 80, 1.5), view: 'layers' },
      },
      {
        title: 'From water to food',
        text: (c) => `Water stress lowers harvests where farms depend on rain or rivers. Haiti, with few reservoirs and frequent drought: ${c.v('undernourishment', 'HTI')} undernourished.`,
        view: { layers: ['undernourishment'], country: 'HTI', pov: pov(18, -73, 1.3), view: 'layers' },
      },
      {
        title: 'Getting better, slowly',
        text: () => 'Most countries have improved their drinking water since 2000. Green countries improved, red ones slipped. Tap any country to see its own change.',
        view: { layers: [], country: null, pov: pov(10, 20, 2.3), view: 'progress', progressLayer: 'safe-drinking-water' },
      },
    ],
  },
  {
    id: 'carbon',
    title: 'Where CO₂ comes from',
    blurb: 'Emissions per person, the gap between rich and poor, and the clean-power shift.',
    stops: [
      {
        title: 'Emissions per person',
        text: () => 'Taller, brighter countries emit more CO₂ per person from fossil fuels and industry. The gap between the highest and lowest is more than a hundredfold.',
        view: { layers: ['co2-per-capita'], country: null, pov: pov(30, 40, 2.2), view: 'layers' },
      },
      {
        title: 'The oil states',
        text: (c) => `Qatar: ${c.v('co2-per-capita', 'QAT')}, from gas production, air-conditioning and desalination. That’s among the highest in the world.`,
        view: { layers: ['co2-per-capita'], country: 'QAT', pov: pov(25, 51, 1.3), view: 'layers' },
      },
      {
        title: 'Rich and poor',
        text: (c) => `The average American emits ${c.v('co2-per-capita', 'USA', { year: false })}; the average Indian ${c.v('co2-per-capita', 'IND', { year: false })}. China, now the biggest emitter in total, is at ${c.v('co2-per-capita', 'CHN', { year: false })}.`,
        view: { layers: ['co2-per-capita'], country: 'USA', compare: 'IND', pov: pov(35, -10, 3), view: 'layers' },
      },
      {
        title: 'Clean power',
        text: (c) => `Countries with hydro, wind and solar can run on clean electricity: Norway gets ${c.v('renewable-electricity', 'NOR')} of its electricity from renewables.`,
        view: { layers: ['renewable-electricity'], country: 'NOR', pov: pov(62, 12, 1.4), view: 'layers' },
      },
      {
        title: 'The result: a warmer world',
        text: (c) => `CO₂ mixes into the whole atmosphere, so the warming lands everywhere, fastest near the Arctic. Russia last year: ${c.v('temperature-anomaly', 'RUS')} compared with 1991–2020.`,
        view: { layers: ['temperature-anomaly'], country: null, pov: pov(55, 60, 2.2), view: 'layers' },
      },
    ],
  },
  {
    id: 'refuge',
    title: 'Fleeing war',
    blurb: 'Where fighting is, where people flee from, and who takes them in.',
    stops: [
      {
        title: 'Where the fighting is',
        text: () => 'Each pulsing ring is a country where people died in armed conflict last year. The bigger and brighter, the more deaths.',
        view: { layers: ['conflict-deaths'], country: null, pov: pov(20, 30, 2.2), view: 'layers' },
      },
      {
        title: 'Sudan',
        text: (c) => `Sudan’s civil war, which began in April 2023, killed ${c.v('conflict-deaths', 'SDN', { unit: false })} people last year by UCDP’s count, and has displaced millions.`,
        view: { layers: ['conflict-deaths'], country: 'SDN', pov: pov(14, 30, 1.4), view: 'layers' },
      },
      {
        title: 'The paths people take',
        text: () => 'Each arc is people who fled one country and were given protection in another. Most stay close to home, in a neighbouring country.',
        view: { layers: ['refugee-flows'], country: null, pov: pov(25, 35, 2.2), view: 'layers' },
      },
      {
        title: 'Syria and Afghanistan',
        text: (c) => `Refugees from Syria: ${c.v('refugees-origin', 'SYR', { unit: false })}. From Afghanistan: ${c.v('refugees-origin', 'AFG', { unit: false })}. Tap either to see where they went.`,
        view: { layers: ['refugee-flows'], country: 'SYR', pov: pov(34, 50, 1.8), view: 'layers' },
      },
      {
        title: 'Who takes people in',
        text: (c) => `Neighbours carry most of the load. Türkiye hosts ${c.v('refugees-hosted', 'TUR', { unit: false })} refugees and Iran ${c.v('refugees-hosted', 'IRN', { unit: false })}.`,
        view: { layers: ['refugees-hosted'], country: 'TUR', pov: pov(36, 42, 1.6), view: 'layers' },
      },
    ],
  },
  {
    id: 'better',
    title: 'What’s getting better',
    blurb: 'Not just the doom: child deaths, power and poverty since 2000.',
    stops: [
      {
        title: 'Fewer children die',
        text: (c) => `Green means fewer children dying before age 5 than in about 2000. India went from ${c.base('child-mortality', 'IND')} to ${c.v('child-mortality', 'IND')}.`,
        view: { layers: [], country: null, pov: pov(15, 60, 2.3), view: 'progress', progressLayer: 'child-mortality' },
      },
      {
        title: 'Longer lives',
        text: (c) => `Ethiopia’s life expectancy rose from ${c.base('life-expectancy', 'ETH')} to ${c.v('life-expectancy', 'ETH')}.`,
        view: { layers: [], country: 'ETH', pov: pov(9, 40, 1.6), view: 'progress', progressLayer: 'life-expectancy' },
      },
      {
        title: 'Lights on',
        text: (c) => `Kenya connected most of its people to electricity: from ${c.base('electricity-access', 'KEN')} to ${c.v('electricity-access', 'KEN')}.`,
        view: { layers: [], country: 'KEN', pov: pov(0, 38, 1.6), view: 'progress', progressLayer: 'electricity-access' },
      },
      {
        title: 'Out of extreme poverty',
        text: (c) => `China’s share of people living on under $3 a day went from ${c.base('extreme-poverty', 'CHN')} to ${c.v('extreme-poverty', 'CHN')}.`,
        view: { layers: [], country: 'CHN', pov: pov(33, 105, 1.8), view: 'progress', progressLayer: 'extreme-poverty' },
      },
      {
        title: 'Your turn',
        text: () => 'The Progress tab counts how many countries improved on every measure. Most are getting better, but not all: scroll down for what’s getting worse.',
        view: { layers: [], country: null, pov: pov(15, 20, 2.4), view: 'progress', progressLayer: null },
      },
    ],
  },
];

export function tourContext(ins: Insights | null, defs: Map<string, LayerDefinition>, name: (iso: string) => string): TourCtx {
  const fmt = (layer: string, x: [number, number] | undefined, opts: { year?: boolean; unit?: boolean } = {}) => {
    const def = defs.get(layer);
    if (!x || !def) return '–';
    const unit = opts.unit === false ? '' : (def.unit.startsWith('%') ? '' : ' ') + def.unit;
    return `${(def.format ?? formatNumber)(x[0])}${unit}${opts.year === false ? '' : ` (${x[1]})`}`;
  };
  return {
    v: (layer, iso, opts) => fmt(layer, ins?.layers[layer]?.latest[iso], opts),
    base: (layer, iso) => fmt(layer, ins?.layers[layer]?.base?.[iso], { unit: false }),
    name,
  };
}

/** The list of tours (in the layer menu and the overview). */
export function tourList(): string {
  return `<div class="tour-list">${TOURS.map((t) => `<button class="tour-pick" data-action="tour-start" data-id="${t.id}"><b>▶ ${esc(t.title)}</b><span>${esc(t.blurb)}</span></button>`).join('')}</div>`;
}

/** The floating caption card for the stop on show. */
export function tourCard(t: Tour, i: number, c: TourCtx, playing: boolean): string {
  const s = t.stops[i];
  return `<div class="tour-head"><span class="eyebrow">${esc(t.title)} · ${i + 1} of ${t.stops.length}</span>
      <button class="icon-btn small" data-tour="close" aria-label="End tour">✕</button></div>
    <h3>${esc(s.title)}</h3>
    <p>${esc(s.text(c))}</p>
    <div class="tour-dots">${t.stops.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
    <div class="tour-btns">
      <button class="btn ghost" data-tour="prev"${i === 0 ? ' disabled' : ''}>‹ Back</button>
      <button class="btn ghost" data-tour="play" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? '❚❚' : '▶'}</button>
      <button class="btn" data-tour="next">${i === t.stops.length - 1 ? 'Finish' : 'Next ›'}</button>
    </div>`;
}
