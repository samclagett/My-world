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

// ---------- The two-way colour key ----------
// Needs met: low 0–4, middle 5–8, high 9–11. Boundaries crossed: few 0–1, some 2–3, many 4–6.
const KEY = [
  // boundaries: few,  some,      many
  ['#5b6ee0', '#8a5ab8', '#ff3d5a'], // needs met: low
  ['#3fb5a6', '#a9a46a', '#e2643a'], // middle
  ['#4ade80', '#c9e36b', '#ff9a3d'], // high
];
const needClass = (met: number) => (met >= 9 ? 2 : met >= 5 ? 1 : 0);
const boundClass = (crossed: number) => (crossed >= 4 ? 2 : crossed >= 2 ? 1 : 0);
export const keyColor = (met: number, crossed: number) => KEY[needClass(met)][boundClass(crossed)];
const KEY_NAMES = [
  ['Falling short, within limits', 'Falling short, some overshoot', 'Falling short and overshooting'],
  ['Partly meeting needs, within limits', 'Partly meeting needs, some overshoot', 'Partly meeting needs, overshooting'],
  ['Meeting needs within limits', 'Meeting needs, some overshoot', 'Meeting needs by overshooting'],
];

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

// ---------- World view: the grid ----------

export function planetWorld(ins: Insights, iso: string | null, cell: string | null, countryName: (i: string) => string, defs: Map<string, LayerDefinition>): string {
  const pts = points(ins);
  if (!pts.length) return `<div class="empty"><p class="muted">The doughnut data hasn’t been fetched yet. It will appear after the next data refresh.</p></div>`;
  const year = Math.max(...pts.map((p) => p.year));
  const best = pts.filter((p) => p.met >= 9 && p.crossed <= 1);
  const ideal = pts.filter((p) => p.met === 11 && p.crossed === 0);
  const sel = iso ? pts.find((p) => p.iso === iso) : undefined;
  const cellPts = cell ? pts.filter((p) => `${p.crossed},${p.met}` === cell) : [];
  const src = defs.get(SOCIAL_ID)?.source;
  return `<section class="card planet">
    <h3>Planet vs people <span class="muted small">${year}</span></h3>
    <p class="desc">Each dot is a country. Up = more of its people’s basic needs met (of 11). Right = more planetary boundaries crossed (of 6), if everyone lived the same way. The goal is the top-left corner: a good life for all, within the planet’s limits.</p>
    ${gridSvg(pts, iso, cell)}
    <p class="small muted planet-axis">← fewer boundaries crossed · more →</p>
    ${sel ? `<p class="planet-sel"><span class="dot" style="--cat:${keyColor(sel.met, sel.crossed)}"></span><b>${esc(countryName(sel.iso))}</b>: meets ${sel.met} of 11 needs, crosses ${sel.crossed} of 6 boundaries</p>` : ''}
    ${cell ? `<div class="planet-cell"><p class="small muted">${cellPts.length} ${cellPts.length === 1 ? 'country' : 'countries'} meeting ${cell.split(',')[1]} needs and crossing ${cell.split(',')[0]} boundaries:</p>
      <div>${cellPts.map((p) => `<button class="chip" data-iso="${esc(p.iso)}">${esc(countryName(p.iso))}</button>`).join('')}</div></div>` : '<p class="small muted">Tap a square to list its countries.</p>'}
    <p class="planet-fact"><b>${ideal.length ? `${ideal.length}` : 'No'}</b> ${ideal.length === 1 ? 'country meets' : 'countries meet'} every need without crossing any boundary. ${best.length} ${best.length === 1 ? 'comes' : 'come'} close (9+ needs, 1 or no boundaries).</p>
    ${keyTable()}
    <p class="card-src show">Source: <a href="${esc(src?.url ?? 'https://goodlife.leeds.ac.uk/')}" target="_blank" rel="noopener">${esc(src?.name ?? 'University of Leeds')}</a> · ${year}</p>
  </section>
  ${liveScatter(ins, iso, defs)}`;
}

function gridSvg(pts: Point[], iso: string | null, cell: string | null): string {
  const cols = 7, rows = 12;
  const left = 18, top = 4, cw = 38, ch = 24;
  const w = left + cols * cw + 2, h = top + rows * ch + 16;
  const byCell = new Map<string, Point[]>();
  for (const p of pts) {
    const k = `${p.crossed},${p.met}`;
    if (!byCell.has(k)) byCell.set(k, []);
    byCell.get(k)!.push(p);
  }
  let bg = '', dots = '', hits = '';
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const cx = left + x * cw;
      const cy = top + (rows - 1 - y) * ch;
      const col = keyColor(y, x);
      const k = `${x},${y}`;
      bg += `<rect x="${cx + 1}" y="${cy + 1}" width="${cw - 2}" height="${ch - 2}" rx="4" fill="${col}" fill-opacity="${k === cell ? 0.42 : 0.1}"${k === cell ? ` stroke="${col}" stroke-width="1.2"` : ''}/>`;
      const list = byCell.get(k);
      if (list?.length) {
        // Dots packed into the square, a few per row.
        const per = Math.max(5, Math.ceil(Math.sqrt(list.length * (cw / ch))));
        const gap = Math.min(5.4, (cw - 6) / per);
        const nRows = Math.ceil(list.length / per);
        const gy = Math.min(gap, (ch - 6) / Math.max(1, nRows));
        list.forEach((p, i) => {
          const px = cx + 4 + gap / 2 + (i % per) * gap;
          const py = cy + ch - 4 - gy / 2 - Math.floor(i / per) * gy;
          const isSel = p.iso === iso;
          dots += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${isSel ? 3.8 : 2.3}" fill="${isSel ? '#fff' : col}"${isSel ? ' class="sel"' : ''}/>`;
        });
        hits += `<rect class="hit" x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="transparent" data-action="planet-cell" data-cell="${k}"><title>${list.length} countries</title></rect>`;
      }
    }
  }
  const axis = Array.from({ length: cols }, (_, x) => `<text x="${left + x * cw + cw / 2}" y="${h - 3}" text-anchor="middle">${x}</text>`).join('')
    + [0, 3, 6, 9, 11].map((y) => `<text x="${left - 5}" y="${top + (rows - 1 - y) * ch + ch / 2 + 3}" text-anchor="end">${y}</text>`).join('');
  return `<svg class="planet-grid" viewBox="0 0 ${w} ${h}" role="img" aria-label="Countries by social needs met and planetary boundaries crossed">${bg}${dots}<g class="axis">${axis}</g>${hits}</svg>`;
}

function keyTable(): string {
  return `<details class="planet-key"><summary>What the colours mean</summary><ul>
    ${[2, 1, 0].flatMap((n) => [0, 1, 2].map((b) => `<li><span class="sw" style="background:${KEY[n][b]}"></span>${KEY_NAMES[n][b]}</li>`)).join('')}
  </ul><p class="small muted">Needs met: low 0–4, middle 5–8, high 9–11 of 11. Boundaries crossed: few 0–1, some 2–3, many 4–6 of 6.</p></details>`;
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
    <h3>Checked with the latest data <span class="muted small">${co2.latestYear}</span></h3>
    <p class="desc">Life expectancy against CO₂ per person. Dots are coloured as in the grid above. Long, healthy lives are possible at low emissions: look for dots high up and to the left of the dashed line (about 1.6 t a person a year: the per-person CO₂ limit in the Leeds team’s 2018 study).</p>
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
    ${pt ? `<p class="big" style="--accent:${keyColor(pt.met, pt.crossed)}">${pt.met}<span class="unit"> of 11 needs met</span> · ${pt.crossed}<span class="unit"> of 6 boundaries crossed</span></p>` : ''}
    ${chart || `<p class="muted">No doughnut data for ${esc(name)}.</p>`}
    ${chart ? `<p class="desc">The green ring is the safe and just space. Red wedges inside it are needs not yet met; red wedges outside are boundaries crossed (scaled to ${esc(name)}’s share of the world’s people).</p>` : ''}
    ${list(d?.social?.indicators, soc, 'social') ? `<p class="prog-head">Social needs</p>${list(d?.social?.indicators, soc, 'social')}` : ''}
    ${list(d?.biophysical?.indicators, bio, 'bio') ? `<p class="prog-head">Planetary boundaries</p>${list(d?.biophysical?.indicators, bio, 'bio')}` : ''}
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

/** A stand-in layer that colours each country by where it sits in the grid (see the colour key). */
export function planetLayer(ins: Insights, defs: Map<string, LayerDefinition>): LoadedLayer | null {
  const pts = points(ins);
  const base = defs.get(SOCIAL_ID);
  if (!pts.length || !base) return null;
  const values: Record<string, [number, number]> = {};
  for (const p of pts) values[p.iso] = [needClass(p.met) * 3 + boundClass(p.crossed), p.year];
  const flat = KEY.flat();
  const palette = (t: number) => flat[Math.max(0, Math.min(8, Math.round(t * 8)))];
  const year = Math.max(...pts.map((p) => p.year));
  const def: LayerDefinition = {
    ...base,
    id: 'planet',
    name: 'Planet vs people',
    shortName: 'Planet vs people',
    unit: 'needs met × boundaries crossed',
    style: 'choropleth',
    scale: { type: 'linear', domain: [0, 8], palette },
    format: (v: number) => KEY_NAMES[Math.floor(v / 3)]?.[v % 3] ?? '',
    labelTop: 0,
    timeSeries: false,
  };
  const ranked = Object.entries(values).map(([iso, [value, y]]) => ({ iso, value, year: y }));
  const t = (v: number) => v / 8;
  return {
    def,
    data: { id: 'planet', unit: def.unit, latestYear: year, updated: ins.generated, source: { name: base.source.name, url: base.source.url }, countries: ranked.length, values, series: {} },
    t,
    color: (v: number) => palette(t(v)),
    domain: [0, 8],
    ranked,
    rank: new Map(ranked.map((r, i) => [r.iso, i + 1])),
    format: def.format!,
  };
}
