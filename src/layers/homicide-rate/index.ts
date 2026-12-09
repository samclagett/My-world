import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'homicide-rate',
  name: 'Murder rate',
  shortName: 'Homicide rate',
  category: 'organised-crime',
  description:
    'Intentional killings (murders) for every 100,000 people. Organised crime is a big driver in many of the worst-hit countries, but this counts all murders.',
  source: { name: 'UN Office on Drugs and Crime (UNODC), via World Bank', url: 'https://data.worldbank.org/indicator/VC.IHR.PSRC.P5' },
  dataFile: 'layers/homicide-rate.json',
  updateFrequency: 'yearly',
  unit: 'per 100,000 people',
  style: 'rings',
  scale: { type: 'sqrt', domain: [0, 50], palette: PALETTES.crime },
  higherIsBetter: false,
  minValue: 10,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 4,
});
