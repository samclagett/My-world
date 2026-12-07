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
 * Our World in Data's CO2 dataset on GitHub (github.com/owid/co2-data).
 * Built from the Global Carbon Budget. Licence: CC BY 4.0.
 */
export async function owidCo2(column) {
  const csv = await fetchText('https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv', { timeoutMs: 120_000 });
  const table = parseCsv(csv);
  if (!table.length || !(column in table[0])) throw new Error(`owid co2-data: column ${column} missing`);
  return {
    rows: table.map((r) => ({ iso: r.iso_code, year: Number(r.year), value: r[column] === '' ? NaN : Number(r[column]) })),
    meta: { published: null, citation: 'Global Carbon Budget, via Our World in Data' },
  };
}

/**
 * World Bank Indicators API (v2). No key needed. Licence: CC BY 4.0.
 * https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
 */
export async function worldBank(indicator, { fromYear = 1990 } = {}) {
  const toYear = new Date().getUTCFullYear();
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&date=${fromYear}:${toYear}`;
  // The API mixes real countries with aggregates (World, regions, income groups). Keep countries only.
  const countryList = await fetchJson('https://api.worldbank.org/v2/country?format=json&per_page=400');
  const realCountries = new Set(countryList[1].filter((c) => c.region?.value !== 'Aggregates').map((c) => c.id));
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
