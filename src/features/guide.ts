// The layer guide: for each layer that's on, the best and worst countries and a short, numbers-based "why".
// The why compares the best-ranked and worst-ranked countries on related measures: first the causes and
// effects from the issue network (with its plain-English label), then a few broad drivers like income and
// democracy. Each line is only shown when the pattern holds across all countries (rank correlation), so it
// is always a fact about the data, not a guess. A pattern is a clue, not proof, and the text says so.
import type { LayerDefinition, LoadedLayer } from '../layers/types';
import { formatNumber } from '../layers/format';
import { layerLinks } from '../network';
import { esc } from '../ui/dom';
import { median, rankCorrelation, type Insights } from './insights';

export interface GuideContext {
  insights: Insights | null;
  defs: Map<string, LayerDefinition>;
  available: Set<string>;
  countryName: (iso: string) => string;
}

/** Places this small are left out of best/worst lists: tiny territories otherwise crowd the extremes. */
const MIN_POPULATION = 150_000;

/** Broad drivers tried when the issue network has nothing (or too little) for a layer. */
const GENERAL = ['gdp-per-capita', 'extreme-poverty', 'electoral-democracy', 'life-expectancy', 'urban-population', 'corruption-perceptions', 'conflict-deaths', 'school-completion'];

export interface Ends {
  /** Best first (or highest first, for layers where higher isn't better or worse). */
  best: { iso: string; value: number; year: number }[];
  worst: { iso: string; value: number; year: number }[];
  /** True when the layer has a good/bad direction. */
  judged: boolean;
}

/** The best and worst `n` countries, leaving out tiny places and values under the layer's minimum. */
export function ends(l: LoadedLayer, ctx: GuideContext, n = 3): Ends {
  const pop = ctx.insights?.layers['population']?.latest;
  const list = l.ranked.filter(
    (r) => (l.def.minValue === undefined || r.value >= l.def.minValue) && !(pop && pop[r.iso] && pop[r.iso][0] < MIN_POPULATION),
  );
  const high = list.slice(0, n);
  const low = list.slice(-n).reverse();
  const judged = l.def.higherIsBetter !== undefined;
  if (!judged || l.def.higherIsBetter) return { best: high, worst: low, judged };
  return { best: low, worst: high, judged };
}

export interface WhyLine { otherId: string; label: string | null; worst: number; best: number; r: number; n: number }

/** Up to `max` numbers-based contrasts between the best and worst countries on related measures. */
export function whyLines(l: LoadedLayer, ctx: GuideContext, max = 2): WhyLine[] {
  const ins = ctx.insights;
  const self = ins?.layers[l.def.id];
  if (!ins || !self) return [];
  const pop = ins.layers['population']?.latest;
  const list = l.ranked.filter((r) => !(pop && pop[r.iso] && pop[r.iso][0] < MIN_POPULATION) && (l.def.minValue === undefined || r.value >= l.def.minValue));
  // Compare the top and bottom fifth (at most 20 countries each).
  const k = Math.min(20, Math.floor(list.length / 5));
  if (k < 5) return [];
  const goodFirst = l.def.higherIsBetter === false ? [...list].reverse() : list;
  const best = goodFirst.slice(0, k).map((r) => r.iso);
  const worst = goodFirst.slice(-k).map((r) => r.iso);

  const { causes, effects } = layerLinks(l.def.id);
  const linked = [...causes.map((x) => ({ id: x.from, label: x.label, scope: x.scope })), ...effects.map((x) => ({ id: x.to, label: x.label, scope: x.scope }))]
    .filter((x) => x.scope !== 'global');
  const candidates: { id: string; label: string | null }[] = [
    ...linked.map((x) => ({ id: x.id, label: x.label })),
    ...GENERAL.filter((id) => !linked.some((x) => x.id === id)).map((id) => ({ id, label: null })),
  ];
  const out: WhyLine[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (c.id === l.def.id || seen.has(c.id) || !ctx.available.has(c.id)) continue;
    seen.add(c.id);
    const other = ins.layers[c.id];
    if (!other) continue;
    const corr = rankCorrelation(self, other);
    // Only clear patterns: weak ones would mislead more than they explain.
    if (!corr || Math.abs(corr.r) < 0.4) continue;
    const vals = (isos: string[]) => isos.map((i) => other.latest[i]?.[0]).filter((v): v is number => v !== undefined && Number.isFinite(v));
    const wv = vals(worst), bv = vals(best);
    if (wv.length < 4 || bv.length < 4) continue;
    const w = median(wv), b = median(bv);
    if (w === b) continue;
    out.push({ otherId: c.id, label: c.label, worst: w, best: b, r: corr.r, n: corr.n });
  }
  // Network links first (they come with a reason), then the strongest patterns.
  out.sort((a, b) => (a.label ? 0 : 1) - (b.label ? 0 : 1) || Math.abs(b.r) - Math.abs(a.r));
  return out.slice(0, max);
}

function row(l: LoadedLayer, r: { iso: string; value: number; year: number }, max: number, ctx: GuideContext, latest: number): string {
  const old = r.year < latest - 2 ? ` <small>${r.year}</small>` : '';
  return `<li><button data-iso="${esc(r.iso)}">
    <span class="tl-name">${esc(ctx.countryName(r.iso))}</span>
    <span class="tl-bar"><span style="width:${Math.max(4, (Math.abs(r.value) / (max || 1)) * 100)}%;background:${l.color(r.value)}"></span></span>
    <span class="tl-val">${esc(l.format(r.value))}${old}</span></button></li>`;
}

/** For layers with one number per world region: the regions, highest first, and the world's number. */
export function worldRegionsHtml(l: LoadedLayer): string {
  const r = l.data.regions;
  if (!r) return '';
  const max = Math.max(...r.list.map((x) => x.value));
  const people = (n?: number) => (n ? ` <small>${esc(formatNumber(n))} people</small>` : '');
  return `<ol class="toplist regions">${r.list
    .map((x) => `<li><span class="rg-row"><span class="tl-name">${esc(x.name)}${people(x.people)}</span>
      <span class="tl-bar"><span style="width:${Math.max(4, (x.value / max) * 100)}%;background:${l.color(x.value)}"></span></span>
      <span class="tl-val">≈ ${esc(l.format(x.value))}</span></span></li>`)
    .join('')}</ol>
  <p class="small muted">World: ≈ ${esc(l.format(r.world.value))} ${esc(l.def.unit)}${r.world.people ? `, about ${esc(formatNumber(r.world.people))} people` : ''}. Estimates, ${esc(l.data.latestYear)}.</p>`;
}

/** The best/worst lists for a layer, `n` each. */
export function endsHtml(l: LoadedLayer, ctx: GuideContext, n = 3): string {
  if (l.data.regions) return worldRegionsHtml(l);
  const e = ends(l, ctx, n);
  if (!e.best.length) return '';
  const max = Math.max(...l.ranked.slice(0, 1).map((r) => Math.abs(r.value)), ...e.best.map((r) => Math.abs(r.value)), ...e.worst.map((r) => Math.abs(r.value)));
  const latest = l.data.latestYear;
  // Layers with a minimum (conflict deaths) only make sense as "highest": below it is simply "none".
  if (l.def.minValue !== undefined) {
    const top = l.ranked.filter((r) => r.value >= l.def.minValue!).slice(0, Math.max(n, 5));
    return `<p class="g-head">Highest</p><ol class="toplist">${top.map((r) => row(l, r, max, ctx, latest)).join('')}</ol>`;
  }
  const [bestName, worstName] = e.judged ? ['Best', 'Worst'] : ['Highest', 'Lowest'];
  const hint = e.judged ? (l.def.higherIsBetter ? 'higher is better' : 'lower is better') : '';
  return `<div class="ends">
    <div><p class="g-head ${e.judged ? 'bad' : ''}">▼ ${worstName}</p><ol class="toplist">${e.worst.map((r) => row(l, r, max, ctx, latest)).join('')}</ol></div>
    <div><p class="g-head ${e.judged ? 'good' : ''}">▲ ${bestName}${hint ? ` <span class="muted">(${hint})</span>` : ''}</p><ol class="toplist">${e.best.map((r) => row(l, r, max, ctx, latest)).join('')}</ol></div>
  </div>`;
}

/** "Why?" lines: how the worst and best countries differ on related measures. */
export function whyHtml(l: LoadedLayer, ctx: GuideContext, max = 2): string {
  const lines = whyLines(l, ctx, max);
  if (!lines.length) return '';
  const judged = l.def.higherIsBetter !== undefined;
  const [w, b] = judged ? ['worst', 'best'] : ['lowest', 'highest'];
  return `<div class="g-why"><p class="g-head">Why? <span class="muted">what sets them apart</span></p><ul>${lines
    .map((x) => {
      const od = ctx.defs.get(x.otherId)!;
      const f = od.format ?? formatNumber;
      const dir = x.worst > x.best ? 'more' : 'less';
      const unit = od.unit.length > 18 ? '' : ` ${od.unit}`;
      return `<li>${x.label ? `<b>${esc(x.label)}.</b> ` : ''}The ${w} fifth have ${dir} <span class="g-other">${esc(lowerFirst(od.shortName))}</span>: typically <b>${esc(f(x.worst))}</b>${esc(unit)} vs <b>${esc(f(x.best))}</b> in the ${b} fifth.
        <span class="pat agree" title="Rank correlation ${x.r.toFixed(2)}">A ${Math.abs(x.r) >= 0.7 ? 'strong' : 'clear'} pattern across ${x.n} countries</span></li>`;
    })
    .join('')}</ul><p class="small muted">A pattern is a clue, not proof: other things matter too.</p></div>`;
}

/** "Life expectancy" → "life expectancy", but "CO₂ per person" and "GDP per person" stay as they are. */
function lowerFirst(s: string): string {
  return /^[A-Z][A-Z₀-₉]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}
