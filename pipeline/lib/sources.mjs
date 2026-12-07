// Source adapters. Each returns { rows: [{iso, year, value}], meta: {...} }.
import { fetchText, fetchJson, parseCsv } from './util.mjs';

/**
 * Our World in Data "grapher" charts.
 * Every OWID chart has a CSV and a metadata JSON at predictable URLs, no account needed.
 * Licence: CC BY 4.0 (credit OWID and the original source).
 */
export async function owidGrapher(slug, { column } = {}) {
  const base = `https://ourworldindata.org/grapher/${slug}`;
  const qs = 'v=1&csvType=full&useColumnShortNames=true';
  const [csv, meta] = await Promise.all([
    fetchText(`${base}.csv?${qs}`),
    fetchJson(`${base}.metadata.json?${qs}`).catch(() => null),
  ]);
  const table = parseCsv(csv);
  if (!table.length) throw new Error(`OWID ${slug}: empty CSV`);
  const keys = Object.keys(table[0]);
  // Header names differ by export option ("Entity, Code, Year" or "entity, code, year"), so match loosely.
  const find = (name) => keys.find((k) => k.toLowerCase() === name);
  const codeKey = find('code');
  const yearKey = find('year');
  if (!codeKey || !yearKey) throw new Error(`OWID ${slug}: no code/year columns in ${keys.join(', ')}`);
  const col = column ?? keys.find((k) => !['entity', 'code', 'year', 'day'].includes(k.toLowerCase()));
  if (!col || !keys.includes(col)) throw new Error(`OWID ${slug}: column ${col} not found in ${keys.join(', ')}`);
  console.log(`  columns: ${keys.join(', ')} → using "${col}"`);
  const rows = table.map((r) => ({ iso: r[codeKey], year: Number(r[yearKey]), value: r[col] === '' ? NaN : Number(r[col]) }));
  const colMeta = meta?.columns?.[col] ?? Object.values(meta?.columns ?? {})[0] ?? {};
  return {
    rows,
    meta: {
      published: colMeta.lastUpdated ?? null,
      citation: colMeta.citationShort ?? null,
      title: colMeta.titleShort ?? colMeta.title ?? null,
    },
  };
}

/**
 * Our World in Data's curated datasets on GitHub (github.com/owid/co2-data and github.com/owid/energy-data).
 * Built from the Global Carbon Budget (CO2) and the Energy Institute / Ember (energy). Licence: CC BY 4.0.
 * These big CSVs are downloaded once per run and shared between layers.
 */
const OWID_GITHUB = {
  co2: { url: 'https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv', citation: 'Global Carbon Budget, via Our World in Data' },
  energy: { url: 'https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv', citation: 'Energy Institute Statistical Review and Ember, via Our World in Data' },
};
const owidGithubCache = new Map();
export async function owidGithub(dataset, column) {
  const ds = OWID_GITHUB[dataset];
  if (!ds) throw new Error(`unknown OWID GitHub dataset ${dataset}`);
  if (!owidGithubCache.has(dataset)) {
    const p = fetchText(ds.url, { timeoutMs: 120_000 }).then(parseCsv);
    p.catch(() => owidGithubCache.delete(dataset));
    owidGithubCache.set(dataset, p);
  }
  const table = await owidGithubCache.get(dataset);
  if (!table.length || !(column in table[0])) throw new Error(`owid ${dataset}-data: column ${column} missing`);
  return {
    rows: table.map((r) => ({ iso: r.iso_code, year: Number(r.year), value: r[column] === '' ? NaN : Number(r[column]) })),
    meta: { published: null, citation: ds.citation },
  };
}

export const owidCo2 = (column) => owidGithub('co2', column);

/**
 * World Bank Indicators API (v2). No key needed. Licence: CC BY 4.0.
 * https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
 */
let wbCountries = null;
function worldBankCountries() {
  // The API mixes real countries with aggregates (World, regions, income groups). Keep countries only.
  wbCountries ??= fetchJson('https://api.worldbank.org/v2/country?format=json&per_page=400').then(
    (list) => new Set(list[1].filter((c) => c.region?.value !== 'Aggregates').map((c) => c.id)),
  );
  wbCountries.catch(() => { wbCountries = null; });
  return wbCountries;
}

export async function worldBank(indicator, { fromYear = 1990 } = {}) {
  const toYear = new Date().getUTCFullYear();
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&date=${fromYear}:${toYear}`;
  const realCountries = await worldBankCountries();
  const rows = [];
  let page = 1;
  let pages = 1;
  let lastUpdated = null;
  do {
    const json = await fetchJson(`${url}&page=${page}`);
    if (!Array.isArray(json) || !json[1]) throw new Error(`World Bank ${indicator}: unexpected response ${JSON.stringify(json).slice(0, 200)}`);
    pages = json[0].pages;
    lastUpdated = json[0].lastupdated ?? lastUpdated;
    for (const d of json[1]) {
      if (d.value === null || !realCountries.has(d.countryiso3code)) continue;
      rows.push({ iso: d.countryiso3code, year: Number(d.date), value: Number(d.value) });
    }
    page++;
  } while (page <= pages);
  return { rows, meta: { published: lastUpdated, citation: 'World Bank, World Development Indicators' } };
}

/**
 * UNHCR Refugee Data Finder API (no key needed). https://api.unhcr.org/docs/refugee-statistics.html
 * side 'asylum' = refugees living in each country; side 'origin' = refugees who fled each country.
 * Counts refugees under UNHCR's mandate. Licence: CC BY 4.0.
 */
export async function unhcrRefugees(side, { fromYear = 1990, column = 'refugees' } = {}) {
  const toYear = new Date().getUTCFullYear();
  const all = side === 'asylum' ? 'coa_all=true&coaAll=true' : 'coo_all=true&cooAll=true';
  const isoKey = side === 'asylum' ? 'coa_iso' : 'coo_iso';
  const base = `https://api.unhcr.org/population/v1/population/?limit=1000&yearFrom=${fromYear}&yearTo=${toYear}&${all}`;
  const totals = new Map(); // "ISO|year" → count (summed, in case the API splits a country over several rows)
  let page = 1;
  let maxPages = 1;
  do {
    const json = await fetchJson(`${base}&page=${page}`);
    const items = json.items ?? json.data ?? [];
    if (page === 1) {
      if (!items.length) throw new Error(`UNHCR ${side}: no items in response ${JSON.stringify(json).slice(0, 200)}`);
      console.log(`  fields: ${Object.keys(items[0]).join(', ')}`);
      if (!(isoKey in items[0]) || !(column in items[0])) throw new Error(`UNHCR ${side}: missing ${isoKey} or ${column}`);
    }
    maxPages = Number(json.maxPages ?? json.max_pages ?? 1);
    for (const it of items) {
      const v = Number(String(it[column]).replace(/,/g, ''));
      if (!Number.isFinite(v) || !it[isoKey] || it[isoKey] === '-') continue;
      const key = `${it[isoKey]}|${it.year}`;
      totals.set(key, (totals.get(key) ?? 0) + v);
    }
    page++;
  } while (page <= maxPages && page < 200);
  const rows = [...totals].map(([k, value]) => {
    const [iso, year] = k.split('|');
    return { iso, year: Number(year), value };
  });
  return { rows, meta: { published: null, citation: 'UNHCR Refugee Data Finder' } };
}

// ---------- Live events (points on the map, not one number per country) ----------
// Each returns { events: [{ id, lat, lng, value, time, title, kind, url, iso }], meta }.

/**
 * USGS earthquakes, magnitude 4.5 and up, past 30 days. Public domain, no key.
 * https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
 */
export async function usgsEarthquakes() {
  const json = await fetchJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson');
  if (!Array.isArray(json.features)) throw new Error('USGS: no features in response');
  const events = json.features
    .filter((f) => f.geometry?.type === 'Point' && Number.isFinite(f.properties?.mag))
    .map((f) => {
      const [lng, lat, depth] = f.geometry.coordinates;
      const p = f.properties;
      return {
        id: f.id,
        lat,
        lng,
        value: p.mag,
        time: new Date(p.time).toISOString(),
        title: p.place ? `M${p.mag.toFixed(1)} · ${p.place}` : `M${p.mag.toFixed(1)} earthquake`,
        kind: p.tsunami ? 'Earthquake (tsunami alert)' : 'Earthquake',
        detail: Number.isFinite(depth) ? `${Math.round(depth)} km deep` : null,
        url: p.url ?? null,
        iso: null,
      };
    });
  return { events, meta: { published: json.metadata?.generated ? new Date(json.metadata.generated).toISOString() : null, citation: 'U.S. Geological Survey (USGS)' } };
}

/**
 * GDACS (Global Disaster Alert and Coordination System, UN and European Commission): current tropical cyclones,
 * floods, volcanoes, droughts and wildfires, with an alert level for likely humanitarian impact.
 * Earthquakes are left out because the USGS layer covers them. No key. https://www.gdacs.org
 */
const GDACS_KIND = { TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire', EQ: 'Earthquake', TS: 'Tsunami' };
const GDACS_LEVEL = { green: 1, orange: 2, red: 3 };
export async function gdacsEvents() {
  // Current events of every type. Two equivalent feeds are tried in turn, in case one is down or changes.
  let json = null;
  let lastErr = null;
  for (const feed of ['EVENTS4APP', 'MAP']) {
    try {
      json = await fetchJson(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/${feed}`, { tries: 2, headers: { accept: 'application/json' } });
      if (Array.isArray(json?.features)) break;
    } catch (err) { lastErr = err; }
  }
  if (!json) throw lastErr ?? new Error('GDACS: no response');
  if (!Array.isArray(json.features)) throw new Error(`GDACS: no features in response ${JSON.stringify(json).slice(0, 200)}`);
  if (json.features[0]) console.log(`  fields: ${Object.keys(json.features[0].properties ?? {}).join(', ')}`);
  const seen = new Set();
  const events = [];
  for (const f of json.features) {
    const p = f.properties ?? {};
    if (f.geometry?.type !== 'Point' || p.eventtype === 'EQ') continue;
    const id = `${p.eventtype}${p.eventid}`;
    if (seen.has(id)) continue; // the feed lists some events more than once (one per episode)
    seen.add(id);
    const [lng, lat] = f.geometry.coordinates;
    const level = GDACS_LEVEL[String(p.alertlevel ?? '').toLowerCase()] ?? 1;
    const kind = GDACS_KIND[p.eventtype] ?? p.eventtype;
    events.push({
      id,
      lat,
      lng,
      value: level,
      time: p.todate ? new Date(p.todate).toISOString() : p.fromdate ? new Date(p.fromdate).toISOString() : null,
      title: p.name || `${kind}${p.country ? ` in ${p.country}` : ''}`,
      kind,
      detail: [String(p.alertlevel ?? '').replace(/^./, (c) => c.toUpperCase()) + ' alert', p.severitydata?.severitytext].filter(Boolean).join(' · '),
      url: p.url?.report ?? null,
      // GDACS gives countries as ISO3, sometimes several (e.g. "CHN, VNM"); take the first.
      iso: typeof p.iso3 === 'string' && p.iso3 ? p.iso3.split(/[,; ]+/)[0] : null,
    });
  }
  return { events, meta: { published: null, citation: 'GDACS (UN OCHA and European Commission JRC)' } };
}
