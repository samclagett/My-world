// The globe engine. It knows how to draw "channels" (country colours, towers, rings, labels) and
// merges whatever the active layers ask for. It never needs to change when a new layer is added.
import Globe, { type GlobeInstance } from 'globe.gl';
import { Color, MeshPhongMaterial, SRGBColorSpace, TextureLoader, Vector2, type PerspectiveCamera, type Texture } from 'three';
import { rgb } from 'd3-color';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Feature, Geometry } from 'geojson';
import type { LoadedLayer, RenderStyle } from '../layers/types';
import { THEME } from './theme';
import { prefersReducedMotion, type Quality } from './performance';
import { ArcParticles, type ParticleArc } from './arc-particles';
import { Mood } from './mood';
import { CATEGORIES } from '../layers/categories';

/** A country or territory: name and centre point. Every place has one; only larger ones also have a shape. */
export interface Place { iso: string; name: string; continent: string; region: string; lat: number; lng: number }
export type CountryFeature = Feature<Geometry, Place>;

export interface EngineEvents {
  onCountryClick: (iso: string) => void;
  onBackgroundClick: () => void;
  onViewChange: (pov: { lat: number; lng: number; altitude: number }) => void;
}

interface BarDatum { kind: 'bar'; iso: string; lat: number; lng: number; alt: number; color: string; radius: number; layerId: string }
interface RingDatum { iso: string; lat: number; lng: number; alt: number; maxR: number; color: string; period: number; speed: number }
interface ArcDatum {
  from: string; to: string; value: number; layerId: string; text: string;
  startLat: number; startLng: number; endLat: number; endLng: number;
  color: string | string[]; stroke: number | null; dash: number; gap: number; initGap: number; time: number; alt: number;
}
function plainText(s: string): string {
  return s.replace(/−/g, '-').replace(/≈/g, '~').replace(/[–—]/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/[^\x20-\x7E]/g, '');
}

/** A city for the zoom ladder's city level. */
export interface City { name: string; iso: string; lat: number; lng: number; population: number; capital: boolean }

function formatPop(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : `${Math.round(n / 1000)}k`;
}

/** A glowing thread between two places (why links, compare mode). Not a data flow: no size, just a connection. */
export interface Thread { from: string; to: string; color: string }

interface LabelDatum { iso: string; lat: number; lng: number; text: string; size: number; color: string; alt: number }

/** Which style each layer actually gets, after resolving clashes (only one layer can colour countries). */
export function resolveStyles(layers: LoadedLayer[]): Map<string, RenderStyle> {
  const out = new Map<string, RenderStyle>();
  let polygonOwner: string | null = null;
  // The last layer in the list is the most recently added, so it wins the country colours.
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    const s = l.def.style;
    if (s === 'choropleth' || s === 'extruded') {
      if (!polygonOwner) { polygonOwner = l.def.id; out.set(l.def.id, s); }
      else out.set(l.def.id, 'bars');
    } else out.set(l.def.id, s);
  }
  return out;
}

const DEG = Math.PI / 180;

export class GlobeEngine {
  readonly globe: GlobeInstance;
  private countries: CountryFeature[] = [];
  private shapes = new Map<string, CountryFeature>();
  private places = new Map<string, Place>();
  private layers: LoadedLayer[] = [];
  private styles = new Map<string, RenderStyle>();
  private selected: string | null = null;
  /** The second country in compare mode. */
  private compare: string | null = null;
  private threads: Thread[] = [];
  private hovered: string | null = null;
  private quality: Quality = 'high';
  private bloom: UnrealBloomPass | null = null;
  private idleTimer = 0;
  private events: EngineEvents;
  private material!: MeshPhongMaterial;
  /** 'infographic': dark stylised globe. 'realistic': NASA Blue Marble satellite image with relief. */
  private look: 'infographic' | 'realistic' = 'infographic';
  private textures = new Map<string, Promise<Texture>>();
  /** Glowing particles riding the flow arcs. */
  private particles!: ArcParticles;
  /** Layer lighting: tints the glow and light towards the top layer's category colour. */
  private mood!: Mood;

  constructor(el: HTMLElement, events: EngineEvents, quality: Quality) {
    this.events = events;
    this.quality = quality;
    this.globe = new Globe(el, {
      // Smooth edges on every device: the renderer can't switch this later, and auto mode may drop to low.
      rendererConfig: { antialias: true, alpha: false, powerPreference: 'high-performance' },
      animateIn: true,
    });
    const g = this.globe;

    g.backgroundColor(THEME.background)
      .showAtmosphere(true)
      .atmosphereColor(THEME.atmosphere)
      .atmosphereAltitude(0.22)
      .showGraticules(false)
      .globeMaterial(
        (this.material = new MeshPhongMaterial({
          color: new Color(THEME.globe),
          emissive: new Color(THEME.globeEmissive),
          emissiveIntensity: 0.9,
          shininess: 12,
          transparent: false,
        })),
      );

    // Countries: the click targets, and the canvas for choropleth/extruded layers.
    g.polygonGeoJsonGeometry('geometry')
      .polygonCapColor((d) => this.capColor(d as CountryFeature))
      .polygonSideColor((d) => this.sideColor(d as CountryFeature))
      .polygonStrokeColor((d) => {
        const iso = (d as CountryFeature).properties.iso;
        return iso === this.selected || iso === this.compare ? THEME.countryStrokeSelected : THEME.countryStroke;
      })
      .polygonAltitude((d) => this.polygonAlt(d as CountryFeature))
      .polygonsTransitionDuration(900)
      .onPolygonClick((d) => this.events.onCountryClick((d as CountryFeature).properties.iso))
      .onPolygonHover((d) => this.setHover(d ? (d as CountryFeature).properties.iso : null));

    // Towers ("bars").
    g.pointLat('lat').pointLng('lng')
      .pointAltitude('alt')
      .pointColor('color')
      .pointRadius('radius')
      .pointResolution(6) // hexagonal towers
      .pointsMerge(false)
      .pointsTransitionDuration(1100)
      .onPointClick((d) => { const iso = (d as BarDatum).iso; if (iso) this.events.onCountryClick(iso); });

    // Pulsing rings.
    g.ringLat('lat').ringLng('lng')
      .ringColor((d: object) => {
        const c = (d as RingDatum).color;
        return (t: number) => withAlpha(c, Math.max(0, 1 - t) ** 1.4);
      })
      .ringMaxRadius('maxR')
      .ringPropagationSpeed('speed')
      .ringRepeatPeriod('period')
      .ringAltitude('alt');

    // Floating labels.
    g.labelLat('lat').labelLng('lng')
      .labelText('text')
      .labelSize('size')
      .labelColor('color')
      .labelAltitude('alt')
      .labelDotRadius(0.25)
      .labelIncludeDot(true)
      .labelResolution(2)
      .labelsTransitionDuration(600)
      .onLabelClick((d) => { const iso = (d as LabelDatum).iso; if (iso) this.events.onCountryClick(iso); });

    // Flows: arcs between countries. A faint full arc shows the route; bright dashes stream along it.
    g.arcStartLat('startLat').arcStartLng('startLng').arcEndLat('endLat').arcEndLng('endLng')
      .arcColor('color')
      .arcStroke('stroke')
      .arcAltitude('alt')
      .arcDashLength('dash')
      .arcDashGap('gap')
      .arcDashInitialGap('initGap')
      .arcDashAnimateTime('time')
      .arcsTransitionDuration(0)
      .arcLabel((d: object) => (d as ArcDatum).text)
      .onArcClick((d: object) => {
        const a = d as ArcDatum;
        // A thread leads somewhere: tapping it goes to the far end. A flow arc goes to where it starts.
        this.events.onCountryClick(a.layerId === 'thread' ? a.to : a.from);
      });

    g.onGlobeClick(() => this.events.onBackgroundClick());
    g.onZoom((pov) => {
      this.events.onViewChange(pov);
      this.bumpIdle();
      this.scheduleZoomLabels();
    });

    // Slow idle spin that pauses while the user interacts.
    const controls = g.controls();
    controls.autoRotateSpeed = 0.35;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 120;
    controls.maxDistance = 700;
    controls.addEventListener('start', () => this.bumpIdle(8000));
    this.bumpIdle(1500);

    g.pointOfView({ lat: 12, lng: 30, altitude: innerWidth <= 720 ? 3.3 : 2.4 });
    this.particles = new ArcParticles(g.scene(), () => g.camera() as PerspectiveCamera, () => g.renderer());
    this.mood = new Mood(g.scene(), this.material, () => g.lights());
    this.applyQuality(quality);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setCountries(features: CountryFeature[], places: Record<string, Omit<Place, 'iso'>>) {
    this.countries = features;
    this.shapes = new Map(features.map((f) => [f.properties.iso, f]));
    this.places = new Map(Object.entries(places).map(([iso, p]) => [iso, { iso, ...p }]));
    for (const f of features) this.places.set(f.properties.iso, f.properties);
    this.globe.polygonsData(features);
    this.applyQuality(this.quality);
  }

  country(iso: string): Place | undefined { return this.places.get(iso); }
  /** Every country and territory. */
  allPlaces(): Place[] { return [...this.places.values()]; }
  /** Country shapes (for hit-testing). */
  allShapes() { return this.countries; }

  /** Quality switch: bloom, dotted land and pixel ratio. */
  applyQuality(q: Quality) {
    this.quality = q;
    const g = this.globe;
    const renderer = g.renderer();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === 'high' ? 2 : 1.25));

    const composer = g.postProcessingComposer();
    if (q === 'high' && !this.bloom) {
      this.bloom = new UnrealBloomPass(new Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.5);
      composer.addPass(this.bloom);
    } else if (q === 'low' && this.bloom) {
      composer.removePass(this.bloom);
      this.bloom.dispose();
      this.bloom = null;
    }
    // With bloom on, the scene is drawn into the composer's own buffers, which skip the renderer's edge smoothing,
    // so country borders and arcs looked jagged. Give those buffers 4x multisampling while bloom is on.
    // (Without bloom the scene goes straight to the screen and the renderer smooths it.)
    const samples = this.bloom ? 4 : 0;
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
      if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
    }

    // Dotted land: lovely, but thousands of little meshes. High quality only.
    g.hexPolygonsData(q === 'high' && this.look === 'infographic' ? this.countries : [])
      .hexPolygonResolution(3)
      .hexPolygonMargin(0.42)
      .hexPolygonUseDots(true)
      .hexPolygonAltitude(0.003)
      .hexPolygonColor(() => THEME.landDots);

    g.polygonCapCurvatureResolution(q === 'high' ? 3 : 6);
    if (this.look === 'realistic') this.applyLook();
    // Arcs are tubes: fewer segments and sides on low quality.
    g.arcCurveResolution(q === 'high' ? 64 : 28).arcCircularResolution(q === 'high' ? 6 : 3);
    this.particles.setQuality(q);
    this.render();
  }

  getQuality() { return this.quality; }

  private texture(path: string): Promise<Texture> {
    let p = this.textures.get(path);
    if (!p) {
      p = new TextureLoader().loadAsync(path).then((t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; });
      this.textures.set(path, p);
    }
    return p;
  }

  /** Switch between the infographic look and the realistic (satellite) look. */
  setLook(look: 'infographic' | 'realistic', base = './') {
    if (look === this.look) return;
    this.look = look;
    this.lookBase = base;
    this.applyLook();
    this.applyQuality(this.quality);
  }

  getLook() { return this.look; }
  private lookBase = './';

  private applyLook() {
    const m = this.material;
    const g = this.globe;
    if (this.look === 'realistic') {
      const high = this.quality === 'high';
      this.texture(`${this.lookBase}textures/earth-blue-marble-${high ? '4k' : '2k'}.jpg`).then((t) => {
        if (this.look !== 'realistic') return;
        m.map = t;
        m.color = new Color('#ffffff');
        m.emissive = new Color('#000000');
        m.emissiveIntensity = 0;
        m.shininess = 6;
        m.needsUpdate = true;
      }).catch(() => {});
      if (high) {
        this.texture(`${this.lookBase}textures/earth-topology.jpg`).then((t) => {
          if (this.look !== 'realistic') return;
          m.bumpMap = t;
          m.bumpScale = 3;
          m.needsUpdate = true;
        }).catch(() => {});
      }
      g.atmosphereColor('#9fd3ff').atmosphereAltitude(0.16);
    } else {
      m.map = null;
      m.bumpMap = null;
      m.color = new Color(THEME.globe);
      m.emissive = new Color(THEME.globeEmissive);
      m.emissiveIntensity = 0.9;
      m.shininess = 12;
      m.needsUpdate = true;
      g.atmosphereColor(THEME.atmosphere).atmosphereAltitude(0.22);
    }
    // The globe rebuilds its atmosphere a moment after the colour changes; re-apply the layer lighting then.
    this.mood.setEnabled(false);
    if (this.look === 'infographic') setTimeout(() => { if (this.look === 'infographic') this.mood.setEnabled(true); }, 120);
    this.refreshPolygons();
  }

  /** Replace the active layers (bottom first, top last) and redraw every channel. */
  setLayers(layers: LoadedLayer[]) {
    this.layers = layers;
    this.styles = resolveStyles(layers);
    const top = layers[layers.length - 1];
    this.mood.set(top ? CATEGORIES.find((c) => c.id === top.def.category)?.color ?? null : null);
    this.render();
  }

  styleOf(layerId: string): RenderStyle | undefined { return this.styles.get(layerId); }

  select(iso: string | null, fly = true) {
    this.selected = iso;
    this.refreshPolygons();
    this.renderArcs();
    this.renderLabels();
    if (iso && fly) {
      const c = this.places.get(iso);
      if (c) this.flyTo(c.lat, c.lng);
    }
  }

  /** The second country in compare mode (outlined like the selected one), or null. */
  setCompare(iso: string | null) {
    this.compare = iso;
    this.refreshPolygons();
    this.renderLabels();
  }

  /** Glowing threads between places, drawn over any flows. Replaces the previous threads. */
  setThreads(threads: Thread[]) {
    this.threads = threads;
    this.renderArcs();
  }

  flyTo(lat: number, lng: number, altitude?: number, ms = 1400) {
    const current = this.globe.pointOfView();
    // Without an altitude, don't fly in closer than a country's size.
    const alt = altitude ?? Math.max(0.9, Math.min(current.altitude, 1.6));
    this.globe.pointOfView({ lat, lng, altitude: Math.max(alt, 0.3) }, prefersReducedMotion() ? 0 : ms);
    this.bumpIdle(12000);
  }

  pointOfView() { return this.globe.pointOfView(); }

  /** Pause/resume the idle spin. */
  private bumpIdle(ms = 6000) {
    const controls = this.globe.controls();
    controls.autoRotate = false;
    clearTimeout(this.idleTimer);
    if (prefersReducedMotion()) return;
    this.idleTimer = window.setTimeout(() => {
      if (!this.selected) controls.autoRotate = true;
    }, ms);
  }

  private bottomInset = 0;
  private offsetY = 0;
  private offsetAnim = 0;

  /**
   * How much of the bottom of the screen is covered (the phone bottom sheet). The globe slides up so its
   * centre, and the country you tapped, stay in the middle of the part you can see.
   */
  setBottomInset(px: number) {
    if (px === this.bottomInset) return;
    this.bottomInset = px;
    this.updateOffset();
  }

  private updateOffset(animate = true) {
    const top = 60; // the top bar
    const target = this.bottomInset ? -Math.round((this.bottomInset + 12 - top) / 2) : 0;
    cancelAnimationFrame(this.offsetAnim);
    const from = this.offsetY;
    if (!animate || prefersReducedMotion() || Math.abs(target - from) < 2) {
      this.offsetY = target;
      this.globe.globeOffset([0, target]);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 320);
      const e = 1 - (1 - k) ** 3;
      this.offsetY = from + (target - from) * e;
      this.globe.globeOffset([0, this.offsetY]);
      if (k < 1) this.offsetAnim = requestAnimationFrame(step);
    };
    this.offsetAnim = requestAnimationFrame(step);
  }

  private resize() {
    this.globe.width(innerWidth).height(innerHeight);
    this.updateOffset(false);
    this.bloom?.setSize(innerWidth, innerHeight);
  }

  private setHover(iso: string | null) {
    if (iso === this.hovered) return;
    this.hovered = iso;
    this.refreshPolygons();
  }

  // ---------- Channel: country polygons ----------

  private polygonOwner(): LoadedLayer | null {
    for (const l of this.layers) {
      const s = this.styles.get(l.def.id);
      if (s === 'choropleth' || s === 'extruded') return l;
    }
    return null;
  }

  private value(l: LoadedLayer, iso: string): number | undefined {
    const v = l.data.values[iso]?.[0];
    if (v === undefined || !Number.isFinite(v)) return undefined;
    return v;
  }

  private capColor(f: CountryFeature): string {
    const iso = f.properties.iso;
    const owner = this.polygonOwner();
    const lift = iso === this.selected || iso === this.compare ? 0.25 : iso === this.hovered ? 0.15 : 0;
    const real = this.look === 'realistic';
    if (!owner) return iso === this.selected || iso === this.compare ? 'rgba(120, 200, 255, 0.45)' : iso === this.hovered ? THEME.countryCapHover : real ? 'rgba(0, 0, 0, 0)' : THEME.countryCapIdle;
    if (real) {
      // Realistic look: data colours are see-through, so the land shows underneath.
      const rv = this.value(owner, iso);
      const est = rv === undefined ? owner.estimates?.[iso] : undefined;
      if (rv === undefined && !est) return 'rgba(0, 0, 0, 0)';
      const c = owner.color(rv ?? est!.value);
      return withAlpha(lift ? brighten(c, lift) : c, est ? 0.25 : 0.62);
    }
    const v = this.value(owner, iso);
    if (v === undefined) {
      // A best estimate (see layers/estimates.ts) is drawn faded, so it never looks like real data.
      const est = owner.estimates?.[iso];
      if (est) return withAlpha(lift ? brighten(owner.color(est.value), lift) : owner.color(est.value), 0.32);
      return THEME.noData;
    }
    return lift ? brighten(owner.color(v), lift) : owner.color(v);
  }

  private sideColor(f: CountryFeature): string {
    const owner = this.polygonOwner();
    if (!owner || this.styles.get(owner.def.id) !== 'extruded') return 'rgba(0,0,0,0)';
    const v = this.value(owner, f.properties.iso);
    return v === undefined ? 'rgba(0,0,0,0)' : withAlpha(owner.color(v), 0.75);
  }

  private polygonAlt(f: CountryFeature): number {
    const iso = f.properties.iso;
    const owner = this.polygonOwner();
    const base = iso === this.selected || iso === this.compare ? 0.014 : 0.006;
    if (!owner || this.styles.get(owner.def.id) !== 'extruded') return base;
    const v = this.value(owner, iso);
    if (v === undefined) return base;
    return base + owner.t(v) * 0.18;
  }

  private refreshPolygons() {
    // Re-applying the accessors makes globe.gl re-evaluate (and animate) every polygon.
    const g = this.globe;
    g.polygonCapColor(g.polygonCapColor())
      .polygonSideColor(g.polygonSideColor())
      .polygonStrokeColor(g.polygonStrokeColor())
      .polygonAltitude(g.polygonAltitude());
  }

  // ---------- Channels: towers, rings, labels ----------

  private render() {
    if (!this.countries.length) return;
    this.refreshPolygons();
    const owner = this.polygonOwner();
    const ownerExtruded = owner && this.styles.get(owner.def.id) === 'extruded';

    const barLayers = this.layers.filter((l) => this.styles.get(l.def.id) === 'bars');
    const bars: BarDatum[] = [];
    barLayers.forEach((l, i) => {
      // Several tower layers sit side by side around each country's centre.
      const offset = barLayers.length > 1 ? offsetAround(i, barLayers.length, 1.1) : [0, 0];
      for (const [iso, v] of Object.entries(l.data.values).map(([k, [val]]) => [k, val] as const)) {
        const place = this.places.get(iso);
        if (!place || !Number.isFinite(v) || (l.def.minValue !== undefined && v < l.def.minValue)) continue;
        const { lat, lng } = place;
        const t = l.t(v);
        const shape = this.shapes.get(iso);
        const baseAlt = ownerExtruded && shape ? this.polygonAlt(shape) : 0.006;
        bars.push({
          kind: 'bar',
          iso,
          lat: lat + offset[0],
          lng: lng + offset[1] / Math.max(0.2, Math.cos(lat * DEG)),
          alt: baseAlt + 0.01 + t * 0.14 * (l.towerScale ?? 1),
          color: l.color(v),
          radius: l.towerRadius ?? (this.quality === 'high' ? 0.45 : 0.6),
          layerId: l.def.id,
        });
      }
    });
    // Bubbles: a flat disc per country whose area shows the value. Biggest drawn first so small ones stay visible on top.
    for (const l of this.layers.filter((x) => this.styles.get(x.def.id) === 'bubbles')) {
      const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
      list.forEach((r, k) => {
        const c = this.places.get(r.iso);
        if (!c) return;
        const t = Math.max(0, l.t(r.value));
        bars.push({ kind: 'bar', iso: r.iso, lat: c.lat, lng: c.lng, alt: 0.004 + k * 0.00002, color: withAlpha(l.color(r.value), 0.8), radius: 0.35 + Math.sqrt(t) * 3.6, layerId: l.def.id });
      });
    }
    this.globe.pointsData(bars);

    const ringLayers = this.layers.filter((l) => this.styles.get(l.def.id) === 'rings');
    const rings: RingDatum[] = [];
    const hotspots: BarDatum[] = [];
    for (const l of ringLayers) {
      let ranked = l.ranked.filter((r) => r.value >= (l.def.minValue ?? -Infinity));
      if (this.quality === 'low') ranked = ranked.slice(0, 20);
      for (const r of ranked) {
        const c = this.places.get(r.iso);
        if (!c) continue;
        const t = l.t(r.value);
        const color = l.color(r.value);
        const shape = this.shapes.get(r.iso);
        const ground = shape && ownerExtruded ? this.polygonAlt(shape) : 0.006;
        rings.push({
          iso: r.iso,
          lat: c.lat,
          lng: c.lng,
          alt: ground + 0.003,
          maxR: 1.2 + t * 7,
          color,
          period: 1700 - t * 700,
          speed: 1.2 + t * 2.4,
        });
        hotspots.push({ kind: 'bar', iso: r.iso, lat: c.lat, lng: c.lng, alt: ground + 0.01 + t * 0.05, color: brighten(color, 0.35), radius: 0.3 + t * 0.55, layerId: l.def.id });
      }
    }
    // Live events at their exact spot: a glowing dot for each, pulsing rings on the strongest few.
    const eventLayers = this.layers.filter((l) => this.styles.get(l.def.id) === 'events' && l.data.events);
    const eventDots: BarDatum[] = [];
    const now = Date.now();
    for (const l of eventLayers) {
      const list = l.data.events!.slice(0, this.quality === 'high' ? 400 : 120);
      const ringCount = this.quality === 'high' ? 50 : 15;
      list.forEach((e, i) => {
        const t = l.t(e.value);
        // Fresh events are bright; a month old, they've faded to about half.
        const ageDays = e.time ? Math.max(0, (now - Date.parse(e.time)) / 86_400_000) : 0;
        const fade = Math.max(0.45, 1 - ageDays / 50);
        const color = withAlpha(l.color(e.value), fade);
        eventDots.push({ kind: 'bar', iso: e.iso ?? '', lat: e.lat, lng: e.lng, alt: 0.008 + t * 0.07, color, radius: 0.18 + t * 0.42, layerId: l.def.id });
        if (i < ringCount) {
          rings.push({ iso: e.iso ?? '', lat: e.lat, lng: e.lng, alt: 0.009, maxR: 1 + t * 6, color: l.color(e.value), period: 1900 - t * 900 + (i % 5) * 90, speed: 1 + t * 2.2 });
        }
      });
    }

    this.globe.ringsData(rings);
    if (hotspots.length || eventDots.length) this.globe.pointsData([...bars, ...hotspots, ...eventDots]);
    this.renderArcs();
    this.renderLabels();
  }

  // ---------- Channel: flows (arcs) ----------

  /** The flows to draw for a layer: the world's biggest, or (with a country tapped) that country's own. */
  private visibleFlows(l: LoadedLayer) {
    const all = l.flows ?? [];
    const high = this.quality === 'high';
    if (this.selected) {
      const sel = this.selected;
      return all.filter((f) => f.from === sel || f.to === sel).slice(0, high ? 60 : 30);
    }
    return all.slice(0, high ? 140 : 50);
  }

  private renderArcs() {
    const flowLayers = this.layers.filter((l) => this.styles.get(l.def.id) === 'flows' && l.flows);
    const arcs: ArcDatum[] = [];
    const particleArcs: ParticleArc[] = [];
    const high = this.quality === 'high';
    const still = prefersReducedMotion();
    flowLayers.forEach((l, li) => {
      for (const f of this.visibleFlows(l)) {
        const a = this.places.get(f.from);
        const b = this.places.get(f.to);
        if (!a || !b || a === b) continue;
        const t = l.t(f.value);
        const color = l.color(f.value);
        const dist = greatCircleDeg(a.lat, a.lng, b.lat, b.lng);
        // Higher arcs for longer routes; stacked flow layers fly at slightly different heights.
        const alt = Math.min(0.32, 0.04 + dist / 520) * (1 + li * 0.15);
        const text = `${this.places.get(f.from)?.name ?? f.from} → ${this.places.get(f.to)?.name ?? f.to}: ${l.format(f.value)} ${l.def.unit}`;
        const base = { from: f.from, to: f.to, value: f.value, layerId: l.def.id, text, startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng, alt };
        const width = 0.1 + t * (high ? 0.75 : 0.6);
        // The route: a faint arc, brighter towards where the flow arrives. A thin line on low quality (cheap).
        arcs.push({ ...base, color: [withAlpha(color, 0.08), withAlpha(color, high ? 0.4 : 0.5)], stroke: high ? width * 0.45 : null, dash: 1, gap: 0, initGap: 0, time: 0 });
        // The stream: bright pulses moving from origin to destination. Bigger flows send longer, faster pulses.
        arcs.push({
          ...base,
          color: [withAlpha(color, 0.5), brighten(color, 0.3)],
          stroke: width,
          dash: 0.12 + t * 0.18,
          gap: 0.35 - t * 0.12,
          initGap: hash01(f.from + f.to),
          time: still ? 0 : (1400 + dist * 30) * (1.3 - t * 0.5),
        });
        // Particles ride the same route, a little slower than the pulses so the two don't move in lockstep.
        particleArcs.push({
          startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng, alt, color: brighten(color, 0.15), t,
          duration: (2000 + dist * 40) * (1.3 - t * 0.5), phase: hash01(f.to + f.from),
        });
      }
    });
    // Biggest flows first, so phones (which take only the top few) show the ones that matter.
    particleArcs.sort((x, y) => y.t - x.t);
    this.particles.setArcs(particleArcs);
    // Threads: a soft glowing line with a bright spark running along it.
    for (const th of this.threads.slice(0, high ? 24 : 12)) {
      const a = this.places.get(th.from);
      const b = this.places.get(th.to);
      if (!a || !b || a === b) continue;
      const dist = greatCircleDeg(a.lat, a.lng, b.lat, b.lng);
      const base = {
        from: th.from, to: th.to, value: 0, layerId: 'thread', text: `${a.name} ↔ ${b.name}`,
        startLat: a.lat, startLng: a.lng, endLat: b.lat, endLng: b.lng, alt: Math.min(0.45, 0.08 + dist / 380),
      };
      arcs.push({ ...base, color: [withAlpha(th.color, 0.45), withAlpha(th.color, 0.85)], stroke: high ? 0.3 : 0.25, dash: 1, gap: 0, initGap: 0, time: 0 });
      arcs.push({
        ...base,
        color: [withAlpha(brighten(th.color, 0.3), 0.2), brighten(th.color, 0.6)],
        stroke: high ? 0.75 : 0.55,
        dash: 0.14,
        gap: 0.86,
        initGap: hash01(th.from + th.to),
        time: still ? 0 : 1800 + dist * 20,
      });
    }
    this.globe.arcsData(arcs);
  }

  private renderLabels() {
    const labels: LabelDatum[] = [];
    const top = this.layers[this.layers.length - 1];
    const seen = new Set<string>();
    if (top && top.data.events && this.styles.get(top.def.id) === 'events') {
      // Event layers label their strongest events where they happened.
      const n = Math.min(top.def.labelTop ?? 0, this.quality === 'high' ? 4 : 2);
      for (const e of top.data.events.slice(0, n)) {
        labels.push({ iso: e.iso ?? '', lat: e.lat, lng: e.lng, text: top.def.events?.formatValue ? `${top.def.events.formatValue(e.value)} ${shortPlace(e.title)}` : shortPlace(e.title), size: 1.3, color: THEME.label, alt: 0.03 });
        if (e.iso) seen.add(e.iso);
      }
    } else if (top && top.flows && this.selected && this.styles.get(top.def.id) === 'flows') {
      // A tapped country on a flow layer: label its biggest partners with the size of each flow.
      const sel = this.selected;
      const partners = top.flows.filter((f) => f.from === sel || f.to === sel).slice(0, this.quality === 'high' ? 5 : 3);
      for (const f of partners) {
        const other = f.from === sel ? f.to : f.from;
        const c = this.places.get(other);
        if (!c || seen.has(other)) continue;
        seen.add(other);
        labels.push({ iso: other, lat: c.lat, lng: c.lng, text: `${c.name} ${top.format(f.value)}`, size: 1.3, color: THEME.label, alt: 0.02 + this.labelLift(c) });
      }
    } else if (top?.data.regions) {
      // One number per world region: one label each, so no country looks like it has its own number.
      for (const r of top.data.regions.list) {
        labels.push({ iso: '', lat: r.lat, lng: r.lng, text: `${r.name} ${top.format(r.value)}`, size: 1.5, color: THEME.label, alt: 0.03 });
      }
    } else if (top) {
      const n = Math.min(top.def.labelTop ?? 0, this.quality === 'high' ? 5 : 3);
      for (const r of top.ranked.slice(0, n)) {
        const c = this.places.get(r.iso);
        if (!c || (top.def.minValue !== undefined && r.value < top.def.minValue)) continue;
        seen.add(r.iso);
        labels.push({
          iso: r.iso,
          lat: c.lat,
          lng: c.lng,
          text: `${c.name} ${top.format(r.value)}`,
          size: 1.5,
          color: THEME.label,
          alt: 0.03 + this.labelLift(c),
        });
      }
    }
    const zoomed = this.zoomLabelSet();
    const cities = this.citySet();
    this.zoomKey = zoomed.map((p) => p.iso).join(',') + '|' + cities.map((c) => c.name).join(',');
    for (const c of cities) {
      labels.push({ iso: c.iso, lat: c.lat, lng: c.lng, text: `${c.name} ${formatPop(c.population)}`, size: c.capital ? 0.62 : 0.5, color: c.capital ? '#ffe6a8' : 'rgba(255, 236, 200, 0.85)', alt: 0.012 });
    }
    if (zoomed.length && top && !top.data.events && !top.flows && !top.data.regions) {
      for (const c of zoomed) {
        if (seen.has(c.iso) || c.iso === this.selected || c.iso === this.compare) continue;
        const v = top.data.values[c.iso]?.[0];
        const est = v === undefined ? top.estimates?.[c.iso] : undefined;
        if (v === undefined && !est) continue;
        seen.add(c.iso);
        // Zoomed out in the Numbers style, just the number (names would crowd it); closer, name and number.
        const far = this.globe.pointOfView().altitude > 1.35;
        const num = v !== undefined ? top.format(v) : `≈${top.format(est!.value)}`;
        labels.push({
          iso: c.iso, lat: c.lat, lng: c.lng,
          text: far ? num : `${c.name} ${num}`,
          size: far ? Math.min(1.9, 0.6 * this.globe.pointOfView().altitude) : 0.75,
          color: v !== undefined ? THEME.label : 'rgba(200, 215, 240, 0.6)', alt: 0.015 + this.labelLift(c) + this.towerTop(top, c.iso),
        });
      }
    }
    for (const iso of [this.selected, this.compare]) {
      if (!iso || seen.has(iso)) continue;
      const c = this.places.get(iso);
      if (c) labels.push({ iso: c.iso, lat: c.lat, lng: c.lng, text: c.name, size: 1.8, color: '#ffffff', alt: 0.02 + this.labelLift(c) });
    }
    // The label font only has plain Latin letters: "Yaoundé" would show as "Yaound?".
    for (const l of labels) l.text = plainText(l.text);
    this.globe.labelsData(labels);
  }

  // ---------- Zoomed-in value labels ----------
  // Zoomed in (closer than about a continent), every country in view gets a small label with its value on the
  // top layer, so neighbours can be compared by number rather than by a slight difference in colour or height.

  private cities: City[] = [];
  /** The zoom ladder's city level: cities with their population, once zoomed in close. */
  setCities(cities: City[]) {
    this.cities = cities;
    this.zoomKey = '';
    this.renderLabels();
  }

  /** Cities in view when zoomed in close (biggest first), or none. */
  private citySet(): City[] {
    if (!this.cities.length) return [];
    const pov = this.globe.pointOfView();
    if (pov.altitude > 0.75) return [];
    const radius = 6 + pov.altitude * 22;
    const max = this.quality === 'high' ? 24 : 12;
    const out: City[] = [];
    for (const c of this.cities) {
      if (greatCircleDeg(pov.lat, pov.lng, c.lat, c.lng) < radius) out.push(c);
      if (out.length >= max) break;
    }
    return out;
  }

  /** Below this altitude the zoom ladder is at city level (also used by the sidebar). */
  static CITY_ALT = 0.75;

  private zoomTimer = 0;
  private zoomKey = '';
  private zoomLabelsOn = true;
  /** "Numbers" display style: label countries with their number at every zoom, not just close up. */
  private numbersOn = false;

  setNumbers(on: boolean) {
    if (on === this.numbersOn) return;
    this.numbersOn = on;
    this.zoomKey = '';
    this.renderLabels();
  }

  setZoomLabels(on: boolean) {
    this.zoomLabelsOn = on;
    this.zoomKey = '';
    this.renderLabels();
  }

  private scheduleZoomLabels() {
    clearTimeout(this.zoomTimer);
    this.zoomTimer = window.setTimeout(() => {
      const key = this.zoomLabelSet().map((p) => p.iso).join(',') + '|' + this.citySet().map((c) => c.name).join(',');
      if (key !== this.zoomKey) this.renderLabels();
    }, 250);
  }

  /** The countries in view when zoomed in, biggest first (none when zoomed out). */
  private zoomLabelSet(): Place[] {
    if (!this.zoomLabelsOn && !this.numbersOn) return [];
    const pov = this.globe.pointOfView();
    if (pov.altitude > 1.35 && !this.numbersOn) return [];
    const radius = Math.min(68, 12 + pov.altitude * 26); // degrees of arc from the centre of the view
    const max = this.numbersOn && pov.altitude > 1.35 ? (this.quality === 'high' ? 34 : 22) : this.quality === 'high' ? 40 : 22;
    const out: { p: Place; d: number; size: number }[] = [];
    for (const f of this.countries) {
      const p = this.places.get(f.properties.iso);
      if (!p) continue;
      const d = greatCircleDeg(pov.lat, pov.lng, p.lat, p.lng);
      if (d < radius) out.push({ p, d, size: shapeSize(f) });
    }
    // At city level, fewer country labels so the cities can be read.
    return out.sort((a, b) => b.size - a.size).slice(0, pov.altitude <= GlobeEngine.CITY_ALT ? 8 : max).map((x) => x.p);
  }

  /** Height of a country's tower (spikes style), so its label sits on top. */
  private towerTop(l: LoadedLayer, iso: string): number {
    if (this.styles.get(l.def.id) !== 'bars') return 0;
    const v = l.data.values[iso]?.[0];
    return v === undefined ? 0 : 0.01 + l.t(v) * 0.14 * (l.towerScale ?? 1);
  }

  /** Lift labels above extruded countries so they don't get buried. */
  private labelLift(c: Place) {
    const owner = this.polygonOwner();
    const shape = this.shapes.get(c.iso);
    return shape && owner && this.styles.get(owner.def.id) === 'extruded' ? this.polygonAlt(shape) : 0;
  }
}

/** "M6.1 · 23 km SSE of Hualien City, Taiwan" → "Taiwan"; other titles are kept, cut to fit. */
function shortPlace(title: string): string {
  const place = title.includes(' · ') ? title.split(' · ').pop()! : title;
  const tail = place.includes(', ') ? place.split(', ').pop()! : place.replace(/^\d+ km [NSEW]+ of /, '');
  return tail.length > 28 ? tail.slice(0, 27) + '…' : tail;
}

/** Rough size of a country shape (its bounding box, in square degrees), to label big countries first. */
const sizeCache = new WeakMap<object, number>();
function shapeSize(f: CountryFeature): number {
  const hit = sizeCache.get(f);
  if (hit !== undefined) return hit;
  let minX = 180, maxX = -180, minY = 90, maxY = -90;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  walk((f.geometry as { coordinates?: unknown }).coordinates);
  const size = Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
  sizeCache.set(f, size);
  return size;
}

/** Angle between two points on the globe, in degrees. */
function greatCircleDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dl = (lng2 - lng1) * DEG;
  const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
  return Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
}

/** A steady pseudo-random 0..1 from a string, so dashes on different arcs don't all move in step. */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function offsetAround(i: number, n: number, r: number): [number, number] {
  const a = (i / n) * Math.PI * 2 + Math.PI / 4;
  return [Math.sin(a) * r, Math.cos(a) * r];
}

export function withAlpha(c: string, a: number): string {
  const col = rgb(c);
  col.opacity = a;
  return col.formatRgb();
}

function brighten(c: string, amt: number): string {
  const col = rgb(c);
  const f = (x: number) => x + (255 - x) * amt;
  return rgb(f(col.r), f(col.g), f(col.b), col.opacity).formatRgb();
}
