import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';
import { formatNumber } from '../format';

export default defineLayer({
  id: 'population-density',
  name: 'Population density',
  shortName: 'Population density',
  category: 'demographics',
  description:
    'How many people live in each square kilometre of land, on average across the whole country. The UN estimates the most recent years from the latest censuses and surveys.',
  source: { name: 'UN World Population Prospects, via Our World in Data', url: 'https://ourworldindata.org/grapher/population-density' },
  dataFile: 'layers/population-density.json',
  updateFrequency: 'yearly',
  unit: 'people / km²',
  style: 'choropleth',
  scale: {
    type: 'log',
    domain: [2, 1000],
    palette: interpolateRgbBasis(['#0b1f3a', '#1d4f91', '#2b8cbe', '#5fd3e6', '#e6fbff']),
  },
  format: (v) => formatNumber(v),
  labelTop: 0,
  timeSeries: true,
});
