// What each layer's history chart shows: the line (or daily bars), and the statistics for any year or day on it.
// - A country: its own line, with the typical country as a dashed reference.
// - A region: its typical country, against the world's.
// - The world: the total for things that add up (people, deaths, trade), otherwise the typical (median) country
//   with the middle half of countries shaded.
// The numbers for a year come from the same time machine as the globe (layers/time.ts), so they always agree.
// Drawing and dragging live in ui/history-chart.ts.
import type { LoadedLayer } from '../layers/types';
import { atYear, yearRange } from '../layers/time';
import { formatPercent } from '../layers/format';
import { median } from './insights';

export interface HistoryStats {
  big: string;
  unit: string;
  items: { label: string; value: string; tone?: 'good' | 'bad' | 'flat' }[];
  /** Said instead of the items when there's nothing for this year. */
  note?: string;
}

export interface HistoryLine {
  label: string;
  points: [number, number][];
  kind: 'main' | 'ref';
}

export interface HistoryModel {
  key: string;
  layerId: string;
  /** What the chart is about, for its label: "World", "Kenya"... */
  subject: string;
  /** First and last position: years, or days since 1970 for live layers. */
  range: [number, number];
  /** Dragging also moves the globe to that year. */
  globe: boolean;
  bars: boolean;
  lines: HistoryLine[];
  band?: { label: string; points: [number, number, number][] };
  format: (v: number) => string;
  /** Position → label: "2015", or "9 Dec". */
  label: (x: number) => string;
  stats: (x: number) => HistoryStats;
  /** The chart's number is the card's main number, so the card doesn't repeat it. */
  headline: boolean;
  foot?: string;
}

export type HistoryScope =
  | { kind: 'world' }
  | { kind: 'country'; iso: string; name: string }
  | { kind: 'region'; name: string; members: string[] };

type Names = (iso: string) => string;

const DAY = 86_400_000;
const cache = new WeakMap<LoadedLayer, Map<string, HistoryModel | null>>();

/** The chart for a layer. `l` must be the layer as loaded (not already moved to another year). */
export function historyModel(l: LoadedLayer, scope: HistoryScope, names: Names): HistoryModel | null {
  let m = cache.get(l);
  if (!m) cache.set(l, (m = new Map()));
  const key = `${l.def.id}|${scope.kind === 'country' ? scope.iso : scope.kind === 'region' ? scope.name : 'world'}`;
  if (!m.has(key)) m.set(key, build(l, scope, key, names));
  return m.get(key)!;
}

function build(l: LoadedLayer, scope: HistoryScope, key: string, names: Names): HistoryModel | null {
  if (l.data.events) return eventDays(l, key);
  const range = yearRange(l);
  if (!range) return l.history?.by === 'year' ? tradeYears(l, scope, key, names) : null;
  const base = { key, layerId: l.def.id, range, globe: true, bars: false, format: l.format, label: String, headline: true };
  if (scope.kind === 'country') return country(l, scope, base, names);
  if (l.flows) return scope.kind === 'world' ? flowWorld(l, base, names) : null;
  if (scope.kind === 'region') return region(l, scope, base, names);
  return l.def.showTotal ? totalWorld(l, base, names) : typicalWorld(l, base, names);
}

type Base = Pick<HistoryModel, 'key' | 'layerId' | 'range' | 'globe' | 'bars' | 'format' | 'label' | 'headline'>;

const years = ([a, b]: [number, number]) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** The last point at or before `x`. */
function at(points: [number, number][], x: number): [number, number] | null {
  let hit: [number, number] | null = null;
  for (const p of points) { if (p[0] > x) break; hit = p; }
  return hit;
}

/** The change up to `x`, since 2000 (or since the data starts, for earlier years and shorter series). */
function change(l: LoadedLayer, points: [number, number][], x: number): HistoryStats['items'] {
  const now = at(points, x);
  const from = (x > 2000 ? points.find((p) => p[0] >= 2000) : undefined) ?? points[0];
  if (!now || !from || now[0] <= from[0]) return [];
  const diff = now[1] - from[1];
  // Numbers that go below zero (temperature change, inflation) have no meaningful percentage.
  const signed = points.some((p) => p[1] < 0);
  let value: string;
  let small: boolean;
  if (signed || from[1] === 0) {
    small = diff === 0;
    value = l.format(Math.abs(diff)).replace(/^\+/, '');
  } else {
    const pct = (diff / from[1]) * 100;
    small = Math.abs(pct) < 2;
    // Big jumps read better as "12× higher" than "+1,100%".
    const times = now[1] / from[1];
    value = pct >= 300 ? `${times.toFixed(times >= 10 ? 0 : 1)}× higher` : small ? formatPercent(pct) : formatPercent(Math.abs(pct)).replace('+', ''); // the arrow already says which way
  }
  const good = l.def.higherIsBetter;
  const tone = small || good === undefined ? 'flat' : diff > 0 === good ? 'good' : 'bad';
  return [{ label: `since ${from[0]}`, value: `${small ? '→' : diff > 0 ? '↑' : '↓'} ${value}`, tone }];
}

/**
 * The typical (median) country each year. Uses the same countries throughout, so the line moves because countries
 * changed and not because different ones were counted. Starts in the first year most of them have data.
 */
function typical(l: LoadedLayer, isos: string[], range: [number, number], minCount: number) {
  const views = years(range).map((y) => ({ y, v: atYear(l, y).data.values }));
  const has = (v: Record<string, [number, number]>) => isos.filter((i) => v[i]);
  const most = Math.max(...views.map((w) => has(w.v).length));
  const start = views.findIndex((w) => { const n = has(w.v).length; return n >= minCount && n >= most * 0.6; });
  if (start < 0) return null;
  const panel = has(views[start].v);
  const med: [number, number][] = [];
  const band: [number, number, number][] = [];
  for (const { y, v } of views.slice(start)) {
    const xs = panel.map((i) => v[i]?.[0]).filter((n): n is number => n !== undefined).sort((a, b) => a - b);
    if (xs.length < Math.max(minCount, panel.length * 0.8)) continue;
    med.push([y, median(xs)]);
    band.push([y, xs[Math.round((xs.length - 1) * 0.25)], xs[Math.round((xs.length - 1) * 0.75)]]);
  }
  return med.length > 1 ? { med, band, n: panel.length } : null;
}

const worldTypical = new WeakMap<LoadedLayer, ReturnType<typeof typical>>();
function typicalOfWorld(l: LoadedLayer, range: [number, number]) {
  if (!worldTypical.has(l)) worldTypical.set(l, typical(l, Object.keys(l.data.values), range, 10));
  return worldTypical.get(l)!;
}

/** Highest and lowest countries in a year. */
function extremes(l: LoadedLayer, x: number, names: Names): HistoryStats['items'] {
  // (Places without a name on our map, like former countries, are left out.)
  const list = atYear(l, x).ranked.filter((r) => (l.def.minValue === undefined || r.value >= l.def.minValue) && names(r.iso) !== r.iso);
  if (!list.length) return [];
  const hi = list[0], lo = list[list.length - 1];
  // When several countries tie (many at 100%), naming one of them would mislead.
  const tie = (v: number) => list.filter((r) => r.value === v).length;
  const who = (r: { iso: string; value: number }) => (tie(r.value) > 1 ? `${tie(r.value)} countries` : names(r.iso));
  const items = [{ label: `highest: ${who(hi)}`, value: l.format(hi.value) }];
  if (l.def.minValue === undefined && list.length > 1) items.push({ label: `lowest: ${who(lo)}`, value: l.format(lo.value) });
  return items;
}

function typicalWorld(l: LoadedLayer, base: Base, names: Names): HistoryModel | null {
  const t = typicalOfWorld(l, base.range);
  if (!t) return null;
  return {
    ...base,
    subject: 'World',
    lines: [{ kind: 'main', label: 'Typical country', points: t.med }],
    band: { label: 'Middle half of countries', points: t.band },
    stats: (x) => {
      const m = at(t.med, x);
      const b = t.band.find((p) => p[0] === m?.[0]);
      return {
        big: m ? l.format(m[1]) : '–',
        unit: m ? `${l.def.unit}, typical country` : `too few countries before ${t.med[0][0]}`,
        items: [
          ...change(l, t.med, x),
          ...(b ? [{ label: 'middle half of countries', value: `${l.format(b[1])} to ${l.format(b[2])}` }] : []),
          ...extremes(l, x, names),
        ],
      };
    },
    foot: `Typical = the median of the same ${t.n} countries every year.`,
  };
}

function totalWorld(l: LoadedLayer, base: Base, names: Names): HistoryModel | null {
  const listed = (y: number) => atYear(l, y).ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
  const points = years(base.range).map((y): [number, number] => [y, listed(y).reduce((s, r) => s + r.value, 0)]);
  return {
    ...base,
    subject: 'World',
    lines: [{ kind: 'main', label: 'World total', points }],
    stats: (x) => {
      const n = listed(x).length;
      return {
        big: l.format(at(points, x)?.[1] ?? 0),
        unit: `${l.def.unit} worldwide in ${n} ${n === 1 ? 'country' : 'countries'}`,
        items: [...change(l, points, x), ...extremes(l, x, names)],
      };
    },
  };
}

function country(l: LoadedLayer, scope: { iso: string; name: string }, base: Base, names: Names): HistoryModel | null {
  const latest = l.data.values[scope.iso];
  if (!latest) return null;
  const points = (l.data.series[scope.iso] ?? [[latest[1], latest[0]]]).filter((p) => p[0] >= base.range[0] && p[0] <= base.range[1] && Number.isFinite(p[1])) as [number, number][];
  if (!points.length) return null;
  // The typical country is a useful yardstick for rates and shares, not for totals.
  const ref = l.def.showTotal || l.flows ? null : typicalOfWorld(l, base.range);
  const noun = l.flows ? l.def.flowText?.valueNoun : undefined;
  return {
    ...base,
    subject: scope.name,
    lines: [
      ...(ref ? [{ kind: 'ref' as const, label: 'Typical country', points: ref.med }] : []),
      { kind: 'main', label: scope.name, points },
    ],
    stats: (x) => {
      const y = atYear(l, x);
      const v = y.data.values[scope.iso];
      if (!v) {
        const next = points.find((p) => p[0] > x);
        const prev = at(points, x);
        return { big: '–', unit: 'no data', items: [], note: `Nothing measured around ${x}.${prev ? ` Last measured ${prev[0]}.` : next ? ` First measured ${next[0]}.` : ''}` };
      }
      const rank = y.rank.get(scope.iso);
      const typ = ref && at(ref.med, x);
      const top = l.flows ? y.flows?.find((f) => f.from === scope.iso) ?? null : null;
      return {
        big: l.format(v[0]),
        unit: `${l.flows && l.def.format ? '' : l.def.unit}${noun ? ` ${noun}` : ''}${v[1] !== x ? ` (measured ${v[1]})` : ''}`.trim(),
        items: [
          ...change(l, points, x),
          ...(rank ? [{ label: `of ${y.ranked.length}, highest first`, value: `#${rank}` }] : []),
          ...(typ ? [{ label: 'typical country', value: l.format(typ[1]) }] : []),
          ...(top ? [{ label: `biggest: to ${names(top.to)}`, value: l.format(top.value) }] : []),
        ],
      };
    },
  };
}

function region(l: LoadedLayer, scope: { name: string; members: string[] }, base: Base, names: Names): HistoryModel | null {
  const t = typical(l, scope.members, base.range, 2);
  if (!t) return null;
  const world = typicalOfWorld(l, base.range);
  return {
    ...base,
    subject: scope.name,
    lines: [
      ...(world ? [{ kind: 'ref' as const, label: 'Typical country, world', points: world.med }] : []),
      { kind: 'main', label: `Typical country, ${scope.name}`, points: t.med },
    ],
    stats: (x) => {
      const m = at(t.med, x);
      const w = world && at(world.med, x);
      const list = atYear(l, x).ranked.filter((r) => scope.members.includes(r.iso));
      return {
        big: m ? l.format(m[1]) : '–',
        unit: m ? `${l.def.unit}, typical country here` : `too few countries before ${t.med[0][0]}`,
        items: [
          ...change(l, t.med, x),
          ...(w ? [{ label: 'typical country, world', value: l.format(w[1]) }] : []),
          ...(list.length > 1 ? [
            { label: `highest: ${names(list[0].iso)}`, value: l.format(list[0].value) },
            { label: `lowest: ${names(list[list.length - 1].iso)}`, value: l.format(list[list.length - 1].value) },
          ] : []),
        ],
      };
    },
    foot: `Typical = the median of the same ${t.n} countries every year.`,
  };
}

function flowWorld(l: LoadedLayer, base: Base, names: Names): HistoryModel | null {
  const points = Object.entries(l.data.flows?.totals ?? {}).map(([y, v]): [number, number] => [Number(y), v]).sort((a, b) => a[0] - b[0]);
  if (points.length < 2) return null;
  return {
    ...base,
    subject: 'World',
    lines: [{ kind: 'main', label: 'World total', points }],
    stats: (x) => {
      const now = at(points, x);
      const y = atYear(l, x);
      const top = y.flows?.[0];
      return {
        big: now ? l.format(now[1]) : '–',
        unit: `${l.def.flowText?.totalNoun ?? l.def.unit}${now && now[0] !== x ? ` (${now[0]})` : ''}`,
        items: [
          ...change(l, points, x),
          ...(top ? [{ label: `biggest: ${names(top.from)} → ${names(top.to)}`, value: l.format(top.value) }] : []),
          ...(y.ranked[0] ? [{ label: `highest country: ${names(y.ranked[0].iso)}`, value: l.format(y.ranked[0].value) }] : []),
        ],
      };
    },
  };
}

/** Commodity trade: the arcs only cover the latest year, so past years come from the history file. */
function tradeYears(l: LoadedLayer, scope: HistoryScope, key: string, names: Names): HistoryModel | null {
  const h = l.history;
  if (h?.by !== 'year' || h.totals.length < 2) return null;
  const own = scope.kind === 'country' ? h.series[scope.iso] : undefined;
  if (scope.kind === 'region' || (own && own.length < 2)) return null;
  const points = own ?? h.totals;
  const buyers = (x: number) => Object.entries(h.series)
    .flatMap(([iso, s]) => { const p = s.find((q) => q[0] === x); return p && p[1] > 0 ? [{ iso, value: p[1] }] : []; })
    .sort((a, b) => b.value - a.value);
  return {
    key,
    layerId: l.def.id,
    subject: own && scope.kind === 'country' ? scope.name : 'World',
    range: [h.totals[0][0], h.totals[h.totals.length - 1][0]],
    globe: false,
    bars: false,
    headline: false,
    format: l.format,
    label: String,
    lines: [{ kind: 'main', label: own ? 'Bought from abroad' : 'Bought worldwide', points }],
    stats: (x) => {
      const p = points.find((q) => q[0] === x);
      if (!p) return { big: '–', unit: 'not reported', items: [], note: `No import figures reported to the UN for ${x}.` };
      const list = buyers(x);
      const i = own && scope.kind === 'country' ? list.findIndex((b) => b.iso === scope.iso) : -1;
      return {
        big: l.format(p[1]),
        unit: own ? 'bought from abroad' : `bought by ${h.panel} countries`,
        items: [
          ...change(l, points, x),
          ...(i >= 0 ? [{ label: `of ${list.length} buyers`, value: `#${i + 1}` }] : []),
          ...(!own && list[0] ? [{ label: `biggest buyer: ${names(list[0].iso)}`, value: l.format(list[0].value) }] : []),
        ],
      };
    },
    foot: `Imports in US dollars of the day (not adjusted for inflation).${own ? '' : ` Adds up the same ${h.panel} countries, which reported every year.`} The arcs on the globe stay on ${l.flowYear ?? l.data.latestYear}.`,
  };
}

/** Live layers: how many events each day. */
function eventDays(l: LoadedLayer, key: string): HistoryModel | null {
  const h = l.history;
  if (h?.by !== 'day') return null;
  const points = Object.entries(h.days).map(([d, v]): [number, number] => [Date.parse(d) / DAY, v.n]).sort((a, b) => a[0] - b[0]);
  if (points.length < 2) return null;
  const e = l.def.events;
  const happened = h.mode === 'happened';
  const last = points[points.length - 1][0];
  const label = (x: number) => new Date(x * DAY).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const mean = points.reduce((s, p) => s + p[1], 0) / points.length;
  return {
    key,
    layerId: l.def.id,
    subject: 'World',
    range: [points[0][0], last],
    globe: false,
    bars: true,
    headline: false,
    format: (v) => String(Math.round(v)),
    label,
    lines: [{ kind: 'main', label: happened ? 'Each day' : 'Open each day', points }],
    stats: (x) => {
      const d = h.days[new Date(x * DAY).toISOString().slice(0, 10)];
      if (!d) return { big: '–', unit: 'no record', items: [], note: 'The source could not be reached that day.' };
      const kinds = Object.entries(d.kinds).sort((a, b) => b[1] - a[1]);
      return {
        big: String(d.n),
        unit: `${d.n === 1 ? e?.nounOne ?? 'event' : e?.noun ?? 'events'}${happened ? ' worldwide' : ' open worldwide'}${happened && x === last ? ' so far' : ''}`,
        items: [
          { label: 'a day on average', value: String(Math.round(mean)) },
          ...(happened && d.top ? [{ label: d.top.replace(/^M[\d.]+ · /, ''), value: l.format(d.max!) }] : []),
          ...(happened ? [] : kinds.slice(0, 3).map(([k, n]) => ({ label: k.toLowerCase(), value: String(n) }))),
        ],
      };
    },
    foot: `Worldwide, days in UTC. Our record starts ${label(points[0][0])} and grows every day. The globe shows the latest.`,
  };
}
