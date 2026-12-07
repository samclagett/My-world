// The time slider: scrub through the years, or press play and watch the world change.
// It's built once and then updated in place, so dragging stays smooth.
import { el } from './dom';

export interface TimeSliderProps {
  /** First and last year any active layer can show, or null to hide the slider. */
  range: [number, number] | null;
  /** The year on show, or null for the latest data. */
  year: number | null;
  playing: boolean;
  onYear: (year: number | null) => void;
  onPlayToggle: () => void;
}

export function createTimeSlider(): HTMLElement {
  const host = el('div', 'timebar', `
    <button class="icon-btn play" aria-label="Play through the years"><span class="play-ico"></span></button>
    <div class="tb-track">
      <input type="range" class="tb-range" step="1" aria-label="Year" />
      <div class="tb-ends"><span class="tb-min"></span><span class="tb-max"></span></div>
    </div>
    <div class="tb-year" aria-live="polite"></div>
    <button class="chip tb-latest">Latest</button>`);
  host.hidden = true;
  return host;
}

let current: TimeSliderProps | null = null;
let wired = false;

export function renderTimeSlider(host: HTMLElement, p: TimeSliderProps) {
  current = p;
  const range = host.querySelector<HTMLInputElement>('.tb-range')!;
  if (!wired) {
    wired = true;
    // 'input' fires continuously while dragging; the globe follows along.
    range.addEventListener('input', () => {
      if (!current?.range) return;
      const y = Number(range.value);
      current.onYear(y >= current.range[1] ? null : y);
    });
    host.querySelector('.play')!.addEventListener('click', () => current?.onPlayToggle());
    host.querySelector('.tb-latest')!.addEventListener('click', () => current?.onYear(null));
  }
  document.body.classList.toggle('has-timebar', !!p.range);
  if (!p.range) { host.hidden = true; return; }
  host.hidden = false;
  const [min, max] = p.range;
  const year = p.year ?? max;
  range.min = String(min);
  range.max = String(max);
  if (document.activeElement !== range || p.playing) range.value = String(year);
  range.style.setProperty('--pos', `${((year - min) / (max - min || 1)) * 100}%`);
  host.querySelector('.tb-min')!.textContent = String(min);
  host.querySelector('.tb-max')!.textContent = String(max);
  host.querySelector('.tb-year')!.textContent = String(year);
  host.classList.toggle('past', p.year !== null);
  host.classList.toggle('playing', p.playing);
  const play = host.querySelector<HTMLButtonElement>('.play')!;
  play.setAttribute('aria-label', p.playing ? 'Pause' : 'Play through the years');
  (host.querySelector('.tb-latest') as HTMLElement).hidden = p.year === null || p.playing;
}
