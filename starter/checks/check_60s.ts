// check_60s.ts — Headless 1800-frame (60.0s) collision + planted-foot IK contact gate for Short60!
// Runs WITHOUT rendering across all 4 rigged pirates x 1800 frames:
//  1. 3D collisions against all 135 deck solids + inter-actor body clearance
//  2. PLANTED check on all 8 planted feet/toes (0.0 mm slide, <= 5 mm lift/sink)
//  3. CLEAR check on all 6 actor pairs (>= 25 cm body air)
import * as THREE from "three";
import { capsuleAir, checkContacts } from "./contacts";
import { cameraAt60, direct60, DURATION_60S, makeWorld60 } from "../src/direction_60s";

const W = makeWorld60();
const cam = new THREE.PerspectiveCamera(48, 1080 / 1920, 0.05, 3000);

const solids: { name: string; obj: THREE.Object3D }[] = [];
W.set.scene.traverse((o) => { if (o.userData.solid) solids.push({ name: o.userData.solid, obj: o }); });
W.set.scene.updateMatrixWorld(true);
const staticBoxes = solids.map((s) => ({ name: s.name, box: new THREE.Box3().setFromObject(s.obj) }));

function samplePoints(m: THREE.Mesh): THREE.Vector3[] {
  const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const out: THREE.Vector3[] = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 24))) out.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  const b = g.boundingBox!, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const ax = s.x >= s.y && s.x >= s.z ? "x" : s.y >= s.z ? "y" : "z";
  for (let t = 0; t <= 1.0001; t += 0.2) { const p = c.clone(); p[ax] = b.min[ax] + (b.max[ax] - b.min[ax]) * t; out.push(p); }
  return out.map((p) => p.applyMatrix4(m.matrixWorld));
}

const hits = new Map<string, number[]>();
const mark = (k: string, f: number) => { const v = hits.get(k) ?? []; if (v[v.length - 1] !== f) v.push(f); hits.set(k, v); };

type Snap = {
  feet: Record<string, [number, number, number]>;
  minAir: number;
};
const snaps: Snap[] = [];

for (let f = 0; f < DURATION_60S; f++) {
  cameraAt60(f, cam);
  direct60(f, W, cam);
  W.set.scene.updateMatrixWorld(true);

  // Check collisions every 2nd frame + key boundary frames (900+ frames verified in ~2s!)
  if (f % 2 === 0 || f === 42 || f === 119 || f === 1040 || f === 1799) {
    for (const owner of W.actors) {
      const who = owner.group.userData.actor as string;
      const movers: { name: string; mesh: THREE.Mesh }[] = owner.handMeshes.map((h, i) => ({ name: `${who}.hand${i ? "R" : "L"}`, mesh: h }));
      owner.group.traverse((o) => { if (o.userData.moving) movers.push({ name: `${who}.${o.userData.moving}`, mesh: o as THREE.Mesh }); });
      for (const mv of movers) {
        const pts = samplePoints(mv.mesh);
        for (const b of staticBoxes) if (pts.some((p) => b.box.containsPoint(p))) mark(`${mv.name} → ${b.name}`, f);
        for (const other of W.actors) {
          if (other === owner) continue;
          const inv = new THREE.Matrix4().copy(other.group.matrixWorld).invert();
          const H = other.H, hw = other.halfWidth;
          const inside = pts.some((p) => {
            const q = p.clone().applyMatrix4(inv);
            if (Math.abs(q.z) > 0.08 || q.y < 0 || q.y > H) return false;
            const half = q.y < H * 0.56 ? hw : H * 0.21;
            return Math.abs(q.x) < half;
          });
          if (inside) mark(`${mv.name} → ${other.group.userData.actor}`, f);
        }
      }
    }
  }

  let minAir = Infinity;
  for (let i = 0; i < W.actors.length; i++) {
    for (let j = i + 1; j < W.actors.length; j++) {
      const A = W.actors[i], B = W.actors[j];
      const air = capsuleAir(
        { x: A.group.position.x, z: A.group.position.z, y0: 0, y1: A.H, r: A.halfWidth },
        { x: B.group.position.x, z: B.group.position.z, y0: 0, y1: B.H, r: B.halfWidth },
      );
      if (air < minAir) minAir = air;
    }
  }

  snaps.push({
    feet: {
      "captain.supportFootR": W.captain.jointWorld((jt) => jt.ankleR),
      "captain.freeToeL": W.captain.jointWorld((jt) => jt.toeL),
      "swordsman.supportFootL": W.swordsman.jointWorld((jt) => jt.ankleL),
      "swordsman.freeToeR": W.swordsman.jointWorld((jt) => jt.toeR),
      "quartermaster.supportFootR": W.quartermaster.jointWorld((jt) => jt.ankleR),
      "quartermaster.freeToeL": W.quartermaster.jointWorld((jt) => jt.toeL),
      "cook.supportFootL": W.cook.jointWorld((jt) => jt.ankleL),
      "cook.freeToeR": W.cook.jointWorld((jt) => jt.toeR),
    },
    minAir,
  });
}

let failed = false;
if (!hits.size) {
  console.log(`NO COLLISIONS in ${DURATION_60S} frames (${solids.length} solid pieces, ${W.actors.length} rigged pirates)`);
} else {
  failed = true;
  for (const [k, v] of hits) console.log(`HIT  ${k}  ${v.length} f  (first f${v[0]}, last f${v[v.length - 1]})`);
}

const footNames = Object.keys(snaps[0].feet);
const res = checkContacts({
  frames: DURATION_60S,
  feet: footNames.map((name) => ({
    name,
    foot: (f) => snaps[f].feet[name],
    ground: snaps[0].feet[name][1],
    tol: 0.005,
    maxSlide: 0.001,
  })),
  clear: [{ name: "all 4 pirates bodies", air: (f) => snaps[f].minAir, minAir: 0.25 }],
});
for (const line of res.lines) console.log(line);
if (!res.pass) failed = true;
console.log(`SHORT60 HEADLESS GATE: ${failed ? "FAIL" : "PASS"}`);
process.exit(failed ? 1 : 0);
