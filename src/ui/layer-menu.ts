import { DISPLAY_STYLES, type DisplayStyle } from '../layers/display';
// The layer menu: a compact list of layer names grouped by W2GAFA category (tap a name to turn it on),
// a search box, saved views and settings. Descriptions and sources live in each layer's detail view.
import { layersByCategory } from '../layers/registry';
import type { LayerDefinition, LoadedLayer } from '../layers/types';
import type { QualitySetting } from '../globe/performance';
import type { SavedView } from '../features/saved-views';
import { el, esc } from './dom';
import { TOURS, tourList } from '../features/tours';

export interface LayerMenuProps {
  active: string[];
  loading: Set<string>;
  loaded: Map<string, LoadedLayer>;
  quality: QualitySetting;
  savedViews: SavedView[];
  storeKind: string;
  estimates: boolean;
  zoomLabels: boolean;
  look: 'infographic' | 'realistic';
  onLook: (look: 'infographic' | 'realistic') => void;
  display: DisplayStyle;
  onDisplay: (d: DisplayStyle) => void;
  onTour: (id: string) => void;
  onToggle: (id: string) => void;
  onQuality: (q: QualitySetting) => void;
  onSetting: (key: 'estimates' | 'zoomLabels', on: boolean) => void;
  onSaveView: (name: string) => void;
  onOpenView: (v: SavedView) => void;
  onDeleteView: (v: SavedView) => void;
  onClose: () => void;
}

// Which groups are open, remembered across redraws. Groups with a layer on start open.
const openGroups = new Set<string>();
const closedGroups = new Set<string>();
let query = '';

export function renderLayerMenu(host: HTMLElement, p: LayerMenuProps) {
  const groups = layersByCategory();
  const withLayers = groups.filter((g) => g.layers.length);
  const comingSoon = groups.filter((g) => !g.layers.length);
  const isOpen = (id: string, hasOn: boolean) => openGroups.has(id) || (hasOn && !closedGroups.has(id));
  const pill = (l: LayerDefinition, color: string) => {
    const on = p.active.includes(l.id);
    return `<button class="pill${on ? ' on' : ''}${p.loading.has(l.id) ? ' loading' : ''}" style="--cat:${color}" data-id="${esc(l.id)}" aria-pressed="${on}" title="${esc(l.name)}" data-q="${esc((l.name + ' ' + l.shortName + ' ' + l.description).toLowerCase())}">${esc(l.shortName)}</button>`;
  };
  const scrollTop = host.querySelector('.panel-body')?.scrollTop ?? 0;

  host.innerHTML = `
    <header class="panel-head">
      <div>
        <h2>Layers</h2>
        <p class="muted">${p.active.length ? `${p.active.length} on · tap a name to turn it on or off` : 'Tap a name to put it on the globe'}</p>
      </div>
      <button class="icon-btn close-menu" aria-label="Close layers">✕</button>
    </header>
    <div class="panel-body">
      <div class="seg look-seg" role="radiogroup" aria-label="Globe look">
        <button role="radio" aria-checked="${p.look === 'infographic'}" class="${p.look === 'infographic' ? 'on' : ''}" data-look="infographic">◐ Infographic</button>
        <button role="radio" aria-checked="${p.look === 'realistic'}" class="${p.look === 'realistic' ? 'on' : ''}" data-look="realistic">🛰 Realistic</button>
      </div>
      <details class="grp sub tours-grp" data-cat="_tours"${openGroups.has('_tours') ? ' open' : ''}>
        <summary><span class="g-name">▶ Guided tours</span><span class="g-count">${TOURS.length}</span></summary>
        ${tourList()}
      </details>
      <input class="menu-search" type="search" placeholder="Search ${withLayers.reduce((n, g) => n + g.layers.length, 0)} layers" value="${esc(query)}" autocomplete="off" />
      ${withLayers
        .map((g) => {
          const on = g.layers.filter((l) => p.active.includes(l.id)).length;
          return `<details class="grp" data-cat="${g.category.id}" style="--cat:${g.category.color}"${isOpen(g.category.id, on > 0) || query ? ' open' : ''}>
            <summary><span class="dot"></span><span class="g-name">${esc(g.category.name)}</span><span class="g-count">${on ? `<b>${on} on</b> · ` : ''}${g.layers.length}</span></summary>
            <div class="pills">${g.layers.map((l) => pill(l, g.category.color)).join('')}</div>
          </details>`;
        })
        .join('')}
      <p class="small muted soon-line">Coming soon: ${comingSoon.map((g) => esc(g.category.name)).join(', ')}.</p>
      <p class="small muted">Each layer’s description, source and best and worst countries are in its card: tap its name in the panel or legend.</p>

      <details class="grp sub" data-cat="_views"${openGroups.has('_views') ? ' open' : ''}>
        <summary><span class="g-name">Saved views</span><span class="g-count">${p.savedViews.length || ''}</span></summary>
        <p class="muted small">Stored on ${esc(p.storeKind)}. Every view also has its own link in the address bar.</p>
        <form class="save-form">
          <input name="name" placeholder="Name this view" maxlength="80" autocomplete="off" />
          <button type="submit" class="btn">Save</button>
        </form>
        <ul class="view-list">
          ${p.savedViews
            .map(
              (v) => `<li><button class="link open-view" data-id="${esc(v.id)}">${esc(v.name)}</button>
                <button class="icon-btn small del-view" data-id="${esc(v.id)}" aria-label="Delete ${esc(v.name)}">✕</button></li>`,
            )
            .join('')}
        </ul>
      </details>

      <details class="grp sub" data-cat="_settings"${openGroups.has('_settings') ? ' open' : ''}>
        <summary><span class="g-name">Settings</span></summary>
        <p class="set-label">Show numbers as</p>
        <div class="seg disp-seg" role="radiogroup" aria-label="How the numbers are drawn">
          ${DISPLAY_STYLES.map((d) => `<button role="radio" aria-checked="${p.display === d.id}" class="${p.display === d.id ? 'on' : ''}" data-display="${d.id}">${d.label}</button>`).join('')}
        </div>
        <p class="muted small">${DISPLAY_STYLES.find((d) => d.id === p.display)?.hint ?? ''}</p>
        <p class="set-label">Visual quality</p>
        <div class="seg q-seg" role="radiogroup">
          ${(['auto', 'high', 'low'] as const)
            .map(
              (q) => `<button role="radio" aria-checked="${p.quality === q}" class="${p.quality === q ? 'on' : ''}" data-q="${q}">${
                q === 'auto' ? 'Auto' : q === 'high' ? 'Full glow' : 'Battery saver'
              }</button>`,
            )
            .join('')}
        </div>
        <p class="muted small">Auto turns off the heavier effects on phones and slower devices.</p>
        <label class="set-row"><input type="checkbox" data-set="estimates"${p.estimates ? ' checked' : ''}/> <span>Fill gaps with estimates <span class="muted small">(faded, marked ≈)</span></span></label>
        <label class="set-row"><input type="checkbox" data-set="zoomLabels"${p.zoomLabels ? ' checked' : ''}/> <span>Show every country’s number when zoomed in</span></label>
      </details>
    </div>`;

  const body = host.querySelector<HTMLElement>('.panel-body')!;
  body.scrollTop = scrollTop;
  host.querySelector('.close-menu')!.addEventListener('click', p.onClose);
  host.querySelectorAll<HTMLButtonElement>('.pill').forEach((b) => b.addEventListener('click', () => p.onToggle(b.dataset.id!)));
  host.querySelectorAll<HTMLButtonElement>('.look-seg button').forEach((b) => b.addEventListener('click', () => p.onLook(b.dataset.look as 'infographic' | 'realistic')));
  host.querySelectorAll<HTMLButtonElement>('.tour-pick').forEach((b) => b.addEventListener('click', () => p.onTour(b.dataset.id!)));
  host.querySelectorAll<HTMLButtonElement>('.q-seg button').forEach((b) => b.addEventListener('click', () => p.onQuality(b.dataset.q as QualitySetting)));
  host.querySelectorAll<HTMLButtonElement>('.disp-seg button').forEach((b) => b.addEventListener('click', () => p.onDisplay(b.dataset.display as DisplayStyle)));
  host.querySelectorAll<HTMLInputElement>('[data-set]').forEach((i) => i.addEventListener('change', () => p.onSetting(i.dataset.set as 'estimates' | 'zoomLabels', i.checked)));
  host.querySelectorAll<HTMLDetailsElement>('details.grp').forEach((d) =>
    d.addEventListener('toggle', () => {
      if (query) return;
      const id = d.dataset.cat!;
      if (d.open) { openGroups.add(id); closedGroups.delete(id); } else { openGroups.delete(id); closedGroups.add(id); }
    }),
  );
  const search = host.querySelector<HTMLInputElement>('.menu-search')!;
  const filter = () => {
    query = search.value.trim().toLowerCase();
    host.querySelectorAll<HTMLDetailsElement>('details.grp:not(.sub)').forEach((d) => {
      let any = false;
      d.querySelectorAll<HTMLElement>('.pill').forEach((pl) => {
        const hit = !query || pl.dataset.q!.includes(query) || d.querySelector('.g-name')!.textContent!.toLowerCase().includes(query);
        pl.hidden = !hit;
        any ||= hit;
      });
      d.hidden = !any;
      if (query) d.open = true;
    });
  };
  search.addEventListener('input', filter);
  if (query) filter();
  const form = host.querySelector<HTMLFormElement>('.save-form')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = form.elements.namedItem('name') as HTMLInputElement;
    p.onSaveView(input.value);
    input.value = '';
  });
  const byId = new Map(p.savedViews.map((v) => [v.id, v]));
  host.querySelectorAll<HTMLButtonElement>('.open-view').forEach((b) => b.addEventListener('click', () => p.onOpenView(byId.get(b.dataset.id!)!)));
  host.querySelectorAll<HTMLButtonElement>('.del-view').forEach((b) => b.addEventListener('click', () => p.onDeleteView(byId.get(b.dataset.id!)!)));
}

export function createMenuHost() {
  return el('aside', 'panel menu');
}
