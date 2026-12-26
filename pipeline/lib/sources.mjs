// Source adapters. Each returns { rows: [{iso, year, value}], meta: {...} }.
import { fetchText, fetchJson, parseCsv, readJson } from './util.mjs';
import { ILO_REGIONS, M49_TO_ISO } from './regions.mjs';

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

/**
 * UN SDG Global Database (UN Statistics Division), no key. https://unstats.un.org/sdgs/dataportal
 * Free to copy and share with credit: https://data.un.org/Host.aspx?Content=UNdataUse
 * A series is split by age, sex and so on; `total` names the dimensions and the code that means "everyone" in each.
 */
export async function unSdg(series, { total = { Age: 'ALLAGE', Sex: 'BOTHSEX' } } = {}) {
  const base = `https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=${series}&pageSize=5000`;
  const rows = [];
  let page = 1;
  let pages = 1;
  let title = null;
  let unit = null;
  do {
    const json = await fetchJson(`${base}&page=${page}`, { timeoutMs: 120_000 });
    const data = json.data ?? [];
    if (page === 1) {
      if (!data.length) throw new Error(`UN SDG ${series}: no data in ${JSON.stringify(json).slice(0, 200)}`);
      title = data[0].seriesDescription ?? null;
      unit = data[0].attributes?.Units ?? null;
      console.log(`  ${title} (${unit}); ${json.totalElements} values, dimensions ${JSON.stringify(data[0].dimensions)}`);
    }
    pages = Number(json.totalPages ?? 1);
    for (const d of data) {
      const iso = M49_TO_ISO.get(Number(d.geoAreaCode));
      const dims = d.dimensions ?? {};
      if (!iso || Object.entries(total).some(([k, v]) => k in dims && dims[k] !== v)) continue;
      // Values are text and can be "NaN" or "<0.1"; anything that isn't a plain number is left out.
      const value = d.value === '' || d.value === null ? NaN : Number(d.value);
      rows.push({ iso, year: Number(d.timePeriodStart), value });
    }
    page++;
  } while (page <= pages && page < 100);
  const seen = new Set();
  for (const r of rows) {
    const key = `${r.iso}|${r.year}`;
    // Two numbers for one country and year would mean a breakdown got through, so stop rather than mix them.
    if (seen.has(key)) throw new Error(`UN SDG ${series}: more than one value for ${r.iso} in ${r.year}`);
    seen.add(key);
  }
  return { rows, unit, meta: { published: null, citation: 'UN SDG Global Database (UN Statistics Division)' } };
}

/**
 * Modern slavery, from the "Global Estimates of Modern Slavery" (ILO, Walk Free and IOM, September 2022), Table 2.
 * https://www.ilo.org/publications/major-publications/global-estimates-modern-slavery-forced-labour-and-forced-marriage
 * Licence: CC BY 4.0. It's a printed table that comes out every five years or so, so the numbers are typed in here;
 * update them when a new edition is published. They're for five world regions only: the authors don't give a number
 * for each country in this report. (Walk Free's own country index does, but its terms don't allow copying it.)
 */
const SLAVERY_2021 = {
  year: 2021,
  world: { value: 6.4, people: 49_570_000 },
  regions: {
    Africa: { value: 5.2, people: 7_008_000 },
    Americas: { value: 5.0, people: 5_089_000 },
    'Arab States': { value: 10.1, people: 1_700_000 },
    'Asia and the Pacific': { value: 6.8, people: 29_349_000 },
    'Europe and Central Asia': { value: 6.9, people: 6_424_000 },
  },
};
export async function modernSlaveryEstimates() {
  const { year, world, regions } = SLAVERY_2021;
  const rows = [];
  const out = [];
  for (const r of ILO_REGIONS) {
    const v = regions[r.name];
    if (!v) throw new Error(`Modern slavery: no estimate for ${r.name}`);
    out.push({ ...r, ...v });
    for (const iso of r.members) rows.push({ iso, year, value: v.value });
  }
  out.sort((a, b) => b.value - a.value);
  return { rows, regions: { world, list: out }, meta: { published: '2022-09-12', citation: 'ILO, Walk Free and IOM, Global Estimates of Modern Slavery: Forced Labour and Forced Marriage (2022)' } };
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
  let res;
  try {
    res = await fetch(url, { headers: { 'user-agent': 'my-world-data-pipeline', accept: 'application/json, application/xml' }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    // Node only says "fetch failed"; the real network reason (timeout, DNS, refused) is in err.cause.
    const why = err.cause?.code ?? err.cause?.message;
    throw new Error(why ? `${err.message} (${why})` : err.message);
  }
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
// Both the disaster-alerts layer and the "Now" layer use GDACS, so one run fetches it once and shares the result.
let gdacsOnce = null;
export function gdacsEvents() {
  gdacsOnce ??= fetchGdacsEvents();
  return gdacsOnce;
}

async function fetchGdacsEvents() {
  const day = (d) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
  const feeds = [
    ['RSS feed', `${GDACS}/xml/rss.xml`, (t) => fromRss(t)],
    ['search API', `${GDACS}/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;VO;DR;WF&fromDate=${day(30)}&toDate=${day(-1)}&alertlevel=Green;Orange;Red`, (t) => fromGeoJson(JSON.parse(t))],
    ['app API', `${GDACS}/gdacsapi/api/events/geteventlist/EVENTS4APP`, (t) => fromGeoJson(JSON.parse(t))],
  ];
  let all = null;
  // GDACS is sometimes unreachable for a minute or two, so if every feed fails we wait and try them all once more.
  for (let round = 1; round <= 2 && !all; round++) {
    if (round === 2) {
      console.warn('  GDACS: every feed failed, trying again in 90 seconds');
      await new Promise((r) => setTimeout(r, 90_000));
    }
    for (const [label, url, parse] of feeds) {
      try {
        all = parse(await getGdacs(url, 120_000));
        console.log(`  using GDACS ${label}: ${all.length} items`);
        break;
      } catch (err) {
        console.warn(`  GDACS ${label} failed: ${err.message}`);
      }
    }
  }
  if (!all) throw new Error('GDACS: every feed failed twice');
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

// ---------- Flows: amounts moving from one country to another ----------
// Each returns { flows: [{ from, to, year, value }], totals?: [{ iso, year, value }], meta }.
// `totals` is each country's own headline number (e.g. its total exports); if left out, it's the sum of its outflows.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * UNHCR Refugee Data Finder, origin → asylum country pairs (no key). Counts refugees under UNHCR's mandate plus
 * "other people in need of international protection" (mostly Venezuelans abroad, counted separately since 2018).
 * Licence: CC BY 4.0.
 */
export async function unhcrRefugeeFlows({ fromYear = 1990 } = {}) {
  const toYear = new Date().getUTCFullYear();
  const base = `https://api.unhcr.org/population/v1/population/?limit=5000&yearFrom=${fromYear}&yearTo=${toYear}&coo_all=true&coa_all=true`;
  const num = (x) => {
    const v = Number(String(x ?? '').replace(/,/g, ''));
    return Number.isFinite(v) ? v : 0;
  };
  const pairs = new Map(); // "from|to|year" → people
  let page = 1;
  let maxPages = 1;
  do {
    const json = await fetchJson(`${base}&page=${page}`, { timeoutMs: 120_000 });
    const items = json.items ?? [];
    if (page === 1) {
      if (!items.length) throw new Error(`UNHCR flows: no items in ${JSON.stringify(json).slice(0, 200)}`);
      if (!('coo_iso' in items[0]) || !('coa_iso' in items[0]) || !('refugees' in items[0])) throw new Error('UNHCR flows: missing coo_iso, coa_iso or refugees');
      console.log(`  ${json.maxPages} pages of ${items.length}`);
    }
    maxPages = Number(json.maxPages ?? 1);
    for (const it of items) {
      const v = num(it.refugees) + num(it.oip);
      if (v <= 0 || !it.coo_iso || !it.coa_iso || it.coo_iso === '-' || it.coa_iso === '-') continue;
      const key = `${it.coo_iso}|${it.coa_iso}|${it.year}`;
      pairs.set(key, (pairs.get(key) ?? 0) + v);
    }
    page++;
  } while (page <= maxPages && page < 500);
  const flows = [...pairs].map(([k, value]) => {
    const [from, to, year] = k.split('|');
    return { from, to, year: Number(year), value };
  });
  return { flows, meta: { published: null, citation: 'UNHCR Refugee Data Finder' } };
}

/**
 * IMF International Trade in Goods by partner country (IMTS, formerly Direction of Trade Statistics). No key.
 * Each country's goods exports to each partner, in US dollars (free on board). https://data.imf.org/
 * Downloaded in five-year chunks because one request for every year is very large.
 */
export async function imfTradeFlows({ fromYear = 2000 } = {}) {
  const toYear = new Date().getUTCFullYear();
  const flows = [];
  const totals = [];
  for (let y0 = fromYear; y0 <= toYear; y0 += 5) {
    const y1 = Math.min(toYear, y0 + 4);
    const url = `https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/.XG_FOB_USD..A?startPeriod=${y0}&endPeriod=${y1}`;
    const xml = await fetchText(url, { timeoutMs: 300_000 });
    let n = 0;
    for (const m of xml.matchAll(/<Series ([^>]*)>([\s\S]*?)<\/Series>/g)) {
      const attr = (name) => m[1].match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
      const from = attr('COUNTRY');
      const to = attr('COUNTERPART_COUNTRY');
      if (!from || !to) continue;
      const world = to === 'G001';
      if (!world && !/^[A-Z]{3}$/.test(to)) continue; // skip regions and groups
      for (const o of m[2].matchAll(/<Obs ([^>]*)\/>/g)) {
        const year = Number(o[1].match(/TIME_PERIOD="(\d{4})/)?.[1]);
        const value = Number(o[1].match(/OBS_VALUE="([^"]*)"/)?.[1]);
        if (!Number.isFinite(year) || !Number.isFinite(value) || value <= 0) continue;
        if (world) totals.push({ iso: from, year, value });
        else flows.push({ from, to, year, value });
        n++;
      }
    }
    console.log(`  ${y0}–${y1}: ${n} values (${Math.round(xml.length / 1e6)} MB)`);
    if (!n && y0 < toYear - 1) throw new Error(`IMF IMTS: no values for ${y0}–${y1}; response starts ${xml.slice(0, 200)}`);
  }
  return { flows, totals, meta: { published: null, citation: 'IMF International Trade in Goods (IMTS)' } };
}

/**
 * UN Comtrade (no key, public preview API: one year per request, at most 500 rows, roughly one request per
 * 2 seconds and about 100 requests an hour). Imports by commodity (2-digit HS chapter) as reported by each
 * importing country, which captures trade from exporters that don't report themselves. Shared by all the
 * commodity layers, so it's downloaded once per run. Because of the hourly limit, the biggest importers are
 * asked first (ranked by the IMF goods trade data), so the few that don't fit are the smallest.
 */
const COMTRADE = 'https://comtradeapi.un.org';
let comtradeCache = null;

class QuotaError extends Error {}

async function comtradeGet(url) {
  for (let i = 0; i < 8; i++) {
    const res = await fetch(url, { headers: { 'user-agent': 'my-world-data-pipeline' }, signal: AbortSignal.timeout(90_000) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (res.ok) return res.json();
    const body = await res.text();
    if (res.status === 403 && /quota/i.test(body)) throw new QuotaError(body.slice(0, 200));
    if (res.status !== 429 && res.status < 500 && res.status !== 0) throw new Error(`Comtrade HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
    await sleep(2500 * (i + 1));
  }
  throw new Error(`Comtrade: gave up on ${url}`);
}

/** Reporter/partner numeric code → ISO3, from Comtrade's reference lists. */
async function comtradeCodes() {
  const map = new Map();
  for (const file of ['Reporters.json', 'partnerAreas.json']) {
    try {
      const json = await fetchJson(`${COMTRADE}/files/v1/app/reference/${file}`);
      for (const r of json.results ?? []) {
        const keys = Object.keys(r);
        const isoKey = keys.find((k) => /isoalpha3$/i.test(k));
        const codeKey = keys.find((k) => /^(reporter|partner)code$/i.test(k)) ?? 'id';
        const iso = r[isoKey];
        if (iso && /^[A-Z]{3}$/.test(iso) && !r.isGroup) map.set(Number(r[codeKey]), iso);
      }
    } catch (err) {
      console.warn(`  Comtrade ${file}: ${err.message}`);
    }
  }
  if (map.size < 150) throw new Error(`Comtrade: only ${map.size} country codes`);
  return map;
}

/** The most recent year with enough countries reported (including the big traders). */
async function comtradeYear() {
  const must = ['CHN', 'USA', 'DEU', 'JPN', 'IND'];
  for (let y = new Date().getUTCFullYear() - 1; y >= 2018; y--) {
    const json = await comtradeGet(`${COMTRADE}/public/v1/getDA/C/A/HS?period=${y}`);
    const list = json.data ?? [];
    const isos = new Set(list.map((d) => d.reporterISO));
    console.log(`  Comtrade ${y}: ${list.length} countries reported`);
    if (list.length >= 110 && must.every((m) => isos.has(m))) return { year: y, reporters: list };
    await sleep(2200);
  }
  throw new Error('Comtrade: no recent year with enough reporters');
}

export const COMTRADE_CHAPTERS = ['10', '12', '26', '27'];

/** Each country's goods imports in the latest year, from the IMF trade flows file (if built), to rank importers. */
async function importsByCountry() {
  const file = await readJson('layers/trade-flows.json');
  const out = new Map();
  const f = file?.flows;
  const packed = f?.years?.[String(Math.max(...Object.keys(f?.years ?? { 0: 0 }).map(Number)))] ?? [];
  for (let i = 0; i + 2 < packed.length; i += 3) out.set(f.codes[packed[i + 1]], (out.get(f.codes[packed[i + 1]]) ?? 0) + packed[i + 2]);
  return out;
}

const COMTRADE_BUDGET = 95; // requests per run, under the hourly limit

async function comtradeAll() {
  const codes = await comtradeCodes();
  const { year, reporters } = await comtradeYear();
  const imports = await importsByCountry();
  // Real countries only (not the EU as a whole), biggest importers first.
  const list = [...new Map(reporters.filter((r) => codes.has(r.reporterCode)).map((r) => [r.reporterCode, codes.get(r.reporterCode)])).entries()]
    .sort((a, b) => (imports.get(b[1]) ?? 0) - (imports.get(a[1]) ?? 0));
  const byChapter = new Map(COMTRADE_CHAPTERS.map((c) => [c, []]));
  const url = (reporter, chapters) => `${COMTRADE}/public/v1/preview/C/A/HS?reporterCode=${reporter}&period=${year}&cmdCode=${chapters.join(',')}&flowCode=M&includeDesc=false`;
  let calls = 0;
  let done = 0;
  const skipped = [];
  for (const [reporter, to] of list) {
    if (calls >= COMTRADE_BUDGET) { skipped.push(to); continue; }
    let rows;
    try {
      await sleep(2100);
      calls++;
      rows = (await comtradeGet(url(reporter, COMTRADE_CHAPTERS))).data ?? [];
      // Too many rows for one request: ask for each chapter separately.
      if (rows.length >= 500) {
        rows = [];
        for (const ch of COMTRADE_CHAPTERS) {
          await sleep(2100);
          calls++;
          rows.push(...((await comtradeGet(url(reporter, [ch]))).data ?? []));
        }
      }
    } catch (err) {
      if (err instanceof QuotaError) { console.warn(`  Comtrade hourly limit reached after ${calls} requests`); skipped.push(to); calls = Infinity; continue; }
      console.warn(`  ${to}: ${err.message}`);
      continue;
    }
    for (const d of rows) {
      if (d.partnerCode === 0 || (d.partner2Code ?? 0) !== 0 || (d.motCode ?? 0) !== 0 || (d.customsCode ?? 'C00') !== 'C00') continue;
      const from = codes.get(d.partnerCode);
      const value = Number(d.primaryValue);
      if (!from || from === to || !Number.isFinite(value) || value <= 0 || !byChapter.has(d.cmdCode)) continue;
      byChapter.get(d.cmdCode).push({ from, to, year, value });
    }
    if (++done % 25 === 0) console.log(`  …${done} importers`);
  }
  if (done < 60) throw new Error(`Comtrade: only ${done} importers fetched`);
  if (skipped.length) console.log(`  skipped (smallest importers, over the request limit): ${skipped.join(' ')}`);
  console.log(`  Comtrade ${year}: ${done} importers, ${[...byChapter].map(([c, f]) => `HS${c} ${f.length}`).join(', ')}`);
  return { year, byChapter, importers: done };
}

/** One HS chapter's flows, e.g. comtradeFlows('27') for fuels. */
export async function comtradeFlows(chapter) {
  if (!comtradeCache) {
    comtradeCache = comtradeAll();
    comtradeCache.catch(() => { comtradeCache = null; });
  }
  const { year, byChapter, importers } = await comtradeCache;
  return { flows: byChapter.get(chapter) ?? [], meta: { published: null, citation: `UN Comtrade, ${year} imports as reported by the ${importers} biggest importing countries` } };
}

let comtradeReporters = null;

/** One year's imports of every commodity chapter for a list of importers, in one request: Map(iso → { chapter: US$ }). */
export async function comtradeImportsYear(year, isos) {
  comtradeReporters ??= await comtradeCodes();
  const want = new Set(isos);
  const byIso = new Map();
  const reporters = [...comtradeReporters].filter(([, iso]) => want.has(iso)).map(([code]) => code);
  // At most 500 rows come back per request, so ask in groups of 60 importers (4 chapters each).
  for (let i = 0; i < reporters.length; i += 60) {
    await sleep(2100);
    const group = reporters.slice(i, i + 60).join(',');
    const json = await comtradeGet(`${COMTRADE}/public/v1/preview/C/A/HS?reporterCode=${group}&period=${year}&partnerCode=0&partner2Code=0&motCode=0&customsCode=C00&cmdCode=${COMTRADE_CHAPTERS.join(',')}&flowCode=M&includeDesc=false`);
    const rows = json.data ?? [];
    if (rows.length >= 500) throw new Error(`Comtrade ${year}: too many rows in one request`);
    for (const d of rows) {
      const iso = comtradeReporters.get(d.reporterCode);
      const value = Number(d.primaryValue);
      if (!iso || d.partnerCode !== 0 || !Number.isFinite(value)) continue;
      if (!byIso.has(iso)) byIso.set(iso, {});
      byIso.get(iso)[d.cmdCode] = value;
    }
  }
  console.log(`  Comtrade ${year}: ${byIso.size} of ${isos.length} importers reported`);
  if (byIso.size < 20) throw new Error(`Comtrade ${year}: only ${byIso.size} importers`);
  return byIso;
}

/** ISO 2-letter → 3-letter country codes, from UN Comtrade's reference lists (no key). */
let iso2Map = null;
export function iso2to3() {
  iso2Map ??= (async () => {
    const map = new Map();
    for (const file of ['Reporters.json', 'partnerAreas.json']) {
      try {
        const json = await fetchJson(`${COMTRADE}/files/v1/app/reference/${file}`);
        for (const r of json.results ?? []) {
          const keys = Object.keys(r);
          const a2 = r[keys.find((k) => /isoalpha2$/i.test(k))];
          const a3 = r[keys.find((k) => /isoalpha3$/i.test(k))];
          if (/^[A-Z]{2}$/.test(a2 ?? '') && /^[A-Z]{3}$/.test(a3 ?? '') && !map.has(a2)) map.set(a2, a3);
        }
      } catch (err) {
        console.warn(`  ISO codes ${file}: ${err.message}`);
      }
    }
    if (map.size < 150) throw new Error(`only ${map.size} ISO2 codes`);
    map.set('XK', 'KOS');
    return map;
  })();
  iso2Map.catch(() => { iso2Map = null; });
  return iso2Map;
}

/** One CSV line → cells (handles quotes, and empty unquoted cells as Trase writes them). */
function csvCells(line) {
  const out = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === '"') {
      let v = '';
      i++;
      while (i < line.length) {
        if (line[i] === '"') { if (line[i + 1] === '"') { v += '"'; i += 2; continue; } i++; break; }
        v += line[i++];
      }
      out.push(v);
      i++; // the comma
    } else {
      const j = line.indexOf(',', i);
      const end = j < 0 ? line.length : j;
      out.push(line.slice(i, end));
      i = end + 1;
    }
  }
  return out;
}

/**
 * Trase (Stockholm Environment Institute and Global Canopy): commodity supply chains traced from where they're
 * grown to the country they're shipped to, with the deforestation each trade flow is exposed to.
 * Free open data (CC BY 4.0), no key. Each dataset is one zipped CSV (up to ~2 GB unzipped), read as a stream.
 * Flows: producing country → importing country, value = hectares of commodity-driven deforestation exposure.
 * Trase measures it over different windows per commodity (soy and beef: 5 years; palm oil and pulp: 10),
 * so a layer only combines datasets that share a window.
 */
const TRASE_DEST = ['country_of_first_import_trase_id', 'country_of_destination_trase_id'];
const TRASE_FROM = ['country_of_production_trase_id', 'country_of_wood_production_trase_id'];

export async function traseDeforestationFlows(datasets) {
  const { downloadToFile, zipEntries, entryLines } = await import('./zip.mjs');
  const { unlink } = await import('node:fs/promises');
  const iso3 = await iso2to3();
  const flows = new Map(); // "from|to|year" → hectares
  const used = [];
  const yearsBySlug = [];
  for (const [slug, column] of Object.entries(datasets)) {
    const years = new Set();
    const file = `/tmp/trase-${slug}.zip`;
    try {
      const page = await fetchText(`https://trase.earth/open-data/datasets/supply-chains-${slug}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
      const url = page.match(/https:\/\/resources\.trase\.earth\/[^"'\s]+\.zip/)?.[0];
      if (!url) throw new Error('no download link on the dataset page');
      const bytes = await downloadToFile(url, file);
      const csv = (await zipEntries(file)).find((e) => e.name.toLowerCase().endsWith('.csv'));
      if (!csv) throw new Error('no CSV in the zip');
      let header = null;
      let iYear, iFrom, iTo, iDef;
      let rows = 0;
      for await (const line of entryLines(file, csv)) {
        if (!line) continue;
        const cells = csvCells(line);
        if (!header) {
          header = cells;
          iYear = header.indexOf('year');
          iFrom = header.findIndex((h) => TRASE_FROM.includes(h));
          iTo = header.findIndex((h) => TRASE_DEST.includes(h));
          iDef = header.indexOf(column);
          if ([iYear, iFrom, iTo, iDef].some((i) => i < 0)) throw new Error(`missing columns in ${header.join(', ').slice(0, 400)}`);
          console.log(`  ${slug}: ${Math.round(bytes / 1e6)} MB, ${header[iFrom]} → ${header[iTo]}, "${column}"`);
          continue;
        }
        rows++;
        const v = Number(cells[iDef]);
        if (!(v > 0)) continue;
        const from = iso3.get(cells[iFrom]);
        const to = iso3.get(cells[iTo]);
        if (!from || !to || from === to) continue;
        const key = `${from}|${to}|${cells[iYear]}`;
        flows.set(key, (flows.get(key) ?? 0) + v);
        years.add(Number(cells[iYear]));
      }
      console.log(`  ${slug}: ${rows} rows, years ${Math.min(...years)}–${Math.max(...years)}`);
      used.push(slug);
      yearsBySlug.push(years);
    } catch (err) {
      console.warn(`  Trase ${slug} failed: ${err.message}`);
    } finally {
      await unlink(file).catch(() => {});
    }
  }
  if (used.length < Object.keys(datasets).length) throw new Error('Trase: a dataset failed, keeping the previous file');
  // Only years every dataset covers, so a commodity dropping out of the data never looks like a real fall.
  const common = [...yearsBySlug[0]].filter((y) => yearsBySlug.every((s) => s.has(y)));
  console.log(`  years covered by every dataset: ${common.sort().join(', ')}`);
  const list = [...flows]
    .map(([k, value]) => {
      const [from, to, year] = k.split('|');
      return { from, to, year: Number(year), value };
    })
    .filter((f) => common.includes(f.year));
  // Each country's own number: the deforestation embedded in what it imports.
  const totals = new Map();
  for (const f of list) totals.set(`${f.to}|${f.year}`, (totals.get(`${f.to}|${f.year}`) ?? 0) + f.value);
  return {
    flows: list,
    totals: [...totals].map(([k, value]) => { const [iso, year] = k.split('|'); return { iso, year: Number(year), value }; }),
    meta: { published: null, citation: `Trase (SEI and Global Canopy): ${used.join(', ').replace(/-/g, ' ')}` },
  };
}

/**
 * "A good life for all within planetary boundaries" (University of Leeds): Fanning, O'Neill, Hickel & Roux (2022),
 * "The social shortfall and ecological overshoot of nations", Nature Sustainability 5, 26–36.
 * Doughnut-economics data per country and year (1992–2015): how many of 11 social thresholds each country
 * achieves and how many of 6 planetary boundaries its resource use transgresses (scaled to its population).
 * Free supplementary data (Excel), no key. https://goodlife.leeds.ac.uk/download-data/
 */
const LEEDS_URL = 'https://goodlife.leeds.ac.uk/wp-content/uploads/sites/20/2021/11/SocialShortfallAndEcologicalOvershoot_SupplementaryData.xlsx';
let leedsBook = null;
async function leedsWorkbook() {
  if (!leedsBook) {
    leedsBook = (async () => {
      const { downloadToFile } = await import('./zip.mjs');
      const { readXlsx } = await import('./xlsx.mjs');
      const file = '/tmp/leeds-goodlife.xlsx';
      const bytes = await downloadToFile(LEEDS_URL, file, { timeoutMs: 180_000 });
      const book = await readXlsx(file);
      console.log(`  Leeds workbook: ${Math.round(bytes / 1e3)} kB, sheets: ${book.sheets.map((s) => `${s.name} (${s.rows.length} rows)`).join('; ')}`);
      return book;
    })();
    leedsBook.catch(() => { leedsBook = null; });
  }
  return leedsBook;
}

/**
 * measure 'social': how many of the 11 social thresholds each country meets (value ≥ 1 means met).
 * measure 'biophysical': how many of the 6 planetary boundaries it crosses (value > 1 means crossed).
 * Only countries with every indicator measured that year are counted, so a gap never looks like a shortfall.
 * Also writes data/doughnut.json: each country's indicator values for the latest year, for the doughnut chart.
 */
export async function leedsDoughnut(measure) {
  const book = await leedsWorkbook();
  const sheetName = measure === 'social' ? 'Social_Historical' : 'Biophysical_Historical';
  const sheet = book.sheets.find((s) => s.name === sheetName);
  if (!sheet?.rows.length) throw new Error(`Leeds: sheet ${sheetName} not found`);
  const [header, ...data] = sheet.rows;
  const iIso = header.indexOf('iso3c');
  const iYear = header.indexOf('date');
  if (iIso < 0 || iYear < 0) throw new Error(`Leeds: unexpected header ${JSON.stringify(header)}`);
  const cols = header.map((h, i) => [h, i]).filter(([h, i]) => i > iYear && h);
  const expected = measure === 'social' ? 11 : 6;
  if (cols.length !== expected) throw new Error(`Leeds: expected ${expected} indicators in ${sheetName}, found ${cols.length}`);
  const rows = [];
  const indicators = {};
  let latest = 0;
  for (const r of data) {
    const iso = r[iIso];
    const year = Number(r[iYear]);
    if (!iso || !Number.isFinite(year)) continue;
    const vals = cols.map(([, i]) => (typeof r[i] === 'number' ? r[i] : null));
    if (vals.every((v) => v !== null)) {
      const count = measure === 'social' ? vals.filter((v) => v >= 1).length : vals.filter((v) => v > 1).length;
      rows.push({ iso, year, value: count });
    }
    if (year >= latest) {
      if (year > latest) { latest = year; for (const k of Object.keys(indicators)) delete indicators[k]; }
      indicators[iso] = vals;
    }
  }
  const complete = new Set(rows.filter((r) => r.year === latest).map((r) => r.iso)).size;
  console.log(`  Leeds ${measure}: ${rows.length} country-years with every indicator; ${complete} countries complete in ${latest}`);
  // The chart file: both halves together, written once both have been read.
  const { readJson, writeJson } = await import('./util.mjs');
  const chart = (await readJson('doughnut.json')) ?? {};
  chart[measure] = { year: latest, indicators: cols.map(([h]) => h), values: indicators };
  chart.source = { name: 'University of Leeds, A Good Life For All Within Planetary Boundaries (Fanning et al. 2022)', url: 'https://goodlife.leeds.ac.uk/', note: 'Values are scaled so 1 is the threshold (social) or the boundary (biophysical).' };
  await writeJson('doughnut.json', chart);
  return { rows, meta: { published: '2021-11', citation: 'Fanning, O’Neill, Hickel & Roux (2022), The social shortfall and ecological overshoot of nations, Nature Sustainability 5, 26–36' } };
}

// ---------- "Now": curated current events (Phase 5) ----------
// Only official, curated sources: WHO Disease Outbreak News, GDACS orange and red alerts, USGS significant
// earthquakes, and (once an approved appname is set) UN OCHA ReliefWeb's current disasters. No news feeds.

/** Country name → ISO3, from our own place names plus the UN-style names these sources use. */
async function nameToIso() {
  const { readJson } = await import('./util.mjs');
  const places = (await readJson('geo/places.json'))?.places ?? {};
  const map = new Map();
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [iso, p] of Object.entries(places)) map.set(norm(p.name), iso);
  const aliases = {
    'united states of america': 'USA', 'united kingdom of great britain and northern ireland': 'GBR', 'russian federation': 'RUS',
    'iran islamic republic of': 'IRN', 'syrian arab republic': 'SYR', 'viet nam': 'VNM', 'lao people s democratic republic': 'LAO',
    'republic of korea': 'KOR', 'democratic people s republic of korea': 'PRK', 'united republic of tanzania': 'TZA',
    'bolivia plurinational state of': 'BOL', 'venezuela bolivarian republic of': 'VEN', 'cote d ivoire': 'CIV', 'turkiye': 'TUR',
    'occupied palestinian territory': 'PSE', 'state of palestine': 'PSE', 'gaza': 'PSE', 'republic of moldova': 'MDA', 'czechia': 'CZE',
    'timor leste': 'TLS', 'cabo verde': 'CPV', 'gambia': 'GMB', 'bahamas': 'BHS', 'congo': 'COG', 'republic of the congo': 'COG',
    'the democratic republic of the congo': 'COD', 'dr congo': 'COD', 'drc': 'COD', 'micronesia federated states of': 'FSM',
    'kingdom of the netherlands': 'NLD', 'north macedonia': 'MKD', 'brunei darussalam': 'BRN', 'myanmar burma': 'MMR', 'eswatini': 'SWZ',
    'swaziland': 'SWZ', 'sao tome and principe': 'STP', 'hong kong sar china': 'HKG',
  };
  for (const [k, v] of Object.entries(aliases)) map.set(k, v);
  return (name) => {
    const n = norm(String(name ?? '').replace(/\(.*?\)/g, (m) => ' ' + m.slice(1, -1) + ' '));
    return map.get(n) ?? map.get(norm(String(name ?? '').replace(/\(.*?\)/g, ''))) ?? null;
  };
}

/** WHO Disease Outbreak News from the past 45 days. One event per report, at the country's centre. */
async function whoOutbreaks(isoOf, places) {
  const url = 'https://www.who.int/api/news/diseaseoutbreaknews?$top=40&$orderby=PublicationDate%20desc&$select=Title,OverrideTitle,PublicationDate,UrlName,DonId';
  const json = await fetchJson(url, { timeoutMs: 60_000 });
  const items = json.value ?? [];
  if (!Array.isArray(items)) throw new Error('WHO DON: no value array');
  const cutoff = Date.now() - 45 * 86_400_000;
  const out = [];
  for (const it of items) {
    const time = it.PublicationDate ? new Date(it.PublicationDate).toISOString() : null;
    if (!time || Date.parse(time) < cutoff) continue;
    const title = it.OverrideTitle || it.Title || '';
    // "Influenza A(H5N1) - United States of America": the country comes after the last " - ".
    const parts = title.split(/\s[-–]\s/);
    const where = parts.length > 1 ? parts[parts.length - 1] : '';
    const disease = parts.length > 1 ? parts.slice(0, -1).join(' - ') : title;
    const iso = isoOf(where);
    const p = iso && places[iso];
    if (!p) continue; // multi-country or global reports have no single place
    out.push({
      id: `who-${it.DonId ?? it.UrlName}`, lat: p.lat, lng: p.lng, value: 2, time, title: `${disease} · ${p.name}`,
      kind: 'Disease outbreak', detail: 'WHO Disease Outbreak News', url: it.UrlName ? `https://www.who.int/emergencies/disease-outbreak-news/item/${it.UrlName}` : null, iso,
    });
  }
  return out;
}

/** USGS "significant" earthquakes of the past 30 days (big or damaging, as judged by USGS). */
async function usgsSignificant() {
  const json = await fetchJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson', { timeoutMs: 60_000 });
  // "Significant" also counts small quakes that many people felt; only big ones or ones with a damage alert are news.
  return (json.features ?? []).filter((f) => f.properties.mag >= 6 || ['orange', 'red'].includes(f.properties.alert)).map((f) => {
    const [lng, lat] = f.geometry.coordinates;
    const m = f.properties.mag;
    return {
      id: `usgs-${f.id}`, lat, lng, value: f.properties.alert === 'red' ? 3 : m >= 7 || f.properties.alert === 'orange' ? 2.5 : 2,
      time: new Date(f.properties.time).toISOString(), title: `M${m?.toFixed(1)} earthquake · ${String(f.properties.place ?? '').split(', ').pop()}`,
      kind: 'Earthquake', detail: `USGS significant earthquake${f.properties.alert ? ` · PAGER ${f.properties.alert}` : ''}`, url: f.properties.url ?? null, iso: null,
    };
  });
}

/**
 * UN OCHA ReliefWeb: disasters currently on alert or ongoing. Needs an approved appname (free; request at
 * https://apidoc.reliefweb.int/parameters#appname), set as the RELIEFWEB_APPNAME repository variable.
 */
async function reliefwebDisasters(appname, places) {
  const url = `https://api.reliefweb.int/v2/disasters?appname=${encodeURIComponent(appname)}&limit=60&sort[]=date.changed:desc`
    + '&filter[field]=status&filter[value][]=alert&filter[value][]=ongoing'
    + '&fields[include][]=name&fields[include][]=status&fields[include][]=primary_country.iso3&fields[include][]=primary_country.location'
    + '&fields[include][]=primary_type.name&fields[include][]=date.changed&fields[include][]=url_alias';
  const json = await fetchJson(url, { timeoutMs: 60_000 });
  const cutoff = Date.now() - 60 * 86_400_000;
  return (json.data ?? []).map((d) => {
    const f = d.fields ?? {};
    const iso = String(f.primary_country?.iso3 ?? '').toUpperCase() || null;
    const loc = f.primary_country?.location ?? (iso && places[iso] ? { lat: places[iso].lat, lon: places[iso].lng } : null);
    const time = f.date?.changed ? new Date(f.date.changed).toISOString() : null;
    if (!loc || (time && Date.parse(time) < cutoff)) return null;
    return {
      id: `rw-${d.id}`, lat: Number(loc.lat), lng: Number(loc.lon), value: f.status === 'alert' ? 2.5 : 2, time, title: f.name ?? 'Disaster',
      kind: f.primary_type?.name ?? 'Disaster', detail: `ReliefWeb · ${f.status ?? ''}`, url: f.url_alias ?? null, iso,
    };
  }).filter(Boolean);
}

export async function nowEvents() {
  const { readJson } = await import('./util.mjs');
  const places = (await readJson('geo/places.json'))?.places ?? {};
  const isoOf = await nameToIso();
  const parts = [];
  const tryPart = async (label, fn) => {
    try { const ev = await fn(); console.log(`  ${label}: ${ev.length}`); parts.push(...ev); }
    catch (err) { console.warn(`  ${label} failed: ${err.message}`); }
  };
  await tryPart('WHO outbreak news', () => whoOutbreaks(isoOf, places));
  await tryPart('GDACS orange and red alerts', async () => (await gdacsEvents()).events.filter((e) => e.value >= 2));
  await tryPart('USGS significant earthquakes', usgsSignificant);
  const appname = process.env.RELIEFWEB_APPNAME;
  if (appname) await tryPart('ReliefWeb disasters', () => reliefwebDisasters(appname, places));
  else console.log('  ReliefWeb skipped: set the RELIEFWEB_APPNAME repository variable once the appname is approved');
  if (!parts.length) throw new Error('Now: every source failed');
  parts.sort((a, b) => b.value - a.value || Date.parse(b.time ?? 0) - Date.parse(a.time ?? 0));
  return { events: parts, meta: { published: null, citation: 'WHO, GDACS, USGS' + (appname ? ', UN OCHA ReliefWeb' : '') } };
}
