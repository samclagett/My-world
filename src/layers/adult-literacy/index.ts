import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'adult-literacy',
  name: 'Adults who can read',
  shortName: 'Literacy',
  category: 'education',
  description:
    'Share of people aged 15 and over who can read and write a short, simple sentence about everyday life. Measured in censuses and surveys every few years.',
  source: { name: 'UNESCO Institute for Statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SE.ADT.LITR.ZS' },
  dataFile: 'layers/adult-literacy.json',
  updateFrequency: 'yearly',
  unit: '% of adults',
  style: 'choropleth',
  scale: { type: 'linear', domain: [20, 100], palette: PALETTES.education },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 10,
});
