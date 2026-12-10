import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'fertility-rate',
  name: 'Births per woman',
  shortName: 'Fertility rate',
  category: 'demographics',
  description:
    'Average number of children a woman would have over her lifetime at current birth rates. About 2.1 keeps a population stable over the long run.',
  source: { name: 'UN World Population Prospects, via World Bank', url: 'https://data.worldbank.org/indicator/SP.DYN.TFRT.IN' },
  dataFile: 'layers/fertility-rate.json',
  updateFrequency: 'yearly',
  unit: 'births per woman',
  style: 'choropleth',
  scale: { type: 'linear', domain: [1, 6.5], palette: PALETTES.people },
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
