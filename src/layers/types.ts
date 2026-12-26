// The layer plug-in contract. The globe engine never changes: a new idea is a new folder in
// src/layers containing an index.ts that default-exports a LayerDefinition (plus a pipeline entry
// in pipeline/layers.config.mjs that writes its data file).
import type { CategoryId } from './categories';

/**
 * How a layer is drawn.
 * - choropleth: colours each country
 * - extruded:   colours each country and raises it like a tower
 * - bars:       a glowing hexagonal tower at each country's centre
 * - rings:      pulsing rings and a glowing hotspot at each country's centre
 * - events:     live events at their exact location (earthquakes, cyclones...): a glowing dot each,
 *               with pulsing rings on the strongest. Older events fade. Needs an events data file.
 * - bubbles:    a flat circle at each country's centre, its area showing the value (a display style, see layers/display.ts)
 * - flows:      animated arcs streaming from one country to another (trade, refugees...). Width and brightness
 *               show size. Tap a country to see only its flows. Needs a flows data file.
 *
 * Only one layer at a time can colour the countries. When two country-colour layers are stacked,
 * the most recently added one keeps the colours and the other switches to bars automatically.
 */
export type RenderStyle = 'choropleth' | 'extruded' | 'bars' | 'rings' | 'events' | 'flows' | 'bubbles';

export type ScaleType = 'linear' | 'sqrt' | 'log';

export interface LayerDefinition {
  id: string;
  name: string;
  /** Short name for legends and the sidebar. */
  shortName: string;
  category: CategoryId;
  /** One or two sentences in plain English: what the number means. */
  description: string;
  /** Shown on screen next to the layer at all times. */
  source: { name: string; url: string };
  /** Path inside /data, e.g. 'layers/co2-per-capita.json'. */
  dataFile: string;
  updateFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  unit: string;
  style: RenderStyle;
  scale: {
    type: ScaleType;
    /** Colour ramp: t in [0, 1] → CSS colour. */
    palette: (t: number) => string;
    /** Fixed domain. If left out, it's worked out from the data (ignoring extreme outliers). */
    domain?: [number, number];
  };
  /** True if a higher number is good news (used to colour trends green or red). */
  higherIsBetter?: boolean;
  /** Values below this are not drawn (for example, zero conflict deaths). */
  minValue?: number;
  /** Format a value for display. Defaults to a compact number. */
  format?: (v: number) => string;
  /** How many of the highest countries get a floating label on the globe. */
  labelTop?: number;
  /** Show a world total in the sidebar (only for counts that add up, like deaths). */
  showTotal?: boolean;
  /** Event layers: what the events are, for sentences like "312 earthquakes of magnitude 4.5+ in the past 30 days". */
  events?: { noun: string; nounOne: string; window: string; formatValue?: (v: number) => string };
  /**
   * Flow layers: words for the sidebar, e.g. { out: 'Exports', in: 'Imports', verbOut: 'buyers', verbIn: 'suppliers' }.
   * `valueNoun` says what each country's own number is (the `values` in the data file); `totalNoun` follows the world total.
   */
  flowText?: { out: string; in: string; verbOut: string; verbIn: string; valueNoun: string; totalNoun: string };
  /**
   * Path of a history file (data/history/...), for layers whose data file only holds the latest moment: live events
   * and commodity trade. Feeds the history chart. Every other layer's chart uses its own series.
   */
  historyFile?: string;
  /** Has a year-by-year series (feeds the trends in the sidebar and the time slider). */
  timeSeries?: boolean;
  /**
   * On the time slider, how many years back to look for a value when a country has none for the chosen year.
   * Survey-based data (poverty, literacy) is only measured every few years, so it needs a bigger window.
   * The sidebar always shows the year each number is really from. Default 2.
   */
  yearTolerance?: number;
  /**
   * Fill missing countries with a best estimate (see layers/estimates.ts): 'similar' uses the countries most
   * like it on income and health, 'region' its UN sub-region. Estimates are drawn faded, marked "≈ estimate"
   * and never ranked. Only for rates and shares where that's a fair guess (not counts, and not where a gap
   * means "none", like seas for a landlocked country).
   */
  gapFill?: 'similar' | 'region' | false;
  /** A legend of named colours instead of a scale (for groups rather than amounts). */
  categories?: { label: string; color: string }[];
}

/** The JSON file written by the pipeline for each layer. */
export interface LayerFile {
  id: string;
  unit: string;
  latestYear: number;
  /** Date the pipeline last fetched the data (YYYY-MM-DD). */
  updated: string;
  source: { name: string; url: string; licence?: string; published?: string | null; citation?: string | null };
  notes?: string;
  countries: number;
  /** ISO3 → [latest value, year of that value] */
  values: Record<string, [number, number]>;
  /** ISO3 → [[year, value], ...] */
  series: Record<string, [number, number][]>;
  /**
   * Only for sources that give one number per world region. `values` then holds each region's number for all of its
   * countries, so the globe can be coloured, but nothing ranks countries or calls it a country's own number.
   */
  regions?: { world: { value: number; people?: number }; list: WorldRegion[] };
  /** Event layers only: every event, strongest first. */
  events?: EventPoint[];
  /** Flow layers only. */
  flows?: FlowData;
}

/** One world region's number, highest first in the list. `lat`/`lng` is where its label goes. */
export interface WorldRegion { name: string; value: number; people?: number; lat: number; lng: number; members: string[] }

/**
 * Flows, packed small: `codes` lists the countries once, and each year's flows are a flat list of
 * [from index, to index, value, from index, to index, value, ...], biggest first.
 * Each year keeps the biggest flows worldwide plus every country's own biggest few, so a tap on
 * any country still shows its flows.
 */
export interface FlowData {
  codes: string[];
  years: Record<string, number[]>;
  /** Total of every flow in that year (including the small ones left out of the file). */
  totals?: Record<string, number>;
}

/** One flow, unpacked. */
export interface Flow { from: string; to: string; value: number }

export interface EventPoint {
  id: string;
  lat: number;
  lng: number;
  /** Magnitude, alert level... whatever the layer's scale measures. */
  value: number;
  /** ISO date-time of the event (or its latest update). */
  time: string | null;
  title: string;
  kind: string;
  detail?: string | null;
  url?: string | null;
  /** Country it happened in, if on land in a country big enough for our map. */
  iso: string | null;
}

/** History kept outside the layer's own file (written by pipeline/lib/history.mjs). */
export type LayerHistory =
  | {
      by: 'day';
      /** 'happened': counted on the day they happened. 'current': everything listed that day. */
      mode: 'happened' | 'current';
      updated: string;
      /** YYYY-MM-DD → how many, the strongest, and how many of each kind. */
      days: Record<string, { n: number; max?: number; top?: string; kinds: Record<string, number> }>;
    }
  | {
      by: 'year';
      updated: string;
      /** How many countries the totals add up (the same ones every year). */
      panel: number;
      totals: [number, number][];
      series: Record<string, [number, number][]>;
    };

/** A layer with its data loaded and its scale worked out. Built by data.ts. */
export interface LoadedLayer {
  def: LayerDefinition;
  data: LayerFile;
  /** Value → 0..1 position on the colour/height scale. */
  t: (v: number) => number;
  color: (v: number) => string;
  domain: [number, number];
  /** Countries sorted highest first. */
  ranked: { iso: string; value: number; year: number }[];
  rank: Map<string, number>;
  format: (v: number) => string;
  /** Best estimates for countries with no data (see `gapFill`): ISO3 → value, year, and how many neighbours it's from. */
  estimates?: Record<string, Estimate>;
  /** Display styles (layers/display.ts): how much taller and thinner towers are than normal. */
  towerScale?: number;
  towerRadius?: number;
  /** Heights or sizes run from the lowest country to the highest, not from zero. */
  stretched?: boolean;
  /** Set when the colours show rank (fifths) instead of value: the value where each fifth starts. */
  bands?: number[];
  /** Flow layers: the flows for the year on show, biggest first, and the year they're from. */
  flows?: Flow[];
  flowYear?: number;
  history?: LayerHistory;
}

export interface Estimate {
  value: number;
  /** Typical year of the numbers it's made from. */
  year: number;
  /** How many countries it's made from, and which. */
  n: number;
  basis: string[];
  region: string;
  method: 'similar' | 'region';
}

/** For layers with one number per world region: the region a country is in. */
export function worldRegionOf(l: LoadedLayer, iso: string): WorldRegion | undefined {
  return l.data.regions?.list.find((r) => r.members.includes(iso));
}

export function defineLayer(def: LayerDefinition): LayerDefinition {
  return def;
}
