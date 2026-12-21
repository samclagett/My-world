// Layer lighting: the globe's glow, atmosphere and sunlight take on a little of the colour of the layer on top,
// so turning on Wars & Conflict feels different from Environment. Fades over about a second.
// Infographic look only; the realistic (satellite) look keeps natural light.
import { Color, type DirectionalLight, type MeshPhongMaterial, type Object3D, type Scene, type ShaderMaterial } from 'three';
import { THEME } from './theme';
import { prefersReducedMotion } from './performance';

const FADE_MS = 1200;
/** How far each part leans towards the layer's colour (0 = not at all, 1 = fully). */
const MIX = { atmosphere: 0.5, emissive: 0.22, sun: 0.18 };

export class Mood {
  private from = new Color(THEME.atmosphere);
  private current = new Color(THEME.atmosphere);
  private target = new Color(THEME.atmosphere);
  /** 0 = base theme, 1 = fully tinted; fades with the colour so "no layer" returns to the plain theme. */
  private amount = 0;
  private fromAmount = 0;
  private targetAmount = 0;
  private t0 = 0;
  private raf = 0;
  private enabled = true;

  private readonly baseAtmosphere = new Color(THEME.atmosphere);
  private readonly baseEmissive = new Color(THEME.globeEmissive);
  private readonly baseSun = new Color('#ffffff');
  private readonly tmp = new Color();

  constructor(private scene: Scene, private material: MeshPhongMaterial, private lights: () => object[]) {}

  /** Lean towards this colour, or back to the plain theme with null. */
  set(color: string | null) {
    const amount = color ? 1 : 0;
    if (color && this.target.equals(this.tmp.set(color)) && this.targetAmount === amount) return;
    if (!color && this.targetAmount === 0) return;
    this.from.copy(this.current);
    this.fromAmount = this.amount;
    if (color) this.target.set(color);
    this.targetAmount = amount;
    this.t0 = performance.now();
    if (prefersReducedMotion()) { this.step(this.t0 + FADE_MS); return; }
    if (!this.raf) this.raf = requestAnimationFrame((now) => this.step(now));
  }

  /** Off for the realistic look; reapplies when switched back on. */
  setEnabled(on: boolean) {
    this.enabled = on;
    if (on) this.apply();
    else this.sun()?.color.copy(this.baseSun);
  }

  /** Re-apply after the globe rebuilds its atmosphere (it does when the look changes). */
  apply() {
    if (!this.enabled) return;
    const k = this.amount;
    const atm = this.atmosphere();
    if (atm) atm.uniforms.color.value.copy(this.baseAtmosphere).lerp(this.current, MIX.atmosphere * k);
    this.material.emissive.copy(this.baseEmissive).lerp(this.tmp.copy(this.current).multiplyScalar(0.25), MIX.emissive * k);
    this.sun()?.color.copy(this.baseSun).lerp(this.current, MIX.sun * k);
  }

  private step(now: number) {
    const k = Math.min(1, (now - this.t0) / FADE_MS);
    const e = k * k * (3 - 2 * k); // smooth in and out
    this.current.copy(this.from).lerp(this.target, e);
    this.amount = this.fromAmount + (this.targetAmount - this.fromAmount) * e;
    this.apply();
    this.raf = k < 1 ? requestAnimationFrame((t) => this.step(t)) : 0;
  }

  private sun(): DirectionalLight | undefined {
    return this.lights().find((l) => (l as DirectionalLight).isDirectionalLight) as DirectionalLight | undefined;
  }

  /** The globe's atmosphere glow. Found once and kept until the globe replaces it. */
  private atmosphere(): ShaderMaterial | null {
    const cached = this.atmosphereObj;
    if (cached && cached.parent) return (cached as Object3D & { material: ShaderMaterial }).material;
    this.atmosphereObj = null;
    this.scene.traverse((o: Object3D) => {
      if (!this.atmosphereObj && (o as Object3D & { __globeObjType?: string }).__globeObjType === 'atmosphere') this.atmosphereObj = o;
    });
    return this.atmosphereObj ? (this.atmosphereObj as Object3D & { material: ShaderMaterial }).material : null;
  }
  private atmosphereObj: Object3D | null = null;
}
