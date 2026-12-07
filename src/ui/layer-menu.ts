// The layer menu: every layer grouped by W2GAFA category, plus saved views and visual quality.
import { layersByCategory } from '../layers/registry';
import type { LoadedLayer } from '../layers/types';
import type { QualitySetting } from '../globe/performance';
import type { SavedView } from '../features/saved-views';
import { el, esc } from './dom';

export interface LayerMenuProps {
  active: string[];
  loading: Set<string>;
  loaded: Map<string, LoadedLayer>;
  quality: QualitySetting;
  savedViews: SavedView[];
  storeKind: string;
  onToggle: (id: string) => void;
  onQuality: (q: QualitySetting) => void;
  onSaveView: (name: string) => void;
  onOpenView: (v: SavedView) => void;
  onDeleteView: (v: SavedView) => void;
  onClose: () => void;
}

export function renderLayerMenu(host: HTMLElement, p: LayerMenuProps) {
  const groups = layersByCategory();
  const withLayers = groups.filter((g) => g.layers.length);
  const comingSoon = groups.filter((g) => !g.layers.length);

  host.innerHTML = `
    <header class="panel-head">
      <div>
        <h2>Layers</h2>
        <p class="muted">${p.active.length ? `${p.active.length} on · stack as many as you like` : 'Turn on one or more'}</p>
      </div>
      <button class="icon-btn close-menu" aria-label="Close layers">✕</button>
    </header>
    <div class="panel-body">
      ${withLayers
        .map(
          (g) => `
        <section class="cat" style="--cat:${g.category.color}">
          <h3><span class="dot"></span>${esc(g.category.name)}</h3>
          ${g.layers
            .map((l) => {
              const on = p.active.includes(l.id);
              const loaded = p.loaded.get(l.id);
              const year = loaded ? ` · ${loaded.data.latestYear}` : '';
              return `<button class="layer-toggle${on ? ' on' : ''}${p.loading.has(l.id) ? ' loading' : ''}" data-id="${esc(l.id)}" aria-pressed="${on}">
                <span class="switch" aria-hidden="true"></span>
                <span class="lt-text"><span class="lt-name">${esc(l.name)}</span>
                <span class="lt-src">${esc(shortSource(l.source.name))}${year}</span></span>
              </button>`;
            })
            .join('')}
        </section>`,
        )
        .join('')}
      <section class="cat soon">
        <h3>Coming soon</h3>
        <div class="chips">${comingSoon.map((g) => `<span class="chip" style="--cat:${g.category.color}"><span class="dot"></span>${esc(g.category.name)}</span>`).join('')}</div>
      </section>

      <section class="cat views">
        <h3>Saved views <span class="muted small">(stored on ${esc(p.storeKind)})</span></h3>
        <form class="save-form">
          <input name="name" placeholder="Name this view" maxlength="80" autocomplete="off" />
          <button type="submit" class="btn">Save</button>
        </form>
        <ul class="view-list">
          ${p.savedViews.length ? '' : '<li class="muted small">No saved views yet. Every view also has its own link in the address bar.</li>'}
          ${p.savedViews
            .map(
              (v) => `<li><button class="link open-view" data-id="${esc(v.id)}">${esc(v.name)}</button>
                <button class="icon-btn small del-view" data-id="${esc(v.id)}" aria-label="Delete ${esc(v.name)}">✕</button></li>`,
            )
            .join('')}
        </ul>
      </section>

      <section class="cat quality">
        <h3>Visual quality</h3>
        <div class="seg" role="radiogroup">
          ${(['auto', 'high', 'low'] as const)
            .map(
              (q) => `<button role="radio" aria-checked="${p.quality === q}" class="${p.quality === q ? 'on' : ''}" data-q="${q}">${
                q === 'auto' ? 'Auto' : q === 'high' ? 'Full glow' : 'Battery saver'
              }</button>`,
            )
            .join('')}
        </div>
        <p class="muted small">Auto turns off the heavier effects on phones and slower devices.</p>
      </section>
    </div>`;

  host.querySelector('.close-menu')!.addEventListener('click', p.onClose);
  host.querySelectorAll<HTMLButtonElement>('.layer-toggle').forEach((b) => b.addEventListener('click', () => p.onToggle(b.dataset.id!)));
  host.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.addEventListener('click', () => p.onQuality(b.dataset.q as QualitySetting)));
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

function shortSource(name: string) {
  return name.replace(/, via Our World in Data$/, ' via OWID').replace(/ \(UCDP\)/, '').replace('Uppsala Conflict Data Program', 'UCDP');
}

export function createMenuHost() {
  return el('aside', 'panel menu');
}
