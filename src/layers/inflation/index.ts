import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'inflation',
  name: 'Inflation',
  shortName: 'Inflation',
  category: 'economics',
  description:
    'How fast everyday prices rose over the year (consumer price index). Very high inflation erodes savings and wages.',
  source: { name: 'International Monetary Fund (IMF), via World Bank', url: 'https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG' },
  dataFile: 'layers/inflation.json',
  updateFrequency: 'yearly',
  unit: '% a year',
  style: 'choropleth',
  scale: { type: 'sqrt', domain: [0, 30], palette: PALETTES.heat },
  higherIsBetter: false,
  labelTop: 3,
  timeSeries: true,
  yearTolerance: 1,
});
