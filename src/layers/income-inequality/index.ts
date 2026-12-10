import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'income-inequality',
  name: 'Income inequality (Gini)',
  shortName: 'Inequality (Gini)',
  category: 'economics',
  description:
    'How unequally income (or spending) is shared, from 0 (everyone has the same) to 100 (one person has everything). Measured in household surveys every few years.',
  source: { name: 'World Bank Poverty and Inequality Platform', url: 'https://data.worldbank.org/indicator/SI.POV.GINI' },
  dataFile: 'layers/income-inequality.json',
  updateFrequency: 'yearly',
  unit: 'Gini index (0–100)',
  style: 'choropleth',
  scale: { type: 'linear', domain: [24, 60], palette: PALETTES.gold },
  higherIsBetter: false,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
  yearTolerance: 8,
});
