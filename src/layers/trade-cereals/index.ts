import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatMoney } from '../format';

export default defineLayer({
  id: 'trade-cereals',
  name: 'Grain trade: wheat, rice and maize',
  shortName: 'Grain trade',
  category: 'trade-flows',
  description:
    'Who buys cereals (wheat, rice, maize and other grains) from whom, in US dollars (HS chapter 10). Arcs stream from seller to buyer; brighter, thicker arcs are bigger trade. Values are what importing countries report paying (including freight), so sales to countries that don\'t report are missing. Tap a country to see its biggest buyers and suppliers.',
  source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/' },
  dataFile: 'layers/trade-cereals.json',
  historyFile: 'history/trade-cereals.json',
  updateFrequency: 'yearly',
  unit: 'US$',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowCereal },
  format: formatMoney,
  labelTop: 4,
  flowText: { out: 'Sells', in: 'Buys', verbOut: 'buyers', verbIn: 'suppliers', valueNoun: 'sold abroad', totalNoun: 'traded worldwide' },
});
