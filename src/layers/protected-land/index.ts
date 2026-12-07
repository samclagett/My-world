import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'protected-land',
  name: 'Protected land',
  shortName: 'Protected land',
  category: 'environment',
  description:
    'Share of land set aside as national parks, nature reserves and other legally protected areas.',
  source: { name: 'UNEP-WCMC World Database on Protected Areas, via World Bank', url: 'https://data.worldbank.org/indicator/ER.LND.PTLD.ZS' },
  dataFile: 'layers/protected-land.json',
  updateFrequency: 'yearly',
  unit: '% of land area',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 50], palette: PALETTES.forest },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  yearTolerance: 5,
});
