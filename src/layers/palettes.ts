// Shared colour ramps for layers. Each goes from low values (dark) to high values (bright),
// so the highest numbers glow on the dark globe whichever way round "good" is.
import { interpolateRgbBasis } from 'd3-interpolate';

const ramp = (...stops: string[]) => interpolateRgbBasis(stops);

export const PALETTES = {
  forest: ramp('#13261c', '#1d5a3a', '#2f9e5b', '#7fdc6a', '#e6ffb0'),
  ocean: ramp('#081a33', '#0f4c75', '#1597a8', '#3fe0d0', '#d6fff8'),
  water: ramp('#0b1e3f', '#1c4f8f', '#2e8fd6', '#5fe3ff', '#d8fbff'),
  energy: ramp('#1c1606', '#5c4a0a', '#c9a20f', '#facc15', '#fffbd0'),
  heat: ramp('#2a1846', '#7a1f5c', '#d8433a', '#ff8a2a', '#ffe27a'),
  hunger: ramp('#2a1408', '#7a3410', '#d9621c', '#fb923c', '#ffe0b8'),
  conflict: ramp('#ffd0a8', '#ff7a6b', '#ff3d6e', '#ff2fb4'),
  refugee: ramp('#3b1d4f', '#7b2f8f', '#c04fd0', '#e879f9', '#ffe0ff'),
  gold: ramp('#241a05', '#6b4a0c', '#c98a12', '#fbbf24', '#fff3b0'),
  people: ramp('#151a42', '#2e3a8f', '#5b6ee0', '#a5b4fc', '#eef0ff'),
  politics: ramp('#3a1020', '#5b2a5e', '#3b5bab', '#60a5fa', '#d6ecff'),
  rights: ramp('#3a0d24', '#7a1f5c', '#b94a9a', '#f472b6', '#ffe0f0'),
  gender: ramp('#1f1238', '#4b2a8f', '#8b5cf6', '#c084fc', '#f5e8ff'),
  health: ramp('#06222a', '#0f5b63', '#14b8a6', '#5eead4', '#e0fffa'),
  education: ramp('#0c1a33', '#1e3a6e', '#3b74c4', '#93c5fd', '#eaf4ff'),
  prison: ramp('#1a1f2b', '#3d4659', '#7c879c', '#cbd5e1', '#ffffff'),
  slavery: ramp('#2a0f2e', '#6d1f4f', '#b8325a', '#ff6b4a', '#ffd08a'),
  crime: ramp('#ffd0a8', '#ff8a5c', '#ef4444', '#b0102a'),
  trade: ramp('#221a06', '#6b520e', '#c9a227', '#fcd34d', '#fff6cc'),
  // Flow arcs are drawn over the dark globe, so these start bright enough to see even for small flows.
  flowRefugee: ramp('#8a3fb0', '#c04fd0', '#e879f9', '#ffd0ff'),
  flowTrade: ramp('#a8852a', '#e0b23a', '#fcd34d', '#fff6cc'),
  flowFuel: ramp('#b5452a', '#ff6a3d', '#ffa44d', '#ffe2a8'),
  flowOre: ramp('#7a5a4a', '#c77d5a', '#e8a87c', '#ffe6d2'),
  flowCereal: ramp('#9a8a2a', '#d4c04a', '#f2e27a', '#fffbd8'),
  flowForest: ramp('#5a7a2a', '#9ac23a', '#e0e04a', '#ff9a3d', '#ff4a3d'),
  flowOilseed: ramp('#3f8a3a', '#6fc25a', '#a8e67a', '#eaffd0'),
  /** Diverging: blue below zero, white at 0 °C (a quarter of the way along a −1 to 3 domain), red above. */
  temperature: ramp('#2f6fd6', '#f2f2f2', '#ffb347', '#ff3d3d', '#a0002a'),
};
