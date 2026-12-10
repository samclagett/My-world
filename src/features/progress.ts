// The progress view: what's getting better, not just the doom. For every layer where "better" has a clear
// direction, it counts how many countries improved or got worse since about 2000, and can colour the globe
// by each country's change (green = better, red = worse).
import { interpolateRgbBasis } from 'd3-interpolate';
import type { LayerDefinition, LoadedLayer } from '../layers/types';
import { formatNumber, formatPercent } from '../layers/format';
import { esc } from '../ui/dom';
import { sparkline } from '../ui/sparkline';
import { CATEGORIES } from '../layers/categories';
import { median, type InsightLayer, type Insights } from './insights';

export interface Change { iso: string; from: number; fromYear: number; to: number; toYear: number; /** % change, positive = better */ better: number }

export interface ProgressStat {
  def: LayerDefinition;
  baseYear: number;
  latestYear: number;
  better: number;
  worse: number;
  same: number;
  medianFrom: number;
  medianTo: number;
  /** The typical country's value each year, for the small chart. */
  trend?: [number, number][];
}

/** Each country's change since the baseline, signed so that positive is better. */
export function changes(def: LayerDefinition, l: InsightLayer): Change[] {
  if (def.higherIsBetter === undefined || !l.base) return [];
  const out: Change[] = [];
  for (const [iso, [from, fromYear]] of Object.entries(l.base)) {
    const now = l.latest[iso];
    if (!now) continue;
    const [to, toYear] = now;
    const scale = Math.max(Math.abs(from), Math.abs(to));
    let pct = scale === 0 ? 0 : ((to - from) / (Math.abs(from) || scale)) * 100;
    if (!def.higherIsBetter) pct = -pct;
    out.push({ iso, from, fromYear, to, toYear, better: pct });
  }
  return out;
}

/** Changes smaller than this (in %) count as "about the same". */
const FLAT = 2;

export function progressStats(defs: LayerDefinition[], ins: Insights): ProgressStat[] {
  const out: ProgressStat[] = [];
  for (const def of defs) {
    const l = ins.layers[def.id];
    if (!l?.base || l.baseYear === null || def.higherIsBetter === undefined) continue;
    const ch = changes(def, l);
    if (ch.length < 30) continue;
    out.push({
      def,
      baseYear: l.baseYear,
      latestYear: l.latestYear,
      better: ch.filter((c) => c.better >= FLAT).length,
      worse: ch.filter((c) => c.better <= -FLAT).length,
      same: ch.filter((c) => Math.abs(c.better) < FLAT).length,
      medianFrom: median(ch.map((c) => c.from)),
      medianTo: median(ch.map((c) => c.to)),
      trend: l.trend,
    });
  }
  return out.sort((a, b) => b.better / (b.better + b.worse + b.same) - a.better / (a.better + a.worse + a.same));
}

function statRow(s: ProgressStat, selected: string | null): string {
  const n = s.better + s.worse + s.same;
  const pb = (s.better / n) * 100;
  const pw = (s.worse / n) * 100;
  const fmt = s.def.format ?? formatNumber;
  const improving = s.better > s.worse;
  const chart = s.trend && s.trend.length > 2 ? sparkline(s.trend, improving ? '#4ade80' : '#ff5d6c', 96, 30) : '';
  return `<li><button class="prog-row${selected === s.def.id ? ' on' : ''}" data-action="progress-layer" data-id="${esc(s.def.id)}">
    <span class="pr-top"><span class="pr-name">${esc(s.def.shortName)}</span>${chart}</span>
    <span class="pr-bar" aria-hidden="true"><span class="b" style="width:${pb}%"></span><span class="s" style="width:${100 - pb - pw}%"></span><span class="w" style="width:${pw}%"></span></span>
    <span class="pr-nums"><b class="good">${s.better}</b> better · <b class="bad">${s.worse}</b> worse <span class="muted">of ${n}</span></span>
    <span class="pr-med muted">Typical country: ${esc(fmt(s.medianFrom))} → ${esc(fmt(s.medianTo))} ${esc(s.def.unit)} (${s.baseYear}–${s.latestYear})${chart ? '. The line is the typical country each year.' : ''}</span>
  </button></li>`;
}

export function progressWorld(all: ProgressStat[], selected: string | null, topics: string[], showAll: boolean): string {
  if (!all.length) return '<div class="empty"><p class="muted">Progress data is still loading.</p></div>';
  const mine = all.filter((s) => topics.includes(s.def.category));
  const useMine = !showAll && mine.length > 0;
  const stats = useMine ? mine : all;
  const improving = stats.filter((s) => s.better > s.worse);
  const worsening = stats.filter((s) => s.better <= s.worse);
  const names = CATEGORIES.filter((c) => topics.includes(c.id)).map((c) => c.name);
  return `<section class="card prog">
    <h3>What’s getting better <span class="muted small">since about 2000</span></h3>
    <p class="desc">For each measure: how many countries got better or worse since about 2000, and a small chart of the typical country year by year. Tap one to colour the globe by each country’s change.</p>
    <div class="seg mini" role="radiogroup" aria-label="Which measures">
      <button data-action="progress-scope" data-all="0" class="${useMine ? 'on' : ''}"${mine.length ? '' : ' disabled'}>Your topics${mine.length ? ` (${mine.length})` : ''}</button>
      <button data-action="progress-scope" data-all="1" class="${useMine ? '' : 'on'}">All measures (${all.length})</button>
    </div>
    ${useMine ? `<p class="small muted">${esc(names.join(', '))} · <button class="link small" data-action="topics-edit">change topics</button></p>` : mine.length ? '' : '<p class="small muted"><button class="link small" data-action="topics-edit">Pick your topics</button> to see the measures you care about first.</p>'}
    ${improving.length ? `<p class="prog-head good">Mostly improving (${improving.length})</p><ol class="prog-list">${improving.map((s) => statRow(s, selected)).join('')}</ol>` : ''}
    ${worsening.length ? `<p class="prog-head bad">Mostly getting worse (${worsening.length})</p><ol class="prog-list">${worsening.map((s) => statRow(s, selected)).join('')}</ol>` : ''}
  </section>`;
}

/** One country's changes across every measure, better first. */
export function progressCountry(iso: string, name: string, defs: LayerDefinition[], ins: Insights, selected: string | null): string {
  const rows: { def: LayerDefinition; c: Change }[] = [];
  for (const def of defs) {
    const l = ins.layers[def.id];
    if (!l) continue;
    const c = changes(def, l).find((x) => x.iso === iso);
    if (c) rows.push({ def, c });
  }
  if (!rows.length) return `<div class="empty"><p class="muted">No long-term data for ${esc(name)}.</p></div>`;
  rows.sort((a, b) => b.c.better - a.c.better);
  const row = ({ def, c }: { def: LayerDefinition; c: Change }) => {
    const fmt = def.format ?? formatNumber;
    const cls = c.better >= FLAT ? 'good' : c.better <= -FLAT ? 'bad' : 'flat';
    const arrow = c.to > c.from ? '↑' : c.to < c.from ? '↓' : '→';
    return `<li><button class="pc-row${selected === def.id ? ' on' : ''}" data-action="progress-layer" data-id="${esc(def.id)}">
      <span class="pc-name">${esc(def.shortName)}</span>
      <span class="pc-vals">${esc(fmt(c.from))} <small>${c.fromYear}</small> → <b>${esc(fmt(c.to))}</b> <small>${c.toYear}</small></span>
      <span class="pc-ch ${cls}">${arrow} ${esc(cls === 'flat' ? 'same' : cls === 'good' ? 'better' : 'worse')}</span>
    </button></li>`;
  };
  const better = rows.filter((r) => r.c.better >= FLAT);
  const worse = rows.filter((r) => r.c.better <= -FLAT).reverse();
  const same = rows.filter((r) => Math.abs(r.c.better) < FLAT);
  return `<section class="card prog">
    <h3>${esc(name)} since about 2000</h3>
    <p class="big" style="--accent:#4ade80">${better.length} <span class="unit">better, ${worse.length} worse, ${same.length} about the same</span></p>
    ${better.length ? `<p class="prog-head good">Getting better</p><ol class="pc-list">${better.map(row).join('')}</ol>` : ''}
    ${worse.length ? `<p class="prog-head bad">Getting worse</p><ol class="pc-list">${worse.map(row).join('')}</ol>` : ''}
    ${same.length ? `<p class="prog-head muted">About the same</p><ol class="pc-list">${same.map(row).join('')}</ol>` : ''}
  </section>`;
}

const DIVERGING = interpolateRgbBasis(['#ff3d5a', '#b8475a', '#3a4458', '#3fae6a', '#7dffa0']);

/**
 * A stand-in layer for the globe: each country coloured by its change on one measure (green = better).
 * Built from the insights file; the source and years are the original layer's.
 */
export function progressLayer(def: LayerDefinition, l: InsightLayer, source: { name: string; url: string }, updated: string): LoadedLayer | null {
  const ch = changes(def, l);
  if (!ch.length) return null;
  const LIM = 60;
  const values: Record<string, [number, number]> = {};
  for (const c of ch) values[c.iso] = [Math.max(-LIM, Math.min(LIM, c.better)), c.toYear];
  const t = (v: number) => (Math.max(-LIM, Math.min(LIM, v)) + LIM) / (2 * LIM);
  const ranked = Object.entries(values).map(([iso, [value, year]]) => ({ iso, value, year })).sort((a, b) => b.value - a.value);
  const progressDef: LayerDefinition = {
    ...def,
    id: 'progress',
    name: `Change in ${def.name.toLowerCase()} since ${l.baseYear}`,
    shortName: `${def.shortName}: change`,
    description: `Green: better since ${l.baseYear}; red: worse.`,
    unit: '% change, green = better',
    style: 'choropleth',
    scale: { type: 'linear', domain: [-LIM, LIM], palette: DIVERGING },
    format: (v: number) => formatPercent(Math.round(v)),
    labelTop: 0,
    timeSeries: false,
  };
  return {
    def: progressDef,
    data: {
      id: 'progress', unit: progressDef.unit, latestYear: l.latestYear, updated, source: { ...source },
      countries: ranked.length, values, series: {},
    },
    t,
    color: (v: number) => DIVERGING(t(v)),
    domain: [-LIM, LIM],
    ranked,
    rank: new Map(ranked.map((r, i) => [r.iso, i + 1])),
    format: progressDef.format!,
  };
}
