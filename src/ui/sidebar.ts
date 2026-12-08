// The slim sidebar. Shows the world's highest values when zoomed out, and fills with a country's
// numbers when you tap it (or zoom in on it).
import type { LoadedLayer } from '../layers/types';
import type { EventPoint, Flow, LayerDefinition } from '../layers/types';
import type { Place } from '../globe/engine';
import { formatPercent } from '../layers/format';
import { sparkline } from './sparkline';
import { esc } from './dom';

export type View = 'layers' | 'progress' | 'planet';
const VIEWS: { id: View; label: string }[] = [
  { id: 'layers', label: 'Layers' },
  { id: 'progress', label: 'Progress' },
  { id: 'planet', label: 'Planet vs people' },
];

export interface SidebarProps {
  /** Which tab is open. */
  view: View;
  onView: (v: View) => void;
  /** Body for the Progress and Planet tabs, and for compare mode (replaces the layer cards). */
  body?: string;
  /** Extra cards after the layer cards (the why links). */
  extra?: string;
  /** Compare mode: the second country (or 'picking' while waiting for it). */
  compare?: Place | 'picking' | null;
  /** Buttons and links inside the panel with data-action="…". */
  onAction: (action: string, el: HTMLElement) => void;
  layers: LoadedLayer[]; // bottom first, top last
  inactive: LayerDefinition[];
  country: Place | null;
  /** 'selected' = tapped; 'focus' = zoomed in on it */
  mode: 'selected' | 'focus' | 'world';
  countryName: (iso: string) => string;
  onSelect: (iso: string) => void;
  onClose: () => void;
  onAddLayer: (id: string) => void;
  onOpenMenu: () => void;
  onFlyTo: (lat: number, lng: number) => void;
}

export function renderSidebar(host: HTMLElement, p: SidebarProps) {
  const top = [...p.layers].reverse();
  host.classList.toggle('has-country', !!p.country);
  host.dataset.view = p.country && p.compare && p.compare !== 'picking' ? 'compare' : p.view;
  const tabs = `<nav class="seg tabs" aria-label="Views">${VIEWS.map((v) => `<button data-view="${v.id}" class="${v.id === p.view ? 'on' : ''}">${v.label}</button>`).join('')}</nav>`;
  const stripHtml = p.view === 'layers' ? strip(top, p.country?.iso ?? null, p) : '';

  if (p.country && p.compare && p.compare !== 'picking') {
    host.innerHTML = `
      <div class="grabber" aria-hidden="true"></div>
      <header class="panel-head">
        <div><p class="eyebrow">Compare</p><h2>${esc(p.country.name)} <span class="vs">vs</span> ${esc(p.compare.name)}</h2></div>
        <div class="head-btns"><button class="icon-btn sheet-toggle" aria-label="Show more">⌃</button>
        <button class="icon-btn" data-action="compare-close" aria-label="Stop comparing">✕</button></div>
      </header>
      <div class="panel-body">${p.body ?? ''}</div>`;
  } else if (!p.country) {
    host.innerHTML = `
      <div class="grabber" aria-hidden="true"></div>
      <header class="panel-head">
        <div><p class="eyebrow">Overview</p><h2>The world</h2>
        <p class="muted">Tap a country, or zoom in, to see its numbers.</p></div>
        <button class="icon-btn sheet-toggle" aria-label="Show more">⌃</button>
      </header>
      ${tabs}
      ${stripHtml}
      <div class="panel-body">
        ${p.body ?? (top.length ? top.map((l) => worldCard(l, p)).join('') + (p.extra ?? '') : `<div class="empty"><p>No layers on.</p><button class="btn open-menu">Choose layers</button></div>`)}
      </div>`;
  } else {
    const c = p.country;
    host.innerHTML = `
      <div class="grabber" aria-hidden="true"></div>
      <header class="panel-head">
        <div><p class="eyebrow">${p.mode === 'focus' ? 'In view' : esc(c.region || c.continent)}</p><h2>${esc(c.name)}</h2></div>
        <div class="head-btns">
        ${p.mode === 'selected' && p.compare !== 'picking' ? '<button class="btn-mini" data-action="compare-start" aria-label="Compare with another country" title="Compare with another country">⇄ <span>Compare</span></button>' : ''}
        <button class="icon-btn sheet-toggle" aria-label="Show more">⌃</button>
        ${p.mode === 'selected' ? '<button class="icon-btn close-country" aria-label="Back to world view">✕</button>' : ''}</div>
      </header>
      ${tabs}
      ${stripHtml}
      <div class="panel-body">
        ${p.body ?? `${top.map((l) => countryCard(l, c.iso, p)).join('')}
        ${p.extra ?? ''}
        ${p.inactive.length ? `<div class="more"><p class="eyebrow">Add a layer</p>${p.inactive.map((l) => `<button class="chip add-layer" data-id="${esc(l.id)}">+ ${esc(l.shortName)}</button>`).join('')}</div>` : ''}`}
      </div>`;
  }

  host.querySelectorAll<HTMLElement>('[data-lat]').forEach((b) =>
    b.addEventListener('click', () => p.onFlyTo(Number(b.dataset.lat), Number(b.dataset.lng))),
  );
  host.querySelectorAll<HTMLElement>('[data-iso]').forEach((b) => b.addEventListener('click', () => p.onSelect(b.dataset.iso!)));
  host.querySelector('.close-country')?.addEventListener('click', p.onClose);
  host.querySelector('.open-menu')?.addEventListener('click', p.onOpenMenu);
  host.querySelectorAll<HTMLButtonElement>('.add-layer').forEach((b) => b.addEventListener('click', () => p.onAddLayer(b.dataset.id!)));
  host.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => p.onView(b.dataset.view as View)));
  host.querySelectorAll<HTMLElement>('[data-action]').forEach((b) =>
    b.addEventListener('click', (e) => { e.stopPropagation(); p.onAction(b.dataset.action!, b); }),
  );
}

function worldCard(l: LoadedLayer, p: SidebarProps): string {
  if (l.data.events) return eventsWorldCard(l);
  if (l.flows) return flowsWorldCard(l, p);
  const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
  const top5 = list.slice(0, 5);
  const max = top5[0]?.value || 1;
  const total = l.def.showTotal ? list.reduce((s, r) => s + r.value, 0) : null;
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small">${esc(l.data.latestYear)}</span></h3>
    ${total !== null ? `<p class="big">${esc(l.format(total))} <span class="unit">${esc(l.def.unit)} worldwide in ${list.length} countries</span></p>` : ''}
    <p class="muted small">Highest:</p>
    <ol class="toplist">
      ${top5
        .map(
          (r) => `<li><button data-iso="${esc(r.iso)}">
            <span class="tl-name">${esc(p.countryName(r.iso))}</span>
            <span class="tl-bar"><span style="width:${Math.max(4, (r.value / max) * 100)}%;background:${l.color(r.value)}"></span></span>
            <span class="tl-val">${esc(l.format(r.value))}</span></button></li>`,
        )
        .join('')}
    </ol>
    <p class="desc">${esc(l.def.description)}</p>
    ${srcLine(l)}
  </section>`;
}

function countryCard(l: LoadedLayer, iso: string, p: SidebarProps): string {
  if (l.data.events) return eventsCountryCard(l, iso);
  if (l.flows) return flowsCountryCard(l, iso, p);
  const v = l.data.values[iso];
  if (!v) {
    return `<section class="card" data-layer="${esc(l.def.id)}"><h3>${esc(l.def.shortName)}</h3><p class="muted">No data for this country.</p></section>`;
  }
  const [value, year] = v;
  const rank = l.rank.get(iso);
  const n = l.ranked.length;
  const series = l.data.series[iso] ?? [];
  const trend = trendText(series, l.def.higherIsBetter);
  const color = l.color(value);
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)}</h3>
    <p class="big" style="--accent:${color}">${esc(l.format(value))} <span class="unit">${esc(l.def.unit)}</span></p>
    <p class="meta">${rank ? `<span class="rank">#${rank} of ${n}</span> highest` : ''} · ${esc(year)}</p>
    ${series.length > 2 ? `<div class="trend">${sparkline(series, color)}${trend}</div>` : ''}
    ${srcLine(l)}
  </section>`;
}

function trendText(series: [number, number][], higherIsBetter?: boolean): string {
  if (series.length < 3) return '';
  const last = series[series.length - 1];
  const from = series.find((s) => s[0] >= 2000) ?? series[0];
  if (from === last || from[1] === 0) return '';
  const pct = ((last[1] - from[1]) / Math.abs(from[1])) * 100;
  const good = higherIsBetter === undefined ? null : pct > 0 === higherIsBetter;
  const cls = Math.abs(pct) < 2 || good === null ? 'flat' : good ? 'good' : 'bad';
  const arrow = Math.abs(pct) < 2 ? '→' : pct > 0 ? '↑' : '↓';
  // Big jumps read better as "12× higher" than "+1,100%".
  const label = pct >= 300 ? `${(last[1] / from[1]).toFixed(last[1] / from[1] >= 10 ? 0 : 1)}× higher` : formatPercent(pct);
  return `<span class="tr ${cls}">${arrow} ${esc(label)}<small>since ${from[0]}</small></span>`;
}

// ---------- Event layers (earthquakes, disaster alerts) ----------

function eventsWorldCard(l: LoadedLayer): string {
  const ev = l.data.events!;
  const e = l.def.events;
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small live">live</span></h3>
    <p class="big">${ev.length} <span class="unit">${esc(ev.length === 1 ? e?.nounOne ?? 'event' : e?.noun ?? 'events')} ${esc(e?.window ?? '')}</span></p>
    <p class="muted small">${ev.length ? 'Strongest:' : 'Nothing to report right now.'}</p>
    <ol class="eventlist">${ev.slice(0, 5).map((x) => eventRow(l, x)).join('')}</ol>
    <p class="desc">${esc(l.def.description)}</p>
    ${srcLine(l)}
  </section>`;
}

function eventsCountryCard(l: LoadedLayer, iso: string): string {
  const ev = l.data.events!.filter((x) => x.iso === iso);
  const e = l.def.events;
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small live">live</span></h3>
    ${ev.length
      ? `<p class="big" style="--accent:${l.color(ev[0].value)}">${ev.length} <span class="unit">${esc(ev.length === 1 ? e?.nounOne ?? 'event' : e?.noun ?? 'events')} ${esc(e?.window ?? '')}</span></p>
         <ol class="eventlist">${ev.slice(0, 4).map((x) => eventRow(l, x)).join('')}</ol>`
      : `<p class="muted">None ${esc(e?.window ?? 'right now')}.</p>`}
    ${srcLine(l)}
  </section>`;
}

function eventRow(l: LoadedLayer, x: EventPoint): string {
  const v = l.def.events?.formatValue ? l.def.events.formatValue(x.value) : '';
  const title = v && x.title.startsWith(v) ? x.title.slice(v.length).replace(/^ · /, '') : x.title;
  const when = x.time ? timeAgo(x.time) : '';
  return `<li><button data-lat="${x.lat}" data-lng="${x.lng}">
    ${v ? `<span class="ev-val" style="color:${l.color(x.value)}">${esc(v)}</span>` : `<span class="ev-dot" style="background:${l.color(x.value)}"></span>`}
    <span class="ev-text"><span class="ev-title">${esc(title)}</span>
    <span class="ev-meta">${esc([x.kind, x.detail, when].filter(Boolean).join(' · '))}</span></span>
  </button>${x.url ? `<a class="ev-link" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="Details from the source">↗</a>` : ''}</li>`;
}

function timeAgo(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const h = ms / 3_600_000;
  if (h < 1) return 'just now';
  if (h < 24) return `${Math.round(h)} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

// ---------- Flow layers (trade, refugees) ----------

function flowsWorldCard(l: LoadedLayer, p: SidebarProps): string {
  const flows = l.flows ?? [];
  const year = l.flowYear ?? l.data.latestYear;
  const total = l.data.flows?.totals?.[String(year)];
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small">${esc(year)}</span></h3>
    ${total ? `<p class="big">${esc(l.format(total))} <span class="unit">${esc(l.def.flowText?.totalNoun ?? l.def.unit)}</span></p>` : ''}
    <p class="muted small">${flows.length ? 'Biggest flows:' : 'No flows recorded for this year.'}</p>
    ${flowList(l, flows.slice(0, 6), p, null)}
    <p class="desc">${esc(l.def.description)}</p>
    ${srcLine(l)}
  </section>`;
}

function flowsCountryCard(l: LoadedLayer, iso: string, p: SidebarProps): string {
  const flows = l.flows ?? [];
  const txt = l.def.flowText ?? { out: 'Out', in: 'In', verbOut: 'to', verbIn: 'from', valueNoun: 'in total', totalNoun: '' };
  const out = flows.filter((f) => f.from === iso);
  const inn = flows.filter((f) => f.to === iso);
  const v = l.data.values[iso];
  const section = (title: string, list: Flow[]) =>
    list.length ? `<p class="muted small flow-head">${esc(title)}</p>${flowList(l, list.slice(0, 5), p, iso)}` : '';
  const body = section(`${txt.out}: biggest ${txt.verbOut}`, out) + section(`${txt.in}: biggest ${txt.verbIn}`, inn);
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small">${esc(l.flowYear ?? l.data.latestYear)}</span></h3>
    ${v ? `<p class="big" style="--accent:${l.color(v[0])}">${esc(l.format(v[0]))} <span class="unit">${esc(l.def.format ? '' : l.def.unit + ' ')}${esc(txt.valueNoun)}${v[1] !== (l.flowYear ?? v[1]) ? ` (${esc(v[1])})` : ''}</span></p>` : ''}
    ${body || '<p class="muted">No recorded flows for this country.</p>'}
    ${srcLine(l)}
  </section>`;
}

/** Rows of flows. With `iso`, each row names the partner; without, "From → To". */
function flowList(l: LoadedLayer, list: Flow[], p: SidebarProps, iso: string | null): string {
  if (!list.length) return '';
  const max = list[0].value || 1;
  return `<ol class="toplist flowlist">${list
    .map((f) => {
      const other = iso ? (f.from === iso ? f.to : f.from) : f.from;
      const label = iso ? esc(p.countryName(other)) : `${esc(p.countryName(f.from))} <span class="arrow">→</span> ${esc(p.countryName(f.to))}`;
      return `<li><button data-iso="${esc(other)}">
        <span class="tl-name">${label}</span>
        <span class="tl-bar"><span style="width:${Math.max(4, (f.value / max) * 100)}%;background:${l.color(f.value)}"></span></span>
        <span class="tl-val">${esc(l.format(f.value))}</span></button></li>`;
    })
    .join('')}</ol>`;
}

// ---------- Headline strip (phone peek view) ----------
// One small tile per layer with its headline number, so the globe can fill the screen while the numbers stay in view.

function strip(layers: LoadedLayer[], iso: string | null, p: SidebarProps): string {
  if (!layers.length) return '';
  return `<div class="strip" role="list">${layers.map((l) => stripItem(l, iso, p)).join('')}</div>`;
}

function stripItem(l: LoadedLayer, iso: string | null, p: SidebarProps): string {
  let value = '–';
  let note = '';
  let color = 'var(--text)';
  if (l.data.events) {
    const ev = iso ? l.data.events.filter((x) => x.iso === iso) : l.data.events;
    value = String(ev.length);
    note = ev.length === 1 ? l.def.events?.nounOne ?? 'event' : l.def.events?.noun ?? 'events';
    if (ev[0]) color = l.color(ev[0].value);
  } else if (l.flows) {
    const year = l.flowYear ?? l.data.latestYear;
    if (iso) {
      const v = l.data.values[iso];
      if (v) { value = l.format(v[0]); color = l.color(v[0]); }
      note = l.def.flowText?.valueNoun ?? '';
    } else {
      const total = l.data.flows?.totals?.[String(year)];
      if (total) value = l.format(total);
      note = l.def.flowText?.totalNoun ?? '';
    }
  } else if (iso) {
    const v = l.data.values[iso];
    if (v) {
      value = l.format(v[0]);
      color = l.color(v[0]);
      const r = l.rank.get(iso);
      note = r ? `#${r} of ${l.ranked.length}` : '';
    } else note = 'no data';
  } else {
    const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
    if (l.def.showTotal) {
      value = l.format(list.reduce((s, r) => s + r.value, 0));
      note = 'worldwide';
    } else if (list[0]) {
      value = l.format(list[0].value);
      color = l.color(list[0].value);
      note = `highest: ${p.countryName(list[0].iso)}`;
    }
  }
  return `<button class="strip-item" role="listitem" data-layer="${esc(l.def.id)}">
    <span class="si-name">${esc(l.def.shortName)}</span>
    <span class="si-val" style="--accent:${color}">${esc(value)}</span>
    <span class="si-note">${esc(note)}</span>
  </button>`;
}

/** Source and data year on each card (shown on phones, where the legends hide while the sheet is open). */
function srcLine(l: LoadedLayer): string {
  const src = l.data.source;
  const when = l.data.events ? 'live' : String(l.flowYear ?? l.data.latestYear);
  return `<p class="card-src">Source: <a href="${esc(src.url || l.def.source.url)}" target="_blank" rel="noopener">${esc(src.name || l.def.source.name)}</a> · ${esc(when)}</p>`;
}
