// Performance mode: decides how much eye-candy the device can handle.
// 'high' = bloom glow, dotted land, sharper rendering. 'low' = no bloom, fewer effects, lower pixel ratio.
// 'auto' guesses from the device, then watches the frame rate and drops to low if it struggles.

export type Quality = 'high' | 'low';
export type QualitySetting = 'auto' | Quality;

const KEY = 'myworld.quality';

export function getQualitySetting(): QualitySetting {
  const v = localStorage.getItem(KEY);
  return v === 'high' || v === 'low' ? v : 'auto';
}

export function setQualitySetting(v: QualitySetting) {
  if (v === 'auto') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, v);
}

/** Best guess before we've drawn anything. Phones start in low mode; they can be switched up. */
export function guessQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const smallScreen = Math.min(screen.width, screen.height) < 600;
  if (coarse && smallScreen) return 'low';
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return 'low';
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4) return 'low';
  return 'high';
}

export function prefersReducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Watches the frame rate for a few seconds. Calls onSlow once if the median falls below minFps.
 * Returns a stop function.
 */
export function watchFrameRate(onSlow: () => void, { minFps = 32, sampleMs = 5000, warmupMs = 2500 } = {}) {
  let raf = 0;
  let last = 0;
  const deltas: number[] = [];
  const start = performance.now();
  let stopped = false;
  const tick = (now: number) => {
    if (stopped) return;
    if (document.hidden) { last = 0; raf = requestAnimationFrame(tick); return; }
    if (last && now - start > warmupMs) deltas.push(now - last);
    last = now;
    if (now - start > warmupMs + sampleMs) {
      const sorted = deltas.sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 16;
      if (1000 / median < minFps) onSlow();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(raf); };
}
