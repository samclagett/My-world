// History files (data/history/<layer id>.json) for layers whose own data file only holds one moment in time:
// - live event layers: how many events there were each day, added to on every refresh
// - UN Comtrade commodity layers: what each big importer bought every year, to go with the latest year's flows
// The charts in the sidebar read them. Every other layer's history is already in its own `series`.
import { readJson, writeJson, round, today } from './util.mjs';

const DAY = 86_400_000;
const dayOf = (iso) => new Date(iso).toISOString().slice(0, 10);

/** Counts for one day: how many, the strongest, and how many of each kind. */
function summarise(events) {
  const kinds = {};
  let top = null;
  for (const e of events) {
    kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    if (!top || e.value > top.value) top = e;
  }
  return { n: events.length, ...(top ? { max: top.value, top: top.title } : {}), kinds };
}

/**
 * Add an event file to its layer's daily history. `mode` is:
 * - 'happened': count events on the day they happened (earthquakes). Days still in the source's window are
 *   recounted each time, because sources revise recent events.
 * - 'current': count everything listed at the moment of the refresh (alerts that stay open for days).
 */
export function addEventDays(history, file, mode) {
  const days = { ...(history?.days ?? {}) };
  if (mode === 'current') days[dayOf(file.updated)] = summarise(file.events);
  else {
    const byDay = new Map();
    for (const e of file.events) {
      if (!e.time) continue;
      const d = dayOf(e.time);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(e);
    }
    // The window starts part-way through its first day, so that day would be undercounted.
    const listed = [...byDay.keys()].sort();
    for (let t = Date.parse(listed[1] ?? listed[0]); t <= Date.parse(file.updated); t += DAY) {
      const d = dayOf(t);
      days[d] = summarise(byDay.get(d) ?? []);
    }
  }
  const sorted = Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)));
  return { id: file.id, by: 'day', mode, updated: file.updated, days: sorted };
}

export async function updateEventHistory(file, mode) {
  const path = `history/${file.id}.json`;
  const out = addEventDays(await readJson(path), file, mode);
  await writeJson(path, out);
  return Object.keys(out.days).length;
}

const COMTRADE_LAYERS = { 10: 'trade-cereals', 12: 'trade-oilseeds', 26: 'trade-ores', 27: 'trade-fuels' };
const COMTRADE_FROM = 2000;

/**
 * Yearly imports of each commodity, for the importers in the latest flows. One request covers every importer for
 * a year, so only missing years are asked for (and the latest one again every 25 days, as it gets revised).
 * `fetchYear(year, isos)` returns Map(iso → { chapter: value }) for every importer that reported that year.
 */
export async function updateTradeHistory(fetchYear) {
  const ids = Object.values(COMTRADE_LAYERS);
  const layers = await Promise.all(ids.map((id) => readJson(`layers/${id}.json`)));
  if (layers.some((l) => !l?.flows)) return null;
  const latest = Math.max(...layers.map((l) => l.latestYear));
  const importers = new Set();
  for (const l of layers) for (const packed of Object.values(l.flows.years)) for (let i = 1; i < packed.length; i += 3) importers.add(l.flows.codes[packed[i]]);

  const old = await Promise.all(ids.map((id) => readJson(`history/${id}.json`)));
  /** year → iso → chapter → value */
  const years = new Map();
  Object.keys(COMTRADE_LAYERS).forEach((ch, k) => {
    for (const [iso, s] of Object.entries(old[k]?.series ?? {})) for (const [y, v] of s) {
      if (!years.has(y)) years.set(y, new Map());
      const m = years.get(y);
      m.set(iso, { ...(m.get(iso) ?? {}), [ch]: v });
    }
  });
  const stale = !old[0]?.updated || Date.now() - Date.parse(old[0].updated) > 25 * DAY;
  const need = [];
  for (let y = COMTRADE_FROM; y <= latest; y++) if (!years.has(y) || (y === latest && stale)) need.push(y);
  if (!need.length) return null;

  let failed = null;
  for (const y of need.reverse()) {
    try { years.set(y, await fetchYear(y, [...importers])); }
    catch (err) { failed = err; break; } // keep what we have; the next run asks for the rest
  }
  const have = [...years.keys()].sort((a, b) => a - b);
  if (!have.length) throw failed;
  // World totals add up the same importers every year, so the line moves with trade and not with who reported.
  const panel = [...importers].filter((iso) => have.every((y) => years.get(y).has(iso))).sort();
  for (const [ch, id] of Object.entries(COMTRADE_LAYERS)) {
    const series = {};
    for (const iso of [...importers].sort()) {
      const s = have.filter((y) => years.get(y).has(iso)).map((y) => [y, round(years.get(y).get(iso)[ch] ?? 0)]);
      if (s.length) series[iso] = s;
    }
    const totals = have.map((y) => [y, round(panel.reduce((sum, iso) => sum + (years.get(y).get(iso)[ch] ?? 0), 0))]);
    await writeJson(`history/${id}.json`, { id, by: 'year', updated: today(), panel: panel.length, totals, series });
  }
  if (failed) throw failed;
  return { years: have.length, panel: panel.length };
}
