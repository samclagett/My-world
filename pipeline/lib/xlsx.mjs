// Just enough of the Excel (.xlsx) format to read a workbook's cell values, with no dependencies.
// An .xlsx file is a zip of XML files: the workbook lists the sheets, sharedStrings holds the text,
// and each sheet holds rows of cells (numbers inline, text as an index into sharedStrings).
import { zipEntries, entryText } from './zip.mjs';

const unescapeXml = (s) =>
  s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'amp') return '&';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  });

/** "AB12" → 27 (zero-based column index). */
function colIndex(ref) {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Read a workbook. Returns { sheets: [{ name, rows }] }, where rows is an array of arrays of
 * cell values (numbers as numbers, text as strings, empty cells as null).
 * `only` (optional) limits which sheets are parsed, by name.
 */
export async function readXlsx(path, { only } = {}) {
  const entries = await zipEntries(path);
  const get = (name) => entries.find((e) => e.name === name || e.name === name.replace(/^\//, ''));
  const text = async (name) => {
    const e = get(name);
    return e ? entryText(path, e) : null;
  };

  const shared = [];
  const sst = await text('xl/sharedStrings.xml');
  if (sst) {
    for (const si of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      // Rich text has several <t> runs; join them.
      shared.push(unescapeXml([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join('')));
    }
  }

  const wb = await text('xl/workbook.xml');
  const rels = await text('xl/_rels/workbook.xml.rels');
  const target = new Map();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = m[0].match(/\bId="([^"]+)"/)?.[1];
    const t = m[0].match(/\bTarget="([^"]+)"/)?.[1];
    if (id && t) target.set(id, t.startsWith('/') ? t.slice(1) : `xl/${t}`);
  }

  const sheets = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unescapeXml(m[0].match(/\bname="([^"]+)"/)?.[1] ?? '');
    const rid = m[0].match(/\br:id="([^"]+)"/)?.[1];
    if (only && !only.includes(name)) { sheets.push({ name, rows: null }); continue; }
    const xml = await text(target.get(rid));
    const rows = [];
    if (xml) {
      for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
        const rowNum = Number(r[0].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1);
        const row = [];
        for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const attrs = c[1];
          const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
          const type = attrs.match(/\bt="([^"]+)"/)?.[1];
          const body = c[2] ?? '';
          const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
          let value = null;
          if (type === 's') value = v !== undefined ? shared[Number(v)] ?? null : null;
          else if (type === 'inlineStr') value = unescapeXml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
          else if (type === 'str' || type === 'e') value = v !== undefined ? unescapeXml(v) : null;
          else if (type === 'b') value = v === '1';
          else if (v !== undefined) value = Number(v);
          row[ref ? colIndex(ref) : row.length] = value;
        }
        for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null;
        rows[rowNum - 1] = row;
      }
    }
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    sheets.push({ name, rows });
  }
  return { sheets };
}
