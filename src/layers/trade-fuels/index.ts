import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatMoney } from '../format';

export default defineLayer({
  id: 'trade-fuels',
  name: 'Oil, gas and coal trade',
  shortName: 'Fuel trade',
  category: 'trade-flows',
  description:
    'Who buys crude oil, oil products, natural gas and coal from whom, in US dollars (HS chapter 27). Arcs stream from seller to buyer; brighter, thicker arcs are bigger trade. Values are what importing countries report paying (including freight), so sales to countries that don\'t report are missing. Tap a country to see its biggest buyers and suppliers.',
  source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/' },
  dataFile: 'layers/trade-fuels.json',
  historyFile: 'history/trade-fuels.json',
  updateFrequency: 'yearly',
  unit: 'US$',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowFuel },
  format: formatMoney,
  labelTop: 4,
  flowText: { out: 'Sells', in: 'Buys', verbOut: 'buyers', verbIn: 'suppliers', valueNoun: 'sold abroad', totalNoun: 'traded worldwide' },
});
