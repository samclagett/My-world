// One legend card per active layer, each with its colour scale, source and data date.
import type { LoadedLayer, RenderStyle } from '../layers/types';
import { bandOf } from '../layers/rank';
import { esc, isPhone } from './dom';

// On phones legends are compact; tapping one opens its full scale and source. Remembered across redraws.
const open = new Set<string>();

const STYLE_LABEL: Record<RenderStyle, string> = {
  choropleth: 'country colour',
  extruded: 'country colour + height',
  bars: 'towers',
  rings: 'pulsing hotspots',
  events: 'live events',
  flows: 'animated flows',
  bubbles: 'circles sized by value',
};

export interface LegendProps {
  layers: LoadedLayer[]; // bottom first, top last
  styleOf: (id: string) => RenderStyle | undefined;
  onRemove: (id: string) => void;
  onBringToTop: (id: string) => void;
  onDetail: (id: string) => void;
  /** The display style; only 'colour' offers By value / By rank. */
  display: string;
  /** Colour by rank (fifths) instead of value. */
  rankMode: boolean;
  onRankMode: (on: boolean) => void;
  /** Countries to mark on each colour bar (the selected one, and the one it's compared with). */
  marks: { iso: string; name: string; color: string }[];
}

/** Where a value sits along the legend bar, 0..100. */
function barPos(l: LoadedLayer, v: number): number {
  if (l.bands && l.data.regions) return ((bandOf(l.bands, v) + 0.5) / l.bands.length) * 100;
  if (l.bands) {
    // Rank mode: the bar is five equal steps, so place by rank.
    const asc = l.ranked.length;
    let below = 0;
    for (const r of l.ranked) if (r.value < v) below++;
    return (below / Math.max(1, asc - 1)) * 100;
  }
  return Math.max(0, Math.min(1, l.t(v))) * 100;
}

function marksHtml(l: LoadedLayer, marks: LegendProps['marks']): string {
  if (l.data.events || l.flows || l.def.categories) return '';
  return marks
    .map((m) => {
      const v = l.data.values[m.iso]?.[0] ?? l.estimates?.[m.iso]?.value;
      if (v === undefined) return '';
      const est = l.data.values[m.iso] ? '' : '≈';
      const pos = barPos(l, v);
      // Near the ends the label hangs inwards so it isn't cut off.
      const tx = pos < 20 ? '-4px' : pos > 80 ? 'calc(-100% + 4px)' : '-50%';
      return `<span class="lg-mark" style="left:${pos.toFixed(1)}%;--m:${m.color};--tx:${tx}" title="${esc(m.name)}"><span>${esc(m.name)} ${est}${esc(l.format(v))}</span></span>`;
    })
    .join('');
}

export function renderLegends(host: HTMLElement, p: LegendProps) {
  const top = [...p.layers].reverse();
  host.innerHTML = top
    .map((l) => {
      const style = p.styleOf(l.def.id) ?? l.def.style;
      const downgraded = style !== l.def.style;
      const stops = l.bands
        ? l.bands.map((_, i) => `${l.def.scale.palette((i + 0.5) / l.bands!.length)} ${(i / l.bands!.length) * 100}% ${((i + 1) / l.bands!.length) * 100}%`).join(',')
        : Array.from({ length: 9 }, (_, i) => l.def.scale.palette(i / 8)).join(',');
      const [lo, hi] = l.domain;
      // The bar runs from the lowest value to the highest, so when lower is better its left end is the best one.
      const [lowEnd, highEnd] = l.def.higherIsBetter ? ['worst', 'best'] : ['best', 'worst'];
      const group = l.data.regions ? 'region' : 'fifth';
      const canRank = p.display === 'colour' && !l.data.events && !l.flows && !l.def.categories && !l.data.regions && l.ranked.length >= 10;
      const scale = l.def.categories
        ? `<div class="lg-cats">${l.def.categories.map((c) => `<span><i style="background:${c.color}"></i>${esc(c.label)}</span>`).join('')}</div>`
        : `<div class="lg-bar" style="background:linear-gradient(90deg,${stops})">${marksHtml(l, p.marks)}</div>
        ${l.bands && p.display === 'traffic' && l.def.higherIsBetter !== undefined
          ? `<div class="lg-scale"><span>${lowEnd} ${group}</span><span>${esc(l.def.unit)}</span><span>${highEnd} ${group}</span></div>`
          : l.bands
          ? `<div class="lg-scale bands">${l.bands.map((b, i) => `<span>${i === 0 ? 'lowest' : esc(l.format(b))}</span>`).join('')}</div>`
          : `<div class="lg-scale"><span>${esc(l.format(lo))}</span><span>${esc(l.flows ? `${l.def.unit === 'US$' ? 'US$ a year' : l.def.unit} per arc` : l.def.unit)}</span><span>${esc(l.format(hi))}${l.data.events ? '' : '+'}</span></div>`}`;
      const src = l.data.source;
      const published = src.published ? ` · published ${fmtDate(src.published)}` : '';
      return `<div class="legend${open.has(l.def.id) ? ' open' : ''}" data-id="${esc(l.def.id)}">
        <div class="lg-head">
          <button class="lg-name" aria-label="About ${esc(l.def.name)}">${esc(l.def.shortName)} <span class="info">ⓘ</span></button>
          <span class="lg-style">${esc(STYLE_LABEL[style])}</span>
          <button class="icon-btn small lg-remove" aria-label="Turn off ${esc(l.def.name)}">✕</button>
        </div>
        ${scale}
        ${l.stretched ? `<p class="lg-note">${p.display === 'spikes' ? 'Spike height' : p.display === 'bubbles' ? 'Circle size' : 'Height'} runs from the lowest country to the highest.</p>` : ''}
        ${l.data.regions ? '<p class="lg-note">Estimates for whole world regions, not for each country.</p>' : ''}
        ${canRank ? `<div class="lg-mode"><button class="${p.rankMode ? '' : 'on'}" data-rank="0">By value</button><button class="${p.rankMode ? 'on' : ''}" data-rank="1">By rank</button>${p.rankMode ? `<span>${esc(l.def.unit)} · five equal groups of countries</span>` : ''}</div>` : ''}
        ${downgraded ? `<button class="link small lg-top">Shown as towers so the country colours stay readable. Tap to colour countries by this instead.</button>` : ''}
        <div class="lg-mini">${esc(l.data.events ? 'Live' : String(l.flowYear ?? l.data.latestYear))} · ${esc(abbrevSource(src.name || l.def.source.name))}</div>
        <div class="lg-source">Source: <a href="${esc(src.url || l.def.source.url)}" target="_blank" rel="noopener">${esc(src.name || l.def.source.name)}</a>
          · ${l.data.events
            ? `${esc(l.def.events?.window ?? 'Latest events')} · Updated ${fmtDateTime(l.data.updated)}`
            : `Data: ${esc(l.data.latestYear)}${published} · Checked ${fmtDate(l.data.updated)}`}</div>
      </div>`;
    })
    .join('');
  host.querySelectorAll<HTMLElement>('.legend').forEach((card) => {
    const id = card.dataset.id!;
    card.querySelector('.lg-remove')!.addEventListener('click', () => p.onRemove(id));
    card.querySelector('.lg-top')?.addEventListener('click', () => p.onBringToTop(id));
    card.querySelector('.lg-name')!.addEventListener('click', (e) => {
      // On phones a closed legend opens first; its name then opens the details.
      if (isPhone() && !open.has(id)) return;
      e.stopPropagation();
      p.onDetail(id);
    });
    card.querySelectorAll<HTMLButtonElement>('[data-rank]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); p.onRankMode(b.dataset.rank === '1'); }));
    card.addEventListener('click', (e) => {
      if (!isPhone() || (e.target as HTMLElement).closest('a, button:not(.lg-name)')) return;
      if (open.has(id)) open.delete(id); else open.add(id);
      card.classList.toggle('open', open.has(id));
    });
  });
}

export function fmtDate(iso: string) {
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "7 Dec, 2:15 pm" in the viewer's own time zone. */
export function fmtDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  if (iso.length === 10) return fmtDate(iso);
  return d.toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** "UN Refugee Agency (UNHCR) Refugee Data Finder" → "UNHCR"; "X, via Our World in Data" → "X via OWID". For compact phone legends. */
function abbrevSource(name: string): string {
  const via = /via Our World in Data/.test(name) ? ' via OWID' : '';
  const abbr = name.match(/\(([A-Z][A-Za-z0-9 &:-]{1,24})\)/)?.[1];
  if (abbr) return abbr.split(/[:,]/)[0].trim() + via;
  const base = name.replace(/,? via Our World in Data$/, '').split(',')[0];
  return (base.length > 28 ? base.slice(0, 27) + '…' : base) + via;
}
