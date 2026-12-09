import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'energy-per-person',
  name: 'Energy use per person',
  shortName: 'Energy per person',
  category: 'energy',
  description:
    'All the energy a country uses in a year (for power, heating, transport and industry), divided by its population, in kilowatt-hours.',
  source: { name: 'Energy Institute and US EIA, via Our World in Data', url: 'https://github.com/owid/energy-data' },
  dataFile: 'layers/energy-per-person.json',
  updateFrequency: 'yearly',
  unit: 'kWh per person',
  style: 'bars',
  scale: { type: 'log', domain: [500, 100000], palette: PALETTES.energy },
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
