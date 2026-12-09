// Planet vs people: where each country sits on meeting its people's needs versus staying within the
// planet's limits, doughnut-economics style (Kate Raworth's doughnut; data from the University of Leeds,
// Fanning et al. 2022). The world view is a grid of every country by needs met and boundaries crossed;
// a country view draws its own doughnut. A second chart checks the same trade-off with the latest data
// (CO₂ per person against life expectancy).
import type { LayerDefinition, LoadedLayer } from '../layers/types';
import { dataUrl } from '../layers/data';
import { esc } from '../ui/dom';
import type { Insights } from './insights';

export interface DoughnutFile {
  social?: { year: number; indicators: string[]; values: Record<string, (number | null)[]> };
  biophysical?: { year: number; indicators: string[]; values: Record<string, (number | null)[]> };
  source?: { name: string; url: string; note?: string };
}

let doughnutPromise: Promise<DoughnutFile | null> | null = null;
export function loadDoughnut(): Promise<DoughnutFile | null> {
  doughnutPromise ??= fetch(dataUrl('doughnut.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return doughnutPromise;
}

export const SOCIAL_ID = 'social-thresholds';
export const BOUNDS_ID = 'planetary-boundaries';

// ---------- Four groups ----------
// Two plain questions per country: does it meet most of its people's basic needs (6 or more of 11)?
// And does it stay within the planet's limits (crossing 2 or fewer of 6)? That gives four groups.
export type Group = 'goal' | 'over' | 'short' | 'both';
const MOST_NEEDS = 6;
const FEW_LIMITS = 2;
export const groupOf = (met: number, crossed: number): Group =>
  met >= MOST_NEEDS ? (crossed <= FEW_LIMITS ? 'goal' : 'over') : crossed <= FEW_LIMITS ? 'short' : 'both';
export const GROUPS: Record<Group, { name: string; short: string; color: string; text: string }> = {
  goal: { name: 'Good life, within the planet’s limits', short: 'The goal', color: '#4ade80', text: 'Meets most needs and stays within most limits.' },
  over: { name: 'Good life, but overshooting', short: 'Overshooting', color: '#ff9a3d', text: 'Meets most needs, but by using far more than a fair share of the planet.' },
  short: { name: 'Within limits, but needs unmet', short: 'Falling short', color: '#5b9ee0', text: 'Uses little of the planet, but many people lack basics like food, health or income.' },
  both: { name: 'Falling short and overshooting', short: 'Both', color: '#ff3d5a', text: 'Crosses limits and still leaves many needs unmet.' },
};
const ORDER: Group[] = ['goal', 'over', 'short', 'both'];
export const keyColor = (met: number, crossed: number) => GROUPS[groupOf(met, crossed)].color;

interface Point { iso: string; met: number; crossed: number; year: number }

function points(ins: Insights): Point[] {
  const s = ins.layers[SOCIAL_ID];
  const b = ins.layers[BOUNDS_ID];
  if (!s || !b) return [];
  const out: Point[] = [];
  for (const [iso, [met, year]] of Object.entries(s.latest)) {
    const c = b.latest[iso];
    if (c && c[1] === year) out.push({ iso, met, crossed: c[0], year });
  }
  return out;
}

/** Closest to the goal: most needs met for the fewest limits crossed. */
const closeness = (p: Point) => p.met / 11 - p.crossed / 6;

// ---------- World view ----------

export function planetWorld(ins: Insights, iso: string | null, cell: string | null, countryName: (i: string) => string, defs: Map<string, LayerDefinition>): string {
  const pts = points(ins);
  if (!pts.length) return `<div class="empty"><p class="muted">The doughnut data hasn’t been fetched yet. It will appear after the next data refresh.</p></div>`;
  const year = Math.max(...pts.map((p) => p.year));
  const by = new Map<Group, Point[]>(ORDER.map((g) => [g, []]));
  for (const p of pts) by.get(groupOf(p.met, p.crossed))!.push(p);
  const closest = [...pts].sort((a, b) => closeness(b) - closeness(a)).slice(0, 3);
  const open = (ORDER as string[]).includes(cell ?? '') ? (cell as Group) : null;
  const sel = iso ? pts.find((p) => p.iso === iso) : undefined;
  const src = defs.get(SOCIAL_ID)?.source;
  const tile = (g: Group) => {
    const list = by.get(g)!;
    const info = GROUPS[g];
    return `<button class="pv-tile${open === g ? ' on' : ''}${list.length ? '' : ' empty'}" style="--g:${info.color}" data-action="planet-cell" data-cell="${g}">
      <span class="pv-n">${list.length}</span>
      <span class="pv-name">${esc(info.name)}</span>
      <span class="pv-text">${esc(g === 'goal' && !list.length ? 'No country yet. This is what we’re aiming for.' : info.text)}</span>
    </button>`;
  };
  const openList = open
    ? (by.get(open)!.length
      ? `<div class="planet-cell"><p class="small muted">${esc(GROUPS[open].name)}:</p><div>${by.get(open)!.sort((a, b) => closeness(b) - closeness(a)).map((p) => `<button class="chip" data-iso="${esc(p.iso)}">${esc(countryName(p.iso))} <span class="muted">${p.met}/11 · ${p.crossed}/6</span></button>`).join('')}</div></div>`
      : `<div class="planet-cell"><p class="small">Closest to the goal: ${closest.map((p) => `<button class="chip" data-iso="${esc(p.iso)}">${esc(countryName(p.iso))} <span class="muted">${p.met}/11 · ${p.crossed}/6</span></button>`).join('')}</p></div>`)
    : '';
  return `<section class="card planet">
    <h3>Planet vs people <span class="muted small">${year}</span></h3>
    <p class="desc"><b>The question:</b> can a country give its people a good life without taking more than its fair share of the planet? Researchers checked each country on <b>11 basic needs</b> (enough food, health, education, income, energy…) and <b>6 planetary limits</b> (CO₂, land, fertiliser, materials…, measured per person against a fair share).</p>
    <p class="pv-answer">${by.get('goal')!.length ? `<b>${by.get('goal')!.length}</b> of ${pts.length} countries manage both.` : `<b>No country</b> of the ${pts.length} studied manages both yet.`} Rich countries meet needs by overshooting; poorer ones stay within limits but fall short.</p>
    <div class="pv-tiles">${ORDER.map(tile).join('')}</div>
    ${openList || '<p class="small muted">Tap a group to list its countries. The globe is coloured the same way.</p>'}
    ${quadrantSvg(pts, iso)}
    ${sel ? `<p class="planet-sel"><span class="dot" style="--cat:${keyColor(sel.met, sel.crossed)}"></span><b>${esc(countryName(sel.iso))}</b>: meets ${sel.met} of 11 needs, crosses ${sel.crossed} of 6 limits</p>` : ''}
    <p class="small muted">“Most needs” means 6 or more of 11; “within limits” means crossing 2 or fewer of 6. Tap a country for its own doughnut.</p>
    <p class="card-src show">Source: <a href="${esc(src?.url ?? 'https://goodlife.leeds.ac.uk/')}" target="_blank" rel="noopener">${esc(src?.name ?? 'University of Leeds')}</a> · ${year}</p>
  </section>
  ${liveScatter(ins, iso, defs)}`;
}

/** Every country as a dot: needs met (up) against limits crossed (right), with the four groups shaded. */
function quadrantSvg(pts: Point[], iso: string | null): string {
  const w = 300, h = 210, l = 24, b = 26, t = 8, r = 6;
  const sx = (c: number) => l + ((c + 0.5) / 7) * (w - l - r);
  const sy = (m: number) => t + (1 - (m + 0.5) / 12) * (h - t - b);
  const midX = sx(FEW_LIMITS + 0.5), midY = sy(MOST_NEEDS - 0.5);
  const zone = (x0: number, y0: number, x1: number, y1: number, g: Group) =>
    `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${GROUPS[g].color}" fill-opacity=".09"${g === 'goal' ? ` stroke="${GROUPS.goal.color}" stroke-dasharray="4 3" stroke-opacity=".7"` : ''}/>`;
  const zones = zone(l, t, midX, midY, 'goal') + zone(midX, t, w - r, midY, 'over') + zone(l, midY, midX, h - b, 'short') + zone(midX, midY, w - r, h - b, 'both');
  // Several countries share each spot, so they're spread out a little.
  const count = new Map<string, number>();
  const dots = pts
    .map((p) => {
      const k = `${p.met},${p.crossed}`;
      const i = count.get(k) ?? 0;
      count.set(k, i + 1);
      const a = i * 2.4, rr = i ? 2.6 + Math.sqrt(i) * 2.2 : 0;
      const x = sx(p.crossed) + Math.cos(a) * rr, y = sy(p.met) + Math.sin(a) * rr * 0.7;
      const isSel = p.iso === iso;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 4.5 : 2.6}" fill="${isSel ? '#fff' : keyColor(p.met, p.crossed)}"${isSel ? ' class="sel"' : ''} data-iso="${p.iso}"/>`;
    })
    .join('');
  const labels = `<text x="${l + 4}" y="${t + 11}" class="ql goal">The goal</text><text x="${w - r - 4}" y="${t + 11}" text-anchor="end" class="ql">Overshooting</text><text x="${l + 4}" y="${h - b - 5}" class="ql">Falling short</text><text x="${w - r - 4}" y="${h - b - 5}" text-anchor="end" class="ql">Both</text>`;
  const axis = [0, 2, 4, 6].map((c) => `<text x="${sx(c)}" y="${h - 12}" text-anchor="middle">${c}</text>`).join('') + [0, 6, 11].map((m) => `<text x="${l - 5}" y="${sy(m) + 3}" text-anchor="end">${m}</text>`).join('');
  return `<svg class="planet-grid" viewBox="0 0 ${w} ${h}" role="img" aria-label="Countries by needs met and planetary limits crossed">${zones}${labels}<g class="axis">${axis}<text x="${(l + w) / 2}" y="${h - 1}" text-anchor="middle">planetary limits crossed (of 6) →</text></g>${dots}</svg>
    <p class="small muted planet-axis">↑ basic needs met (of 11)</p>`;
}

// ---------- The same trade-off with the latest data ----------

function liveScatter(ins: Insights, iso: string | null, defs: Map<string, LayerDefinition>): string {
  const co2 = ins.layers['co2-per-capita'];
  const life = ins.layers['life-expectancy'];
  if (!co2 || !life) return '';
  const pts: { iso: string; x: number; y: number }[] = [];
  for (const [i, [x]] of Object.entries(co2.latest)) {
    const y = life.latest[i]?.[0];
    if (y !== undefined && x > 0) pts.push({ iso: i, x, y });
  }
  const w = 290, h = 200, l = 30, b = 22, t = 8, r = 8;
  const lx0 = Math.log10(0.05), lx1 = Math.log10(40);
  const sx = (x: number) => l + ((Math.log10(Math.max(0.05, Math.min(40, x))) - lx0) / (lx1 - lx0)) * (w - l - r);
  const sy = (y: number) => t + (1 - (Math.max(50, Math.min(86, y)) - 50) / 36) * (h - t - b);
  const s = ins.layers[SOCIAL_ID], bb = ins.layers[BOUNDS_ID];
  const colorOf = (i: string) => {
    const m = s?.latest[i]?.[0], c = bb?.latest[i]?.[0];
    return m !== undefined && c !== undefined ? keyColor(m, c) : '#7c879c';
  };
  // About 1.6 t CO₂ per person a year: the per-person CO₂ boundary in O'Neill et al. (2018), the first Leeds study.
  const fair = sx(1.6);
  const sel = iso ? pts.find((p) => p.iso === iso) : undefined;
  const dots = pts
    .filter((p) => p.iso !== iso)
    .map((p) => `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="2.6" fill="${colorOf(p.iso)}" fill-opacity=".8" data-iso="${p.iso}"><title>${p.iso}</title></circle>`)
    .join('');
  const ticksX = [0.1, 1, 10].map((x) => `<text x="${sx(x)}" y="${h - 6}" text-anchor="middle">${x}</text>`).join('');
  const ticksY = [55, 65, 75, 85].map((y) => `<text x="${l - 5}" y="${sy(y) + 3}" text-anchor="end">${y}</text><line x1="${l}" x2="${w - r}" y1="${sy(y)}" y2="${sy(y)}" class="gl"/>`).join('');
  const co2Def = defs.get('co2-per-capita');
  const lifeDef = defs.get('life-expectancy');
  return `<section class="card planet">
    <h3>The same question with newer data <span class="muted small">${co2.latestYear}</span></h3>
    <p class="desc">Up: how long people live. Right: how much CO₂ each person emits. Countries up and to the left of the dashed line give long lives on a fair share of CO₂ (about 1.6 t a person a year). Dots use the colours above.</p>
    <svg class="planet-scatter" viewBox="0 0 ${w} ${h}" role="img" aria-label="Life expectancy against CO2 per person">
      <g class="axis">${ticksY}${ticksX}</g>
      <line x1="${fair}" x2="${fair}" y1="${t}" y2="${h - b}" class="fair"/>
      ${dots}
      ${sel ? `<circle cx="${sx(sel.x)}" cy="${sy(sel.y)}" r="5" class="sel" fill="#fff"/>` : ''}
    </svg>
    <p class="small muted planet-axis">CO₂ per person, tonnes a year (log scale) → · ↑ life expectancy, years</p>
    <p class="card-src show">Sources: ${esc(co2Def?.source.name ?? 'Global Carbon Budget')}; ${esc(lifeDef?.source.name ?? 'UN')}</p>
  </section>`;
}

// ---------- Country view: its own doughnut ----------

export function planetCountry(iso: string, name: string, d: DoughnutFile | null, ins: Insights, defs: Map<string, LayerDefinition>): string {
  const soc = d?.social?.values[iso];
  const bio = d?.biophysical?.values[iso];
  const pt = points(ins).find((p) => p.iso === iso);
  const chart = soc || bio ? doughnutSvg(soc ?? [], bio ?? [], d!) : '';
  const list = (labels: string[] | undefined, vals: (number | null)[] | undefined, kind: 'social' | 'bio') =>
    labels && vals
      ? `<ul class="dn-list">${labels
          .map((lab, i) => {
            const v = vals[i];
            if (v === null || v === undefined) return `<li class="muted"><span>${esc(lab)}</span><span>no data</span></li>`;
            const ok = kind === 'social' ? v >= 1 : v <= 1;
            const txt = kind === 'social' ? (ok ? 'met' : `${Math.round(v * 100)}% of the way`) : ok ? `${Math.round(v * 100)}% of the limit` : `${v >= 10 ? Math.round(v) : v.toFixed(1)}× the limit`;
            return `<li class="${ok ? 'good' : 'bad'}"><span>${esc(lab)}</span><span>${esc(txt)}</span></li>`;
          })
          .join('')}</ul>`
      : '';
  return `<section class="card planet">
    <h3>${esc(name)}’s doughnut <span class="muted small">${d?.social?.year ?? ''}</span></h3>
    ${pt ? `<p class="big" style="--accent:${keyColor(pt.met, pt.crossed)}">${pt.met}<span class="unit"> of 11 needs met</span> · ${pt.crossed}<span class="unit"> of 6 limits crossed</span></p>
      <p class="pv-answer" style="--g:${keyColor(pt.met, pt.crossed)}"><span class="dot" style="--cat:${keyColor(pt.met, pt.crossed)}"></span>${esc(GROUPS[groupOf(pt.met, pt.crossed)].name)}. ${esc(GROUPS[groupOf(pt.met, pt.crossed)].text)}</p>` : ''}
    ${chart || `<p class="muted">No doughnut data for ${esc(name)}.</p>`}
    ${chart ? `<p class="desc">How to read it: the green ring is the target, enough for everyone without overusing the planet. Red wedges <b>inside</b> the ring are needs not yet met (the deeper, the bigger the gap). Orange wedges <b>outside</b> are limits crossed (the longer, the further over its fair share).</p>` : ''}
    ${list(d?.social?.indicators, soc, 'social') ? `<p class="prog-head">Social needs</p>${list(d?.social?.indicators, soc, 'social')}` : ''}
    ${list(d?.biophysical?.indicators, bio, 'bio') ? `<p class="prog-head">Planetary limits (fair share per person)</p>${list(d?.biophysical?.indicators, bio, 'bio')}` : ''}
    <p class="card-src show">Source: <a href="${esc(d?.source?.url ?? 'https://goodlife.leeds.ac.uk/')}" target="_blank" rel="noopener">${esc(d?.source?.name ?? 'University of Leeds')}</a></p>
  </section>
  ${liveScatter(ins, iso, defs)}`;
}

/** Kate Raworth's doughnut for one country: social shortfall inside the ring, ecological overshoot outside. */
function doughnutSvg(soc: (number | null)[], bio: (number | null)[], d: DoughnutFile): string {
  const size = 300, c = size / 2;
  const r1 = 62, r2 = 84; // the green ring: social foundation (inner) to ecological ceiling (outer)
  const maxOut = 36; // overshoot space outside the ring
  const wedge = (a0: number, a1: number, ra: number, rb: number) => {
    const p = (a: number, r: number) => `${(c + r * Math.sin(a)).toFixed(1)},${(c - r * Math.cos(a)).toFixed(1)}`;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(a0, rb)}A${rb},${rb} 0 ${large} 1 ${p(a1, rb)}L${p(a1, ra)}A${ra},${ra} 0 ${large} 0 ${p(a0, ra)}Z`;
  };
  let out = `<circle cx="${c}" cy="${c}" r="${(r1 + r2) / 2}" fill="none" stroke="#3fae6a" stroke-opacity=".55" stroke-width="${r2 - r1}"/>`;
  // Social wedges (inside): how far short of the threshold, drawn inwards from the ring.
  const ns = soc.length || 11;
  const names = d.social?.indicators ?? [];
  soc.forEach((v, i) => {
    const a0 = (i / ns) * 2 * Math.PI + 0.03, a1 = ((i + 1) / ns) * 2 * Math.PI - 0.03;
    const title = `<title>${esc(names[i] ?? '')}</title>`;
    if (v === null) { out += `<path d="${wedge(a0, a1, r1 - 6, r1 - 2)}" fill="#7c879c" fill-opacity=".35">${title}</path>`; return; }
    if (v >= 1) { out += `<path d="${wedge(a0, a1, r1 - 5, r1 - 1)}" fill="#4ade80">${title}</path>`; return; }
    out += `<path d="${wedge(a0, a1, Math.max(6, r1 * v), r1 - 1)}" fill="#ff3d5a" fill-opacity=".85">${title}</path>`;
  });
  // Ecological wedges (outside): use within the limit fills the ring; overshoot spills outwards (log scale).
  const nb = bio.length || 6;
  const offset = Math.PI / nb;
  bio.forEach((v, i) => {
    const a0 = (i / nb) * 2 * Math.PI + offset + 0.04, a1 = ((i + 1) / nb) * 2 * Math.PI + offset - 0.04;
    if (v === null) return;
    if (v <= 1) { out += `<path d="${wedge(a0, a1, r2 - 6, r2 - 6 + 5 * v + 1)}" fill="#c9ffd8" fill-opacity=".7"/>`; return; }
    const ext = Math.min(maxOut, (Math.log2(v) / Math.log2(8)) * maxOut);
    out += `<path d="${wedge(a0, a1, r2 + 1, r2 + 2 + ext)}" fill="#ff9a3d" fill-opacity=".9"/>`;
  });
  // Short labels around the outside for the boundaries, inside for the needs.
  const label = (txt: string, a: number, r: number, cls: string) => {
    const x = c + r * Math.sin(a), y = c - r * Math.cos(a) + 3;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="${cls}">${esc(txt)}</text>`;
  };
  const short = (s: string) => s.replace('Ecological Footprint', 'Eco footprint').replace('Material Footprint', 'Materials').replace('Land-System Change', 'Land').replace('CO2 Emissions', 'CO₂').replace('Life Satisfaction', 'Happiness').replace('Life Expectancy', 'Health').replace('Access to Energy', 'Energy').replace('Income Poverty', 'Income').replace('Democratic Quality', 'Democracy').replace('Social Support', 'Support');
  // Boundary names around the outside; the needs are listed under the chart (eleven names don't fit inside).
  d.biophysical?.indicators.forEach((n, i) => { out += label(short(n), ((i + 0.5) / nb) * 2 * Math.PI + offset, r2 + maxOut + 10, 'dn-out'); });
  out += `<text x="${c}" y="${c - 4}" text-anchor="middle" class="dn-mid">needs</text><text x="${c}" y="${c + 9}" text-anchor="middle" class="dn-mid">inside</text>`;
  return `<svg class="doughnut" viewBox="0 0 ${size} ${size}" role="img" aria-label="Doughnut chart">${out}</svg>`;
}

// ---------- On the globe ----------

/** A stand-in layer that colours each country by its group (see GROUPS). */
export function planetLayer(ins: Insights, defs: Map<string, LayerDefinition>): LoadedLayer | null {
  const pts = points(ins);
  const base = defs.get(SOCIAL_ID);
  if (!pts.length || !base) return null;
  const values: Record<string, [number, number]> = {};
  for (const p of pts) values[p.iso] = [ORDER.indexOf(groupOf(p.met, p.crossed)), p.year];
  const palette = (t: number) => GROUPS[ORDER[Math.max(0, Math.min(3, Math.round(t * 3)))]].color;
  const year = Math.max(...pts.map((p) => p.year));
  const def: LayerDefinition = {
    ...base,
    id: 'planet',
    name: 'Planet vs people',
    shortName: 'Planet vs people',
    unit: 'group',
    style: 'choropleth',
    scale: { type: 'linear', domain: [0, 3], palette },
    format: (v: number) => GROUPS[ORDER[v]]?.short ?? '',
    labelTop: 0,
    timeSeries: false,
    categories: ORDER.map((g) => ({ label: GROUPS[g].short, color: GROUPS[g].color })),
  };
  const ranked = Object.entries(values).map(([iso, [value, y]]) => ({ iso, value, year: y }));
  const t = (v: number) => v / 3;
  return {
    def,
    data: { id: 'planet', unit: def.unit, latestYear: year, updated: ins.generated, source: { name: base.source.name, url: base.source.url }, countries: ranked.length, values, series: {} },
    t,
    color: (v: number) => palette(t(v)),
    domain: [0, 3],
    ranked,
    rank: new Map(ranked.map((r, i) => [r.iso, i + 1])),
    format: def.format!,
  };
}
