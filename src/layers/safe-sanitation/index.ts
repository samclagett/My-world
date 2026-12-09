import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'safe-sanitation',
  name: 'Safe toilets and sanitation',
  shortName: 'Safe sanitation',
  category: 'water-sanitation',
  description:
    'Share of people using a toilet that isn\'t shared, where waste is safely disposed of or treated ("safely managed" sanitation).',
  source: { name: 'WHO/UNICEF Joint Monitoring Programme, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.SMSS.ZS' },
  dataFile: 'layers/safe-sanitation.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 100], palette: PALETTES.water },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
