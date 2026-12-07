// Which country is a point in? Uses our own country shapes (data/geo/countries.json, Natural Earth 1:110m).
// Good enough for "this earthquake was in Japan". Points at sea, or in countries too small for the
// 1:110m map, get no country: they still show on the globe, just not in a country's numbers.
import { readJson } from './util.mjs';

let shapes = null;
async function loadShapes() {
  shapes ??= readJson('geo/countries.json').then((g) =>
    (g?.features ?? []).map((f) => {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      // Bounding box first, so most countries are skipped quickly.
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const poly of polys) for (const [x, y] of poly[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { iso: f.properties.iso, polys, box: [x0, y0, x1, y1] };
    }),
  );
  return shapes;
}

function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export async function countryAt(lat, lng) {
  for (const s of await loadShapes()) {
    const [x0, y0, x1, y1] = s.box;
    if (lng < x0 || lng > x1 || lat < y0 || lat > y1) continue;
    for (const poly of s.polys) {
      if (!inRing(poly[0], lng, lat)) continue;
      if (poly.slice(1).some((hole) => inRing(hole, lng, lat))) continue;
      return s.iso;
    }
  }
  return null;
}
