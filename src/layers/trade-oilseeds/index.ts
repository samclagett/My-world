import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatMoney } from '../format';

export default defineLayer({
  id: 'trade-oilseeds',
  name: 'Soybean and oil seed trade',
  shortName: 'Oil seed trade',
  category: 'trade-flows',
  description:
    'Who buys oil seeds (mostly soybeans, also rapeseed and sunflower seeds) from whom, in US dollars (HS chapter 12). Soy is a major driver of forest clearing in South America. Arcs stream from seller to buyer; brighter, thicker arcs are bigger trade. Values are what importing countries report paying (including freight), so sales to countries that don\'t report are missing. Tap a country to see its biggest buyers and suppliers.',
  source: { name: 'UN Comtrade (UN Statistics Division)', url: 'https://comtradeplus.un.org/' },
  dataFile: 'layers/trade-oilseeds.json',
  historyFile: 'history/trade-oilseeds.json',
  updateFrequency: 'yearly',
  unit: 'US$',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowOilseed },
  format: formatMoney,
  labelTop: 4,
  flowText: { out: 'Sells', in: 'Buys', verbOut: 'buyers', verbIn: 'suppliers', valueNoun: 'sold abroad', totalNoun: 'traded worldwide' },
});
