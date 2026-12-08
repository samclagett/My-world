// Keeps the current view in the address bar, so any view can be bookmarked or shared as a link.
// Format: #layers=a,b&country=AUS&compare=NZL&view=progress&year=1995&pov=-25.3,133.8,1.6
import type { ViewState } from './saved-views';

export function readHash(): Partial<ViewState> {
  const p = new URLSearchParams(location.hash.slice(1));
  const out: Partial<ViewState> = {};
  if (p.has('layers')) out.layers = p.get('layers')!.split(',').filter(Boolean);
  if (p.get('country')) out.country = p.get('country')!.toUpperCase();
  if (p.get('compare')) out.compare = p.get('compare')!.toUpperCase();
  const view = p.get('view');
  if (view === 'progress' || view === 'planet') out.view = view;
  const year = Number(p.get('year'));
  out.year = p.get('year') && Number.isInteger(year) ? year : null;
  const pov = p.get('pov')?.split(',').map(Number);
  if (pov && pov.length === 3 && pov.every(Number.isFinite)) out.pov = { lat: pov[0], lng: pov[1], altitude: pov[2] };
  return out;
}

let timer = 0;
export function writeHash(s: ViewState) {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const p = new URLSearchParams();
    p.set('layers', s.layers.join(','));
    if (s.country) p.set('country', s.country);
    if (s.country && s.compare) p.set('compare', s.compare);
    if (s.view && s.view !== 'layers') p.set('view', s.view);
    if (s.year) p.set('year', String(s.year));
    p.set('pov', [s.pov.lat.toFixed(1), s.pov.lng.toFixed(1), s.pov.altitude.toFixed(2)].join(','));
    history.replaceState(null, '', `#${p.toString().replace(/%2C/g, ',')}`);
  }, 300);
}
