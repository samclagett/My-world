// Builds data/geo/cities.json for the zoom ladder's city level: every city of 300,000+ people, plus every
// national capital, with its population estimate. Source: Natural Earth populated places (public domain),
// whose populations come from national census and UN estimates. Changes rarely, so run by hand:
//   node pipeline/build-cities.mjs
import { fetchJson, writeJson, normaliseIso } from './lib/util.mjs';

const URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson';

const json = await fetchJson(URL, { timeoutMs: 120_000 });
const cities = [];
for (const f of json.features ?? []) {
  const p = f.properties ?? {};
  const pop = Number(p.pop_max);
  const capital = p.adm0cap === 1 || p.featurecla === 'Admin-0 capital';
  if (!Number.isFinite(pop) || (pop < 300_000 && !capital)) continue;
  const [lng, lat] = f.geometry.coordinates;
  cities.push([p.name, normaliseIso(p.adm0_a3) ?? p.adm0_a3, Math.round(lat * 100) / 100, Math.round(lng * 100) / 100, pop, capital ? 1 : 0]);
}
cities.sort((a, b) => b[4] - a[4]);
await writeJson('geo/cities.json', {
  source: { name: 'Natural Earth populated places', url: 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/', licence: 'Public domain' },
  fields: ['name', 'iso', 'lat', 'lng', 'population', 'capital'],
  cities,
});
console.log(`cities.json: ${cities.length} cities`);
