// Build the country shapes the globe draws (data/geo/countries.json) from Natural Earth (public domain).
// Only needs re-running if we change the map resolution. Keeps just the fields the app uses
// and rounds coordinates to 2 decimals (~1 km), which keeps the file small for phones.
import { fetchJson, writeJson } from './lib/util.mjs';

const URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
const src = await fetchJson(URL);

const r2 = (n) => Math.round(n * 100) / 100;
function roundRing(ring) {
  const out = [];
  for (const [x, y] of ring) {
    const p = [r2(x), r2(y)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}
function roundGeom(g) {
  if (g.type === 'Polygon') return { type: g.type, coordinates: g.coordinates.map(roundRing) };
  return { type: g.type, coordinates: g.coordinates.map((poly) => poly.map(roundRing)) };
}

const features = src.features
  .filter((f) => f.properties.ADM0_A3 !== 'ATA') // Antarctica: no country data, and it dominates the view
  .map((f) => {
    const p = f.properties;
    const iso = p.ISO_A3 && p.ISO_A3 !== '-99' ? p.ISO_A3 : p.ADM0_A3;
    return {
      type: 'Feature',
      properties: {
        iso,
        name: p.NAME_EN ?? p.NAME,
        continent: p.CONTINENT,
        region: p.SUBREGION,
        lat: r2(p.LABEL_Y),
        lng: r2(p.LABEL_X),
      },
      geometry: roundGeom(f.geometry),
    };
  });

await writeJson('geo/countries.json', {
  type: 'FeatureCollection',
  source: { name: 'Natural Earth 1:110m Admin 0 Countries', url: 'https://www.naturalearthdata.com/', licence: 'Public domain' },
  features,
});
console.log(`✓ wrote ${features.length} countries`);
