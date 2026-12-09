import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatWhole } from '../format';

export default defineLayer({
  id: 'maternal-mortality',
  name: 'Mothers dying in childbirth',
  shortName: 'Maternal deaths',
  category: 'health',
  description:
    'How many women die from pregnancy or childbirth for every 100,000 live births.',
  source: { name: 'WHO, UNICEF, UNFPA, World Bank and UN Population Division, via World Bank', url: 'https://data.worldbank.org/indicator/SH.STA.MMRT' },
  dataFile: 'layers/maternal-mortality.json',
  updateFrequency: 'yearly',
  unit: 'per 100,000 births',
  style: 'choropleth',
  scale: { type: 'sqrt', domain: [0, 800], palette: PALETTES.conflict },
  higherIsBetter: false,
  format: formatWhole,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
