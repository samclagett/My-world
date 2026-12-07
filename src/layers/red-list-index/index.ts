import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatIndex } from '../format';

export default defineLayer({
  id: 'red-list-index',
  name: 'Species survival (Red List Index)',
  shortName: 'Red List Index',
  category: 'biodiversity-oceans',
  description:
    'How close a country\'s species are to extinction, from 1 (no species at risk) to 0 (all extinct). A falling number means wildlife is getting closer to the edge.',
  source: { name: 'IUCN Red List and BirdLife International (UN SDG data), via Our World in Data', url: 'https://ourworldindata.org/grapher/red-list-index' },
  dataFile: 'layers/red-list-index.json',
  updateFrequency: 'yearly',
  unit: 'index (0–1)',
  style: 'choropleth',
  scale: { type: 'linear', domain: [0.5, 1], palette: PALETTES.ocean },
  higherIsBetter: true,
  format: formatIndex,
  labelTop: 3,
  timeSeries: true,
});
