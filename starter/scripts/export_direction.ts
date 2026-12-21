// npm run export-direction
// Bakes the SAME shot the three.js render shows into ../blender/direction.json + ../blender/tex/*.png,
// so blender/build_shot.py rebuilds it in Cycles with identical camera, timing and acting.
// It runs makeWorld() / cameraAt() / direct() from src/direction.ts in Node (real canvases via @napi-rs/canvas,
// so the faces, robes and painted walls are the very same pixels) and writes, in three.js coordinates (Y up):
//   - the deck: assets/deck.glb is imported by build_shot.py as it is, placed with the deck frame's matrix;
//   - every other mesh: geometry (positions, normals, uvs, index) + material (colours, roughness, texture, repeat);
//   - static meshes: one world matrix; cast meshes (anything under an actor): a world matrix per frame,
//     plus the face texture of each head and the robe offset of each body per frame;
//   - camera per frame (world matrix + vertical fov), lights, background, fog.
// Change direction.ts, run this again, and both renderers follow.
import * as fs from "fs";
import * as path from "path";
import * as THREE from "three";
import { createCanvas, loadImage } from "@napi-rs/canvas";

// real 2D canvases for the drawing code in puppet.ts / world.ts (makeCanvas() uses document when it exists)
(globalThis as any).document = { createElement: () => createCanvas(16, 16) };
// art files (assets/cast/*.png, assets/sky_pano.jpg) load with their real pixels; the deck model is imported by Blender itself
const ASSETS = path.resolve(__dirname, "../assets");
(globalThis as any).__loadImage = (f: string) => loadImage(path.join(ASSETS, f));

const OUT = path.resolve(__dirname, "../../blender");
const TEX = path.join(OUT, "tex");
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const mat12 = (m: THREE.Matrix4) => { const e = m.elements; return [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((i) => r4(e[i])); };
const hex = (c?: THREE.Color) => (c ? "#" + c.getHexString() : null);

async function main() {
  const { makeWorld, cameraAt, direct, DURATION } = await import("../src/direction");
  const { assetsReady } = await import("../src/anim");
  const { DECK_SAT } = await import("../src/world");
  fs.mkdirSync(TEX, { recursive: true });
  for (const f of fs.readdirSync(TEX)) if (/\.(png|jpg)$/.test(f)) fs.unlinkSync(path.join(TEX, f));

  const W = makeWorld();
  await assetsReady();
  const cam = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.05, 3000);
  const scene = W.set.scene;
  // frame 0 first, so every face / pose exists before we read the materials
  cameraAt(0, cam); direct(0, W, cam); scene.updateMatrixWorld(true);

  // ---- textures (deduplicated by uuid) ----
  const texIds = new Map<string, string>();
  const texOf = (t: THREE.Texture | null | undefined, hint: string) => {
    const file = t?.userData?.file as string | undefined;
    if (!t || !(file || (t.image as any)?.toBuffer)) return null;
    if (!texIds.has(t.uuid)) {
      // a file from assets/ is copied as it is (a .jpg keeps its extension in the id); a canvas is written as PNG
      const ext = file ? path.extname(file).toLowerCase() : ".png", id = `${hint}_${texIds.size}` + (ext === ".png" ? "" : ext);
      if (file) fs.copyFileSync(path.join(ASSETS, file), path.join(TEX, ext === ".png" ? id + ".png" : id));
      else fs.writeFileSync(path.join(TEX, id + ".png"), (t.image as any).toBuffer("image/png"));
      texIds.set(t.uuid, id);
    }
    return texIds.get(t.uuid)!;
  };
  // faces: if legacy card puppets expose .faces/.head, export them; rigged 3D puppets export their dynamic meshes directly below
  const puppets: Record<string, any> = { captain: W.captain, swordsman: W.swordsman };
  for (const [name, p] of Object.entries(puppets)) {
    if (p?.faces) for (const [face, t] of Object.entries(p.faces as Record<string, THREE.Texture>)) texOf(t, `${name}_${face}`);
  }

  // ---- materials ----
  const mats = new Map<string, any>();
  const heads = new Set(Object.values(puppets).filter((p) => p?.head?.uuid).map((p) => p.head.uuid));
  const matOf = (m: THREE.Material, mesh: THREE.Mesh, hint: string) => {
    if (mats.has(m.uuid)) return m.uuid;
    const a = m as any;
    const map = a.map as THREE.Texture | null;
    mats.set(m.uuid, {
      id: m.uuid, kind: heads.has(mesh.uuid) ? "card" : mesh.userData.sky ? "sky" : m.type === "MeshBasicMaterial" && m.side === THREE.BackSide ? "ink" : "surface",
      type: m.type, color: hex(a.color), emissive: hex(a.emissive), emissiveIntensity: a.emissiveIntensity ?? 0,
      emissiveFromMap: !!a.emissiveMap, roughness: a.roughness ?? 0.9, metalness: a.metalness ?? 0,
      map: texOf(map, hint), repeat: map ? [map.repeat.x, map.repeat.y] : [1, 1], offset: map ? [map.offset.x, map.offset.y] : [0, 0],
      alphaTest: a.alphaTest ?? 0, doubleSided: m.side === THREE.DoubleSide, bend: heads.has(mesh.uuid) ? 0.9 : 0,
    });
    return m.uuid;
  };

  // ---- meshes ----
  const actorOf = (o: THREE.Object3D): string | null => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.actor) return p.userData.actor; return null; };
  const geos = new Map<string, any>();
  const meshes: any[] = [];
  const dyn: { mesh: THREE.Mesh; rec: any }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.hidden) return;   // invisible solid boxes are for the collision check only
    const g = m.geometry as THREE.BufferGeometry;
    if (!geos.has(g.uuid)) {
      const A = (n: string) => (g.attributes[n] ? Array.from(g.attributes[n].array as ArrayLike<number>, r4) : null);
      geos.set(g.uuid, { id: g.uuid, type: g.type, position: A("position"), normal: A("normal"), uv: A("uv"), index: g.index ? Array.from(g.index.array) : null });
    }
    const actor = actorOf(m);
    const part = m.name || m.geometry.type.replace("Geometry", "").toLowerCase();
    const rec: any = {
      name: `${actor ?? "set"}_${part}_${meshes.length}`, geometry: g.uuid,
      material: matOf(m.material as THREE.Material, m, actor ?? "set"), castShadow: m.castShadow, actor,
      isHead: heads.has(m.uuid), isBody: Object.values(puppets).some((p) => p.body === m), role: m.userData.sky ? "sky" : m.userData.sea ? "sea" : null,
      matrix: mat12(m.matrixWorld),
    };
    meshes.push(rec);
    if (actor) dyn.push({ mesh: m, rec });
  });

  // ---- lights ----
  const lights: any[] = [];
  scene.traverse((o) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    if ((o as THREE.PointLight).isPointLight) { const L = o as THREE.PointLight; lights.push({ type: "point", pos: p.toArray().map(r4), color: hex(L.color), intensity: L.intensity, distance: L.distance, decay: L.decay, shadow: L.castShadow }); }
    else if ((o as THREE.DirectionalLight).isDirectionalLight) { const L = o as THREE.DirectionalLight; lights.push({ type: "directional", pos: p.toArray().map(r4), target: L.target.getWorldPosition(new THREE.Vector3()).toArray().map(r4), color: hex(L.color), intensity: L.intensity }); }
    else if ((o as THREE.SpotLight).isSpotLight) { const L = o as THREE.SpotLight; lights.push({ type: "spot", pos: p.toArray().map(r4), target: L.target.getWorldPosition(new THREE.Vector3()).toArray().map(r4), color: hex(L.color), intensity: L.intensity, angle: L.angle, penumbra: L.penumbra, decay: L.decay }); }
    else if ((o as THREE.HemisphereLight).isHemisphereLight) { const L = o as THREE.HemisphereLight; lights.push({ type: "hemi", color: hex(L.color), ground: hex(L.groundColor), intensity: L.intensity }); }
  });
  const glows: any[] = [];
  scene.traverse((o) => { if ((o as THREE.Sprite).isSprite) glows.push({ pos: o.getWorldPosition(new THREE.Vector3()).toArray().map(r4), size: o.scale.x }); });

  // ---- per frame: camera + every cast mesh ----
  const frames: any[] = [];
  for (let f = 0; f < DURATION; f++) {
    cameraAt(f, cam); direct(f, W, cam); scene.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    const fr: any = { camera: mat12(cam.matrixWorld), fov: r4(cam.fov), cast: [] as any[], sea: [r4(W.set.seaTex.offset.x), r4(W.set.seaTex.offset.y)] };
    for (const { mesh, rec } of dyn) {
      const m = mesh.material as any;
      const e: any = { m: mat12(mesh.matrixWorld) };
      if (rec.isHead) e.tex = texIds.get(m.map.uuid);
      if (rec.isBody) e.off = r4(m.map.offset.x);
      fr.cast.push(e);
    }
    frames.push(fr);
  }

  const fog = scene.fog as THREE.Fog;
  const out = {
    about: "Baked from starter/src/direction.ts by `npm run export-direction`. three.js coordinates (Y up, metres). Matrices: 12 numbers = 3x3 basis columns + translation.",
    fps: 30, duration: DURATION, width: 1080, height: 1920, cameraIndexOrder: "per frame",
    background: hex(scene.background as THREE.Color), fog: fog ? { color: hex(fog.color), near: fog.near, far: fog.far } : null,
    deck: { file: "starter/assets/deck.glb", matrix: mat12(W.set.deck.matrixWorld), ink: null, saturation: DECK_SAT, value: 0.63 }, // v1: no outlines on the world yet; paint greyed and darkened like world.ts rawPaint
    look: { sat: 0.95, floor_sat: 0.4, exposure: -0.15, bloom: 0.0, haze: 0.0, sky_sat: 0.6, sky_white: 0.2, sun: 1.0 }, // the v1 look the starter ships with (flat, grey); a later prompt finishes it
    lights, glows, materials: [...mats.values()], geometries: [...geos.values()], meshes,
    castOrder: dyn.map((d) => d.rec.name), frames,
  };
  fs.writeFileSync(path.join(OUT, "direction.json"), JSON.stringify(out));
  console.log(`direction.json: ${meshes.length} meshes (${dyn.length} cast), ${geos.size} geometries, ${mats.size} materials, ${texIds.size} textures, ${lights.length} lights, ${frames.length} frames`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
