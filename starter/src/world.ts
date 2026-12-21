// The ship deck of the rum short, built ONCE: the deck itself is a real export of that set (assets/deck.glb: planks, rails,
// mast, cannons, barrels, ropes, with its ink outline baked in as an inverted hull), the sky is a panorama of the same world
// (assets/sky_pano.jpg, a plain afternoon sky with the warship on the horizon), and everything that moves or lights is written
// here: the sea, the lanterns, the sun.
// This is the STARTING POINT, on purpose: a first version that works, not a finished look. The prompts in PROMPTS.md
// take it the rest of the way (colour and tone mapping, light per time of day, the finishing pass of distance haze and dust).
// - lanterns are REAL lights: each throws a warm pool and a real shadow;
// - the sea never stops moving;
// - deck_info.json carries the afternoon light measured in the rum short, the solid pieces (for checks/collisions.ts) and where the lanterns hang.
// The shot is staged in STAGE coordinates (y up, the camera looks toward -z); STAGE places the deck under it.
import * as THREE from "three";
import { staticFile } from "remotion";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { hash, loadTexture, makeCanvas, trackAsset } from "./anim";
import info from "../assets/deck_info.json";

const INK = "#24120a";
const url = (f: string) => staticFile(f);

/** Where the action stands on the deck: stage origin = deck point `at`, stage -z = deck direction `look` (deck metres, x to the bow, z to starboard). */
export const STAGE = { at: [1.2, -1.0] as [number, number], look: [-1, -0.42] as [number, number] };

/** Plain sea: one blue-green with a fine ripple (no painted commas yet: that is one of the fixes the tutorial makes). */
function seaTexture() {
  const S = info.light.sea, [c, g] = makeCanvas(1024, 1024);
  g.fillStyle = "#6fa6aa"; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = "rgba(220,240,240,0.10)"; g.lineWidth = 2;
  for (let i = 0; i < 900; i++) { const x = hash(i + 5) * 1024, y = hash(i + 77) * 1024, w = 6 + 14 * hash(i * 2.1); g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c as HTMLCanvasElement); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.repeat.set(500, 500); void S; return t;
}

/** Sky panorama on a cylinder: column u looks along (cos 2πu, 0, sin 2πu); rows are tan(elevation), exactly how it was captured.
 *  Supports smooth shallow Depth-of-Field bokeh blur (`uBlur` 0..1) on the distant warship during tight close-ups while keeping exact BEFORE colors. */
function skyCylinder(tex: THREE.Texture, R: number, dofUniform: { value: number }) {
  const P = info.pano, seg = 160, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) for (const [v, t] of [[0, P.tanBot], [1, P.tanTop]]) {
    const th = (i / seg) * Math.PI * 2; pos.push(Math.cos(th) * R, t * R, Math.sin(th) * R); uv.push(i / seg, v);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, paleSky(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false }), dofUniform)); // the sky goes through the tone mapping like everything else
  m.position.set(P.eye[0], P.eye[1], P.eye[2]); m.userData.sky = true; m.frustumCulled = false;
  return m;
}

/** Ship lantern of the rum short (iron base and cap, four bars, a glowing glass), hanging from its ring. With `light`: a REAL warm light with a shadow. */
function shipLantern(scene: THREE.Object3D, x: number, y: number, z: number, light: { power: number; shadow: boolean } | null) {
  const g = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: "#3b3a40", roughness: 0.6, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: "#ffd27a", emissive: "#ff9a2a", emissiveIntensity: 2.4, roughness: 0.6 });
  const cyl = (r0: number, r1: number, h: number, m: THREE.Material, yy: number, xx = 0, zz = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 12), m); o.position.set(xx, yy, zz); o.castShadow = m !== glass; g.add(o); return o; };
  cyl(0.07, 0.085, 0.03, iron, -0.36); cyl(0.03, 0.08, 0.06, iron, -0.115);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 16), iron); ring.position.y = -0.04; g.add(ring);
  for (let i = 0; i < 4; i++) cyl(0.005, 0.005, 0.2, iron, -0.245, 0.062 * Math.cos(i * Math.PI / 2 + 0.78), 0.062 * Math.sin(i * Math.PI / 2 + 0.78));
  cyl(0.058, 0.058, 0.2, glass, -0.245);
  // soft halo (additive sprite) so the lamp glows like a painting
  const [hc, hg] = makeCanvas(128, 128);
  const r = hg.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,200,130,0.9)"); r.addColorStop(0.35, "rgba(255,150,70,0.25)"); r.addColorStop(1, "rgba(255,120,40,0)");
  hg.fillStyle = r; hg.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc as HTMLCanvasElement), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.set(1.3, 1.3, 1); halo.position.y = -0.245; g.add(halo);
  let L: THREE.PointLight | null = null;
  if (light) {
    L = new THREE.PointLight("#ffb066", light.power, 9, 1.6); L.position.set(0, -0.245, 0.05);
    if (light.shadow) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -0.004; L.shadow.radius = 4; }
    g.add(L);
  }
  g.position.set(x, y, z); scene.add(g);
  return { g, L };
}

/** v1 sky: the panorama washed out towards a pale grey-white + optional shallow Depth-of-Field bokeh disc blur (uBlur 0..1). */
function paleSky(m: THREE.MeshBasicMaterial, dofUniform: { value: number }) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlur = dofUniform;
    sh.fragmentShader = "uniform float uBlur;\n" + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        if (uBlur > 0.005) {
          float ru = 0.0046 * uBlur;
          float rv = 0.0220 * uBlur;
          vec3 acc = sampledDiffuseColor.rgb * 1.4;
          acc += texture2D( map, vMapUv + vec2( ru, 0.0) ).rgb;
          acc += texture2D( map, vMapUv + vec2(-ru, 0.0) ).rgb;
          acc += texture2D( map, vMapUv + vec2(0.0,  rv) ).rgb;
          acc += texture2D( map, vMapUv + vec2(0.0, -rv) ).rgb;
          acc += texture2D( map, vMapUv + vec2( ru * 0.72,  rv * 0.72) ).rgb;
          acc += texture2D( map, vMapUv + vec2(-ru * 0.72,  rv * 0.72) ).rgb;
          acc += texture2D( map, vMapUv + vec2( ru * 0.72, -rv * 0.72) ).rgb;
          acc += texture2D( map, vMapUv + vec2(-ru * 0.72, -rv * 0.72) ).rgb;
          acc += texture2D( map, vMapUv + vec2( ru * 1.65,  rv * 0.45) ).rgb * 0.75;
          acc += texture2D( map, vMapUv + vec2(-ru * 1.65, -rv * 0.45) ).rgb * 0.75;
          acc += texture2D( map, vMapUv + vec2(-ru * 0.45,  rv * 1.65) ).rgb * 0.75;
          acc += texture2D( map, vMapUv + vec2( ru * 0.45, -rv * 1.65) ).rgb * 0.75;
          sampledDiffuseColor.rgb = acc / 12.4;
        }
        diffuseColor *= sampledDiffuseColor;
      #endif
      { float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(mix(vec3(l), diffuseColor.rgb, 0.6), vec3(0.9, 0.93, 0.95), 0.2); }`);
  };
  return m;
}

/** The v1 light: what the first version of the rum deck looked like (flat, greyish, washed-out). */
export const FLAT = { sun: "#ffffff", sunPower: 1.6, sky: "#dfe3e6", ground: "#6d655d", fill: 1.5, haze: "#e4ecef", hazeNear: 250, hazeFar: 1600 };

/** The deck's paint as it first comes in: untreated, about a third of the saturation of the finished set (DECK_SAT). A later prompt grades it. */
export const DECK_SAT = 0.4;
function rawPaint(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, ${DECK_SAT.toFixed(2)}) * vec3(0.64, 0.62, 0.6); }`);
  };
}

/** A readable name for each solid piece of the deck, from its size (for the messages of checks/collisions.ts). */
function solidName(s: { name: string; min: number[]; max: number[] }) {
  const w = s.max[0] - s.min[0], h = s.max[1] - s.min[1], d = s.max[2] - s.min[2], f = Math.max(w, d), n = Math.min(w, d);
  if (f < 0.1) return "barrel rivet";
  if (h > 0.45 && h < 1.0 && f < 0.9 && n > 0.4) return "barrel";
  if (h < 0.08 && f < 0.9 && n > 0.4) return "barrel hoop";
  if (f > 0.9 && h < 0.8) return "cannon";
  if (h > 1.2) return "mast";
  return "crate";
}

export function buildDeck() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FLAT.haze);
  scene.fog = new THREE.Fog(FLAT.haze, FLAT.hazeNear, FLAT.hazeFar); // v1: a white haze swallows the horizon

  // the deck frame under the stage
  const deck = new THREE.Group();
  const a = Math.atan2(-STAGE.look[0], -STAGE.look[1]);
  deck.rotation.y = -a;
  deck.position.copy(new THREE.Vector3(-STAGE.at[0], 0, -STAGE.at[1]).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a));
  scene.add(deck);

  // the real deck of the rum short (browser only: the checks run without it and use the solids below)
  if (typeof window !== "undefined") {
    trackAsset(new GLTFLoader().loadAsync(url("deck.glb")).then((gltf) => {
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        if (m.name.startsWith("ink_")) { m.visible = false; m.userData.hidden = true; m.material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); m.castShadow = false; m.receiveShadow = false; }
        else { m.castShadow = m.receiveShadow = true; const mm = m.material as THREE.MeshStandardMaterial; if (mm.map) mm.map.anisotropy = 8; rawPaint(mm); }
      });
      deck.add(gltf.scene);
    }).catch((e) => console.error("deck.glb", e)));
  }
  // solid pieces of that deck (invisible boxes) for checks/collisions.ts: barrels, cannons, mast, crates, coils...
  const solidM = new THREE.MeshBasicMaterial({ visible: false });
  for (const s of info.solids) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(s.max[0] - s.min[0], s.max[1] - s.min[1], s.max[2] - s.min[2]), solidM);
    b.position.set((s.max[0] + s.min[0]) / 2, (s.max[1] + s.min[1]) / 2, (s.max[2] + s.min[2]) / 2); b.userData.solid = solidName(s); b.userData.hidden = true; b.visible = false;
    deck.add(b);
  }

  // sky panorama + sea (with controllable shallow Depth-of-Field blur on the distant warship)
  const dofUniform = { value: 0.0 };
  const sky = skyCylinder(loadTexture("sky_pano.jpg", url), 1400, dofUniform); deck.add(sky);
  const setDof = (blur: number) => { dofUniform.value = Math.max(0, Math.min(1.5, blur)); };
  const seaTex = seaTexture();
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.22, metalness: 0.15, color: "#ffffff" }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = info.seaY; sea.receiveShadow = false; sea.userData.sea = true; deck.add(sea);

  // LIGHT, the afternoon of the rum short: one sun with crisp shadows, a sky fill, and the warm lanterns
  const Lp = info.light.puppet;
  const sun = new THREE.DirectionalLight(FLAT.sun, FLAT.sunPower); // v1: one flat white light (no warm sun yet)
  sun.position.set(...(Lp.principal.dir.map((v) => v * 30) as [number, number, number])); sun.target.position.set(0, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 70 });
  deck.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(FLAT.sky, FLAT.ground, FLAT.fill)); // v1: a strong grey fill flattens the shadows
  // the deck's own lanterns on the rails (glow + a soft unshadowed light each)
  for (const [x, y, z] of info.lanterns) shipLantern(deck, x, y + 0.4, z, { power: 2, shadow: false });

  // two lanterns on posts inside the shot (stage coordinates): the ones that light the faces and throw the shadows
  const woodM = new THREE.MeshStandardMaterial({ color: "#7a4a2a", roughness: 0.8 });
  const post = (x: number, z: number) => {
    const g = new THREE.Group(), p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.3, 0.09), woodM); p.position.y = 1.15;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.07), woodM); arm.position.set(0.17, 2.2, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.4), woodM); foot.position.y = 0.03;
    for (const m of [p, arm, foot]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    p.userData.solid = "lantern post"; g.position.set(x, 0, z); scene.add(g); return g;
  };
  const posts = [post(-1.75, -0.3), post(2.45, -0.7)];
  const lamps = [shipLantern(scene, -1.58, 2.16, -0.3, { power: 5, shadow: true }), shipLantern(scene, 2.62, 2.16, -0.7, { power: 4, shadow: true })];
  /** Slide the first lantern (and its post) along X: the face shadows follow it. */
  const setLampX = (x: number) => { lamps[0].g.position.x = x + 0.17; posts[0].position.x = x; };

  /** Everything alive in the set, every frame: the sea flows past the ship. */
  const updateLife = (f: number) => {
    const t = f / 30;
    seaTex.offset.set(t * 0.0016, t * 0.0005 + 0.0003 * Math.sin(t * 1.3));
  };
  return { scene, deck, lamps: lamps.map((l) => l.L!), key: sun, sea, seaTex, updateLife, setLampX, setDof };
}
