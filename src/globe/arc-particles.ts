// Glowing particles that ride along the flow arcs (trade, refugees, deforestation), from origin to destination.
// One small THREE.Points object for all of them, so it stays cheap: positions are recomputed each frame from
// curves sampled once when the arcs change. Bigger flows send more, larger particles. Off with reduced motion.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CubicBezierCurve3, Points, ShaderMaterial, Vector2, Vector3,
  type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three';
import { geoInterpolate } from 'd3-geo';
import { prefersReducedMotion, type Quality } from './performance';

/** One flow arc to send particles along. Same numbers the arc itself is drawn with. */
export interface ParticleArc {
  startLat: number; startLng: number; endLat: number; endLng: number;
  /** Arc height, as passed to globe.gl's arcAltitude. */
  alt: number;
  color: string;
  /** Flow size on the layer's colour scale, 0..1. */
  t: number;
  /** Milliseconds for one particle to travel the whole arc. */
  duration: number;
  /** 0..1 offset so arcs don't all fire in step. */
  phase: number;
}

const GLOBE_RADIUS = 100; // three-globe's radius
const SAMPLES = 48; // points per arc curve; particles move between them
const MAX_POINTS = 1600;

// Same maths as three-globe's arc curve, so particles sit exactly on the drawn arcs.
function toVec(lng: number, lat: number, alt: number): Vector3 {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (90 - lng) * Math.PI / 180;
  const r = GLOBE_RADIUS * (1 + alt);
  return new Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

function sampleArc(a: ParticleArc): Float32Array {
  const start: [number, number] = [a.startLng, a.startLat];
  const end: [number, number] = [a.endLng, a.endLat];
  const interp = geoInterpolate(start, end);
  const cp = a.alt * 1.5; // three-globe: control points at alt + (alt - 0) * 0.5
  const [m1, m2] = [0.25, 0.75].map((t) => interp(t));
  const curve = new CubicBezierCurve3(toVec(start[0], start[1], 0), toVec(m1[0], m1[1], cp), toVec(m2[0], m2[1], cp), toVec(end[0], end[1], 0));
  const out = new Float32Array((SAMPLES + 1) * 3);
  const p = new Vector3();
  for (let i = 0; i <= SAMPLES; i++) {
    curve.getPoint(i / SAMPLES, p);
    out[i * 3] = p.x; out[i * 3 + 1] = p.y; out[i * 3 + 2] = p.z;
  }
  return out;
}

interface Particle { path: Float32Array; offset: number; duration: number; size: number; r: number; g: number; b: number; trail: number }

const vertexShader = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 tint;
  uniform float scale;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / -mv.z;
    gl_Position = projectionMatrix * mv;
    vAlpha = alpha;
    vTint = tint;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    // A bright white-hot core fading into the flow's colour.
    float glow = pow(1.0 - d, 1.8);
    float core = smoothstep(0.45, 0.0, d);
    vec3 col = mix(vTint, vec3(1.0), core * 0.7);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

export class ArcParticles {
  private points: Points;
  private geometry = new BufferGeometry();
  private material: ShaderMaterial;
  private particles: Particle[] = [];
  private raf = 0;
  private quality: Quality = 'high';
  private arcs: ParticleArc[] = [];
  private size = new Vector2();

  constructor(private scene: Scene, private camera: () => PerspectiveCamera, private renderer: () => WebGLRenderer) {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(MAX_POINTS * 3), 3));
    this.geometry.setAttribute('size', new BufferAttribute(new Float32Array(MAX_POINTS), 1));
    this.geometry.setAttribute('alpha', new BufferAttribute(new Float32Array(MAX_POINTS), 1));
    this.geometry.setAttribute('tint', new BufferAttribute(new Float32Array(MAX_POINTS * 3), 3));
    this.geometry.setDrawRange(0, 0);
    this.material = new ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: { scale: { value: 800 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false; // positions change every frame
    this.points.renderOrder = 10;
    this.scene.add(this.points);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.setArcs(this.arcs);
  }

  /** Replace the arcs (biggest flows first). */
  setArcs(arcs: ParticleArc[]) {
    this.arcs = arcs;
    this.particles = [];
    if (prefersReducedMotion()) { this.geometry.setDrawRange(0, 0); this.stop(); return; }
    const high = this.quality === 'high';
    // Phones: one particle on each of the biggest 30 flows, no trail. Desktop: 1 to 3 per flow with a short trail.
    const list = high ? arcs : arcs.slice(0, 30);
    const trail = high ? 3 : 1;
    let budget = Math.floor(MAX_POINTS / trail);
    const c = new Color();
    for (const a of list) {
      const count = high ? 1 + Math.round(a.t * 2) : 1;
      const path = sampleArc(a);
      c.set(a.color);
      for (let i = 0; i < count && budget > 0; i++, budget--) {
        this.particles.push({
          path, offset: (a.phase + i / count) % 1, duration: a.duration,
          size: (high ? 1.4 : 1.8) + a.t * 1.8, r: c.r, g: c.g, b: c.b, trail,
        });
      }
    }
    if (this.particles.length) this.start();
    else { this.geometry.setDrawRange(0, 0); this.stop(); }
  }

  private start() {
    if (this.raf || !this.particles.length || document.hidden) return;
    const tick = (now: number) => { this.update(now); this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private update(now: number) {
    // Point size in world units → pixels, matching the camera.
    const cam = this.camera();
    this.renderer().getDrawingBufferSize(this.size);
    this.material.uniforms.scale.value = this.size.y / (2 * Math.tan((cam.fov * Math.PI) / 360));

    const pos = this.geometry.getAttribute('position') as BufferAttribute;
    const size = this.geometry.getAttribute('size') as BufferAttribute;
    const alpha = this.geometry.getAttribute('alpha') as BufferAttribute;
    const tint = this.geometry.getAttribute('tint') as BufferAttribute;
    const P = pos.array as Float32Array, S = size.array as Float32Array, A = alpha.array as Float32Array, T = tint.array as Float32Array;
    let n = 0;
    for (const p of this.particles) {
      const head = (now / p.duration + p.offset) % 1;
      for (let k = 0; k < p.trail; k++) {
        const u = head - k * 0.018;
        if (u <= 0) continue;
        const f = u * SAMPLES;
        const i = Math.min(SAMPLES - 1, Math.floor(f));
        const w = f - i;
        const a = i * 3, b = a + 3;
        P[n * 3] = p.path[a] + (p.path[b] - p.path[a]) * w;
        P[n * 3 + 1] = p.path[a + 1] + (p.path[b + 1] - p.path[a + 1]) * w;
        P[n * 3 + 2] = p.path[a + 2] + (p.path[b + 2] - p.path[a + 2]) * w;
        // Fade in after leaving and out before arriving; the trail is smaller and dimmer.
        const fade = Math.sin(Math.PI * u) ** 0.6;
        S[n] = p.size * (1 - k * 0.28);
        A[n] = fade * (1 - k * 0.38);
        T[n * 3] = p.r; T[n * 3 + 1] = p.g; T[n * 3 + 2] = p.b;
        n++;
      }
    }
    this.geometry.setDrawRange(0, n);
    pos.needsUpdate = true; size.needsUpdate = true; alpha.needsUpdate = true; tint.needsUpdate = true;
  }

  dispose() {
    this.stop();
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
