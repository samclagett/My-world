import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';

const LEVEL = ['', 'Green', 'Orange', 'Red'];

export default defineLayer({
  id: 'disaster-alerts',
  name: 'Disaster alerts (live)',
  shortName: 'Disaster alerts',
  category: 'natural-disasters',
  description:
    'Tropical cyclones, floods, volcanoes, droughts and wildfires happening now, from the UN and European Commission\'s disaster alert system. Red means a likely need for international help, orange a possible one, green local impact. Alerts are automatic first estimates. Updated every 6 hours.',
  source: { name: 'Global Disaster Alert and Coordination System (GDACS: UN OCHA and European Commission JRC)', url: 'https://www.gdacs.org/' },
  dataFile: 'layers/disaster-alerts.json',
  historyFile: 'history/disaster-alerts.json',
  updateFrequency: 'daily',
  unit: 'alert level',
  style: 'events',
  scale: { type: 'linear', domain: [1, 3], palette: interpolateRgbBasis(['#4ade80', '#fb923c', '#ff2f4e']) },
  higherIsBetter: false,
  format: (v) => LEVEL[Math.round(v)] ?? String(v),
  labelTop: 3,
  events: { noun: 'active alerts', nounOne: 'active alert', window: 'right now' },
});
