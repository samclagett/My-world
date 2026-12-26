// The layer detail view: everything about one layer in one place. The layer list stays short (just names),
// and the description, source, coverage, estimates, best and worst, and a full ranking live here.
import type { LayerDefinition, LoadedLayer } from '../layers/types';
import { CATEGORIES } from '../layers/categories';
import { BAND_NAMES, bandOf } from '../layers/rank';
import { esc } from '../ui/dom';
import { fmtDate, fmtDateTime } from '../ui/legend';
import { endsHtml, whyHtml, type GuideContext } from './guide';

export interface DetailProps extends GuideContext {
  def: LayerDefinition;
  /** The layer as shown (after the time slider and colour mode), or null if it's off or still loading. */
  layer: LoadedLayer | null;
  on: boolean;
  showAll: boolean;
  rankMode: boolean;
  estimatesOn: boolean;
  /** The history chart. */
  history: string;
}

export function detailBody(p: DetailProps): string {
  const { def, layer: l } = p;
  const cat = CATEGORIES.find((c) => c.id === def.category);
  const src = l?.data.source ?? def.source;
  const when = l ? (l.data.events ? `Live · updated ${fmtDateTime(l.data.updated)}` : `Data year ${l.flowYear ?? l.data.latestYear} · checked ${fmtDate(l.data.updated)}`) : '';
  const head = `<section class="card detail" style="--cat:${cat?.color ?? '#5fe3ff'}">
    <p class="desc big-desc">${esc(def.description)}</p>
    ${l?.data.notes ? `<p class="small muted">${esc(l.data.notes)}</p>` : ''}
    <p class="small muted">Measured in ${esc(def.unit)}${def.higherIsBetter === undefined ? '' : def.higherIsBetter ? ' · higher is better' : ' · lower is better'}.</p>
    <div class="d-src">
      <p>Source: <a href="${esc(src.url || def.source.url)}" target="_blank" rel="noopener">${esc(src.name || def.source.name)}</a></p>
      ${when ? `<p class="small muted">${when}${'licence' in src && src.licence ? ` · ${esc(src.licence)}` : ''}${'published' in src && src.published ? ` · published ${fmtDate(String(src.published))}` : ''}</p>` : ''}
    </div>
    <div class="d-btns">
      <button class="btn${p.on ? ' ghost' : ''}" data-action="add-layer" data-id="${esc(def.id)}">${p.on ? 'Turn off' : 'Show on the globe'}</button>
    </div>
  </section>`;
  if (!l) return head;
  const chart = p.history ? `<section class="card"><h3>Over time <span class="muted small">drag along it</span></h3>${p.history}</section>` : '';
  if (l.data.events || l.flows) return chart + head;

  if (l.data.regions) {
    return `${chart}${head}<section class="card">
      <h3>By world region <span class="muted small">${esc(l.data.latestYear)}</span></h3>
      ${endsHtml(l, p)}
    </section>
    <section class="card">
      <h3>Coverage</h3>
      <p class="small">${l.data.regions.list.length} world regions, covering ${l.data.countries} countries and territories. Each country is coloured by its region’s estimate, so countries aren’t ranked and this layer isn’t used in Compare or Progress.</p>
    </section>`;
  }

  const latest = l.data.latestYear;
  const old = l.ranked.filter((r) => r.year < latest - 3).length;
  const est = l.estimates ? Object.keys(l.estimates).length : 0;
  const coverage = `<section class="card">
    <h3>Coverage</h3>
    <p class="small">${l.ranked.length} countries and territories have data${old ? `; for ${old} the latest number is more than 3 years old (its year is shown)` : ''}.</p>
    ${def.gapFill
      ? `<p class="small">${est ? `<b>${est}</b> more are filled with a best estimate` : 'Gaps can be filled with a best estimate'}: ${def.gapFill === 'region'
          ? 'the typical value in the same UN region (at least 3 countries with data), because this measure follows geography'
          : 'the typical value in the 5 countries most like it on income (GDP per person) and health (child mortality)'}. Estimates are faded on the globe, marked ≈, never ranked and never used in Progress or Compare.
         <button class="link small" data-action="toggle-estimates">${p.estimatesOn ? 'Hide estimates' : 'Show estimates'}</button></p>`
      : '<p class="small muted">Gaps are left empty: for this measure a neighbour’s number would not be a fair guess.</p>'}
  </section>`;

  const guide = `<section class="card">
    <h3>Best and worst <span class="muted small">${latest}</span></h3>
    ${endsHtml(l, p, 5)}
    ${whyHtml(l, p, 3)}
  </section>`;

  // The full ranking: the easiest way to compare countries on a small screen.
  const list = l.ranked.filter((r) => l.def.minValue === undefined || r.value >= l.def.minValue);
  const shown = p.showAll ? list : list.slice(0, 15);
  const max = Math.max(...list.map((r) => Math.abs(r.value)), 1e-9);
  const rows = shown
    .map((r, i) => {
      const band = l.bands ? `<span class="band" style="background:${l.color(r.value)}" title="${BAND_NAMES[bandOf(l.bands, r.value)]}"></span>` : '';
      return `<li><button data-iso="${esc(r.iso)}"><span class="rk">${i + 1}</span>
        <span class="tl-name">${band}${esc(p.countryName(r.iso))}</span>
        <span class="tl-bar"><span style="width:${Math.max(3, (Math.abs(r.value) / max) * 100)}%;background:${l.color(r.value)}"></span></span>
        <span class="tl-val">${esc(l.format(r.value))}${r.year < latest - 2 ? ` <small>${r.year}</small>` : ''}</span></button></li>`;
    })
    .join('');
  const ranking = `<section class="card">
    <h3>Full ranking <span class="muted small">highest first</span></h3>
    <div class="seg mini" role="radiogroup" aria-label="Colour countries by">
      <button data-action="rank-mode" data-on="0" class="${p.rankMode ? '' : 'on'}">Colour by value</button>
      <button data-action="rank-mode" data-on="1" class="${p.rankMode ? 'on' : ''}">Colour by rank (fifths)</button>
    </div>
    <ol class="toplist ranking">${rows}</ol>
    ${list.length > shown.length ? `<button class="link small" data-action="detail-all">Show all ${list.length}</button>` : ''}
  </section>`;
  return chart + head + guide + ranking + coverage;
}
