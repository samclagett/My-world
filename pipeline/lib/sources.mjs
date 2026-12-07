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
        kind: 'Earthquake',
        // USGS's "tsunami" flag only marks large quakes at sea, not real warnings, so we leave it out.
        // PAGER alert = estimated impact on people (green, yellow, orange, red), when USGS has made one.
        detail: [Number.isFinite(depth) ? `${Math.round(depth)} km deep` : null, p.alert ? `${p.alert} impact alert` : null].filter(Boolean).join(' · ') || null,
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
const GDACS = 'https://www.gdacs.org';

/** GET with a readable error (GDACS explains its 400s in the body). */
async function getGdacs(url, timeoutMs) {
  const res = await fetch(url, { headers: { 'user-agent': 'my-world-data-pipeline', accept: 'application/json, application/xml' }, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}: ${text.slice(0, 200)}`);
  return text;
}

/** One GDACS event in our shape, from either the JSON API (GeoJSON properties) or the RSS feed. */
function gdacsEvent({ type, id, lat, lng, alert, name, country, iso3, from, to, url, severity }) {
  const kind = GDACS_KIND[type] ?? type;
  const level = GDACS_LEVEL[String(alert ?? '').toLowerCase()] ?? 1;
  const time = to || from ? new Date(to || from).toISOString() : null;
  return {
    id: `${type}${id}`,
    lat: Number(lat),
    lng: Number(lng),
    value: level,
    time,
    title: name || `${kind}${country ? ` in ${country}` : ''}`,
    kind,
    detail: [alert ? `${String(alert).replace(/^./, (c) => c.toUpperCase())} alert` : null, severity].filter(Boolean).join(' · '),
    url: url ?? null,
    // GDACS gives countries as ISO3, sometimes several (e.g. "CHN, VNM"); take the first.
    iso: typeof iso3 === 'string' && iso3 ? iso3.split(/[,; ]+/)[0] : null,
  };
}

function fromGeoJson(json) {
  if (!Array.isArray(json?.features)) throw new Error(`no features in ${JSON.stringify(json).slice(0, 200)}`);
  if (json.features[0]) console.log(`  fields: ${Object.keys(json.features[0].properties ?? {}).join(', ')}`);
  return json.features
    .filter((f) => f.geometry?.type === 'Point')
    .map((f) => {
      const p = f.properties ?? {};
      const [lng, lat] = f.geometry.coordinates;
      return gdacsEvent({ type: p.eventtype, id: p.eventid, lat, lng, alert: p.alertlevel, name: p.name, country: p.country, iso3: p.iso3, from: p.fromdate, to: p.todate, url: p.url?.report, severity: p.severitydata?.severitytext });
    });
}

function fromRss(xml) {
  const items = xml.split('<item>').slice(1).map((s) => s.split('</item>')[0]);
  if (!items.length) throw new Error(`no <item> in RSS: ${xml.slice(0, 200)}`);
  const tag = (s, name) => {
    const m = s.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
    if (!m) return null;
    return m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim()
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  };
  return items.map((it) => {
    let lat = tag(it, 'geo:lat');
    let lng = tag(it, 'geo:long');
    if (lat === null) [lat, lng] = (tag(it, 'georss:point') ?? '').split(/\s+/);
    return gdacsEvent({
      type: tag(it, 'gdacs:eventtype'), id: tag(it, 'gdacs:eventid'), lat, lng, alert: tag(it, 'gdacs:alertlevel'),
      name: tag(it, 'gdacs:eventname') || tag(it, 'title'), country: tag(it, 'gdacs:country'), iso3: tag(it, 'gdacs:iso3'),
      from: tag(it, 'gdacs:fromdate'), to: tag(it, 'gdacs:todate'), url: tag(it, 'link'), severity: tag(it, 'gdacs:severity'),
    });
  });
}

/**
 * GDACS (Global Disaster Alert and Coordination System, UN OCHA and European Commission JRC): current tropical
 * cyclones, floods, volcanoes, droughts and wildfires, with an alert level for likely humanitarian impact.
 * Earthquakes are left out because the USGS layer covers them. No key. https://www.gdacs.org
 * The JSON API can be slow or picky, so we try three equivalent feeds in turn, ending with the long-standing RSS feed.
 */
export async function gdacsEvents() {
  const day = (d) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
  const feeds = [
    ['RSS feed', `${GDACS}/xml/rss.xml`, (t) => fromRss(t)],
    ['search API', `${GDACS}/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;VO;DR;WF&fromDate=${day(30)}&toDate=${day(-1)}&alertlevel=Green;Orange;Red`, (t) => fromGeoJson(JSON.parse(t))],
    ['app API', `${GDACS}/gdacsapi/api/events/geteventlist/EVENTS4APP`, (t) => fromGeoJson(JSON.parse(t))],
  ];
  let all = null;
  for (const [label, url, parse] of feeds) {
    try {
      all = parse(await getGdacs(url, 120_000));
      console.log(`  using GDACS ${label}: ${all.length} items`);
      break;
    } catch (err) {
      console.warn(`  GDACS ${label} failed: ${err.message}`);
    }
  }
  if (!all) throw new Error('GDACS: every feed failed');
  // Only current events: not earthquakes (USGS covers those) and updated in the past 10 days.
  const cutoff = Date.now() - 10 * 86_400_000;
  const seen = new Set();
  const events = all.filter((e) => {
    if (!e.kind || e.kind === 'Earthquake' || seen.has(e.id)) return false;
    seen.add(e.id);
    return !e.time || Date.parse(e.time) >= cutoff;
  });
  return { events, meta: { published: null, citation: 'GDACS (UN OCHA and European Commission JRC)' } };
}
