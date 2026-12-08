// On phones the sidebar is a bottom sheet with three sizes:
//   peek: a strip of headline numbers, so the globe fills most of the screen
//   half: the details in the lower half, the globe still visible (and re-centred) above
//   full: just the details
// Drag the handle (or the header) up and down, or tap it to step between sizes.
// The sheet's height is published as --sheet-h so the legends and time slider sit just above it,
// and passed to onHeight so the globe can keep its centre in the visible part of the screen.
import { isPhone } from './dom';

export type SheetState = 'peek' | 'half' | 'full';
const ORDER: SheetState[] = ['peek', 'half', 'full'];

export interface SheetControl {
  set: (s: SheetState) => void;
  get: () => SheetState;
}

export function setupSheet(host: HTMLElement, onHeight: (px: number) => void): SheetControl {
  let state: SheetState = 'peek';
  const apply = (s: SheetState) => {
    state = s;
    host.dataset.sheet = s;
    host.style.height = '';
    host.querySelector('.sheet-toggle')?.setAttribute('aria-label', s === 'full' ? 'Show less' : 'Show more');
    if (s === 'peek') host.querySelector('.panel-body')?.scrollTo({ top: 0 });
  };
  apply('peek');

  // Publish the height whenever it changes (state, content, rotation, the drag itself).
  let raf = 0;
  const publish = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const h = isPhone() ? Math.round(host.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty('--sheet-h', `${h}px`);
      onHeight(h);
    });
  };
  new ResizeObserver(publish).observe(host);
  addEventListener('resize', publish);

  // Tap the toggle: peek → half → full → half. Tap a headline number: open to half and show its card.
  host.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.sheet-toggle')) {
      apply(state === 'full' ? 'half' : ORDER[ORDER.indexOf(state) + 1]);
      return;
    }
    const item = t.closest<HTMLElement>('.strip-item');
    if (item && isPhone()) {
      if (state === 'peek') apply('half');
      // Wait for the sheet to grow before scrolling to the card.
      setTimeout(() => host.querySelector(`.card[data-layer="${CSS.escape(item.dataset.layer!)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 360);
    }
  });

  // Drag the grabber or header.
  let startY = 0;
  let startH = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;
  let moved = false;
  host.addEventListener('pointerdown', (e) => {
    if (!isPhone()) return;
    const t = e.target as HTMLElement;
    if (!t.closest('.grabber, .panel-head') || t.closest('button')) return;
    dragging = true;
    moved = false;
    startY = lastY = e.clientY;
    lastT = e.timeStamp;
    startH = host.getBoundingClientRect().height;
    velocity = 0;
    host.setPointerCapture(e.pointerId);
    host.classList.add('dragging');
  });
  host.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    if (Math.abs(dy) > 4) moved = true;
    const dt = Math.max(1, e.timeStamp - lastT);
    velocity = (e.clientY - lastY) / dt; // px per ms, positive = down
    lastY = e.clientY;
    lastT = e.timeStamp;
    const max = innerHeight - 70;
    host.style.height = `${Math.max(90, Math.min(max, startH - dy))}px`;
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    host.classList.remove('dragging');
    if (!moved) { host.style.height = ''; apply(state === 'peek' ? 'half' : state === 'half' ? 'full' : 'half'); return; }
    const h = host.getBoundingClientRect().height;
    // A quick flick moves one step; otherwise snap to the nearest size.
    let next: SheetState;
    if (Math.abs(velocity) > 0.5) next = ORDER[Math.max(0, Math.min(2, ORDER.indexOf(state) + (velocity < 0 ? 1 : -1)))];
    else {
      const sizes = { peek: 186, half: innerHeight * 0.48, full: innerHeight - 80 };
      next = ORDER.reduce((a, b) => (Math.abs(sizes[b] - h) < Math.abs(sizes[a] - h) ? b : a));
    }
    apply(next);
  };
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);

  return { set: apply, get: () => state };
}
