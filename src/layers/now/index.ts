import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';

export default defineLayer({
  id: 'now',
  name: 'Now: current events (live)',
  shortName: 'Now',
  category: 'now',
  description:
    'What is happening right now, from official sources only: WHO disease outbreak reports, UN and EU disaster alerts (orange and red), and significant earthquakes from the US Geological Survey. Kept separate from the measured data: these are reports, not statistics. Updated every 6 hours.',
  source: { name: 'WHO Disease Outbreak News, GDACS and USGS', url: 'https://www.who.int/emergencies/disease-outbreak-news' },
  dataFile: 'layers/now.json',
  historyFile: 'history/now.json',
  updateFrequency: 'daily',
  unit: 'level',
  style: 'events',
  scale: { type: 'linear', domain: [2, 3], palette: interpolateRgbBasis(['#ffb547', '#ff6b6b', '#ff2f6e']) },
  format: (v) => (v >= 3 ? 'Red' : v >= 2.5 ? 'High' : 'Watch'),
  labelTop: 4,
  events: { noun: 'current events', nounOne: 'current event', window: 'right now' },
});
