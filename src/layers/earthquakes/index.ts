import { interpolateRgbBasis } from 'd3-interpolate';
import { defineLayer } from '../types';

export default defineLayer({
  id: 'earthquakes',
  name: 'Earthquakes (live, past 30 days)',
  shortName: 'Earthquakes',
  category: 'natural-disasters',
  description:
    'Every earthquake of magnitude 4.5 or more in the past 30 days, where it struck. Each step up in magnitude is about 32 times more energy. Bigger dots and rings are stronger quakes; older ones fade. Updated every 6 hours.',
  source: { name: 'U.S. Geological Survey (USGS) Earthquake Hazards Program', url: 'https://earthquake.usgs.gov/earthquakes/map/' },
  dataFile: 'layers/earthquakes.json',
  historyFile: 'history/earthquakes.json',
  updateFrequency: 'daily',
  unit: 'magnitude',
  style: 'events',
  scale: { type: 'linear', domain: [4.5, 7.5], palette: interpolateRgbBasis(['#ffe9a8', '#ffb347', '#ff6a3d', '#ff2f6e']) },
  higherIsBetter: false,
  format: (v) => `M${v.toFixed(1)}`,
  labelTop: 3,
  events: { noun: 'earthquakes', nounOne: 'earthquake', window: 'of magnitude 4.5+ in the past 30 days', formatValue: (v) => `M${v.toFixed(1)}` },
});
