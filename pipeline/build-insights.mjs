// Builds data/insights.json: one small file with every country-level layer's latest value and a
// baseline value from years ago, for each country. The "understanding" features (progress view, compare
// mode, why links and the planet-vs-people chart) read this one file instead of loading 40+ layer files,
// which keeps them quick on phones. Run automatically at the end of pipeline/run.mjs, or on its own:
//   node pipeline/build-insights.mjs
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DATA_DIR, readJson, writeJson, today } from './lib/util.mjs';

/** Pick the baseline year: 2000 if most countries have data around then, otherwise the earliest year that does. */
function chooseBaseYear(series, latestYear) {
  const isos = Object.keys(series);
  if (!isos.length) return null;
  const covered = (y) => isos.filter((iso) => series[iso].some(([yy]) => Math.abs(yy - y) <= 2)).length / isos.length;
  for (let y = 2000; y <= latestYear - 8; y++) if (covered(y) >= 0.6) return y;
  return null;
}

/** The value closest to `year` (within 2 years), preferring the year itself. */
function valueNear(points, year) {
  let best = null;
  for (const p of points) {
    const d = Math.abs(p[0] - year);
    if (d <= 2 && (!best || d < Math.abs(best[0] - year))) best = p;
  }
  return best;
}

export async function buildInsights() {
  const files = (await readdir(resolve(DATA_DIR, 'layers'))).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
  const layers = {};
  for (const f of files.sort()) {
    const file = await readJson(`layers/${f}`);
    // Events and flows have their own views; insights are about one number per country.
    if (!file || file.events || file.flows || !file.values) continue;
    const baseYear = chooseBaseYear(file.series ?? {}, file.latestYear);
    const latest = {};
    const base = {};
    for (const [iso, [v, y]] of Object.entries(file.values)) {
      latest[iso] = [v, y];
      if (baseYear === null) continue;
      const b = valueNear(file.series?.[iso] ?? [], baseYear);
      // A baseline needs a real gap to the latest value to count as change.
      if (b && y - b[0] >= 5) base[iso] = [b[1], b[0]];
    }
    layers[file.id] = { latestYear: file.latestYear, baseYear, latest, ...(baseYear !== null ? { base } : {}) };
  }
  const out = { generated: today(), layers };
  await writeJson('insights.json', out);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = await buildInsights();
  console.log(`insights.json: ${Object.keys(out.layers).length} layers`);
}
