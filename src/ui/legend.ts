// One legend card per active layer, each with its colour scale, source and data date.
import type { LoadedLayer, RenderStyle } from '../layers/types';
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
};

export interface LegendProps {
  layers: LoadedLayer[]; // bottom first, top last
  styleOf: (id: string) => RenderStyle | undefined;
  onRemove: (id: string) => void;
  onBringToTop: (id: string) => void;
}

export function renderLegends(host: HTMLElement, p: LegendProps) {
  const top = [...p.layers].reverse();
  host.innerHTML = top
    .map((l) => {
      const style = p.styleOf(l.def.id) ?? l.def.style;
      const downgraded = style !== l.def.style;
      const stops = Array.from({ length: 9 }, (_, i) => l.def.scale.palette(i / 8)).join(',');
      const [lo, hi] = l.domain;
      const src = l.data.source;
      const published = src.published ? ` · published ${fmtDate(src.published)}` : '';
      return `<div class="legend${open.has(l.def.id) ? ' open' : ''}" data-id="${esc(l.def.id)}">
        <div class="lg-head">
          <span class="lg-name">${esc(l.def.shortName)}</span>
          <span class="lg-style">${esc(STYLE_LABEL[style])}</span>
          <button class="icon-btn small lg-remove" aria-label="Turn off ${esc(l.def.name)}">✕</button>
        </div>
        <div class="lg-bar" style="background:linear-gradient(90deg,${stops})"></div>
        <div class="lg-scale"><span>${esc(l.format(lo))}</span><span>${esc(l.flows ? `${l.def.unit === 'US$' ? 'US$ a year' : l.def.unit} per arc` : l.def.unit)}</span><span>${esc(l.format(hi))}${l.data.events ? '' : '+'}</span></div>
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
    card.addEventListener('click', (e) => {
      if (!isPhone() || (e.target as HTMLElement).closest('a, button')) return;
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
