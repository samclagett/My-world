// The slim sidebar. Shows the world's highest values when zoomed out, and fills with a country's
// numbers when you tap it (or zoom in on it).
import { worldRegionOf, type LoadedLayer } from '../layers/types';
import type { EventPoint, Flow, LayerDefinition } from '../layers/types';
import type { Place } from '../globe/engine';
import { esc } from './dom';
import { endsHtml, whyHtml, type GuideContext } from '../features/guide';
import { BAND_NAMES, bandOf } from '../layers/rank';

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
  /** A layer's history chart, and whether its number stands in for the card's own headline. */
  history: (id: string) => { html: string; headline: boolean };
  /** Extra cards after the layer cards (the why links). */
  extra?: string;
  /** Shown above the layer cards in the world overview (your topics). */
  intro?: string;
  /** Header for the overview (the zoom ladder's region step changes it). */
  heading?: { eyebrow: string; title: string };
  /** A layer's detail view (replaces everything else). */
  detail?: { eyebrow: string; title: string; body: string };
  /** For the best/worst guide on each card. */
  guide: GuideContext;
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
  // While a history chart is being dragged, everything around it updates but the chart itself stays put,
  // because replacing it would drop the finger that's on it.
  const live = host.querySelector<HTMLElement>('.hist.scrubbing');
  if (live) {
    const next = document.createElement('aside');
    draw(next, p);
    patchAround(host, next, live);
    return;
  }
  // The same view redrawn (a new year, a setting): keep the scroll position and skip the entrance animations.
  const key = [p.view, p.country?.iso, p.mode, p.detail?.title, p.heading?.title, p.compare && p.compare !== 'picking' ? p.compare.iso : p.compare].join('|');
  const same = host.dataset.key === key;
  const scroll = same ? host.querySelector('.panel-body')?.scrollTop ?? 0 : 0;
  host.dataset.key = key;
  host.classList.toggle('steady', same);
  draw(host, p);
  if (scroll) host.querySelector('.panel-body')!.scrollTop = scroll;
}

/** Swap in the new cards from `next`, leaving the chart that's being dragged where it is. */
function patchAround(host: HTMLElement, next: HTMLElement, live: HTMLElement) {
  const now = [...(host.querySelector('.panel-body')?.children ?? [])];
  const then = [...(next.querySelector('.panel-body')?.children ?? [])];
  if (now.length !== then.length) return;
  now.forEach((card, i) => {
    if (!card.contains(live)) { card.replaceWith(then[i]); return; }
    const twin = then[i].querySelector('.hist');
    if (live.parentElement !== card || twin?.parentElement !== then[i]) return;
    for (const c of [...card.children]) if (c !== live) c.remove();
    const kids = [...then[i].children];
    const at = kids.indexOf(twin);
    live.before(...kids.slice(0, at));
    live.after(...kids.slice(at + 1));
  });
}

function draw(host: HTMLElement, p: SidebarProps) {
  const top = [...p.layers].reverse();
  host.classList.toggle('has-country', !!p.country);
  host.dataset.view = p.country && p.compare && p.compare !== 'picking' ? 'compare' : p.view;
  const tabs = `<nav class="seg tabs" aria-label="Views">${VIEWS.map((v) => `<button data-view="${v.id}" class="${v.id === p.view ? 'on' : ''}">${v.label}</button>`).join('')}</nav>`;
  const stripHtml = p.view === 'layers' ? strip(top, p.country?.iso ?? null, p) : '';

  if (p.detail) {
    host.dataset.view = 'detail';
    host.innerHTML = `
      <div class="grabber" aria-hidden="true"></div>
      <header class="panel-head">
        <div><p class="eyebrow">${esc(p.detail.eyebrow)}</p><h2>${esc(p.detail.title)}</h2></div>
        <div class="head-btns"><button class="icon-btn sheet-toggle" aria-label="Show more">⌃</button>
        <button class="icon-btn" data-action="detail-close" aria-label="Back">✕</button></div>
      </header>
      <div class="panel-body">${p.detail.body}</div>`;
  } else if (p.country && p.compare && p.compare !== 'picking') {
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
        <div><p class="eyebrow">${esc(p.heading?.eyebrow ?? 'Overview')}</p><h2>${esc(p.heading?.title ?? 'The world')}</h2>
        <p class="muted">Tap a country, or zoom in, to see its numbers.</p></div>
        <button class="icon-btn sheet-toggle" aria-label="Show more">⌃</button>
      </header>
      ${tabs}
      ${stripHtml}
      <div class="panel-body">
        ${p.body ?? (p.intro ?? '') + (top.length ? top.map((l) => worldCard(l, p)).join('') + (p.extra ?? '') : p.intro?.includes('topics-card') ? '' : `<div class="empty"><p>No layers on.</p><button class="btn open-menu">Choose layers</button></div>`)}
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

/** A card's title: the layer name opens its detail view. */
function cardTitle(l: LoadedLayer, extra: string): string {
  return `<h3><button class="card-title" data-action="detail" data-id="${esc(l.def.id)}">${esc(l.def.shortName)} <span class="info" aria-hidden="true">ⓘ</span></button> ${extra}</h3>`;
}

function worldCard(l: LoadedLayer, p: SidebarProps): string {
  if (l.data.events) return eventsWorldCard(l, p);
  if (l.flows) return flowsWorldCard(l, p);
  const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
  const total = l.def.showTotal ? list.reduce((s, r) => s + r.value, 0) : null;
  const est = l.estimates ? Object.keys(l.estimates).length : 0;
  const hist = p.history(l.def.id);
  return `<section class="card" data-layer="${esc(l.def.id)}">
    ${cardTitle(l, hist.headline ? '' : `<span class="muted small">${esc(l.data.latestYear)}</span>`)}
    ${hist.html}
    ${total !== null && !hist.headline ? `<p class="big">${esc(l.format(total))} <span class="unit">${esc(l.def.unit)} worldwide in ${list.length} countries</span></p>` : ''}
    ${endsHtml(l, p.guide, 3)}
    ${whyHtml(l, p.guide, 1)}
    <p class="card-foot"><button class="link small" data-action="detail" data-id="${esc(l.def.id)}">${l.data.regions ? 'About these estimates, sources' : 'Full ranking, sources'}${est ? ` and ${est} estimates` : ''} ›</button></p>
    ${srcLine(l)}
  </section>`;
}

/** Where a country sits among all countries: a dot on the layer's colour bar, from lowest to highest. */
function positionBar(l: LoadedLayer, value: number, estimate = false): string {
  const asc = l.ranked.map((r) => r.value);
  const n = asc.length;
  if (n < 5) return '';
  let below = 0;
  for (const v of asc) if (v < value) below++;
  const pos = (below / Math.max(1, n - 1)) * 100;
  const stops = l.bands
    ? l.bands.map((_, i) => `${l.def.scale.palette((i + 0.5) / l.bands!.length)} ${(i / l.bands!.length) * 100}% ${((i + 1) / l.bands!.length) * 100}%`).join(',')
    : Array.from({ length: 7 }, (_, i) => l.def.scale.palette(i / 6)).join(',');
  const lowGood = l.def.higherIsBetter === false;
  const ends = l.def.higherIsBetter === undefined ? ['lowest', 'highest'] : lowGood ? ['best', 'worst'] : ['worst', 'best'];
  return `<div class="pos${estimate ? ' est' : ''}" title="Where it sits among ${n} countries">
    <div class="pos-bar" style="background:linear-gradient(90deg,${stops})"><span class="pos-dot" style="left:${Math.min(100, Math.max(0, pos)).toFixed(1)}%"></span></div>
    <div class="pos-ends"><span>${ends[0]}</span><span>${n} countries, lowest to highest</span><span>${ends[1]}</span></div>
  </div>`;
}

function countryCard(l: LoadedLayer, iso: string, p: SidebarProps): string {
  if (l.data.events) return eventsCountryCard(l, iso, p);
  if (l.flows) return flowsCountryCard(l, iso, p);
  const v = l.data.values[iso];
  const hist = p.history(l.def.id);
  if (!v) {
    const e = l.estimates?.[iso];
    if (e) {
      return `<section class="card est-card" data-layer="${esc(l.def.id)}">
        ${cardTitle(l, '<span class="est-tag">≈ estimate</span>')}
        ${hist.headline ? hist.html : ''}
        <p class="big" style="--accent:transparent">≈ ${esc(l.format(e.value))} <span class="unit">${esc(l.def.unit)}</span></p>
        <p class="meta">${hist.headline ? 'No data around this year.' : 'No data for this country.'} ${e.method === 'similar'
          ? `Best estimate: the typical value in the ${e.n} countries most like it on income and child mortality`
          : `Best estimate: the typical value in ${e.n} other countries in ${esc(e.region)}`} (${e.year}): ${e.basis.slice(0, 5).map((b) => esc(p.countryName(b))).join(', ')}${e.basis.length > 5 ? '…' : ''}.</p>
        ${positionBar(l, e.value, true)}
        ${hist.headline ? '' : hist.html}
        ${srcLine(l)}
      </section>`;
    }
    return `<section class="card" data-layer="${esc(l.def.id)}">${cardTitle(l, '')}${hist.headline ? '' : '<p class="muted">No data for this country.</p>'}${hist.html}${hist.html ? srcLine(l) : ''}</section>`;
  }
  const [value, year] = v;
  const reg = worldRegionOf(l, iso);
  if (reg) {
    return `<section class="card" data-layer="${esc(l.def.id)}">
      ${cardTitle(l, '<span class="est-tag">≈ region estimate</span>')}
      <p class="big" style="--accent:${l.color(value)}">≈ ${esc(l.format(value))} <span class="unit">${esc(l.def.unit)}</span></p>
      <p class="meta">This is the estimate for all of ${esc(reg.name)} (${esc(year)}), not for ${esc(p.countryName(iso))} itself. This source has no separate number for each country.</p>
      ${endsHtml(l, p.guide)}
      ${srcLine(l)}
    </section>`;
  }
  const rank = l.rank.get(iso);
  const n = l.ranked.length;
  const color = l.color(value);
  const band = l.bands ? ` · ${BAND_NAMES[bandOf(l.bands, value)].toLowerCase()}` : '';
  return `<section class="card" data-layer="${esc(l.def.id)}">
    ${cardTitle(l, '')}
    ${hist.html}
    ${hist.headline ? '' : `<p class="big" style="--accent:${color}">${esc(l.format(value))} <span class="unit">${esc(l.def.unit)}</span></p>
    <p class="meta">${rank ? `<span class="rank">#${rank} of ${n}</span> highest${band}` : ''} · ${esc(year)}</p>`}
    ${positionBar(l, value)}
    ${srcLine(l)}
  </section>`;
}

// ---------- Event layers (earthquakes, disaster alerts) ----------

function eventsWorldCard(l: LoadedLayer, p: SidebarProps): string {
  const ev = l.data.events!;
  const e = l.def.events;
  return `<section class="card" data-layer="${esc(l.def.id)}">
    ${cardTitle(l, '<span class="muted small live">live</span>')}
    <p class="big">${ev.length} <span class="unit">${esc(ev.length === 1 ? e?.nounOne ?? 'event' : e?.noun ?? 'events')} ${esc(e?.window ?? '')}</span></p>
    ${p.history(l.def.id).html}
    <p class="muted small">${ev.length ? 'Strongest:' : 'Nothing to report right now.'}</p>
    <ol class="eventlist">${ev.slice(0, 5).map((x) => eventRow(l, x)).join('')}</ol>
    ${srcLine(l)}
  </section>`;
}

function eventsCountryCard(l: LoadedLayer, iso: string, p: SidebarProps): string {
  const ev = l.data.events!.filter((x) => x.iso === iso);
  const e = l.def.events;
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small live">live</span></h3>
    ${ev.length
      ? `<p class="big" style="--accent:${l.color(ev[0].value)}">${ev.length} <span class="unit">${esc(ev.length === 1 ? e?.nounOne ?? 'event' : e?.noun ?? 'events')} ${esc(e?.window ?? '')}</span></p>
         <ol class="eventlist">${ev.slice(0, 4).map((x) => eventRow(l, x)).join('')}</ol>`
      : `<p class="muted">None ${esc(e?.window ?? 'right now')}.</p>`}
    ${p.history(l.def.id).html}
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
  const hist = p.history(l.def.id);
  return `<section class="card" data-layer="${esc(l.def.id)}">
    ${cardTitle(l, hist.headline ? '' : `<span class="muted small">${esc(year)}</span>`)}
    ${hist.html}
    ${total && !hist.headline ? `<p class="big">${esc(l.format(total))} <span class="unit">${esc(l.def.flowText?.totalNoun ?? l.def.unit)}</span></p>` : ''}
    <p class="muted small">${flows.length ? 'Biggest flows:' : 'No flows recorded for this year.'}</p>
    ${flowList(l, flows.slice(0, 6), p, null)}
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
  const hist = p.history(l.def.id);
  const body = section(`${txt.out}: biggest ${txt.verbOut}`, out) + section(`${txt.in}: biggest ${txt.verbIn}`, inn);
  return `<section class="card" data-layer="${esc(l.def.id)}">
    <h3>${esc(l.def.shortName)} <span class="muted small">${hist.headline ? '' : esc(l.flowYear ?? l.data.latestYear)}</span></h3>
    ${hist.html}
    ${v && !hist.headline ? `<p class="big" style="--accent:${l.color(v[0])}">${esc(l.format(v[0]))} <span class="unit">${esc(l.def.format ? '' : l.def.unit + ' ')}${esc(txt.valueNoun)}${v[1] !== (l.flowYear ?? v[1]) ? ` (${esc(v[1])})` : ''}</span></p>` : ''}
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
      note = l.data.regions ? `all of ${worldRegionOf(l, iso)?.name ?? 'the region'}` : r ? `#${r} of ${l.ranked.length}` : '';
    } else if (l.estimates?.[iso]) {
      value = '≈' + l.format(l.estimates[iso].value);
      note = 'estimate';
    } else note = 'no data';
  } else {
    const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
    if (l.data.regions) {
      value = `≈ ${l.format(l.data.regions.world.value)}`;
      note = 'world estimate';
    } else if (l.def.showTotal) {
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
