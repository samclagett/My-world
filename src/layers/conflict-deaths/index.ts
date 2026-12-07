import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';

export default defineLayer({
  id: 'conflict-deaths',
  name: 'Deaths in armed conflicts',
  shortName: 'Conflict deaths',
  category: 'wars-conflict',
  description:
    'Combatants and civilians killed in fighting during the year, counted in the country where the deaths happened. Includes wars between states, civil wars, fighting between armed groups, and attacks on civilians.',
  source: {
    name: 'Uppsala Conflict Data Program (UCDP), via Our World in Data',
    url: 'https://ourworldindata.org/grapher/deaths-in-armed-conflicts-by-country',
  },
  dataFile: 'layers/conflict-deaths.json',
  updateFrequency: 'yearly',
  unit: 'deaths',
  style: 'rings',
  scale: {
    type: 'sqrt',
    domain: [0, 30000],
    palette: interpolateRgbBasis(['#ff9b6b', '#ff4d4d', '#ff1f5a', '#ff2fa0']),
  },
  higherIsBetter: false,
  minValue: 25,
  showTotal: true,
  labelTop: 4,
  timeSeries: true,
});
