import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'extreme-poverty',
  name: 'Extreme poverty',
  shortName: 'Extreme poverty',
  category: 'poverty-wealth',
  description:
    'Share of people living on less than $3 a day (the World Bank\'s international poverty line, adjusted for prices in each country). Measured in household surveys every few years.',
  source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.POV.DDAY' },
  dataFile: 'layers/extreme-poverty.json',
  updateFrequency: 'yearly',
  unit: '% of people',
  style: 'extruded',
  scale: { type: 'sqrt', domain: [0, 80], palette: PALETTES.gold },
  higherIsBetter: false,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 8,
});
