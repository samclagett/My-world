import './styles.css';
import { geoContains } from 'd3-geo';
import { GlobeEngine, type CountryFeature, type Place } from './globe/engine';
import { getQualitySetting, guessQuality, setQualitySetting, watchFrameRate, type Quality, type QualitySetting } from './globe/performance';
import { LAYERS_BY_ID, availableLayers, setAvailableLayers } from './layers/registry';
import { dataUrl, loadLayer } from './layers/data';
import type { LoadedLayer } from './layers/types';
import { atYear, yearRange } from './layers/time';
import { renderLayerMenu, createMenuHost } from './ui/layer-menu';
import { renderLegends } from './ui/legend';
import { renderSidebar, type View } from './ui/sidebar';
import { loadInsights, type Insights } from './features/insights';
import { whySection, whyThreads } from './features/why';
import { progressCountry, progressLayer, progressStats, progressWorld } from './features/progress';
import { loadDoughnut, planetCountry, planetLayer, planetWorld, type DoughnutFile } from './features/planet';
import { compareBody, pickBody } from './features/compare';
import type { Thread } from './globe/engine';
import { createTimeSlider, renderTimeSlider } from './ui/time-slider';
import { el, isPhone } from './ui/dom';
import { toast } from './ui/toast';
import { setupSheet } from './ui/sheet';
import { viewStore, type SavedView, type ViewState } from './features/saved-views';
import { readHash, writeHash } from './features/url-state';
import { byRank } from './layers/rank';
import { DISPLAY_STYLES, applyDisplay, displayTarget, type DisplayStyle } from './layers/display';
import { setPlaceRegions, withEstimates } from './layers/estimates';
import { detailBody } from './features/layer-detail';
import { headlineLayer, loadTopics, saveTopics, topicPicker, topicStrip } from './features/topics';
import { CATEGORIES, type CategoryId } from './layers/categories';
import type { GuideContext } from './features/guide';
import { regionBody } from './features/region';
import { historyModel, type HistoryScope } from './features/history';
import { historyHtml, setupHistoryCharts } from './ui/history-chart';
import { TOURS, tourCard, tourContext, tourList, type Tour } from './features/tours';
import type { City } from './globe/engine';

// Display settings, kept in this browser.
const SETTINGS_KEY = 'myworld.settings';
const savedSettings = (() => {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as { rankMode?: boolean; estimates?: boolean; zoomLabels?: boolean; look?: 'infographic' | 'realistic'; display?: DisplayStyle; displayV?: number }; } catch { return {}; }
})();
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ rankMode: state.rankMode, estimates: state.estimates, zoomLabels: state.zoomLabels, look: state.look, display: state.display, displayV: 2 })); } catch { /* private mode */ }
}
const storedTopics = loadTopics();
// Read the link before the globe starts writing its own view into the address bar.
const fromUrl = readHash();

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
  /** Year on the time slider, or null for the latest data. */
  year: null as number | null,
  playing: false,
  /** Sidebar tab. */
  view: 'layers' as View,
  /** Compare mode: the second country, and whether we're waiting for it to be tapped. */
  compare: null as string | null,
  picking: false,
  /** Progress tab: the measure whose change colours the globe. */
  progressLayer: null as string | null,
  /** Why links: the link whose similar places are threaded on the globe ("from>to"). */
  whyOpen: null as string | null,
  /** Planet tab: the grid square whose countries are listed ("crossed,met"). */
  planetCell: null as string | null,
  insights: null as Insights | null,
  doughnut: null as DoughnutFile | null,
  /** Layer detail view: the layer shown, and whether its full ranking is expanded. */
  detail: null as string | null,
  detailAll: false,
  /** Colour countries by rank (five equal groups) instead of by value. */
  rankMode: savedSettings.rankMode ?? false,
  /** Fill gaps with best estimates (faded, marked ≈). */
  estimates: savedSettings.estimates ?? true,
  /** Label every country's value when zoomed in. */
  zoomLabels: savedSettings.zoomLabels ?? true,
  /** Your topics (null until picked), and whether the picker is open. */
  topics: (storedTopics ?? []) as CategoryId[],
  topicsEditing: storedTopics === null,
  /** Progress tab: show every measure instead of just your topics. */
  progressAll: false,
  /** Zoom ladder, region step: the UN sub-region in the middle of the view. */
  region: null as string | null,
  /** Globe look: dark infographic or satellite. */
  look: (savedSettings.look ?? 'infographic') as 'infographic' | 'realistic',
  /** How the top country layer is drawn: its own look, good/bad colours, spikes, bubbles or numbers. */
  // Good / bad is the default (Sam, 2026-12-24); choices saved before that change are reset once (displayV).
  display: (savedSettings.displayV === 2 && DISPLAY_STYLES.some((d) => d.id === savedSettings.display) ? savedSettings.display : 'traffic') as DisplayStyle,
  /** Guided tour on show: which, which stop, and whether it moves on by itself. */
  tour: null as { tour: Tour; i: number; playing: boolean } | null,
};

// ---------- Layout ----------
const app = document.getElementById('app')!;
const topbar = el('header', 'topbar', `
  <div class="brand"><img class="logo" src="./logo-mark.svg" alt="" /><span>My World</span></div>
  <div class="actions">
    <button class="btn ghost layers-btn" aria-label="Layers"><span class="layers-ico"></span> Layers <span class="count"></span></button>
    <button class="icon-btn home-btn" aria-label="Zoom out to the whole world" title="Whole world">◎</button>
  </div>`);
const menu = createMenuHost();
const sidebar = el('aside', 'panel sidebar');
const legends = el('div', 'legends');
const timebar = createTimeSlider();
// Display style picker: try different ways of drawing the numbers (see layers/display.ts).
const displaybar = el('nav', 'displaybar');
displaybar.setAttribute('aria-label', 'How the numbers are drawn');
displaybar.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-display]');
  if (!b) return;
  state.display = b.dataset.display as DisplayStyle;
  saveSettings();
  renderAll();
  const d = DISPLAY_STYLES.find((x) => x.id === state.display);
  if (d) toast(`${d.label}: ${d.hint}`);
});
app.append(topbar, menu, sidebar, legends, timebar, displaybar);

function renderDisplayBar(layers: LoadedLayer[]) {
  const target = displayTarget(layers);
  displaybar.hidden = !target;
  document.body.classList.toggle('has-displaybar', !!target);
  if (!target) return;
  displaybar.innerHTML = `<span class="db-label">Show as</span>${DISPLAY_STYLES.map((d) => `<button data-display="${d.id}" class="${d.id === state.display ? 'on' : ''}" title="${d.hint}">${d.label}</button>`).join('')}`;
}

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

// Phone bottom sheet: the globe keeps its centre in the visible area above it.
const sheet = setupSheet(sidebar, (h) => engine.setBottomInset(h));

// Drag along any layer's history chart: the globe and the time slider follow.
setupHistoryCharts(sidebar, (y) => setYear(y), () => renderAll());

function onViewChange(pov: { lat: number; lng: number; altitude: number }) {
  writeHash(currentView());
  if (state.selected) return;
  // Zoom ladder, step 1: zoomed in close → the sidebar shows the country in the middle of the screen.
  let focus: string | null = null;
  if (pov.altitude < 1.15) {
    const hit = engine.allShapes().find((f) => geoContains(f, [pov.lng, pov.lat]));
    focus = hit?.properties.iso ?? null;
  }
  // Zoom ladder, step 2: zoomed to about a region → the sidebar compares the countries of that region.
  let region: string | null = null;
  if (pov.altitude >= 1.15 && pov.altitude < 2) {
    const hit = engine.allShapes().find((f) => geoContains(f, [pov.lng, pov.lat]));
    region = hit?.properties.region ?? nearestPlace(pov.lat, pov.lng)?.region ?? null;
  }
  // Step 3, city level: load the cities the first time you zoom in close.
  if (pov.altitude < 1.2 && !citiesRequested) {
    citiesRequested = true;
    fetch(dataUrl('geo/cities.json'))
      .then((r) => r.json() as Promise<{ cities: [string, string, number, number, number, number][] }>)
      .then((j) => engine.setCities(j.cities.map(([name, iso, lat, lng, population, capital]) => ({ name, iso, lat, lng, population, capital: !!capital }) as City)))
      .catch(() => { citiesRequested = false; });
  }
  if (focus !== state.focus || region !== state.region) {
    state.focus = focus;
    state.region = region;
    renderSide();
  }
}

let citiesRequested = false;

/** The country whose centre is nearest (within about 15°), for the sea between countries. */
function nearestPlace(lat: number, lng: number) {
  let best: { p: Place; d: number } | null = null;
  for (const p of engine.allPlaces()) {
    const d = Math.hypot(p.lat - lat, (p.lng - lng) * Math.cos((lat * Math.PI) / 180));
    if (d < 15 && (!best || d < best.d)) best = { p, d };
  }
  return best?.p ?? null;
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
  // Compare mode: a tap picks (or changes) the second country; tapping the sea leaves compare mode.
  if (state.selected && (state.picking || state.compare)) {
    if (!iso) { state.picking = false; state.compare = null; renderAll(); writeHash(currentView()); return; }
    if (iso !== state.selected) {
      state.picking = false;
      state.compare = iso;
      flyBetween(state.selected, iso);
      if (sheet.get() === 'peek') sheet.set('half');
      renderAll();
      writeHash(currentView());
      return;
    }
  }
  state.picking = false;
  state.compare = null;
  state.selected = iso;
  state.focus = null;
  if (iso) state.detail = null;
  engine.select(iso);
  if (iso && isPhone()) state.menuOpen = false;
  // Back to the world: shrink the sheet so the globe has the screen. A new country keeps the size you chose,
  // except full screen, which drops to half so you can see where it is.
  if (!iso) sheet.set('peek');
  else if (sheet.get() === 'full') sheet.set('half');
  renderAll();
  writeHash(currentView());
}

/** Point the camera so both countries are in view. */
function flyBetween(a: string, b: string) {
  const pa = engine.country(a), pb = engine.country(b);
  if (!pa || !pb) return;
  let dl = pb.lng - pa.lng;
  if (dl > 180) dl -= 360;
  if (dl < -180) dl += 360;
  const lng = pa.lng + dl / 2;
  const lat = (pa.lat + pb.lat) / 2;
  const span = Math.max(Math.abs(dl), Math.abs(pb.lat - pa.lat));
  engine.flyTo(lat, lng, Math.min(3.2, Math.max(1.3, 1 + span / 45)) * (isPhone() ? 1.3 : 1), 1400);
}

function setView(v: View) {
  if (v === state.view) return;
  state.view = v;
  state.planetCell = null;
  if (v !== 'layers' && isPhone() && sheet.get() === 'peek') sheet.set('half');
  if (v === 'planet' && !state.doughnut) loadDoughnut().then((d) => { state.doughnut = d; renderSide(); });
  renderAll();
  writeHash(currentView());
}

function onAction(action: string, el: HTMLElement) {
  switch (action) {
    case 'add-layer':
      toggleLayer(el.dataset.id!);
      break;
    case 'why-thread':
      state.whyOpen = state.whyOpen === el.dataset.key ? null : el.dataset.key!;
      renderAll();
      if (state.whyOpen && isPhone() && sheet.get() === 'full') sheet.set('half');
      break;
    case 'progress-layer':
      state.progressLayer = state.progressLayer === el.dataset.id ? null : el.dataset.id!;
      renderAll();
      break;
    case 'planet-cell':
      state.planetCell = state.planetCell === el.dataset.cell ? null : el.dataset.cell!;
      renderSide();
      break;
    case 'detail':
      openDetail(el.dataset.id!);
      break;
    case 'detail-close':
      state.detail = null;
      renderAll();
      break;
    case 'detail-all':
      state.detailAll = true;
      renderSide();
      break;
    case 'rank-mode':
      setRankMode(el.dataset.on === '1');
      break;
    case 'toggle-estimates':
      setSetting('estimates', !state.estimates);
      break;
    case 'topic':
      toggleTopic(el.dataset.id as CategoryId);
      break;
    case 'topics-done':
      state.topicsEditing = false;
      saveTopics(state.topics);
      renderSide();
      break;
    case 'topics-edit':
      state.topicsEditing = true;
      state.detail = null;
      if (state.view !== 'layers') setView('layers');
      if (state.selected) selectCountry(null);
      if (isPhone() && sheet.get() === 'peek') sheet.set('half');
      renderSide();
      sidebar.querySelector('.panel-body')?.scrollTo({ top: 0 });
      break;
    case 'progress-scope':
      state.progressAll = el.dataset.all === '1';
      renderSide();
      break;
    case 'tour-start': {
      const t = TOURS.find((x) => x.id === el.dataset.id);
      if (t) startTour(t);
      break;
    }
    case 'look':
      setLook(el.dataset.look === 'realistic' ? 'realistic' : 'infographic');
      break;
    case 'compare-start':
      state.picking = true;
      if (isPhone() && sheet.get() === 'peek') sheet.set('half');
      renderAll();
      break;
    case 'compare-cancel':
      state.picking = false;
      renderAll();
      break;
    case 'compare-close':
      state.compare = null;
      state.picking = false;
      renderAll();
      writeHash(currentView());
      break;
    case 'compare-swap': {
      if (!state.selected || !state.compare) break;
      [state.selected, state.compare] = [state.compare, state.selected];
      engine.select(state.selected, false);
      renderAll();
      writeHash(currentView());
      break;
    }
  }
}

function openDetail(id: string) {
  state.detail = id;
  state.detailAll = false;
  if (isPhone() && sheet.get() === 'peek') sheet.set('half');
  renderSide();
  sidebar.querySelector('.panel-body')?.scrollTo({ top: 0 });
}

function setLook(look: 'infographic' | 'realistic') {
  state.look = look;
  saveSettings();
  engine.setLook(look, import.meta.env.BASE_URL);
  renderMenu();
}

// ---------- Guided tours ----------
const tourbar = el('div', 'panel tourbar');
tourbar.hidden = true;
let tourTimer = 0;

function startTour(t: Tour) {
  state.menuOpen = false;
  if (state.playing) stopPlaying();
  state.tour = { tour: t, i: 0, playing: true };
  showStop();
}

function showStop() {
  const tt = state.tour;
  clearTimeout(tourTimer);
  if (!tt) { tourbar.hidden = true; document.body.classList.remove('touring'); return; }
  const s = tt.tour.stops[tt.i];
  const v = s.view;
  state.detail = null;
  state.topicsEditing = false;
  state.progressLayer = v.progressLayer ?? null;
  state.picking = false;
  state.compare = null;
  applyView({ layers: v.layers ?? [], country: v.country ?? null, pov: v.pov, year: null, view: v.view ?? 'layers', compare: null });
  if (v.compare && state.selected) {
    state.compare = v.compare;
    renderAll();
  }
  sheet.set(isPhone() ? 'peek' : sheet.get());
  document.body.classList.add('touring');
  renderTour();
  if (tt.playing) tourTimer = window.setTimeout(() => stepTour(1, true), 11000);
}

function renderTour() {
  const tt = state.tour;
  if (!tt) return;
  tourbar.hidden = false;
  tourbar.innerHTML = tourCard(tt.tour, tt.i, tourContext(state.insights, LAYERS_BY_ID, (i) => engine.country(i)?.name ?? i), tt.playing);
  tourbar.querySelectorAll<HTMLElement>('[data-tour]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.tour;
    if (a === 'close') endTour();
    else if (a === 'prev') stepTour(-1);
    else if (a === 'next') stepTour(1);
    else if (a === 'play' && state.tour) { state.tour.playing = !state.tour.playing; if (state.tour.playing) stepTour(0, true); else { clearTimeout(tourTimer); renderTour(); } }
  }));
}

function stepTour(d: number, auto = false) {
  const tt = state.tour;
  if (!tt) return;
  if (!auto) tt.playing = false;
  const i = tt.i + d;
  if (i >= tt.tour.stops.length) return endTour();
  tt.i = Math.max(0, i);
  showStop();
}

function endTour() {
  state.tour = null;
  clearTimeout(tourTimer);
  tourbar.hidden = true;
  document.body.classList.remove('touring');
}

function setRankMode(on: boolean) {
  state.rankMode = on;
  saveSettings();
  renderAll();
}

function setSetting(key: 'estimates' | 'zoomLabels', on: boolean) {
  state[key] = on;
  saveSettings();
  if (key === 'zoomLabels') engine.setZoomLabels(on);
  renderAll();
}

/** Add or remove a topic: adding puts its main layer on the globe, removing takes its layers off. */
function toggleTopic(cat: CategoryId) {
  const has = state.topics.includes(cat);
  state.topics = has ? state.topics.filter((t) => t !== cat) : [...state.topics, cat];
  saveTopics(state.topics);
  const defs = availableLayers();
  if (has) setActive(state.active.filter((id) => LAYERS_BY_ID.get(id)?.category !== cat));
  else if (!state.active.some((id) => LAYERS_BY_ID.get(id)?.category === cat)) {
    const id = headlineLayer(cat, defs);
    if (id) setActive([...state.active, id]);
  } else renderAll();
}

function guideContext(): GuideContext {
  return {
    insights: state.insights,
    defs: LAYERS_BY_ID,
    available: new Set(availableLayers().map((l) => l.id)),
    countryName: (i) => engine.country(i)?.name ?? i,
  };
}

// ---------- Time slider ----------
/** The years the active layers cover together (or null if none has a time series). */
function timeRange(): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  // A layer open in its detail view counts too, so its chart works before it's turned on.
  for (const id of state.detail ? [...state.active, state.detail] : state.active) {
    const l = state.loaded.get(id);
    const r = l && yearRange(l);
    if (!r) continue;
    lo = Math.min(lo, r[0]);
    hi = Math.max(hi, r[1]);
  }
  return Number.isFinite(lo) && hi > lo ? [lo, hi] : null;
}

function setYear(year: number | null, fromPlayer = false) {
  if (!fromPlayer && state.playing) stopPlaying();
  const r = timeRange();
  if (year !== null && r) year = year >= r[1] ? null : Math.max(r[0], Math.round(year));
  if (!r) year = null;
  if (year === state.year) return;
  state.year = year;
  renderAll();
  writeHash(currentView());
}

let playTimer = 0;
function togglePlay() {
  if (state.playing) return stopPlaying();
  const r = timeRange();
  if (!r) return;
  state.playing = true;
  document.body.classList.add('playing');
  // Starting from the latest year rewinds to the beginning first.
  if (state.year === null) setYear(r[0], true);
  else renderAll();
  const step = engine.getQuality() === 'high' ? 700 : 1000;
  playTimer = window.setInterval(() => {
    const range = timeRange();
    if (!range || state.year === null) return stopPlaying();
    setYear(state.year + 1, true);
    if (state.year === null) stopPlaying();
  }, step);
}

function stopPlaying() {
  clearInterval(playTimer);
  state.playing = false;
  document.body.classList.remove('playing');
  renderAll();
}

function currentView(): ViewState {
  return { layers: state.active, country: state.selected, pov: engine.pointOfView(), year: state.year, view: state.view, compare: state.compare };
}

function applyView(v: Partial<ViewState>) {
  if (v.layers) setActive(v.layers);
  // The layers may still be loading, so the year is checked against their range once they arrive.
  if (v.year !== undefined) { if (state.playing) stopPlaying(); state.year = v.year ?? null; }
  if (v.country !== undefined) {
    state.selected = v.country && engine.country(v.country) ? v.country : null;
    engine.select(state.selected, false);
  }
  if (v.view !== undefined) {
    state.view = v.view ?? 'layers';
    if (state.view !== 'layers' && isPhone() && sheet.get() === 'peek') sheet.set('half');
    if (state.view === 'planet' && !state.doughnut) loadDoughnut().then((d) => { state.doughnut = d; renderSide(); });
  }
  if (v.compare !== undefined) {
    state.picking = false;
    state.compare = state.selected && v.compare && v.compare !== state.selected && engine.country(v.compare) ? v.compare : null;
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
  return state.active
    .map((id) => state.loaded.get(id))
    .filter((l): l is LoadedLayer => !!l)
    .map((l) => shown(l))
    .map((l, _i, all) => (l.def.id === displayTarget(all) ? applyDisplay(l, state.display) : l));
}

/** A layer as it's shown: at the slider's year, with or without estimates, coloured by value or rank. */
function shown(l: LoadedLayer): LoadedLayer {
  let out = atYear(l, state.year);
  if (state.estimates) out = withEstimates(out, state.insights);
  return state.rankMode ? byRank(out) : out;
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
    estimates: state.estimates,
    zoomLabels: state.zoomLabels,
    look: state.look,
    onLook: setLook,
    onTour: (id) => { const t = TOURS.find((x) => x.id === id); if (t) startTour(t); },
    onToggle: toggleLayer,
    onQuality: setQuality,
    onSetting: setSetting,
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

/** The sidebar body for the current tab (or compare mode), or undefined for the layer cards. */
function sideBody(iso: string | null): { body?: string; extra?: string; intro?: string } {
  const ins = state.insights;
  const name = (i: string) => engine.country(i)?.name ?? i;
  const avail = new Set(availableLayers().map((l) => l.id));
  const loading = '<div class="empty"><p class="muted">Loading…</p></div>';
  if (state.selected && state.picking) return { body: pickBody(engine.country(state.selected)!, engine.allPlaces()) };
  if (state.selected && state.compare) {
    return { body: ins ? compareBody({ a: engine.country(state.selected)!, b: engine.country(state.compare)!, layerIds: state.active, defs: LAYERS_BY_ID, available: avail, insights: ins }) : loading };
  }
  if (state.view === 'progress') {
    if (!ins) return { body: loading };
    const defs = availableLayers();
    return { body: iso ? progressCountry(iso, name(iso), defs, ins, state.progressLayer) : progressWorld(progressStats(defs, ins), state.progressLayer, state.topics, state.progressAll) };
  }
  if (state.view === 'planet') {
    if (!ins) return { body: loading };
    return { body: iso ? planetCountry(iso, name(iso), state.doughnut, ins, LAYERS_BY_ID) : planetWorld(ins, null, state.planetCell, name, LAYERS_BY_ID) };
  }
  if (!iso && state.region && state.view === 'layers' && !state.topicsEditing) {
    const members = engine.allShapes().filter((f) => f.properties.region === state.region).map((f) => f.properties.iso);
    const pov = engine.pointOfView();
    return { body: regionBody(state.region, members, activeLoaded(), name, pov.altitude < 1.25 ? 'Zoom in further for a single country and its cities.' : 'Zoom in for a single country, or out for the world.', (id) => historyFor(id, { kind: 'region', name: state.region!, members }).html) };
  }
  const intro = !iso && state.view === 'layers' ? (state.topicsEditing ? topicPicker(state.topics, availableLayers(), !state.topics.length) + (state.topics.length ? '' : `<section class="card"><h3>Or take a guided tour</h3>${tourList()}</section>`) : topicStrip(state.topics) + `<details class="tours-d"><summary>Guided tours <span class="muted">(${TOURS.length})</span></summary>${tourList()}</details>`) : undefined;
  if (!ins) return { intro };
  return { intro, extra: whySection([...state.active].reverse(), iso, { insights: ins, defs: LAYERS_BY_ID, available: avail, active: state.active, countryName: name, open: state.whyOpen }) };
}

/** A layer's history chart, for the world, a region or a country. */
function historyFor(id: string, scope: HistoryScope): { html: string; headline: boolean } {
  const raw = state.loaded.get(id);
  const name = (i: string) => engine.country(i)?.name ?? i;
  const own = raw ? historyModel(raw, scope, name) : null;
  // A country without data still gets the world's chart, below its card's own text.
  const m = own ?? (raw && scope.kind === 'country' ? historyModel(raw, { kind: 'world' }, name) : null);
  const html = historyHtml(m, state.year);
  return { html: own || !html ? html : `<p class="small muted">The world, for comparison:</p>${html}`, headline: !!own?.headline };
}

/** The stand-in layer the Progress or Planet tab draws on the globe, if any. */
function overlayLayer(): LoadedLayer | null {
  const ins = state.insights;
  if (!ins || state.compare) return null;
  if (state.view === 'progress' && state.progressLayer) {
    const def = LAYERS_BY_ID.get(state.progressLayer);
    const l = ins.layers[state.progressLayer];
    return def && l ? progressLayer(def, l, def.source, ins.generated) : null;
  }
  if (state.view === 'planet') return planetLayer(ins, LAYERS_BY_ID);
  return null;
}

function threads(): Thread[] {
  if (state.selected && state.compare) return [{ from: state.selected, to: state.compare, color: '#5fe3ff' }];
  if (state.view !== 'layers' || !state.insights) return [];
  return whyThreads(state.whyOpen, state.selected, { insights: state.insights, defs: LAYERS_BY_ID, available: new Set(), active: state.active, countryName: (i) => i });
}

function detailView(): { eyebrow: string; title: string; body: string } | undefined {
  const def = state.detail ? LAYERS_BY_ID.get(state.detail) : undefined;
  if (!def) return undefined;
  const raw = state.loaded.get(def.id);
  const cat = CATEGORIES.find((c) => c.id === def.category);
  // A layer that's off is loaded for its detail view (it isn't drawn until it's turned on).
  if (!raw && !state.loading.has(def.id)) {
    loadLayer(def).then((l) => { state.loaded.set(def.id, l); renderAll(); }).catch(() => {});
  }
  return {
    eyebrow: cat?.name ?? 'Layer',
    title: def.name,
    body: detailBody({ ...guideContext(), def, layer: raw ? shown(raw) : null, on: state.active.includes(def.id), showAll: state.detailAll, rankMode: state.rankMode, estimatesOn: state.estimates, history: historyFor(def.id, { kind: 'world' }).html }),
  };
}

function renderSide() {
  const layers = activeLoaded();
  const iso = state.selected ?? state.focus;
  renderSidebar(sidebar, {
    ...sideBody(iso),
    history: (id) => historyFor(id, iso ? { kind: 'country', iso, name: engine.country(iso)?.name ?? iso } : { kind: 'world' }),
    detail: detailView(),
    guide: guideContext(),
    heading: !iso && state.region && state.view === 'layers' && !state.topicsEditing ? { eyebrow: 'In view', title: state.region } : undefined,
    view: state.view,
    onView: setView,
    compare: state.picking ? 'picking' : state.compare ? engine.country(state.compare) ?? null : null,
    onAction,
    layers,
    inactive: availableLayers().filter((l) => !state.active.includes(l.id)),
    country: iso ? engine.country(iso) ?? null : null,
    mode: state.selected ? 'selected' : state.focus ? 'focus' : 'world',
    countryName: (i) => engine.country(i)?.name ?? i,
    onSelect: (i) => selectCountry(i),
    onClose: () => selectCountry(null),
    onAddLayer: (id) => toggleLayer(id),
    onOpenMenu: () => { state.menuOpen = true; renderMenu(); },
    onFlyTo: (lat, lng) => engine.flyTo(lat, lng, 1.2),
  });
}

function renderAll() {
  // Keep the chosen year inside what the active layers cover (layers can be turned off mid-way).
  // (Not while layers are still loading: a year from a link waits for its layers.)
  const range = timeRange();
  if (!state.loading.size) {
    if (state.year !== null && (!range || state.year >= range[1])) state.year = null;
    else if (state.year !== null && range && state.year < range[0]) state.year = range[0];
  }
  if (!range && state.playing) { clearInterval(playTimer); state.playing = false; document.body.classList.remove('playing'); }
  const layers = activeLoaded();
  const overlay = overlayLayer();
  const shown = overlay ? [...layers, overlay] : layers;
  engine.setLayers(shown);
  engine.setCompare(state.selected ? state.compare : null);
  engine.setThreads(threads());
  renderMenu();
  renderSide();
  engine.setNumbers(state.display === 'numbers' && !!displayTarget(layers));
  renderDisplayBar(layers);
  renderLegends(legends, {
    display: state.display,
    layers: shown,
    styleOf: (id) => engine.styleOf(id),
    onRemove: (id) => {
      if (id === 'progress') { state.progressLayer = null; renderAll(); }
      else if (id === 'planet') setView('layers');
      else toggleLayer(id);
    },
    onBringToTop: bringToTop,
    onDetail: (id) => { if (LAYERS_BY_ID.has(id)) openDetail(id); },
    rankMode: state.rankMode,
    onRankMode: setRankMode,
    marks: [state.selected, state.compare].filter((i): i is string => !!i).map((i, k) => ({ iso: i, name: engine.country(i)?.name ?? i, color: k ? '#ffb547' : '#5fe3ff' })),
  });
  renderTimeSlider(timebar, {
    range,
    year: state.year,
    playing: state.playing,
    onYear: (y) => setYear(y),
    onPlayToggle: togglePlay,
  });
  document.body.dataset.layers = String(layers.length);
}

topbar.querySelector('.layers-btn')!.addEventListener('click', () => { state.menuOpen = !state.menuOpen; renderMenu(); });
topbar.querySelector('.home-btn')!.addEventListener('click', () => {
  selectCountry(null);
  const pov = engine.pointOfView();
  engine.flyTo(pov.lat * 0.3, pov.lng, isPhone() ? 3.3 : 2.4, 1200);
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') selectCountry(null);
  // Space toggles play when the slider is showing (and you're not typing).
  if (e.key === ' ' && timeRange() && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) {
    e.preventDefault();
    togglePlay();
  }
});

// ---------- Boot ----------
async function boot() {
  const [geo, places] = await Promise.all([
    fetch(dataUrl('geo/countries.json')).then((r) => r.json() as Promise<{ features: CountryFeature[] }>),
    fetch(dataUrl('geo/places.json')).then((r) => r.json() as Promise<{ places: Record<string, Omit<Place, 'iso'>> }>),
  ]);
  engine.setCountries(geo.features, places.places);
  engine.setZoomLabels(state.zoomLabels);
  if (state.look === 'realistic') engine.setLook('realistic', import.meta.env.BASE_URL);
  app.append(tourbar);
  setPlaceRegions(new Map(engine.allPlaces().map((p) => [p.iso, { region: p.region, continent: p.continent }])));

  // Only offer layers whose data has been built.
  const manifest = await fetch(dataUrl('layers/manifest.json'))
    .then((r) => (r.ok ? (r.json() as Promise<{ layers: Record<string, { countries?: number }> }>) : null))
    .catch(() => null);
  if (manifest) setAvailableLayers(Object.entries(manifest.layers).filter(([, m]) => m.countries).map(([id]) => id));

  state.savedViews = await viewStore.list();
  // Start with the layers in the link, or your topics' main layers. On a first visit the topic picker opens instead.
  const startLayers = fromUrl.layers ?? state.topics.map((t) => headlineLayer(t, availableLayers())).filter((x): x is string => !!x);
  if (fromUrl.layers) state.topicsEditing = false;
  if (state.topicsEditing && isPhone()) sheet.set('half');
  applyView({ layers: startLayers, country: fromUrl.country ?? null, pov: fromUrl.pov, year: fromUrl.year ?? null, view: fromUrl.view ?? 'layers', compare: fromUrl.compare ?? null });
  // The summary of every layer, for why links, compare, progress and planet views. Small, but not needed for the first frame.
  loadInsights().then((ins) => { state.insights = ins; renderAll(); });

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
