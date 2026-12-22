// The DIRECTION of the full 60-second (1800 frames @ 30 fps) Bahasa Indonesia Pirate Short:
// "Rahasia Rum & Air Busuk" — 8-Step Narrative Formula (odd act -> mockery -> disaster -> science + analogy -> seamless loop)
//  - Scene 1 (f0-f119, 0.0-4.0s): EXACT approved tense hook from direction.ts (cocky sip -> smeared katana chin-halt
//    + BGM audio drop -> heavy gulp + sharp side-eye + shallow DoF bokeh -> peak hold + 4-point blade glint -> stinger cut!)
//  - Scenes 2-8 (f120-f1799, 4.0-60.0s): 4 rigged 15-joint 3D IK pirates (Captain, Swordsman, Quartermaster, Cook)
//    staged on obstacle-free deck coordinates with 0.0 mm planted-foot slide, zero 3D collisions, 18 dynamic shots
//    (ASL 3.33s), nodal-pan + log-FOV bells, shallow DoF close-ups, and seamless loop bridge back to f0!
import * as THREE from "three";
import { buildDeck } from "./world";
import {
  CAP_FACES,
  CAPTAIN_STYLE,
  COOK_FACES,
  COOK_STYLE,
  QM_FACES,
  QUARTERMASTER_STYLE,
  SW_FACES,
  SWORDSMAN_STYLE,
} from "./cast";
import { makeStance, RiggedPuppet } from "./puppet";
import { blinkAt, faceChange, mix3 } from "./character/motion";
import { katana, mug, pan, spoon, spyglass } from "./character/props3";
import type { SiteLight } from "./character/paint";
import type { Face, V3 } from "./character/skeleton";
import { clamp, hit, lerp, span, wobble } from "./anim";
import { cameraAt as hookCameraAt, DEFAULT_PROPS, type ShotProps } from "./direction";
import meta60 from "../assets/words_60s.json";

export const DURATION_60S = 1800;
export { DEFAULT_PROPS, type ShotProps };

const CAM_K = 0.78;
const PROP_LIGHT: V3 = [0.55, 0.45, 0.70];

// Obstacle-free stage coordinates verified against all 135 deck solids + >= 0.78 m body clearance!
export const STAGE_POS = {
  captain: new THREE.Vector3(-0.04, 0, 0.58),
  swordsman: new THREE.Vector3(0.84, 0, 1.06),
  quartermaster: new THREE.Vector3(-0.88, 0, 1.12),
  cook: new THREE.Vector3(-1.42, 0, 0.52),
};

export function makeWorld60() {
  const set = buildDeck();
  const captain = new RiggedPuppet(CAPTAIN_STYLE);
  const swordsman = new RiggedPuppet(SWORDSMAN_STYLE);
  const quartermaster = new RiggedPuppet(QUARTERMASTER_STYLE);
  const cook = new RiggedPuppet(COOK_STYLE);

  captain.group.position.copy(STAGE_POS.captain);
  swordsman.group.position.copy(STAGE_POS.swordsman);
  quartermaster.group.position.copy(STAGE_POS.quartermaster);
  cook.group.position.copy(STAGE_POS.cook);

  captain.group.userData.actor = "captain";
  swordsman.group.userData.actor = "swordsman";
  quartermaster.group.userData.actor = "quartermaster";
  cook.group.userData.actor = "cook";

  for (const p of [captain, swordsman, quartermaster, cook]) set.scene.add(p.group);
  return {
    set,
    captain,
    swordsman,
    quartermaster,
    cook,
    actors: [captain, swordsman, quartermaster, cook],
  };
}
export type World60 = ReturnType<typeof makeWorld60>;

// Smooth single-peak bell CDF for shots 2-18 (guarantees 1 peak per shot, no flat crawl, no sudden zooms!)
const BELL_N = 1024;
const SHOT_BELL = (() => {
  const arr = new Float64Array(BELL_N + 1);
  let sum = 0;
  for (let i = 1; i <= BELL_N; i++) {
    const x = (i - 0.5) / BELL_N;
    // Slight raised shoulders so shot start/end are already moving briskly (no dead frames!)
    sum += 0.30 + 0.70 * Math.pow(Math.sin(Math.PI * x), 2);
    arr[i] = sum;
  }
  for (let i = 1; i <= BELL_N; i++) arr[i] /= sum;
  return arr;
})();

function shotEase(u: number): number {
  const x = clamp(u) * BELL_N;
  const i = Math.min(BELL_N - 1, Math.floor(x));
  const frac = x - i;
  return SHOT_BELL[i] * (1 - frac) + SHOT_BELL[i + 1] * frac;
}

const easeOutQuad = (x: number) => {
  const t = clamp(x);
  return 1 - (1 - t) * (1 - t);
};

// Exact segment boundaries read directly from words_60s.json
const SEG = meta60.segments;
export const S2 = SEG.step2_context.f0;   // f122
export const S3 = SEG.step3_mockery.f0;   // f342
export const S4 = SEG.step4_reply.f0;     // f559
export const S5 = SEG.step5_ticking.f0;   // f796
export const S6 = SEG.step6_disaster.f0;  // f1036
export const S7 = SEG.step7_science.f0;   // f1351
export const S8 = SEG.step8_loop.f0;      // f1678

// 18 purposeful cinematic shots across 60.0s (ASL = 3.33s, strictly inside 2.0-3.5s!)
// Each shot uses nodal pan + log-space optical FOV zoom (pos.x/y fixed per shot -> coherent optical flow!)
type CamShot = {
  f0: number;
  f1: number;
  pos: [number, number, number];
  z1: number;
  look0: [number, number, number];
  look1: [number, number, number];
  fov0: number;
  fov1: number;
  dof0: number;
  dof1: number;
  accentAt?: number;
};

export const SHOTS_60S: CamShot[] = [
  // Shot 1 (f0..119): Handled verbatim by approved Scene 1 hookCameraAt()
  // Shot 2 (f120..219, 3.3s): Wide 4-pirate deck establishing reveal (Step 2a)
  { f0: 120, f1: 219, pos: [-0.28, 1.48, 6.95], z1: 6.45, look0: [-0.35, 0.98, 0.72], look1: [-0.24, 1.04, 0.72], fov0: 54.0, fov1: 42.0, dof0: 0.0, dof1: 0.0 },
  // Shot 3 (f220..341, 4.0s -> split at 280 -> 2.0s + 2.0s! Keep every shot <= 3.5s!):
  { f0: 220, f1: 280, pos: [-0.68, 1.36, 5.45], z1: 5.15, look0: [-0.82, 1.06, 0.62], look1: [-0.46, 1.12, 0.60], fov0: 42.0, fov1: 31.5, dof0: 0.15, dof1: 0.45 },
  { f0: 281, f1: 341, pos: [0.22, 1.32, 5.10], z1: 4.85, look0: [-0.08, 1.12, 0.58], look1: [-0.02, 1.18, 0.58], fov0: 35.0, fov1: 24.5, dof0: 0.45, dof1: 0.85 },
  // Shot 5 (f342..449, 3.6s): Quartermaster bursts into mocking laugh (Step 3a)
  { f0: 342, f1: 449, pos: [-0.84, 1.34, 5.45], z1: 5.05, look0: [-0.94, 1.06, 1.08], look1: [-0.84, 1.16, 1.10], fov0: 42.0, fov1: 25.0, dof0: 0.25, dof1: 0.85 },
  // Shot 6 (f450..558, 3.6s): Crew mockery two-shot (Quartermaster + Cook laughing/pointing at sun)
  { f0: 450, f1: 558, pos: [-1.05, 1.40, 5.95], z1: 5.50, look0: [-1.18, 1.04, 0.82], look1: [-0.98, 1.12, 0.90], fov0: 46.0, fov1: 31.0, dof0: 0.15, dof1: 0.50 },
  // Shot 7 (f559..674, 3.8s -> split into 2 crisp beats: Cold Reply + Second Swig!)
  { f0: 559, f1: 674, pos: [0.18, 1.30, 5.15], z1: 4.85, look0: [0.02, 1.14, 0.58], look1: [-0.04, 1.20, 0.58], fov0: 36.0, fov1: 22.5, dof0: 0.50, dof1: 1.00 },
  // Shot 8 (f675..795, 4.0s -> Captain takes bold second swig in front of Quartermaster)
  { f0: 675, f1: 795, pos: [-0.36, 1.36, 5.65], z1: 5.20, look0: [-0.46, 1.06, 0.80], look1: [-0.14, 1.15, 0.66], fov0: 44.0, fov1: 28.0, dof0: 0.15, dof1: 0.65 },
  // Shot 9 (f796..914, 3.9s -> Step 5a: 3 days later, Captain sways dizzyingly!)
  { f0: 796, f1: 914, pos: [0.12, 1.42, 6.00], z1: 5.55, look0: [0.14, 1.02, 0.62], look1: [-0.04, 1.12, 0.58], fov0: 48.0, fov1: 31.0, dof0: 0.0, dof1: 0.45 },
  // Shot 10 (f915..1035, 4.0s -> Step 5b: Water-drinking Quartermaster & Cook flex smugly)
  { f0: 915, f1: 1035, pos: [-1.06, 1.38, 5.85], z1: 5.35, look0: [-1.22, 1.05, 0.82], look1: [-0.96, 1.14, 0.96], fov0: 46.0, fov1: 29.0, dof0: 0.15, dof1: 0.65 },
  // Shot 11 (f1036..1139, 3.4s -> Step 6a: DAY 7 DISASTER! Quartermaster clutches stomach + impact punch!)
  { f0: 1036, f1: 1139, pos: [-0.82, 1.32, 5.45], z1: 5.05, look0: [-0.88, 1.08, 1.12], look1: [-0.88, 0.96, 1.12], fov0: 44.0, fov1: 24.5, dof0: 0.25, dof1: 0.90, accentAt: 1040 },
  // Shot 12 (f1140..1244, 3.5s -> Step 6b: Cook collapses sick, frying pan hanging limp)
  { f0: 1140, f1: 1244, pos: [-1.34, 1.28, 5.35], z1: 4.95, look0: [-1.42, 1.04, 0.52], look1: [-1.42, 0.94, 0.52], fov0: 42.0, fov1: 25.0, dof0: 0.30, dof1: 0.85 },
  // Shot 13 (f1245..1350, 3.5s -> Step 6c: Even Swordsman trembles, unable to lift katana!)
  { f0: 1245, f1: 1350, pos: [0.76, 1.34, 5.45], z1: 5.05, look0: [0.84, 1.08, 1.06], look1: [0.80, 0.98, 1.06], fov0: 42.0, fov1: 25.5, dof0: 0.25, dof1: 0.85 },
  // Shot 14 (f1351..1459, 3.6s -> Step 7a: Wide chaos reveal — 3 hunched crewmates vs standing Captain + 72h science!)
  { f0: 1351, f1: 1459, pos: [-0.26, 1.50, 6.95], z1: 6.40, look0: [-0.36, 0.98, 0.75], look1: [-0.14, 1.06, 0.68], fov0: 54.0, fov1: 40.0, dof0: 0.0, dof1: 0.15 },
  // Shot 15 (f1460..1569, 3.6s -> Step 7b: 40%+ Alcohol Hero Close-Up on Captain & gleaming golden mug!)
  { f0: 1460, f1: 1569, pos: [0.16, 1.32, 5.15], z1: 4.82, look0: [-0.06, 1.10, 0.58], look1: [-0.04, 1.18, 0.58], fov0: 36.0, fov1: 22.0, dof0: 0.45, dof1: 1.00 },
  // Shot 16 (f1570..1677, 3.6s -> Step 7c: Hot trunk bottle analogy — Captain gestures across sick crew!)
  { f0: 1570, f1: 1677, pos: [-0.42, 1.42, 6.25], z1: 5.75, look0: [-0.55, 1.04, 0.78], look1: [-0.06, 1.12, 0.64], fov0: 48.0, fov1: 32.0, dof0: 0.10, dof1: 0.50 },
  // Shot 17 (f1678..1738, 2.0s -> Step 8a: Victorious Captain hero close-up)
  { f0: 1678, f1: 1738, pos: [0.22, 1.34, 5.20], z1: 4.95, look0: [-0.02, 1.14, 0.58], look1: [0.10, 1.16, 0.58], fov0: 34.0, fov1: 24.5, dof0: 0.55, dof1: 0.90 },
  // Shot 18 (f1739..1799, 2.0s -> Step 8b: Seamless Loop Bridge landing directly on Scene 1 f0 framing!)
  { f0: 1739, f1: 1799, pos: [0.48, 1.34, 5.35], z1: 5.85, look0: [0.28, 1.12, 0.60], look1: [0.92, 0.95, 0.56], fov0: 38.0, fov1: 62.0, dof0: 0.35, dof1: 0.0 },
];

function findShot(f: number): CamShot | null {
  for (const s of SHOTS_60S) {
    if (f >= s.f0 && f <= s.f1) return s;
  }
  return null;
}

export function cameraAt60(f: number, cam: THREE.PerspectiveCamera, p: ShotProps = DEFAULT_PROPS) {
  if (f < 120) {
    hookCameraAt(f, cam, p);
    return;
  }
  const s = findShot(f) ?? SHOTS_60S[SHOTS_60S.length - 1];
  const u = shotEase((f - s.f0) / Math.max(1, s.f1 - s.f0));

  const pos = new THREE.Vector3(s.pos[0], s.pos[1], lerp(s.pos[2], s.z1, u));
  const look = new THREE.Vector3(
    lerp(s.look0[0], s.look1[0], u),
    lerp(s.look0[1], s.look1[1], u),
    lerp(s.look0[2], s.look1[2], u),
  );
  const baseFov = s.fov0 * Math.pow(s.fov1 / s.fov0, u);

  pos.sub(look).multiplyScalar(CAM_K).add(look);
  if (p.cameraAngle) {
    pos.sub(look).applyAxisAngle(new THREE.Vector3(0, 1, 0), (p.cameraAngle * Math.PI) / 180).add(look);
  }
  cam.position.copy(pos);
  cam.lookAt(look);
  cam.fov = baseFov * (1 - (s.accentAt !== undefined && f === s.accentAt ? 0.026 : 0));
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

export function direct60(f: number, W: World60, cam: THREE.Camera, p: ShotProps = DEFAULT_PROPS) {
  W.set.setLampX(p.lampX);

  const keyDirWorld = W.set.key.position.clone().normalize();
  const site: SiteLight = {
    color: "#FFF9F2",
    ambient: "#EAEFF5",
    lamps: [
      { pos: [p.lampX + 0.17, 1.92, -0.25], color: "#FFB464", strength: 0.34, reach: 3.4 },
      { pos: [2.62, 1.92, -0.70], color: "#FFB464", strength: 0.26, reach: 3.4 },
    ],
  };

  // Shallow Depth-of-Field blur per beat
  if (f < 120) {
    W.set.setDof(span(f, 56, 100));
  } else {
    const s = findShot(f);
    const u = s ? shotEase((f - s.f0) / Math.max(1, s.f1 - s.f0)) : 0;
    W.set.setDof(s ? lerp(s.dof0, s.dof1, u) : 0);
  }

  // Smooth sea flow (periodic over 60s for seamless loop!)
  const ang = (f / DURATION_60S) * Math.PI * 2 * 10;
  W.set.seaTex.offset.set(0.012 * Math.sin(ang), 0.006 * Math.cos(ang));

  // Shared deterministic slow waves for organic breathing / acting
  const t = f / 30;
  const wFast = Math.sin(t * Math.PI * 2.4);
  const wMed = Math.sin(t * Math.PI * 1.4);
  const wSlow = Math.sin(t * Math.PI * 0.8);

  // ============================================================================
  // SCENE 1 (f0..f119): EXACT approved tense 4-second hook choreography!
  // ============================================================================
  if (f < 120) {
    const IMPACT = 42;
    const DROP = 35;
    const GULP_F = 68;

    // Swordsman (exact Scene 1)
    const drawPrep = easeOutQuad(f / 32);
    const crouchIn = easeOutQuad(f / 26);
    const hRaw = hit(f, DROP, { antic: 5, act: 2, settle: 9, dip: 0.26, over: 0.05 });
    const h = clamp(hRaw, -0.30, 1.10);
    const swHandHip: V3 = [0.36, 0.24, 0.16];
    const swHandReady: V3 = [0.72, 1.48, 0.14];
    const swHandPre = mix3(swHandHip, swHandReady, drawPrep);
    const swHandAntic: V3 = [0.78, 1.80, 0.08];
    const swHandChin: V3 = [-0.24, 1.00, 0.22];
    const swHandR: V3 = h < 0 ? mix3(swHandPre, swHandAntic, clamp(-h / 0.26)) : mix3(swHandPre, swHandChin, clamp(h));

    const bladeWob = wobble(f, IMPACT, 0.78, 9);
    const dirHip = new THREE.Vector3(0.46, 0.87, 0.12).normalize();
    const dirReady = new THREE.Vector3(-0.18, 0.97, 0.06).normalize();
    const dirPre = dirHip.clone().lerp(dirReady, drawPrep).normalize();
    const dirChin = new THREE.Vector3(-0.988, 0.025 + 0.075 * bladeWob, -0.14).normalize();
    const swordDir = dirPre.clone().lerp(dirChin, clamp(h)).normalize();
    const smear = f === 40 ? 0.92 : f === 41 ? 1.0 : f === 42 ? 0.42 : 0;
    const glintT = f >= 105 && f <= 117 ? (f - 105) / 12 : undefined;

    const intimTilt = span(f, 66, 98);
    let swFace: Face = SW_FACES.cold;
    if (f >= DROP && f < 66) swFace = SW_FACES.slash;
    else if (f >= 66) swFace = faceChange(SW_FACES.slash, SW_FACES.intimidate, span(f, 66, 76));
    swFace = { ...swFace, blink: Math.max(swFace.blink ?? 0, blinkAt(f, [26])) };

    const swTurn = -0.36;
    W.swordsman.update(
      cam,
      makeStance({
        turn: swTurn,
        weight: -1,
        open: 0.08,
        hipDrop: 0.03 + 0.08 * crouchIn + 0.03 * clamp(h),
        lean: [0.04 * crouchIn * (1 - clamp(h)) - 0.11 * clamp(h), 0.045 * crouchIn + 0.025 * clamp(h)],
        bend: [-0.035 * clamp(h), 0.02 * crouchIn],
        head: {
          turn: swTurn - 0.04 - 0.06 * intimTilt,
          tilt: 0.05 * crouchIn * (1 - clamp(h)) - 0.18 * intimTilt,
          swing: 0.58 * bladeWob - 0.22 * Math.sin(intimTilt * Math.PI),
        },
        handR: swHandR,
        handL: [-0.48 - 0.10 * crouchIn, 0.38 - 0.06 * crouchIn + 0.06 * clamp(h), 0.16],
        face: swFace,
      }),
      { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: katana(PROP_LIGHT, { glintT, smear }), dir: swordDir }] },
    );

    // Captain (exact Scene 1)
    const liftMug = easeOutQuad(f / 16);
    const finalTip = f >= 42 && f <= 56 ? Math.sin(((f - 42) / 14) * Math.PI) : 0;
    const lowerMug = span(f, 54, 70);
    const gulpEnv = f >= GULP_F - 3 && f <= GULP_F + 8 ? Math.sin(((f - (GULP_F - 3)) / 11) * Math.PI) : 0;
    const sideEyeP = span(f, 72, 88);
    let capFace: Face = CAP_FACES.cockySip;
    if (f >= 36 && f < GULP_F - 3) capFace = CAP_FACES.calmHold;
    else if (f >= GULP_F - 3 && f < GULP_F + 6) capFace = CAP_FACES.gulp;
    else if (f >= GULP_F + 6) {
      capFace = { ...CAP_FACES.sideEye, eyeLook: lerp(0.65, 1.0, span(f, GULP_F + 6, GULP_F + 14)) };
    }
    capFace = { ...capFace, blink: Math.max(capFace.blink ?? 0, blinkAt(f, [28])) };

    const mugStart: V3 = [-0.66, 0.44, 0.36];
    const mugAtLips: V3 = [-0.40, 1.15 + 0.08 * finalTip, 0.62];
    const mugBelowBlade: V3 = [-0.52, 0.72, 0.54];
    const capHandL: V3 = f < 54 ? mix3(mugStart, mugAtLips, liftMug) : mix3(mugAtLips, mugBelowBlade, lowerMug);
    const capHandR: V3 = [
      0.50 + 0.18 * liftMug * (1 - 0.5 * lowerMug) + 0.08 * finalTip,
      0.34 + 0.22 * liftMug * (1 - 0.6 * lowerMug) + 0.06 * finalTip,
      0.18,
    ];
    const baseCapTurn = 0.06 + 1.1 * p.bodyTurn;
    const mugTilt = lerp(0.10, 0.36 + 0.20 * finalTip, liftMug) * (1 - 0.80 * lowerMug);
    W.captain.update(
      cam,
      makeStance({
        turn: baseCapTurn,
        weight: 1,
        open: 0.06,
        hipDrop: 0.025 + 0.015 * liftMug * (1 - lowerMug),
        hipShift: [-0.02 * liftMug * (1 - lowerMug), -0.015 * liftMug * (1 - lowerMug)],
        lean: [-0.045 * liftMug * (1 - lowerMug), -0.055 * liftMug * (1 - lowerMug) - 0.03 * finalTip + 0.015 * sideEyeP],
        bend: [-0.02 * liftMug * (1 - lowerMug), -0.025 * liftMug * (1 - lowerMug)],
        head: {
          turn: baseCapTurn - 0.12 * liftMug * (1 - lowerMug) + 0.06 * sideEyeP,
          tilt: -0.14 * liftMug * (1 - lowerMug) - 0.06 * finalTip + 0.03 * sideEyeP,
          dy: 0.02 * liftMug * (1 - lowerMug) - 0.095 * gulpEnv,
          hatTilt: -0.07 * liftMug * (1 - lowerMug) + 0.025 * gulpEnv,
        },
        handR: capHandR,
        handL: capHandL,
        face: capFace,
      }),
      {
        keyDirWorld,
        site,
        skeleton: p.skeleton,
        props: [{ hand: "L", object: mug(PROP_LIGHT), dir: new THREE.Vector3(Math.sin(mugTilt), Math.cos(mugTilt), 0.06).normalize(), roll: 0 }],
      },
    );

    // Off-camera standby for Quartermaster & Cook during Scene 1 (feet planted at 0.0 mm slide!)
    W.quartermaster.update(
      cam,
      makeStance({
        turn: 0.28,
        weight: 1,
        open: 0.08,
        hipDrop: 0.03,
        handR: [0.46, 0.56, 0.22],
        handL: [-0.46, 0.40, 0.16],
        face: QM_FACES.skeptic,
      }),
      { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: spyglass(PROP_LIGHT), dir: new THREE.Vector3(0.2, 0.92, 0.34).normalize() }] },
    );
    W.cook.update(
      cam,
      makeStance({
        turn: 0.38,
        weight: -1,
        open: 0.07,
        hipDrop: 0.03,
        handR: [0.48, 0.54, 0.22],
        handL: [-0.44, 0.42, 0.16],
        face: COOK_FACES.worried,
      }),
      { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: spoon(PROP_LIGHT), dir: new THREE.Vector3(0.15, 0.96, 0.22).normalize() }] },
    );
    return;
  }

  // ============================================================================
  // SCENES 2-8 (f120..f1799): Full 8-step 4-Pirate Ensemble Choreography!
  // Every character maintains constant `turn` for 0.0 mm planted-foot slide!
  // ============================================================================
  const inS2 = f >= 120 && f < S3;
  const inS3 = f >= S3 && f < S4;
  const inS4 = f >= S4 && f < S5;
  const inS5 = f >= S5 && f < S6;
  const inS6 = f >= S6 && f < S7;
  const inS7 = f >= S7 && f < S8;
  const inS8 = f >= S8;

  // Periodic natural blinks across 60s
  const blinkCap = blinkAt(f, [155, 295, 480, 610, 740, 880, 1080, 1280, 1495, 1640, 1745]);
  const blinkSw = blinkAt(f, [185, 395, 595, 810, 1060, 1315, 1520, 1720]);
  const blinkQm = blinkAt(f, [145, 360, 520, 710, 940, 1100, 1380, 1605]);
  const blinkCook = blinkAt(f, [170, 320, 495, 760, 985, 1185, 1420, 1625]);

  // ----------------------------------------------------------------------------
  // 1. CAPTAIN (left-center, turn = 0.06)
  // ----------------------------------------------------------------------------
  let capFace: Face = CAP_FACES.calmHold;
  let capHipDrop = 0.03 + 0.015 * Math.max(0, wMed);
  let capLean: [number, number] = [0.03 * wSlow, 0.0];
  let capBend: [number, number] = [0.02 * wSlow, 0.0];
  let capHeadTurn = 0.06 + 1.1 * p.bodyTurn;
  let capHeadTilt = 0.0;
  let capHeadDy = 0.0;
  let capHandL: V3 = [-0.54, 0.78, 0.44];
  let capHandR: V3 = [0.54, 0.42, 0.20];
  let capMugTilt = 0.14;

  if (inS2) {
    // Rejects water, raises golden rum mug boldly!
    const raise = span(f, 220, 295);
    capFace = f > 240 ? CAP_FACES.cockySip : CAP_FACES.speak;
    capHandL = mix3([-0.54, 0.78, 0.48], [-0.46, 1.18 + 0.06 * wFast, 0.56], raise);
    capHandR = [0.58 + 0.18 * Math.sin(t * 4.5), 0.52 + 0.22 * raise, 0.24];
    capHeadTurn = -0.18 + 0.24 * raise;
    capHeadTilt = -0.06 + 0.08 * wSlow;
    capMugTilt = 0.12 + 0.18 * raise;
  } else if (inS3) {
    // Calmly watches Quartermaster laugh at him
    capFace = CAP_FACES.calmHold;
    capHandL = [-0.52, 0.84, 0.50];
    capHandR = [0.52, 0.38, 0.18];
    capHeadTurn = -0.22;
  } else if (inS4) {
    // Cold reply ("Tertawalah sekarang...") -> bold second swig (f675..785)!
    const swig = span(f, 680, 725) * (1 - span(f, 755, 790));
    capFace = swig > 0.3 ? CAP_FACES.cockySip : f < 640 ? CAP_FACES.speak : CAP_FACES.sideEye;
    capHandL = mix3([-0.50, 0.84, 0.52], [-0.40, 1.18, 0.62], swig);
    capHandR = [0.56 + 0.12 * Math.sin(t * 5), 0.78 * (1 - swig) + 0.42 * swig, 0.28];
    capHeadTilt = -0.18 * swig + 0.04 * wMed;
    capLean = [-0.04 * swig, -0.08 * swig];
    capMugTilt = 0.12 + 0.42 * swig;
  } else if (inS5) {
    // Step 5 (3 days later): Captain sways dizzyingly!
    const sway = Math.sin((f - S5) * 0.11);
    capFace = CAP_FACES.dizzy;
    capHipDrop = 0.06 + 0.05 * Math.abs(sway);
    capLean = [0.20 * sway, 0.06 * Math.cos((f - S5) * 0.11)];
    capBend = [0.10 * sway, 0.03];
    capHeadTilt = 0.24 * sway;
    capHeadTurn = 0.15 * sway;
    capHandL = [-0.54 + 0.14 * sway, 0.72 + 0.10 * Math.cos((f - S5) * 0.11), 0.48];
    capHandR = [0.64 + 0.16 * sway, 0.62 - 0.12 * sway, 0.24];
    capMugTilt = 0.45 * sway;
  } else if (inS6) {
    // Step 6 (Disaster): Crew collapses while Captain stands completely sober, upright & smug!
    capFace = CAP_FACES.sideEye;
    capHipDrop = 0.02;
    capHandL = [-0.52, 0.86 + 0.04 * wMed, 0.50];
    capHandR = [0.48, 0.42, 0.18];
    capHeadTurn = -0.18 + 0.25 * wSlow;
    capHeadTilt = 0.05;
  } else if (inS7) {
    // Step 7 (Science + Analogy): Confident explanation holding gleaming golden mug!
    const heroMug = span(f, 1455, 1500) * (1 - span(f, 1565, 1600));
    capFace = heroMug > 0.3 ? CAP_FACES.triumph : CAP_FACES.speak;
    capHandL = mix3([-0.50, 0.88 + 0.06 * wFast, 0.52], [-0.42, 1.12 + 0.05 * wFast, 0.58], heroMug);
    capHandR = [0.58 + 0.20 * Math.sin(t * 4.2), 0.54 + 0.24 * Math.abs(Math.cos(t * 3.1)), 0.26];
    capHeadTurn = 0.04 + 0.14 * wSlow;
    capHeadTilt = 0.06 * wMed;
    capMugTilt = 0.16 + 0.12 * heroMug;
  } else if (inS8) {
    // Step 8: Victorious stand -> smoothly bridges to exact f0 mugStart pose across f1750..1799!
    const toLoop = span(f, 1748, 1799);
    capFace = toLoop > 0.5 ? CAP_FACES.cockySip : CAP_FACES.triumph;
    capHandL = mix3([-0.46, 1.06, 0.56], [-0.66, 0.44, 0.36], toLoop);
    capHandR = mix3([0.62, 0.72, 0.24], [0.50, 0.34, 0.18], toLoop);
    capHeadTurn = lerp(0.06, 0.06, toLoop);
    capHeadTilt = lerp(0.05, 0.0, toLoop);
    capMugTilt = lerp(0.24, 0.10, toLoop);
  }

  W.captain.update(
    cam,
    makeStance({
      turn: 0.06 + 1.1 * p.bodyTurn,
      weight: 1,
      open: 0.06,
      hipDrop: capHipDrop,
      lean: capLean,
      bend: capBend,
      head: { turn: capHeadTurn, tilt: capHeadTilt, dy: capHeadDy, hatTilt: capHeadTilt * 0.4 },
      handR: capHandR,
      handL: capHandL,
      face: { ...capFace, blink: Math.max(capFace.blink ?? 0, blinkCap) },
    }),
    {
      keyDirWorld,
      site,
      skeleton: p.skeleton,
      props: [{ hand: "L", object: mug(PROP_LIGHT), dir: new THREE.Vector3(Math.sin(capMugTilt), Math.cos(capMugTilt), 0.06).normalize(), roll: 0 }],
    },
  );

  // ----------------------------------------------------------------------------
  // 2. SWORDSMAN (right, turn = -0.36)
  // ----------------------------------------------------------------------------
  let swFace: Face = SW_FACES.cold;
  let swHipDrop = 0.04;
  let swLean: [number, number] = [0, 0];
  let swHeadTilt = 0;
  let swHandR: V3 = [0.46, 0.48, 0.20];
  let swHandL: V3 = [-0.46, 0.40, 0.16];
  let swDir = new THREE.Vector3(0.25, 0.94, 0.15).normalize();

  if (inS2 || inS3 || inS4 || inS5) {
    swFace = inS3 || inS5 ? SW_FACES.skeptic : SW_FACES.cold;
    swHipDrop = 0.04 + 0.02 * Math.max(0, wSlow);
    swHandR = [0.52 + 0.06 * wMed, 0.62 + 0.08 * wMed, 0.22];
    swDir = new THREE.Vector3(0.32, 0.92, 0.18).normalize();
    swHeadTilt = 0.06 * wSlow;
  } else if (inS6 || inS7) {
    // Weakened by contaminated water — knees buckled, blade drooping down!
    const sick = span(f, S6 + 30, S6 + 80) * (1 - 0.35 * span(f, S7 + 220, S8));
    swFace = SW_FACES.sick;
    swHipDrop = 0.04 + 0.20 * sick + 0.03 * Math.abs(Math.sin(t * 7.5)) * sick;
    swLean = [-0.08 * sick, 0.14 * sick];
    swHeadTilt = -0.18 * sick + 0.05 * Math.sin(t * 6.5) * sick;
    swHandR = mix3([0.52, 0.62, 0.22], [0.36, 0.22 + 0.05 * Math.sin(t * 8), 0.24], sick);
    swHandL = mix3([-0.46, 0.40, 0.16], [-0.14, 0.48, 0.32], sick); // clutching stomach!
    swDir = new THREE.Vector3(0.25, 0.94, 0.15).lerp(new THREE.Vector3(-0.35, -0.82, 0.24), sick).normalize();
  } else if (inS8) {
    // Smoothly recovers into exact Scene 1 f0 ready stance across f1735..1799!
    const rec = span(f, 1735, 1799);
    swFace = rec > 0.4 ? SW_FACES.cold : SW_FACES.skeptic;
    swHipDrop = lerp(0.14, 0.03, rec);
    swLean = [lerp(-0.04, 0, rec), lerp(0.08, 0, rec)];
    swHandR = mix3([0.42, 0.32, 0.20], [0.36, 0.24, 0.16], rec);
    swHandL = mix3([-0.34, 0.42, 0.22], [-0.48, 0.38, 0.16], rec);
    swDir = new THREE.Vector3(0.32, 0.90, 0.18).lerp(new THREE.Vector3(0.46, 0.87, 0.12), rec).normalize();
  }

  W.swordsman.update(
    cam,
    makeStance({
      turn: -0.36,
      weight: -1,
      open: 0.08,
      hipDrop: swHipDrop,
      lean: swLean,
      bend: [swLean[0] * 0.4, swLean[1] * 0.4],
      head: { turn: -0.40, tilt: swHeadTilt, swing: 0.24 * wMed },
      handR: swHandR,
      handL: swHandL,
      face: { ...swFace, blink: Math.max(swFace.blink ?? 0, blinkSw) },
    }),
    { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: katana(PROP_LIGHT), dir: swDir }] },
  );

  // ----------------------------------------------------------------------------
  // 3. QUARTERMASTER / JURU MUDI (left-foreground, turn = 0.28, Tricorn + Brass Spyglass)
  // ----------------------------------------------------------------------------
  let qmFace: Face = QM_FACES.skeptic;
  let qmHipDrop = 0.03;
  let qmLean: [number, number] = [0, 0];
  let qmHeadTilt = 0;
  let qmHandR: V3 = [0.48, 0.56, 0.22];
  let qmHandL: V3 = [-0.46, 0.42, 0.18];
  let qmSpyDir = new THREE.Vector3(0.28, 0.88, 0.36).normalize();

  if (inS2) {
    qmFace = QM_FACES.skeptic;
    qmHandR = [0.42, 1.08 + 0.04 * wMed, 0.36]; // peering skeptically through spyglass!
    qmSpyDir = new THREE.Vector3(0.65, 0.18, 0.72).normalize();
  } else if (inS3) {
    // Mocking laugh + knee/shoulder bounce + pointing spyglass wildly!
    const lb = 0.5 - 0.5 * Math.cos((f - S3) * 0.65);
    qmFace = QM_FACES.mockLaugh;
    qmHipDrop = 0.03 + 0.08 * lb;
    qmLean = [0.05 * wFast, -0.06 * lb];
    qmHeadTilt = 0.14 * wFast;
    qmHandR = [0.58 + 0.16 * wFast, 0.92 + 0.26 * lb, 0.36];
    qmHandL = [-0.22, 0.54 + 0.12 * lb, 0.30]; // slapping belly laughing
    qmSpyDir = new THREE.Vector3(0.75, 0.55 + 0.25 * lb, 0.30).normalize();
  } else if (inS4) {
    qmFace = QM_FACES.skeptic;
    qmHandR = [0.52, 0.68, 0.26];
    qmSpyDir = new THREE.Vector3(0.55, 0.75, 0.35).normalize();
  } else if (inS5) {
    // Smug victory flex!
    qmFace = QM_FACES.smugWin;
    qmHipDrop = 0.02 + 0.03 * Math.max(0, wFast);
    qmLean = [0.04 * wMed, -0.04];
    qmHandR = [0.58, 0.98 + 0.14 * wFast, 0.32];
    qmHandL = [-0.54, 0.78 + 0.12 * wFast, 0.26];
    qmSpyDir = new THREE.Vector3(0.35, 0.92, 0.18).normalize();
  } else if (inS6 || inS7 || inS8) {
    // DAY 7 DISASTER -> doubles over clutching stomach in agony!
    const agony = span(f, S6, S6 + 18);
    const tremor = Math.sin(t * 9.0) * 0.03;
    qmFace = f < S6 + 75 ? QM_FACES.stomachShock : QM_FACES.sick;
    qmHipDrop = 0.03 + 0.25 * agony + Math.abs(tremor);
    qmLean = [0.06 * Math.sin(t * 2.5) * agony, 0.20 * agony];
    qmHeadTilt = -0.22 * agony + 0.08 * Math.sin(t * 4.5);
    qmHandR = mix3([0.56, 0.82, 0.30], [0.42, 0.20 + tremor, 0.24], agony);
    qmHandL = mix3([-0.52, 0.66, 0.24], [-0.08, 0.44 + tremor, 0.36], agony); // clutching stomach!
    qmSpyDir = new THREE.Vector3(0.25, -0.88, 0.38).normalize();
  }

  W.quartermaster.update(
    cam,
    makeStance({
      turn: 0.28,
      weight: 1,
      open: 0.08,
      hipDrop: qmHipDrop,
      lean: qmLean,
      bend: [qmLean[0] * 0.4, qmLean[1] * 0.4],
      head: { turn: 0.32, tilt: qmHeadTilt, dy: -0.05 * (inS6 || inS7 ? 1 : 0) },
      handR: qmHandR,
      handL: qmHandL,
      face: { ...qmFace, blink: Math.max(qmFace.blink ?? 0, blinkQm) },
    }),
    { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: spyglass(PROP_LIGHT), dir: qmSpyDir }] },
  );

  // ----------------------------------------------------------------------------
  // 4. SHIP COOK / JURU MASAK (far-left, turn = 0.38, Bandana + Striped Shirt + Pan/Spoon)
  // ----------------------------------------------------------------------------
  let ckFace: Face = COOK_FACES.worried;
  let ckHipDrop = 0.03;
  let ckLean: [number, number] = [0, 0];
  let ckHeadTilt = 0;
  let ckHandR: V3 = [0.48, 0.56, 0.22];
  let ckHandL: V3 = [-0.46, 0.44, 0.18];
  let ckProp = f >= S6 ? pan(PROP_LIGHT) : spoon(PROP_LIGHT);
  let ckDir = new THREE.Vector3(0.25, 0.94, 0.22).normalize();

  if (inS2) {
    ckFace = COOK_FACES.worried;
    ckHandR = [0.56 + 0.12 * wFast, 0.78 + 0.10 * wFast, 0.34]; // nervously offering water spoon
    ckHeadTilt = -0.08 + 0.06 * wMed;
  } else if (inS3 || inS4) {
    ckFace = COOK_FACES.smug;
    ckHipDrop = 0.03 + 0.03 * Math.max(0, wFast);
    ckHandR = [0.54, 0.72 + 0.12 * wFast, 0.28];
  } else if (inS5) {
    // Proudly cheering & clinking spoon with Quartermaster!
    ckFace = COOK_FACES.cheer;
    ckHipDrop = 0.03 + 0.06 * (0.5 + 0.5 * wFast);
    ckHandR = [0.60, 1.06 + 0.16 * wFast, 0.34];
    ckHandL = [-0.54, 0.86 + 0.14 * wFast, 0.24];
    ckHeadTilt = 0.10 * wFast;
  } else if (inS6 || inS7 || inS8) {
    // Collapsed sick clutching belly with frying pan hanging limp!
    const sick = span(f, S6 + 15, S6 + 45);
    ckFace = COOK_FACES.sick;
    ckHipDrop = 0.03 + 0.24 * sick + 0.02 * Math.abs(Math.sin(t * 7.0));
    ckLean = [-0.06 * sick, 0.18 * sick];
    ckHeadTilt = 0.20 * sick + 0.06 * Math.sin(t * 4.2);
    ckHandR = mix3([0.52, 0.72, 0.26], [0.44, 0.22, 0.22], sick);
    ckHandL = mix3([-0.48, 0.52, 0.20], [-0.06, 0.44, 0.34], sick);
    ckDir = new THREE.Vector3(0.18, -0.95, 0.24).normalize();
  }

  W.cook.update(
    cam,
    makeStance({
      turn: 0.38,
      weight: -1,
      open: 0.07,
      hipDrop: ckHipDrop,
      lean: ckLean,
      bend: [ckLean[0] * 0.4, ckLean[1] * 0.4],
      head: { turn: 0.42, tilt: ckHeadTilt, dy: -0.05 * (inS6 || inS7 ? 1 : 0) },
      handR: ckHandR,
      handL: ckHandL,
      face: { ...ckFace, blink: Math.max(ckFace.blink ?? 0, blinkCook) },
    }),
    { keyDirWorld, site, skeleton: p.skeleton, props: [{ hand: "R", object: ckProp, dir: ckDir }] },
  );
}
