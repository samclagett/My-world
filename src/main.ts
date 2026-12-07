import './styles.css';
import { geoContains } from 'd3-geo';
import { GlobeEngine, type CountryFeature, type Place } from './globe/engine';
import { getQualitySetting, guessQuality, setQualitySetting, watchFrameRate, type Quality, type QualitySetting } from './globe/performance';
import { LAYERS, LAYERS_BY_ID } from './layers/registry';
import { dataUrl, loadLayer } from './layers/data';
import type { LoadedLayer } from './layers/types';
import { renderLayerMenu, createMenuHost } from './ui/layer-menu';
import { renderLegends } from './ui/legend';
import { renderSidebar } from './ui/sidebar';
import { el, isPhone } from './ui/dom';
import { toast } from './ui/toast';
import { viewStore, type SavedView, type ViewState } from './features/saved-views';
import { readHash, writeHash } from './features/url-state';

const DEFAULT_LAYERS = ['co2-per-capita', 'conflict-deaths'];

// ---------- State ----------
const state = {
  active: [] as string[], // bottom first, top last
  loading: new Set<string>(),
  loaded: new Map<string, LoadedLayer>(),
  selected: null as string | null,
  focus: null as string | null,
  menuOpen: !isPhone() && innerWidth > 1100,
  qualitySetting: getQualitySetting() as QualitySetting,
  savedViews: [] as SavedView[],
};

// ---------- Layout ----------
const app = document.getElementById('app')!;
const topbar = el('header', 'topbar', `
  <div class="brand"><span class="logo"></span><span>My World</span></div>
  <div class="actions">
    <button class="btn ghost layers-btn" aria-label="Layers"><span class="layers-ico"></span> Layers <span class="count"></span></button>
    <button class="icon-btn home-btn" aria-label="Zoom out to the whole world" title="Whole world">◎</button>
  </div>`);
const menu = createMenuHost();
const sidebar = el('aside', 'panel sidebar');
const legends = el('div', 'legends');
app.append(topbar, menu, sidebar, legends);

// ---------- Globe ----------
const initialQuality: Quality = state.qualitySetting === 'auto' ? guessQuality() : state.qualitySetting;
const engine = new GlobeEngine(
  document.getElementById('globe')!,
  {
    onCountryClick: (iso) => selectCountry(iso),
    onBackgroundClick: () => { if (state.selected) selectCountry(null); },
    onViewChange: (pov) => onViewChange(pov),
  },
  initialQuality,
);

function onViewChange(pov: { lat: number; lng: number; altitude: number }) {
  writeHash(currentView());
  if (state.selected) return;
  // Zoom ladder, step 1: zoomed in close → the sidebar shows the country in the middle of the screen.
  let focus: string | null = null;
  if (pov.altitude < 1.15) {
    const hit = engine.allShapes().find((f) => geoContains(f, [pov.lng, pov.lat]));
    focus = hit?.properties.iso ?? null;
  }
  if (focus !== state.focus) {
    state.focus = focus;
    renderSide();
  }
}

// ---------- Actions ----------
async function setActive(ids: string[]) {
  ids = ids.filter((id) => LAYERS_BY_ID.has(id));
  state.active = ids;
  for (const id of ids) {
    if (state.loaded.has(id) || state.loading.has(id)) continue;
    state.loading.add(id);
    loadLayer(LAYERS_BY_ID.get(id)!)
      .then((l) => state.loaded.set(id, l))
      .catch((err) => {
        console.error(err);
        toast(`Couldn't load “${LAYERS_BY_ID.get(id)!.name}”. The data may not have been fetched yet.`);
        state.active = state.active.filter((a) => a !== id);
      })
      .finally(() => { state.loading.delete(id); renderAll(); });
  }
  renderAll();
}

function toggleLayer(id: string) {
  if (state.active.includes(id)) setActive(state.active.filter((a) => a !== id));
  else setActive([...state.active, id]);
}

function bringToTop(id: string) {
  setActive([...state.active.filter((a) => a !== id), id]);
}

function selectCountry(iso: string | null) {
  state.selected = iso;
  state.focus = null;
  engine.select(iso);
  if (iso && isPhone()) state.menuOpen = false;
  if (!iso) sidebar.classList.remove('expanded');
  renderAll();
  writeHash(currentView());
}

function currentView(): ViewState {
  return { layers: state.active, country: state.selected, pov: engine.pointOfView() };
}

function applyView(v: Partial<ViewState>) {
  if (v.layers) setActive(v.layers);
  if (v.country !== undefined) {
    state.selected = v.country && engine.country(v.country) ? v.country : null;
    engine.select(state.selected, false);
  }
  if (v.pov) engine.flyTo(v.pov.lat, v.pov.lng, v.pov.altitude, 1200);
  else if (state.selected) {
    const c = engine.country(state.selected)!;
    engine.flyTo(c.lat, c.lng);
  }
  renderAll();
}

function setQuality(q: QualitySetting) {
  state.qualitySetting = q;
  setQualitySetting(q);
  engine.applyQuality(q === 'auto' ? guessQuality() : q);
  renderMenu();
}

// ---------- Rendering ----------
function activeLoaded(): LoadedLayer[] {
  return state.active.map((id) => state.loaded.get(id)).filter((l): l is LoadedLayer => !!l);
}

function renderMenu() {
  menu.classList.toggle('open', state.menuOpen);
  document.body.classList.toggle('menu-open', state.menuOpen);
  renderLayerMenu(menu, {
    active: state.active,
    loading: state.loading,
    loaded: state.loaded,
    quality: state.qualitySetting,
    savedViews: state.savedViews,
    storeKind: viewStore.kind,
    onToggle: toggleLayer,
    onQuality: setQuality,
    onSaveView: async (name) => {
      await viewStore.save(name || `View ${state.savedViews.length + 1}`, currentView());
      state.savedViews = await viewStore.list();
      toast('View saved');
      renderMenu();
    },
    onOpenView: (v) => { applyView(v.state); if (isPhone()) { state.menuOpen = false; renderMenu(); } },
    onDeleteView: async (v) => { await viewStore.remove(v.id); state.savedViews = await viewStore.list(); renderMenu(); },
    onClose: () => { state.menuOpen = false; renderMenu(); },
  });
  const n = state.active.length;
  topbar.querySelector('.count')!.textContent = n ? String(n) : '';
}

function renderSide() {
  const layers = activeLoaded();
  const iso = state.selected ?? state.focus;
  renderSidebar(sidebar, {
    layers,
    inactive: LAYERS.filter((l) => !state.active.includes(l.id)),
    country: iso ? engine.country(iso) ?? null : null,
    mode: state.selected ? 'selected' : state.focus ? 'focus' : 'world',
    countryName: (i) => engine.country(i)?.name ?? i,
    onSelect: (i) => selectCountry(i),
    onClose: () => selectCountry(null),
    onAddLayer: (id) => toggleLayer(id),
    onOpenMenu: () => { state.menuOpen = true; renderMenu(); },
  });
}

function renderAll() {
  const layers = activeLoaded();
  engine.setLayers(layers);
  renderMenu();
  renderSide();
  renderLegends(legends, {
    layers,
    styleOf: (id) => engine.styleOf(id),
    onRemove: (id) => toggleLayer(id),
    onBringToTop: bringToTop,
  });
  document.body.dataset.layers = String(layers.length);
}

topbar.querySelector('.layers-btn')!.addEventListener('click', () => { state.menuOpen = !state.menuOpen; renderMenu(); });
topbar.querySelector('.home-btn')!.addEventListener('click', () => {
  selectCountry(null);
  const pov = engine.pointOfView();
  engine.flyTo(pov.lat * 0.3, pov.lng, isPhone() ? 3.3 : 2.4, 1200);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') selectCountry(null); });

// ---------- Boot ----------
async function boot() {
  const [geo, places] = await Promise.all([
    fetch(dataUrl('geo/countries.json')).then((r) => r.json() as Promise<{ features: CountryFeature[] }>),
    fetch(dataUrl('geo/places.json')).then((r) => r.json() as Promise<{ places: Record<string, Omit<Place, 'iso'>> }>),
  ]);
  engine.setCountries(geo.features, places.places);

  const fromUrl = readHash();
  state.savedViews = await viewStore.list();
  applyView({ layers: fromUrl.layers ?? DEFAULT_LAYERS, country: fromUrl.country ?? null, pov: fromUrl.pov });

  document.getElementById('boot')?.classList.add('done');
  setTimeout(() => document.getElementById('boot')?.remove(), 900);

  // Auto performance mode: if the frame rate struggles at full quality, drop to battery saver.
  if (state.qualitySetting === 'auto' && engine.getQuality() === 'high') {
    watchFrameRate(() => {
      engine.applyQuality('low');
      toast('Switched to battery saver for smoother motion. Change it in Layers → Visual quality.');
    });
  }
}

boot().catch((err) => {
  console.error(err);
  document.getElementById('boot')!.innerHTML = '<p>Sorry, the globe could not load. Please refresh.</p>';
});
