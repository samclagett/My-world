import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'school-completion',
  name: 'Finishing lower secondary school',
  shortName: 'School completion',
  category: 'education',
  description:
    'Share of children who finish lower secondary school (roughly age 15), measured as new graduates compared with the number of children of that age.',
  source: { name: 'UNESCO Institute for Statistics, via World Bank', url: 'https://data.worldbank.org/indicator/SE.SEC.CMPT.LO.ZS' },
  dataFile: 'layers/school-completion.json',
  updateFrequency: 'yearly',
  unit: '% of children',
  style: 'choropleth',
  scale: { type: 'linear', domain: [10, 100], palette: PALETTES.education },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 4,
});
