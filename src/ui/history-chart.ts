// The history chart on every layer card: tap or drag anywhere along it to read that year's (or day's) statistics.
// For layers with yearly data the globe follows along. With a mouse, just pointing previews the numbers.
// Keyboard: focus the chart and use the arrow keys, Home and End.
import { scaleLinear } from 'd3-scale';
import type { HistoryModel } from '../features/history';
import { esc } from './dom';

const W = 300;
const H = 128;
const TOP = 14;
const BOTTOM = 17;
const SIDE = 5;

/** Charts on screen, by key, so pointer events can find their numbers. */
const models = new Map<string, HistoryModel>();
/** Where the cursor was left on charts that don't move the globe. */
const parked = new Map<string, number>();

const clamp = (v: number, [a, b]: [number, number]) => Math.max(a, Math.min(b, v));
const sx = (m: HistoryModel, x: number) => {
  const pad = m.bars ? barWidth(m) / 2 : 0;
  return SIDE + pad + ((x - m.range[0]) / (m.range[1] - m.range[0] || 1)) * (W - 2 * SIDE - 2 * pad);
};
const barWidth = (m: HistoryModel) => Math.min(18, ((W - 2 * SIDE) / (m.range[1] - m.range[0] + 1)) * 0.74);

function yScale(m: HistoryModel) {
  const main = m.lines.find((s) => s.kind === 'main')!.points.map((p) => p[1]);
  const ref = m.lines.filter((s) => s.kind === 'ref').flatMap((s) => s.points.map((p) => p[1]));
  const extent = (xs: number[]) => [Math.min(...xs), Math.max(...xs)] as [number, number];
  let [lo, hi] = extent([...main, ...ref, ...(m.band?.points.flatMap((p) => [p[1], p[2]]) ?? [])]);
  if (m.bars) lo = 0;
  // Start at zero when the values come anywhere near it; otherwise zoom in so the change is visible,
  // but never so far that a tiny wobble looks like a cliff.
  if (lo > 0 && lo < hi * 0.5) lo = 0;
  const least = Math.max(Math.abs(hi), Math.abs(lo)) * 0.1 || 1;
  if (hi - lo < least) { const mid = (hi + lo) / 2; const above = lo >= 0; lo = mid - least / 2; hi = mid + least / 2; if (above) lo = Math.max(0, lo); }
  return scaleLinear().domain([lo, hi]).nice(3).range([H - BOTTOM, TOP]);
}

const path = (m: HistoryModel, y: (v: number) => number, pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(m, p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');

function xTicks(m: HistoryModel): number[] {
  const [a, b] = m.range;
  if (m.bars) return b - a < 6 ? [a, b] : [a, Math.round((a + b) / 2), b];
  const step = b - a > 45 ? 20 : b - a > 18 ? 10 : b - a > 9 ? 5 : 2;
  const mid: number[] = [];
  for (let y = Math.ceil(a / step) * step; y < b; y += step) if (y - a >= step * 0.45 && b - y >= step * 0.45) mid.push(y);
  return [a, ...mid, b];
}

function readout(m: HistoryModel, x: number, wanted = x): string {
  if (wanted < m.range[0]) return `<p class="h-top"><span class="h-year">${esc(m.label(wanted))}</span> <span class="h-big">–</span> <span class="unit">this data starts in ${esc(m.label(m.range[0]))}</span></p>`;
  const s = m.stats(x);
  return `<p class="h-top"><span class="h-year">${esc(m.label(x))}</span> <span class="h-big">${esc(s.big)}</span> <span class="unit">${esc(s.unit)}</span></p>
    ${s.note ? `<p class="h-note">${esc(s.note)}</p>` : ''}
    ${s.items.length ? `<ul class="h-stats">${s.items.map((i) => `<li><b class="${i.tone ?? ''}">${esc(i.value)}</b><span>${esc(i.label)}</span></li>`).join('')}</ul>` : ''}`;
}

function dots(m: HistoryModel, y: (v: number) => number, x: number): string {
  if (m.bars) return '';
  return m.lines
    .map((s) => {
      let hit: [number, number] | null = null;
      for (const p of s.points) { if (p[0] > x) break; hit = p; }
      return hit ? `<circle class="h-dot ${s.kind}" cx="${sx(m, hit[0]).toFixed(1)}" cy="${y(hit[1]).toFixed(1)}" r="${s.kind === 'main' ? 5 : 3.5}"/>` : '';
    })
    .join('');
}

/** The chart, with its cursor at `year` (null = the latest). */
export function historyHtml(m: HistoryModel | null, year: number | null): string {
  if (!m) return '';
  models.set(m.key, m);
  const wanted = m.globe ? year ?? m.range[1] : parked.get(m.key) ?? m.range[1];
  const x = clamp(wanted, m.range);
  const y = yScale(m);
  const [y0] = y.range();
  const main = m.lines.find((s) => s.kind === 'main')!;
  const id = `h-${m.key.replace(/[^\w-]/g, '_')}`;
  const grid = y.ticks(3).map((t) => `<line class="h-grid" x1="${SIDE}" x2="${W - SIDE}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text class="h-ylab" x="${SIDE}" y="${(y(t) - 3).toFixed(1)}">${esc(m.format(t))}</text>`).join('');
  const ticks = xTicks(m).map((t, i, all) => `<text class="h-xlab" x="${sx(m, t).toFixed(1)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'}">${esc(m.label(t))}</text>`).join('');
  let marks = '';
  if (m.bars) {
    const w = barWidth(m);
    marks = main.points.map((p) => `<rect class="h-bar${p[0] === x ? ' on' : ''}" data-x="${p[0]}" x="${(sx(m, p[0]) - w / 2).toFixed(1)}" y="${y(p[1]).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0, y0 - y(p[1])).toFixed(1)}" rx="1.5"/>`).join('');
  } else {
    const p = main.points;
    if (m.band) {
      const up = path(m, y, m.band.points.map((b) => [b[0], b[2]]));
      const down = path(m, y, [...m.band.points].reverse().map((b) => [b[0], b[1]])).replace('M', 'L');
      marks += `<path class="h-band" d="${up}${down}Z"/>`;
    } else if (p.length > 1) {
      marks += `<path fill="url(#${id})" d="${path(m, y, p)}L${sx(m, p[p.length - 1][0]).toFixed(1)},${y0}L${sx(m, p[0][0]).toFixed(1)},${y0}Z"/>`;
    }
    for (const s of m.lines) marks += `<path class="h-line ${s.kind}" d="${path(m, y, s.points)}"/>`;
    // Measured only now and then (surveys): show where the real measurements are.
    if (p.length < (m.range[1] - m.range[0]) * 0.6) marks += p.map((q) => `<circle class="h-pt" cx="${sx(m, q[0]).toFixed(1)}" cy="${y(q[1]).toFixed(1)}" r="2.2"/>`).join('');
  }
  const legend = m.lines.length > 1 || m.band
    ? `<p class="h-key">${[...m.lines].reverse().map((s) => `<span><i class="${s.kind}"></i>${esc(s.label)}</span>`).join('')}${m.band ? `<span><i class="band"></i>${esc(m.band.label)}</span>` : ''}</p>`
    : '';
  return `<div class="hist" data-hist="${esc(m.key)}">
    <div class="h-read">${readout(m, x, wanted)}</div>
    <div class="h-plot" tabindex="0" role="slider" aria-label="${esc(`${m.subject} over time. Drag to change the ${m.bars ? 'day' : 'year'}`)}" aria-valuemin="${m.range[0]}" aria-valuemax="${m.range[1]}" aria-valuenow="${x}" aria-valuetext="${esc(m.label(x))}">
      <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <defs><linearGradient id="${esc(id)}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5fe3ff" stop-opacity=".3"/><stop offset="1" stop-color="#5fe3ff" stop-opacity="0"/></linearGradient></defs>
        ${grid}${marks}${ticks}
        <line class="h-cur" x1="${sx(m, x).toFixed(1)}" x2="${sx(m, x).toFixed(1)}" y1="${TOP - 6}" y2="${y0}"/>
        <g class="h-dots">${dots(m, y, x)}</g>
      </svg>
    </div>
    ${legend}
    ${m.foot ? `<p class="h-foot">${esc(m.foot)}</p>` : ''}
  </div>`;
}

/** Move a chart's cursor and numbers without redrawing it. */
function point(node: HTMLElement, m: HistoryModel, x: number) {
  node.querySelector('.h-read')!.innerHTML = readout(m, x);
  const plot = node.querySelector('.h-plot')!;
  plot.setAttribute('aria-valuenow', String(x));
  plot.setAttribute('aria-valuetext', m.label(x));
  const cur = node.querySelector('.h-cur')!;
  const px = sx(m, x).toFixed(1);
  cur.setAttribute('x1', px);
  cur.setAttribute('x2', px);
  if (m.bars) node.querySelectorAll<SVGElement>('.h-bar').forEach((b) => b.classList.toggle('on', Number(b.dataset.x) === x));
  else node.querySelector('.h-dots')!.innerHTML = dots(m, yScale(m), x);
}

/**
 * Pointer and keyboard handling for every chart inside `host` (listens once, on the host, so it survives redraws).
 * `onYear` moves the globe; it's called at most once per frame. `onDone` redraws the panel after a drag.
 */
export function setupHistoryCharts(host: HTMLElement, onYear: (year: number) => void, onDone: () => void) {
  let drag: { node: HTMLElement; plot: HTMLElement; m: HistoryModel; x: number; id: number } | null = null;
  let hover: { node: HTMLElement; m: HistoryModel; back: number; x: number } | null = null;
  let raf = 0;

  const find = (t: EventTarget | null) => {
    const plot = (t as HTMLElement | null)?.closest?.<HTMLElement>('.h-plot');
    const node = plot?.closest<HTMLElement>('.hist');
    const m = node && models.get(node.dataset.hist!);
    return plot && node && m ? { plot, node, m } : null;
  };
  const xAt = (plot: HTMLElement, m: HistoryModel, clientX: number) => {
    const r = plot.getBoundingClientRect();
    const a = sx(m, m.range[0]), b = sx(m, m.range[1]);
    const u = ((clientX - r.left) / r.width) * W;
    return clamp(Math.round(m.range[0] + ((u - a) / (b - a || 1)) * (m.range[1] - m.range[0])), m.range);
  };
  const commit = (m: HistoryModel, x: number) => {
    if (m.globe) onYear(x);
    else if (x >= m.range[1]) parked.delete(m.key);
    else parked.set(m.key, x);
  };
  const move = (x: number) => {
    if (!drag || x === drag.x) return;
    drag.x = x;
    point(drag.node, drag.m, x);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { if (drag) commit(drag.m, drag.x); });
  };
  const unhover = () => {
    if (hover?.node.isConnected) point(hover.node, hover.m, hover.back);
    hover = null;
  };

  host.addEventListener('pointerdown', (e) => {
    const hit = find(e.target);
    if (!hit || drag || e.button !== 0) return;
    hover = null;
    drag = { ...hit, x: NaN, id: e.pointerId };
    hit.node.classList.add('scrubbing');
    hit.plot.setPointerCapture(e.pointerId);
    move(xAt(hit.plot, hit.m, e.clientX));
  });
  host.addEventListener('pointermove', (e) => {
    if (drag) { if (e.pointerId === drag.id) move(xAt(drag.plot, drag.m, e.clientX)); return; }
    if (e.pointerType !== 'mouse') return;
    const hit = find(e.target);
    if (!hit) return unhover();
    if (hover?.node !== hit.node) { unhover(); hover = { node: hit.node, m: hit.m, back: Number(hit.plot.getAttribute('aria-valuenow')), x: NaN }; }
    const x = xAt(hit.plot, hit.m, e.clientX);
    if (x !== hover!.x) { hover!.x = x; point(hit.node, hit.m, x); }
  });
  host.addEventListener('pointerleave', unhover);
  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    cancelAnimationFrame(raf);
    const { m, x, node } = drag;
    drag = null;
    commit(m, x);
    node.classList.remove('scrubbing');
    onDone();
  };
  host.addEventListener('pointerup', end);
  // A swipe that turns into scrolling the panel cancels the drag; the year stays where it got to.
  host.addEventListener('pointercancel', end);

  host.addEventListener('keydown', (e) => {
    const hit = find(e.target);
    if (!hit) return;
    const now = Number(hit.plot.getAttribute('aria-valuenow'));
    const next = { ArrowLeft: now - 1, ArrowDown: now - 1, ArrowRight: now + 1, ArrowUp: now + 1, Home: hit.m.range[0], End: hit.m.range[1] }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    commit(hit.m, clamp(next, hit.m.range));
    onDone();
    host.querySelector<HTMLElement>(`.hist[data-hist="${CSS.escape(hit.m.key)}"] .h-plot`)?.focus({ preventScroll: true });
  });
}
