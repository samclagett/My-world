import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'military-spending',
  name: 'Military spending',
  shortName: 'Military spending',
  category: 'wars-conflict',
  description:
    'Government spending on armed forces, as a share of the country\'s whole economy (GDP).',
  source: { name: 'Stockholm International Peace Research Institute (SIPRI), via World Bank', url: 'https://data.worldbank.org/indicator/MS.MIL.XPND.GD.ZS' },
  dataFile: 'layers/military-spending.json',
  updateFrequency: 'yearly',
  unit: '% of GDP',
  style: 'bars',
  scale: { type: 'sqrt', domain: [0, 8], palette: PALETTES.conflict },
  labelTop: 3,
  timeSeries: true,
});
