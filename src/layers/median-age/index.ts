import { defineLayer } from '../types';
import { PALETTES } from '../palettes';

export default defineLayer({
  id: 'median-age',
  name: 'Median age',
  shortName: 'Median age',
  category: 'demographics',
  description:
    'The age that splits the population in half: half are younger, half are older.',
  source: { name: 'UN World Population Prospects, via Our World in Data', url: 'https://ourworldindata.org/grapher/median-age' },
  dataFile: 'layers/median-age.json',
  updateFrequency: 'yearly',
  unit: 'years',
  style: 'extruded',
  scale: { type: 'linear', domain: [14, 50], palette: PALETTES.people },
  labelTop: 3,
  timeSeries: true,
  gapFill: 'similar',
});
