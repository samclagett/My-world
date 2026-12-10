import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'renewable-electricity',
  name: 'Renewable electricity',
  shortName: 'Renewable power',
  category: 'energy',
  description:
    'Share of electricity made from renewable sources: hydro, solar, wind, geothermal, bioenergy, wave and tidal.',
  source: { name: 'Ember and Energy Institute, via Our World in Data', url: 'https://github.com/owid/energy-data' },
  dataFile: 'layers/renewable-electricity.json',
  updateFrequency: 'yearly',
  unit: '% of electricity',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0, 100], palette: PALETTES.energy },
  higherIsBetter: true,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
