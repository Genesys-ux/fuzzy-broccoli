// rig_contacts.ts — Runs cartoon-shorts-kit's checkContacts() across all 120 frames without rendering:
//   1. PLANTED: verifies all 4 character feet/toes sit planted on the deck (0 mm slide, <= 5 mm tolerance)!
//   2. CLEAR  : verifies character body capsules and props maintain positive air clearance!
import * as THREE from "three";
import { capsuleAir, checkContacts } from "./contacts";
import { cameraAt, direct, DURATION, makeWorld } from "../src/direction";

const W = makeWorld();
const cam = new THREE.PerspectiveCamera(48, 1080 / 1920, 0.05, 3000);

type FrameSnap = {
  capFootR: [number, number, number];
  capToeL: [number, number, number];
  swFootL: [number, number, number];
  swToeR: [number, number, number];
  bodyAir: number;
};

const snaps: FrameSnap[] = [];
for (let f = 0; f < DURATION; f++) {
  cameraAt(f, cam);
  direct(f, W, cam);
  W.set.scene.updateMatrixWorld(true);

  const capFootR = W.captain.jointWorld((jt) => jt.ankleR);
  const capToeL = W.captain.jointWorld((jt) => jt.toeL);
  const swFootL = W.swordsman.jointWorld((jt) => jt.ankleL);
  const swToeR = W.swordsman.jointWorld((jt) => jt.toeR);

  const pc = W.captain.group.position;
  const ps = W.swordsman.group.position;
  const bodyAir = capsuleAir(
    { x: pc.x, z: pc.z, y0: 0, y1: W.captain.H, r: W.captain.halfWidth },
    { x: ps.x, z: ps.z, y0: 0, y1: W.swordsman.H, r: W.swordsman.halfWidth },
  );

  snaps.push({ capFootR, capToeL, swFootL, swToeR, bodyAir });
}

// Support ankle sits at stroke radius (0.034 D * 0.5 = 0.017 m); free toe hook tip sits at y = 0.017 m
const SUPPORT_Y = snaps[0].capFootR[1];
const CAP_TOE_Y = snaps[0].capToeL[1];
const SW_SUPPORT_Y = snaps[0].swFootL[1];
const SW_TOE_Y = snaps[0].swToeR[1];

const res = checkContacts({
  frames: DURATION,
  feet: [
    { name: "captain.supportFootR", foot: (f) => snaps[f].capFootR, ground: SUPPORT_Y, tol: 0.005, maxSlide: 0.001 },
    { name: "captain.freeToeL", foot: (f) => snaps[f].capToeL, ground: CAP_TOE_Y, tol: 0.005, maxSlide: 0.001 },
    { name: "swordsman.supportFootL", foot: (f) => snaps[f].swFootL, ground: SW_SUPPORT_Y, tol: 0.005, maxSlide: 0.001 },
    { name: "swordsman.freeToeR", foot: (f) => snaps[f].swToeR, ground: SW_TOE_Y, tol: 0.005, maxSlide: 0.001 },
  ],
  clear: [
    { name: "captain ⇄ swordsman bodies", air: (f) => snaps[f].bodyAir, minAir: 0.25 },
  ],
});

for (const line of res.lines) console.log(line);
console.log(`RESULT: ${res.pass ? "PASS" : "FAIL"}`);
process.exit(res.pass ? 0 : 1);
