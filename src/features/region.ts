// Zoom ladder, middle step: zoomed to about a region's size, the sidebar compares the countries of the UN
// sub-region in the middle of the view (for example Western Africa) on each layer that's on, against the world.
import type { LoadedLayer } from '../layers/types';
import { esc } from '../ui/dom';
import { median } from './insights';

export function regionBody(region: string, members: string[], layers: LoadedLayer[], countryName: (iso: string) => string, cityNote: string, history: (id: string) => string): string {
  const cards = layers
    .filter((l) => !l.data.events && !l.flows)
    .map((l) => {
      // One number per world region: listing it country by country would repeat the same number.
      if (l.data.regions) {
        const here = l.data.regions.list.filter((r) => r.members.some((m) => members.includes(m)));
        if (!here.length) return '';
        return `<section class="card" data-layer="${esc(l.def.id)}">
          <h3><button class="card-title" data-action="detail" data-id="${esc(l.def.id)}">${esc(l.def.shortName)} <span class="info" aria-hidden="true">ⓘ</span></button> <span class="muted small">${esc(l.data.latestYear)}</span></h3>
          ${here.map((r) => `<p class="meta">All of ${esc(r.name)}: <b>≈ ${esc(l.format(r.value))}</b> ${esc(l.def.unit)} (estimate). World: ≈ ${esc(l.format(l.data.regions!.world.value))}.</p>`).join('')}
        </section>`;
      }
      const rows = members
        .map((iso) => ({ iso, v: l.data.values[iso], e: l.estimates?.[iso] }))
        .filter((r) => r.v || r.e)
        .sort((a, b) => (b.v?.[0] ?? b.e!.value) - (a.v?.[0] ?? a.e!.value));
      if (!rows.length) return '';
      const real = rows.filter((r) => r.v).map((r) => r.v![0]);
      const regMed = real.length ? median(real) : NaN;
      const worldMed = median(l.ranked.map((r) => r.value));
      const max = Math.max(...rows.map((r) => Math.abs(r.v?.[0] ?? r.e!.value)), 1e-9);
      const cmp = Number.isFinite(regMed) && worldMed
        ? (() => {
            const ratio = regMed / worldMed;
            const word = Math.abs(ratio - 1) < 0.1 ? 'about the same as' : ratio > 1 ? 'higher than' : 'lower than';
            const good = l.def.higherIsBetter === undefined || Math.abs(ratio - 1) < 0.1 ? '' : (ratio > 1) === l.def.higherIsBetter ? 'good' : 'bad';
            return `<p class="meta">Typical country here: <b class="${good}">${esc(l.format(regMed))}</b> ${esc(l.def.unit)}, ${word} the world’s ${esc(l.format(worldMed))}.</p>`;
          })()
        : '';
      const hist = history(l.def.id);
      return `<section class="card" data-layer="${esc(l.def.id)}">
        <h3><button class="card-title" data-action="detail" data-id="${esc(l.def.id)}">${esc(l.def.shortName)} <span class="info" aria-hidden="true">ⓘ</span></button> <span class="muted small">${esc(l.data.latestYear)}</span></h3>
        ${hist}
        ${hist ? '' : cmp}
        <ol class="toplist">${rows
          .map((r) => {
            const v = r.v?.[0] ?? r.e!.value;
            return `<li><button data-iso="${esc(r.iso)}"${r.v ? '' : ' class="est-row"'}>
              <span class="tl-name">${esc(countryName(r.iso))}</span>
              <span class="tl-bar"><span style="width:${Math.max(3, (Math.abs(v) / max) * 100)}%;background:${l.color(v)}"></span></span>
              <span class="tl-val">${r.v ? '' : '≈'}${esc(l.format(v))}</span></button></li>`;
          })
          .join('')}</ol>
      </section>`;
    })
    .join('');
  return `<p class="small muted region-note">Comparing the ${members.length} countries of ${esc(region)}. ${esc(cityNote)}</p>${cards || '<div class="empty"><p class="muted">Turn on a country layer to compare the region.</p></div>'}`;
}
