import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'child-stunting',
  name: 'Stunted children',
  shortName: 'Child stunting',
  category: 'hunger-food',
  description:
    'Share of children under 5 who are too short for their age, a sign of long-term poor nutrition and illness. It is measured in household surveys every few years.',
  source: { name: 'UNICEF, WHO and World Bank Joint Malnutrition Estimates, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.STNT.ZS' },
  dataFile: 'layers/child-stunting.json',
  updateFrequency: 'yearly',
  unit: '% of children under 5',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 50], palette: PALETTES.hunger },
  higherIsBetter: false,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 6,
});
