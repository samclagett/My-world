// Compare mode: two countries side by side, on the layers you have on plus a few key measures.
// Each row shows both numbers with bars, and marks which country is doing better where "better" is clear.
import type { LayerDefinition } from '../layers/types';
import type { Place } from '../globe/engine';
import { formatNumber } from '../layers/format';
import { esc } from '../ui/dom';
import type { Insights } from './insights';

/** Always compared, after the layers on screen. */
export const KEY_MEASURES = [
  'life-expectancy', 'gdp-per-capita', 'extreme-poverty', 'child-mortality', 'school-completion',
  'co2-per-capita', 'renewable-electricity', 'electoral-democracy', 'women-in-parliament', 'social-thresholds', 'planetary-boundaries',
];

export interface CompareProps {
  a: Place;
  b: Place;
  layerIds: string[];
  defs: Map<string, LayerDefinition>;
  available: Set<string>;
  insights: Insights;
}

export function compareBody(p: CompareProps): string {
  const ids = [...new Set([...p.layerIds, ...KEY_MEASURES])].filter((id) => p.available.has(id) && p.insights.layers[id]);
  let winsA = 0, winsB = 0;
  const rows: string[] = [];
  for (const id of ids) {
    const def = p.defs.get(id)!;
    const l = p.insights.layers[id];
    const va = l.latest[p.a.iso];
    const vb = l.latest[p.b.iso];
    if (!va && !vb) continue;
    const fmt = def.format ?? formatNumber;
    const max = Math.max(Math.abs(va?.[0] ?? 0), Math.abs(vb?.[0] ?? 0)) || 1;
    let better: 'a' | 'b' | null = null;
    if (va && vb && def.higherIsBetter !== undefined && va[0] !== vb[0]) {
      better = (va[0] > vb[0]) === def.higherIsBetter ? 'a' : 'b';
      if (better === 'a') winsA++; else winsB++;
    }
    const cell = (v: [number, number] | undefined, side: 'a' | 'b', other: [number, number] | undefined) => {
      if (!v) return `<span class="cmp-cell ${side}"><span class="cmp-val muted">no data</span></span>`;
      const yr = other && other[1] !== v[1] ? ` <small>${v[1]}</small>` : '';
      return `<span class="cmp-cell ${side}${better === side ? ' win' : ''}">
        <span class="cmp-val">${esc(fmt(v[0]))}${yr}</span>
        <span class="cmp-bar"><span style="width:${Math.max(3, (Math.abs(v[0]) / max) * 100)}%"></span></span>
      </span>`;
    };
    const year = va && vb && va[1] === vb[1] ? ` · ${va[1]}` : '';
    rows.push(`<li class="cmp-row${p.layerIds.includes(id) ? ' active' : ''}">
      <p class="cmp-name">${esc(def.shortName)} <span class="muted small">${esc(def.unit)}${year}</span></p>
      <div class="cmp-pair">${cell(va, 'a', vb)}${cell(vb, 'b', va)}</div>
    </li>`);
  }
  const summary = winsA + winsB
    ? `<p class="cmp-sum">Where better is clear: <b class="ca">${esc(p.a.name)}</b> ahead on ${winsA}, <b class="cb">${esc(p.b.name)}</b> on ${winsB}.</p>`
    : '';
  return `<section class="card compare">
    <div class="cmp-head"><span class="ca">${esc(p.a.name)}</span><button class="icon-btn small" data-action="compare-swap" aria-label="Swap the two countries" title="Swap">⇄</button><span class="cb">${esc(p.b.name)}</span></div>
    ${summary}
    <ol class="cmp-list">${rows.join('')}</ol>
    <p class="desc">Latest year each country has data for; a small year shows where they differ. Green marks the better number where higher or lower is clearly better.</p>
  </section>`;
}

/** While picking the second country: quick picks from the same region. */
export function pickBody(a: Place, places: Place[]): string {
  const near = places
    .filter((c) => c.iso !== a.iso && c.region === a.region)
    .sort((x, y) => x.name.localeCompare(y.name))
    .slice(0, 14);
  return `<section class="card compare">
    <h3>Compare ${esc(a.name)} with…</h3>
    <p class="desc">Tap another country on the globe, or pick one here.</p>
    <div class="cmp-picks">${near.map((c) => `<button class="chip" data-iso="${esc(c.iso)}">${esc(c.name)}</button>`).join('')}</div>
    <button class="link small" data-action="compare-cancel">Cancel</button>
  </section>`;
}
