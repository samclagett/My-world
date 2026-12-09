import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'child-mortality',
  name: 'Child deaths',
  shortName: 'Child mortality',
  category: 'health',
  description:
    'How many children out of every 1,000 born die before their fifth birthday.',
  source: { name: 'UN Inter-agency Group for Child Mortality Estimation (UNICEF, WHO, World Bank, UN DESA), via World Bank', url: 'https://data.worldbank.org/indicator/SH.DYN.MORT' },
  dataFile: 'layers/child-mortality.json',
  updateFrequency: 'yearly',
  unit: 'deaths per 1,000 births',
  style: 'rings',
  scale: { type: 'sqrt', domain: [0, 120], palette: PALETTES.conflict },
  higherIsBetter: false,
  minValue: 25,
  labelTop: 4,
  timeSeries: true,
  gapFill: 'similar',
});
