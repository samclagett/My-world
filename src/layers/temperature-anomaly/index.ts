import { defineLayer } from '../types';
import { PALETTES } from '../palettes';
import { formatSigned } from '../format';

export default defineLayer({
  id: 'temperature-anomaly',
  name: 'Temperature change',
  shortName: 'Temp. change',
  category: 'environment',
  description:
    'How much warmer (or cooler) the year was than the 1991–2020 average, in degrees Celsius, averaged over the whole country. Single years swing around, so watch the trend.',
  source: { name: 'Copernicus Climate Change Service (ERA5), via Our World in Data', url: 'https://ourworldindata.org/grapher/annual-temperature-anomalies' },
  dataFile: 'layers/temperature-anomaly.json',
  updateFrequency: 'yearly',
  unit: '°C vs 1991–2020',
  style: 'choropleth',
  scale: { type: 'linear', domain: [-1, 3], palette: PALETTES.temperature },
  higherIsBetter: false,
  format: formatSigned,
  labelTop: 3,
  timeSeries: true,
  gapFill: 'region',
  yearTolerance: 0,
});
