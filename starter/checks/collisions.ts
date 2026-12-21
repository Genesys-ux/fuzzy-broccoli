// collisions.ts — "does anything go through anything?", checked on EVERY frame without rendering.
// It runs the same direction the render uses (src/direction.ts), so what it tests is what you see.
//   npx tsx checks/collisions.ts            (from the starter folder)
// Tests, per frame:
//   1. props in hands (anything with userData.moving) and every hand  →  set pieces tagged userData.solid
//   2. the same points  →  the body card of every OTHER character (a sword through someone, a hand inside a belly)
//   3. character  ⇄  character: two cards standing inside each other
// Prints the frame ranges of every hit and exits with code 1 if there is any, so it can block a render.
// To add a new set piece: give it userData.solid = "name". To add a new prop in a hand: userData.moving = "name".
import * as THREE from "three";
import { cameraAt, direct, DURATION, makeWorld } from "../src/direction";

const W = makeWorld();
const cam = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.05, 100);
const hits = new Map<string, number[]>();
const mark = (k: string, f: number) => { const v = hits.get(k) ?? []; if (v[v.length - 1] !== f) v.push(f); hits.set(k, v); };

// points along a mesh: its vertices plus a line through the middle of its longest side
function samplePoints(m: THREE.Mesh): THREE.Vector3[] {
  const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const out: THREE.Vector3[] = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 40))) out.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  const b = g.boundingBox!, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const ax = s.x >= s.y && s.x >= s.z ? "x" : s.y >= s.z ? "y" : "z";
  for (let t = 0; t <= 1.0001; t += 0.1) { const p = c.clone(); p[ax] = b.min[ax] + (b.max[ax] - b.min[ax]) * t; out.push(p); }
  return out.map((p) => p.applyMatrix4(m.matrixWorld));
}

const solids: { name: string; obj: THREE.Object3D }[] = [];
W.set.scene.traverse((o) => { if (o.userData.solid) solids.push({ name: o.userData.solid, obj: o }); });

for (let f = 0; f < DURATION; f++) {
  cameraAt(f, cam); direct(f, W, cam);
  W.set.scene.updateMatrixWorld(true);
  const boxes = solids.map((s) => ({ name: s.name, box: new THREE.Box3().setFromObject(s.obj) }));

  for (const owner of W.actors) {
    const who = owner.group.userData.actor as string;
    const movers: { name: string; mesh: THREE.Mesh }[] = owner.handMeshes.map((h, i) => ({ name: `${who}.hand${i ? "R" : "L"}`, mesh: h }));
    owner.group.traverse((o) => { if (o.userData.moving) movers.push({ name: `${who}.${o.userData.moving}`, mesh: o as THREE.Mesh }); });
    for (const mv of movers) {
      const pts = samplePoints(mv.mesh);
      for (const b of boxes) if (pts.some((p) => b.box.containsPoint(p))) mark(`${mv.name} → ${b.name}`, f);
      for (const other of W.actors) {
        if (other === owner) continue;
        const inv = new THREE.Matrix4().copy(other.group.matrixWorld).invert();
        const H = other.H, hw = other.halfWidth;
        const inside = pts.some((p) => {
          const q = p.clone().applyMatrix4(inv);
          if (Math.abs(q.z) > 0.08 || q.y < 0 || q.y > H) return false;
          const half = q.y < H * 0.56 ? hw : H * 0.21;                // body, then head card
          return Math.abs(q.x) < half;
        });
        if (inside) mark(`${mv.name} → ${other.group.userData.actor}`, f);
      }
    }
  }
  // cards inside each other
  for (let i = 0; i < W.actors.length; i++) for (let j = i + 1; j < W.actors.length; j++) {
    const A = W.actors[i], B = W.actors[j];
    const pa = A.group.position, pb = B.group.position;
    if (Math.hypot(pa.x - pb.x, pa.z - pb.z) < 0.8 * (A.halfWidth + B.halfWidth)) mark(`${A.group.userData.actor} ⇄ ${B.group.userData.actor}`, f);
  }
}

const ranges = (v: number[]) => { const r: string[] = []; let s = v[0], p = v[0]; for (const x of [...v.slice(1), Infinity]) { if (x !== p + 1) { r.push(s === p ? `${s}` : `${s}-${p}`); s = x; } p = x; } return r.join(", "); };
if (!hits.size) { console.log(`NO COLLISIONS in ${DURATION} frames (${solids.length} solid pieces, ${W.actors.length} characters)`); process.exit(0); }
for (const [k, v] of hits) console.log(`HIT  ${k}  ${v.length} f  (frames ${ranges(v)})`);
process.exit(1);
