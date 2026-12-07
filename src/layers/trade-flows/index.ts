import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatMoney } from '../format';

export default defineLayer({
  id: 'trade-flows',
  name: 'Trade in goods: who sells to whom',
  shortName: 'Goods trade',
  category: 'trade-flows',
  description:
    'The value of goods each country exports to each other country in a year, in US dollars. Arcs stream from seller to buyer; brighter, thicker arcs are bigger trade. Services (tourism, finance, software) are not included. Tap a country to see its biggest buyers and suppliers.',
  source: { name: 'IMF International Trade in Goods (IMTS)', url: 'https://data.imf.org/' },
  dataFile: 'layers/trade-flows.json',
  updateFrequency: 'monthly',
  unit: 'US$',
  style: 'flows',
  scale: { type: 'log', palette: PALETTES.flowTrade },
  higherIsBetter: true,
  format: formatMoney,
  labelTop: 4,
  timeSeries: true,
  yearTolerance: 0,
  flowText: { out: 'Exports', in: 'Imports', verbOut: 'buyers', verbIn: 'suppliers', valueNoun: 'exported', totalNoun: 'goods traded' },
});
