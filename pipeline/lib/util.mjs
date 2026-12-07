// Shared helpers for the data pipeline. Plain Node (>= 20), no dependencies.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = resolve(ROOT, 'data');

const UA = 'my-world-data-pipeline (+https://github.com/samclagett/my-world)';

/** Fetch with retries and a timeout. Returns the Response (throws on non-2xx). */
export async function fetchWithRetry(url, { tries = 4, timeoutMs = 60_000, headers = {} } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return res;
    } catch (err) {
      lastErr = err;
      const wait = 1000 * 2 ** i;
      console.warn(`  retry ${i + 1}/${tries} in ${wait}ms: ${err.message}`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw lastErr;
}

export async function fetchText(url, opts) {
  return (await fetchWithRetry(url, opts)).text();
}

export async function fetchJson(url, opts) {
  return (await fetchWithRetry(url, opts)).json();
}

/** Minimal RFC 4180 CSV parser (handles quoted fields, commas and newlines in quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift() ?? [];
  return rows
    .filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

/**
 * Different sources use different codes for a few places.
 * We normalise everything to the codes used by our country shapes (Natural Earth ADM0_A3).
 */
const ISO_ALIASES = {
  OWID_KOS: 'KOS', XKX: 'KOS', // Kosovo
};
export function normaliseIso(code) {
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  if (ISO_ALIASES[c]) return ISO_ALIASES[c];
  // Skip aggregates (World, regions, income groups). Real countries are 3 letters.
  if (!/^[A-Z]{3}$/.test(c)) return null;
  return c;
}

export function round(v, sig = 4) {
  if (!Number.isFinite(v) || v === 0) return v;
  const p = Math.pow(10, sig - Math.ceil(Math.log10(Math.abs(v))));
  return Math.round(v * p) / p;
}

export async function writeJson(relPath, obj) {
  const full = resolve(DATA_DIR, relPath);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, JSON.stringify(obj) + '\n');
  return full;
}

export async function readJson(relPath) {
  try { return JSON.parse(await readFile(resolve(DATA_DIR, relPath), 'utf8')); }
  catch { return null; }
}

export const today = () => new Date().toISOString().slice(0, 10);

/**
 * Turn rows of {iso, year, value} into the layer file format the app reads:
 * {
 *   id, unit, latestYear, updated, source: {...},
 *   values: { ISO: [value, year] },      // most recent value per country
 *   series: { ISO: [[year, value], ...] } // from `fromYear` onwards (for trends)
 * }
 */
export function buildLayerFile({ id, unit, source, rows, fromYear = 1990, maxYear = Infinity, notes }) {
  const byIso = new Map();
  for (const r of rows) {
    const iso = normaliseIso(r.iso);
    if (!iso || !Number.isFinite(r.value) || !Number.isFinite(r.year)) continue;
    if (r.year > maxYear) continue;
    if (!byIso.has(iso)) byIso.set(iso, []);
    byIso.get(iso).push([r.year, round(r.value)]);
  }
  const values = {};
  const series = {};
  let latestYear = -Infinity;
  for (const [iso, pts] of [...byIso.entries()].sort()) {
    pts.sort((a, b) => a[0] - b[0]);
    const last = pts[pts.length - 1];
    values[iso] = [last[1], last[0]];
    latestYear = Math.max(latestYear, last[0]);
    const s = pts.filter((p) => p[0] >= fromYear);
    if (s.length > 1) series[iso] = s;
  }
  const countries = Object.keys(values).length;
  if (countries < 50) throw new Error(`${id}: only ${countries} countries found, refusing to write (source format may have changed)`);
  return { id, unit, latestYear, updated: today(), source, notes, countries, values, series };
}

/**
 * The file format for event layers (earthquakes, disasters): a list of points, plus each country's
 * strongest event in `values` so the sidebar and rankings work the same as for other layers.
 */
export async function buildEventsFile({ id, unit, source, events, notes, minEvents = 1, countryAt }) {
  const r = (n) => Math.round(n * 100) / 100;
  const clean = [];
  for (const e of events) {
    if (!Number.isFinite(e.lat) || !Number.isFinite(e.lng) || !Number.isFinite(e.value)) continue;
    // Where it actually is beats what the feed says (feeds sometimes list a whole region's countries).
    const iso = (countryAt ? await countryAt(e.lat, e.lng) : null) ?? normaliseIso(e.iso);
    clean.push({ ...e, lat: r(e.lat), lng: r(e.lng), value: round(e.value, 3), iso });
  }
  if (clean.length < minEvents) throw new Error(`${id}: only ${clean.length} events found, refusing to write`);
  clean.sort((a, b) => b.value - a.value || String(b.time).localeCompare(String(a.time)));
  const year = new Date().getUTCFullYear();
  const values = {};
  for (const e of clean) if (e.iso && !values[e.iso]) values[e.iso] = [e.value, year];
  // Full time, not just the date: these refresh several times a day.
  return { id, unit, latestYear: year, updated: new Date().toISOString().slice(0, 16) + 'Z', source, notes, countries: Object.keys(values).length, events: clean, values, series: {} };
}
