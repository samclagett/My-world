import { downloadToFile, zipEntries, entryLines, entryText } from './lib/zip.mjs';
const slugs = ['brazil-beef', 'indonesia-palm-oil', 'cote-d-ivoire-cocoa', 'argentina-soy', 'argentina-corn', 'indonesia-wood-pulp'];
for (const s of slugs) {
  try {
    const html = await (await fetch(`https://trase.earth/open-data/datasets/supply-chains-${s}`, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
    const url = html.match(/https:\/\/resources\.trase\.earth\/[^"' ]+\.zip/)?.[0];
    console.log('==', s, url);
    if (!url) continue;
    const size = await downloadToFile(url, `/tmp/${s}.zip`);
    const e = await zipEntries(`/tmp/${s}.zip`);
    console.log(size, e.map((x) => `${x.name} ${x.size}`).join(' | '));
    const csv = e.find((x) => x.name.endsWith('.csv'));
    let n = 0;
    for await (const l of entryLines(`/tmp/${s}.zip`, csv)) { if (n < 2) console.log(l.slice(0, 1500)); n++; }
    console.log('rows', n);
  } catch (err) { console.log('ERR', s, err.message); }
}
console.log('== IDS');
try {
  await downloadToFile('https://dmp.unodc.org/sites/dmp.local/files/2026-10/IDS-data-2023-2026.xlsx', '/tmp/ids.xlsx');
  const e = await zipEntries('/tmp/ids.xlsx');
  console.log(e.map((x) => `${x.name} ${x.size}`).join('\n'));
  console.log((await entryText('/tmp/ids.xlsx', e.find((x) => x.name === 'xl/workbook.xml'))).slice(0, 2000));
  const ss = await entryText('/tmp/ids.xlsx', e.find((x) => x.name === 'xl/sharedStrings.xml'));
  console.log(ss.slice(0, 4000));
  const sh = e.find((x) => /worksheets\/sheet1\.xml$/.test(x.name));
  let buf = '';
  for await (const l of entryLines('/tmp/ids.xlsx', sh)) { buf += l; if (buf.length > 6000) break; }
  console.log(buf.slice(0, 6000));
} catch (err) { console.log('ERR IDS', err.stack); }
