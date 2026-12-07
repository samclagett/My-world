import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatWhole } from '../format';

export default defineLayer({
  id: 'prison-population',
  name: 'Prison population',
  shortName: 'Prison rate',
  category: 'incarceration',
  description:
    'People held in prison (including those awaiting trial) for every 100,000 people in the country.',
  source: { name: 'World Prison Brief (ICPR, Birkbeck, University of London), via Our World in Data', url: 'https://ourworldindata.org/grapher/prison-population-rate' },
  dataFile: 'layers/prison-population.json',
  updateFrequency: 'yearly',
  unit: 'per 100,000 people',
  style: 'bars',
  scale: { type: 'sqrt', domain: [0, 600], palette: PALETTES.prison },
  format: formatWhole,
  labelTop: 3,
  timeSeries: true,
  yearTolerance: 4,
});
