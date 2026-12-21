import * as THREE from "three";
// Timing helpers measured on the reference style (30 fps).
// Fast action: anticipation 4-6 f, action 1-2 f, overshoot, settle 6-10 f.
// Camera: one "bell" per move (ease in, one peak of speed, ease out), never a constant crawl and never a shake.

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Minimum-jerk 0..1: the speed curve is a single smooth bell. Use it for every camera move. */
export const minJerk = (t: number) => {
  const x = clamp(t);
  return x * x * x * (10 - 15 * x + 6 * x * x);
};

/** Progress of a move that runs from frame f0 to frame f1. */
export const span = (f: number, f0: number, f1: number) => minJerk((f - f0) / Math.max(1, f1 - f0));

/**
 * A gesture "hit": goes from 0 to 1 with anticipation, a fast action, an overshoot and a spring settle.
 * f0 = first frame of the anticipation. Defaults are the measured fast action (axe swing).
 */
export function hit(
  f: number,
  f0: number,
  o: { antic?: number; act?: number; settle?: number; dip?: number; over?: number } = {},
) {
  const antic = o.antic ?? 5, act = o.act ?? 2, settle = o.settle ?? 8, dip = o.dip ?? 0.12, over = o.over ?? 0.25;
  const t = f - f0;
  if (t <= 0) return 0;
  if (t < antic) return -dip * Math.sin((t / antic) * Math.PI * 0.5);               // pull back first
  if (t < antic + act) return lerp(-dip, 1 + over, (t - antic) / act);              // 1-2 frames, fast
  const s = t - antic - act;                                                        // spring back to 1
  return 1 + over * Math.exp(-s / (settle * 0.35)) * Math.cos((s / settle) * Math.PI * 1.5);
}

/** Slow rise (suspense), e.g. a sword lifted over 14 f. */
export const rise = (f: number, f0: number, dur: number) => span(f, f0, f0 + dur);

/** Damped wobble after an impact (amplitude 1 at f0). */
export const wobble = (f: number, f0: number, freq = 0.55, decay = 7) =>
  f < f0 ? 0 : Math.exp(-(f - f0) / decay) * Math.sin((f - f0) * freq * Math.PI);

/** Deterministic hash noise, never Math.random() (frames must render the same every time). */
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Soft idle so nobody is a statue: slow, small, different per character (seed). Never a tremble. */
export const idle = (f: number, seed: number, amp = 1) =>
  amp * (Math.sin(f * 0.07 + seed * 3.1) * 0.6 + Math.sin(f * 0.031 + seed * 1.7) * 0.4);

// Canvas that also works outside the browser (the collision check runs the same scene in Node, without textures).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const NOOP: any = new Proxy(function () {}, { get: () => NOOP, apply: () => NOOP, set: () => true });
export function makeCanvas(w: number, h: number) {
  if (typeof document === "undefined") return [{ width: w, height: h, getContext: () => NOOP } as unknown as HTMLCanvasElement, NOOP as CanvasRenderingContext2D] as const;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
}

// ---- Asset files (starter/assets, served as Remotion's public folder) ----
// Browser (Remotion): loaded with the TextureLoader from staticFile(). Node: the Blender export script installs
// globalThis.__loadImage (real pixels through @napi-rs/canvas); the collision check needs no pixels at all.
const PENDING: Promise<unknown>[] = [];
/** Resolves when every texture / model asked for so far has loaded. Shot.tsx holds the render until then. */
export const assetsReady = () => Promise.all(PENDING);
export const trackAsset = <T,>(p: Promise<T>) => { PENDING.push(p); return p; };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const G = globalThis as any;
export function loadTexture(file: string, url: (f: string) => string, srgb = true): THREE.Texture {
  const t = new THREE.Texture(); t.userData.file = file;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (typeof document !== "undefined" && typeof window !== "undefined") {
    trackAsset(new Promise<void>((ok) => new THREE.ImageLoader().load(url(file), (img) => { t.image = img; t.needsUpdate = true; ok(); }, undefined, () => { console.error("missing asset", file); ok(); })));
  } else if (G.__loadImage) {
    trackAsset(G.__loadImage(file).then((img: unknown) => { t.image = img; t.needsUpdate = true; }));
  }
  return t;
}
