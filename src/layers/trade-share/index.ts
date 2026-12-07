import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'trade-share',
  name: 'Trade as a share of the economy',
  shortName: 'Trade share',
  category: 'trade-flows',
  description:
    'Exports plus imports of goods and services, as a share of GDP. High numbers mean an economy depends heavily on trade. (Flows between countries come later.)',
  source: { name: 'World Bank and OECD national accounts', url: 'https://data.worldbank.org/indicator/NE.TRD.GNFS.ZS' },
  dataFile: 'layers/trade-share.json',
  updateFrequency: 'yearly',
  unit: '% of GDP',
  style: 'choropleth',
  scale: { type: 'sqrt', domain: [0, 200], palette: PALETTES.trade },
  labelTop: 3,
  timeSeries: true,
});
