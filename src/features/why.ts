// "Why" links: for each layer on screen, its causes and effects from the issue network, with real numbers.
// Each link shows where the tapped country sits on the other issue, and whether the pattern holds across
// all countries in the data (rank correlation), so a claim is always checked against the numbers.
// "Similar places" draws glowing threads to the countries that sit closest on both issues.
import type { LayerDefinition } from '../layers/types';
import { CATEGORIES } from '../layers/categories';
import { formatNumber } from '../layers/format';
import { layerLinks, type LayerLink } from '../network';
import { esc } from '../ui/dom';
import { percentile, rankCorrelation, strengthWord, type Insights } from './insights';
import type { Thread } from '../globe/engine';

export interface WhyContext {
  insights: Insights;
  defs: Map<string, LayerDefinition>;
  available: Set<string>;
  active: string[];
  countryName: (iso: string) => string;
  /** The link whose similar places are shown, as "from>to", or null. */
  open: string | null;
}

export const linkKey = (l: LayerLink) => `${l.from}>${l.to}`;

function levelWord(p: number): string {
  return p >= 0.8 ? 'very high' : p >= 0.6 ? 'high' : p > 0.4 ? 'middling' : p > 0.2 ? 'low' : 'very low';
}

function catColor(def: LayerDefinition | undefined): string {
  return CATEGORIES.find((c) => c.id === def?.category)?.color ?? '#5fe3ff';
}

/** How well the data across countries matches the link's expected direction. */
function patternLine(link: LayerLink, ctx: WhyContext): string {
  if (link.scope === 'global') return '<span class="pat">Acts on the whole planet, so it shows up over time, not country by country.</span>';
  const a = ctx.insights.layers[link.from];
  const b = ctx.insights.layers[link.to];
  const c = a && b ? rankCorrelation(a, b) : null;
  if (!c) return '';
  const agrees = Math.sign(c.r) === link.sign;
  const word = strengthWord(c.r);
  const cls = Math.abs(c.r) < 0.25 ? 'weak' : agrees ? 'agree' : 'against';
  const text =
    word === 'little or no'
      ? `Little pattern across ${c.n} countries: other things matter more`
      : agrees
        ? `A ${word} pattern across ${c.n} countries, as expected`
        : `The data runs the other way across ${c.n} countries (${word})`;
  return `<span class="pat ${cls}" title="Rank correlation ${c.r.toFixed(2)} (latest data for each country)">${esc(text)}</span>`;
}

/** The countries closest to `iso` on both issues (by their rank among all countries). */
export function similarPlaces(link: LayerLink, iso: string, ins: Insights, max = 8): string[] {
  const a = ins.layers[link.from];
  const b = ins.layers[link.to];
  if (!a || !b) return [];
  const pa = percentile(a, iso);
  const pb = percentile(b, iso);
  if (pa === null || pb === null) return [];
  const out: { iso: string; d: number }[] = [];
  for (const other of Object.keys(a.latest)) {
    if (other === iso || !b.latest[other]) continue;
    const qa = percentile(a, other)!;
    const qb = percentile(b, other)!;
    out.push({ iso: other, d: Math.hypot(qa - pa, qb - pb) });
  }
  return out.sort((x, y) => x.d - y.d).slice(0, max).filter((x) => x.d < 0.2).map((x) => x.iso);
}

export function whyThreads(key: string | null, iso: string | null, ctx: Omit<WhyContext, 'open'>): Thread[] {
  if (!key || !iso) return [];
  const [from, to] = key.split('>');
  const link = layerLinks(from).effects.find((l) => l.to === to);
  if (!link) return [];
  const color = catColor(ctx.defs.get(link.from));
  return similarPlaces(link, iso, ctx.insights).map((o) => ({ from: iso, to: o, color }));
}

function linkRow(link: LayerLink, dir: 'cause' | 'effect', iso: string | null, ctx: WhyContext): string {
  const otherId = dir === 'cause' ? link.from : link.to;
  const other = ctx.defs.get(otherId);
  if (!other || !ctx.available.has(otherId)) return '';
  const key = linkKey(link);
  const ins = ctx.insights.layers[otherId];
  let where = '';
  if (iso && ins) {
    const v = ins.latest[iso];
    const p = percentile(ins, iso);
    where = v && p !== null
      ? `<span class="why-val">${esc(other.shortName)} here: <b>${esc((other.format ?? formatNumber)(v[0]))}</b> ${esc(other.unit)}, ${esc(levelWord(p))} for the world</span>`
      : `<span class="why-val muted">No ${esc(other.shortName.toLowerCase())} data here.</span>`;
  }
  const isOn = ctx.active.includes(otherId);
  const similar = iso && ctx.open === key ? similarPlaces(link, iso, ctx.insights) : [];
  return `<li class="why-row" style="--cat:${catColor(other)}">
    <p class="why-dir"><span class="dot"></span>${dir === 'cause' ? 'Driven by' : 'Drives'} <b>${esc(other.shortName)}</b></p>
    <p class="why-label">${esc(link.label)}</p>
    ${where}
    ${patternLine(link, ctx)}
    <div class="why-btns">
      ${isOn ? '' : `<button class="chip" data-action="add-layer" data-id="${esc(otherId)}">+ Show ${esc(other.shortName)}</button>`}
      ${iso && link.scope !== 'global' ? `<button class="chip${ctx.open === key ? ' on' : ''}" data-action="why-thread" data-key="${esc(key)}">${ctx.open === key ? 'Hide similar places' : 'Similar places'}</button>` : ''}
    </div>
    ${ctx.open === key && iso ? (similar.length
      ? `<p class="small muted why-sim-head">Closest to ${esc(ctx.countryName(iso))} on both:</p><div class="why-sim">${similar.map((s) => `<button class="chip" data-iso="${esc(s)}">${esc(ctx.countryName(s))}</button>`).join('')}</div>`
      : '<p class="small muted">No close matches with data on both.</p>') : ''}
  </li>`;
}

/** The "How it connects" section: causes and effects of each country-level layer on screen. */
export function whySection(layerIds: string[], iso: string | null, ctx: WhyContext): string {
  const blocks: string[] = [];
  for (const id of layerIds) {
    const def = ctx.defs.get(id);
    if (!def || def.style === 'events' || def.style === 'flows') continue;
    const { causes, effects } = layerLinks(id);
    const rows = [...causes.map((l) => linkRow(l, 'cause', iso, ctx)), ...effects.map((l) => linkRow(l, 'effect', iso, ctx))].filter(Boolean);
    if (!rows.length) continue;
    blocks.push(`<div class="why-block"><h4>${esc(def.shortName)}</h4><ul class="why-list">${rows.join('')}</ul></div>`);
  }
  if (!blocks.length) return '';
  return `<section class="card why" data-layer="why">
    <h3>How it connects <span class="muted small">why?</span></h3>
    <p class="desc">Causes and effects from research, checked against the latest numbers for every country. A pattern is a clue, not proof.</p>
    ${blocks.join('')}
  </section>`;
}
