import { el, esc } from './dom';

let host: HTMLElement | null = null;

export function toast(message: string, ms = 3500) {
  if (!host) { host = el('div', 'toasts'); document.body.append(host); }
  const t = el('div', 'toast', esc(message));
  host.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, ms);
}
