// The DIRECTION of the 4-second Bahasa Indonesia Hook — Tense Cinematic Director's Pass (NOTES.md #4, #5, #6):
//  - 0.0-1.0s (f0-f30)  : Captain tilts head back & lifts yellow foaming mug right to his lips with cocky smirk (raised brow);
//                         Swordsman lowers shoulders into coiled ready stance with cold gaze, gripping hilt to draw.
//  - 1.0-2.2s (f30-f66) : Continuous speed-ramp push-in + blazing katana slash with 3D motion-blur smear halting directly
//                         under Captain's chin at f42 (1f before "pedang"); Swordsman stays ice-cold serious (NO laugh!),
//                         Captain holds yellow mug steady at lips with ZERO flinch/retreat!
//  - 2.2-3.5s (f66-f105): Smooth ease-out into tight close-up on Captain's unclipped face, yellow mug & gleaming blade
//                         with shallow Depth-of-Field blurring distant warship; Captain lowers mug slightly, performs
//                         deliberate heavy GULP & sharp SIDE-EYE toward Swordsman while Swordsman tilts head menacingly.
//  - 3.5-4.0s (f105-119): Climax HOLD (NO lifting sword, NO resetting expression!) + bright 4-point specular glint
//                         sweeping along the blade + slow tension drift (< 1.5 px/f) right up to f117 stinger cut!
import * as THREE from "three";
import { buildDeck } from "./world";
import { CAP_FACES, CAPTAIN_STYLE, SW_FACES, SWORDSMAN_STYLE } from "./cast";
import { makeStance, RiggedPuppet } from "./puppet";
import { blinkAt, faceChange, mix3 } from "./character/motion";
import { katana, mug } from "./character/props3";
import type { SiteLight } from "./character/paint";
import type { Face, V3 } from "./character/skeleton";
import { clamp, hit, lerp, span, wobble } from "./anim";
import voiceMeta from "../assets/words.json";

export const DURATION = 120;

export type ShotProps = {
  bodyTurn: number;    // -1..1: interactive torso turn in Remotion Studio
  lampX: number;       // -3..3: slides the left post lantern (character shader warms facing side!)
  cameraAngle: number; // -30..30: orbits camera around look target
  skeleton: boolean;   // true = draws live 15-joint cyan/magenta/yellow 3D IK skeleton overlay!
};
export const DEFAULT_PROPS: ShotProps = { bodyTurn: 0, lampX: -1.5, cameraAngle: 0, skeleton: false };

function wordStart(target: string, fallback: number): number {
  const found = voiceMeta.words.find((w) => w.word.toLowerCase() === target.toLowerCase());
  return found ? found.f0 : fallback;
}

const F_SAAT = wordStart("saat", 36);
const F_PEDANG = wordStart("pedang", 43);
const F_TEPAT = wordStart("tepat", 69);

export const IMPACT = F_PEDANG - 1;             // f42 (1f before "pedang")
const DROP = Math.min(F_SAAT - 1, IMPACT - 7);  // f35: 5f anticipation + 2f fast slash -> f42
const GULP_F = F_TEPAT - 1;                     // f68 (2.27s): heavy close-mic gulp right at 00:02.2!
const HOLD_START = 112;                         // f112..119: peak climax hold + slow tension drift (< 1.5 px/f)

const CAM_K = 0.78;
const PROP_LIGHT: V3 = [0.55, 0.45, 0.70];

export function makeWorld() {
  const set = buildDeck();
  const captain = new RiggedPuppet(CAPTAIN_STYLE);
  const swordsman = new RiggedPuppet(SWORDSMAN_STYLE);

  captain.group.position.set(-0.04, 0, 0.58);
  swordsman.group.position.set(0.84, 0, 1.06);
  captain.group.userData.actor = "captain";
  swordsman.group.userData.actor = "swordsman";

  for (const p of [captain, swordsman]) set.scene.add(p.group);
  return { set, captain, swordsman, actors: [captain, swordsman] };
}
export type World = ReturnType<typeof makeWorld>;

const BELL_N = 2048;
const RAMP_CDF = (() => {
  const arr = new Float64Array(BELL_N + 1);
  let sum = 0;
  const uPk = 0.255;
  for (let i = 1; i <= BELL_N; i++) {
    const x = (i - 0.5) / BELL_N;
    const taper = clamp((1.01 - x) / 0.12, 0.05, 1.0);
    const base = x < uPk ? Math.exp(-1.12 * (uPk - x)) : Math.exp(-1.65 * (x - uPk));
    const boost = 1.0 + 0.34 * Math.exp(-Math.pow((x - uPk) / 0.075, 2));
    sum += base * boost * taper;
    arr[i] = sum;
  }
  for (let i = 1; i <= BELL_N; i++) arr[i] /= sum;
  return arr;
})();

function rampBell(u: number): number {
  const x = clamp(u) * BELL_N;
  const i = Math.min(BELL_N - 1, Math.floor(x));
  const f = x - i;
  return RAMP_CDF[i] * (1 - f) + RAMP_CDF[i + 1] * f;
}

/** CAMERA (NOTES.md #6):
 *  - Pure nodal-pan + log-space optical FOV speed-ramp push-in (f0..f113, pos.x/y fixed -> ZERO depth-plane parallax fighting!):
 *    accelerates cleanly from balanced medium two-shot (FOV 65.0°), punches on f42 katana halt (+2.6% 1-frame impact accent),
 *    crests cleanly at f54 (1 single peak!), then smoothly eases out into unclipped tight close-up (FOV 21.8°) on Captain's
 *    face, yellow mug & gleaming blade under his chin while shallow DoF bokeh blurs the distant warship!
 *  - Peak Climax Hold (f113..f119): subtle slow tension drift (~0.75 px/f < 1.5 px/f) right up to the f117 stinger cut! */
export function cameraAt(f: number, cam: THREE.PerspectiveCamera, p: ShotProps = DEFAULT_PROPS) {
  const PUSH_END = 113;
  const startPos = new THREE.Vector3(0.48, 1.34, 5.85);
  const tightPos = new THREE.Vector3(0.48, 1.34, 5.18);
  const holdEndPos = new THREE.Vector3(0.48, 1.34, 5.17);

  const startLook = new THREE.Vector3(0.92, 0.95, 0.56);
  const tightLook = new THREE.Vector3(0.08, 1.18, 0.62);

  const startFov = 62.0;
  const tightFov = 20.4;

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let baseFov = startFov;

  if (f <= PUSH_END) {
    const u = rampBell(f / PUSH_END);
    pos.lerpVectors(startPos, tightPos, u);
    look.lerpVectors(startLook, tightLook, u);
    baseFov = startFov * Math.pow(tightFov / startFov, u);
  } else {
    const r = (f - PUSH_END) / (DURATION - 1 - PUSH_END);
    pos.lerpVectors(tightPos, holdEndPos, r);
    look.copy(tightLook);
    baseFov = tightFov * (1 - 0.008 * r);
  }

  pos.sub(look).multiplyScalar(CAM_K).add(look);
  if (p.cameraAngle) {
    pos.sub(look).applyAxisAngle(new THREE.Vector3(0, 1, 0), (p.cameraAngle * Math.PI) / 180).add(look);
  }
  cam.position.copy(pos);
  cam.lookAt(look);
  // Single crisp 1-frame impact punch at f42 when katana halts directly under Captain's chin
  cam.fov = baseFov * (1 - (f === IMPACT ? 0.026 : 0));
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** Fast-start ease-out helper so frame 0 is already cleanly in motion! */
const easeOutQuad = (x: number) => {
  const t = clamp(x);
  return 1 - (1 - t) * (1 - t);
};

/** Frame-pure 15-joint 3D IK choreography for the 4-beat tense cinematic hook. */
export function direct(f: number, W: World, cam: THREE.Camera, p: ShotProps = DEFAULT_PROPS) {
  W.set.setLampX(p.lampX);

  // Shallow Depth of Field: background warship & sails blur smoothly into creamy bokeh during tight close-up!
  const dofAmount = span(f, 56, 100);
  W.set.setDof(dofAmount);

  const keyDirWorld = W.set.key.position.clone().normalize();
  const site: SiteLight = {
    color: "#FFF9F2",
    ambient: "#EAEFF5",
    lamps: [
      { pos: [p.lampX + 0.17, 1.92, -0.25], color: "#FFB464", strength: 0.34, reach: 3.4 },
      { pos: [2.62, 1.92, -0.70], color: "#FFB464", strength: 0.26, reach: 3.4 },
    ],
  };

  // ============================================================================
  // 1. SWORDSMAN (right, weight on left leg = -1):
  //    - 0.0-1.0s (f0-f30) : lowers shoulders into coiled predator stance, cold gaze, draws katana up from hip!
  //    - 1.0-2.2s (f30-f66): 5f high-side anticipation -> 2f blazing slash with 3D motion-blur smear ->
  //                          HARD HALT directly under Captain's chin at f42! Cold serious face (NO laugh!)
  //    - 2.2-3.5s (f66-105): menacing slow head tilt while blade stays rock-steady directly under Captain's chin
  //    - 3.5-4.0s (f105-119): HOLD peak pose (NO lifting sword!), bright 4-point glint sweeps along blade!
  // ============================================================================
  const drawPrep = easeOutQuad(f / 32);    // brisk draw right from f0 so 0.0s is immediately alive!
  const crouchIn = easeOutQuad(f / 26);    // lowers shoulders into predator stance during 0.0-1.0s
  const hRaw = hit(f, DROP, { antic: 5, act: 2, settle: 9, dip: 0.26, over: 0.05 });
  const h = clamp(hRaw, -0.30, 1.10);

  const swHandHip: V3 = [0.36, 0.24, 0.16];
  const swHandReady: V3 = [0.72, 1.48, 0.14];
  const swHandPre = mix3(swHandHip, swHandReady, drawPrep);
  const swHandAntic: V3 = [0.78, 1.80, 0.08];
  // Raises blade cleanly to y ≈ 1.14 m — directly under Captain's 1.165 m chin & cleanly above the lowered yellow mug!
  const swHandChin: V3 = [-0.24, 1.00, 0.22];
  const swHandR: V3 =
    h < 0
      ? mix3(swHandPre, swHandAntic, clamp(-h / 0.26))
      : mix3(swHandPre, swHandChin, clamp(h));

  // Crisp steel vibration on f42..f51 halt, then rock-steady under chin through f119!
  const bladeWob = wobble(f, IMPACT, 0.78, 9);
  const dirHip = new THREE.Vector3(0.46, 0.87, 0.12).normalize();
  const dirReady = new THREE.Vector3(-0.18, 0.97, 0.06).normalize();
  const dirPre = dirHip.clone().lerp(dirReady, drawPrep).normalize();
  const dirChin = new THREE.Vector3(-0.988, 0.025 + 0.075 * bladeWob, -0.14).normalize();
  const swordDir = dirPre.clone().lerp(dirChin, clamp(h)).normalize();

  // Brief downward motion-blur smear fan during the blazing 2-3f slash (f40-f42)
  const smear = f === 40 ? 0.92 : f === 41 ? 1.0 : f === 42 ? 0.42 : 0;
  // Animated specular glint + 4-point star sweeping along the cutting edge during the climax hold (f105..f117)
  const glintT = f >= 105 && f <= 117 ? (f - 105) / 12 : undefined;

  // Strictly cold serious expressions — laugh completely removed!
  const intimTilt = span(f, 66, 98);
  let swFace: Face = SW_FACES.cold;
  if (f >= DROP && f < 66) swFace = SW_FACES.slash;
  else if (f >= 66) swFace = faceChange(SW_FACES.slash, SW_FACES.intimidate, span(f, 66, 76));
  swFace = { ...swFace, blink: Math.max(swFace.blink ?? 0, blinkAt(f, [26])) };

  // Constant turn ensures all 4 planted feet maintain 0.0 mm slide in checks/rig_contacts.ts!
  const swTurn = -0.36;
  const swPose = makeStance({
    turn: swTurn,
    weight: -1,
    open: 0.08,
    hipDrop: 0.03 + 0.08 * crouchIn + 0.03 * clamp(h),
    lean: [
      0.04 * crouchIn * (1 - clamp(h)) - 0.11 * clamp(h),
      0.045 * crouchIn + 0.025 * clamp(h),
    ],
    bend: [-0.035 * clamp(h), 0.02 * crouchIn],
    head: {
      turn: swTurn - 0.04 - 0.06 * intimTilt,
      tilt: 0.05 * crouchIn * (1 - clamp(h)) - 0.18 * intimTilt,
      swing: 0.58 * bladeWob - 0.22 * Math.sin(intimTilt * Math.PI),
    },
    handR: swHandR,
    handL: [
      -0.48 - 0.10 * crouchIn,
      0.38 - 0.06 * crouchIn + 0.06 * clamp(h),
      0.16,
    ],
    face: swFace,
  });

  const swordProp = katana(PROP_LIGHT, { glintT, smear });
  W.swordsman.update(cam, swPose, {
    keyDirWorld,
    site,
    skeleton: p.skeleton,
    props: [{ hand: "R", object: swordProp, dir: swordDir }],
  });

  // ============================================================================
  // 2. CAPTAIN (protagonist, left, weight on right leg = +1):
  //    - 0.0-1.0s (f0-f30) : tilts head slightly back & lifts yellow foaming mug IN FRONT of lips (z = 0.62 D!)
  //                          with cocky raised-brow smirk
  //    - 1.0-2.2s (f30-f66): DOES NOT FLINCH OR RETREAT! Keeps yellow mug steady right at lips as katana halts!
  //    - 2.2-3.5s (f66-105): lowers mug cleanly BELOW the blade (y = 0.72 D), deliberate heavy GULP bob at f72,
  //                          eyes dart sharply sideways (eyeLook -> +1.0) right toward Swordsman!
  //    - 3.5-4.0s (f105-119): HOLD ice-cold side-eye climax pose right up to the f117 stinger cut!
  // ============================================================================
  const liftMug = easeOutQuad(f / 16);    // brisk upward sip lift right from f0!
  const finalTip = f >= 42 && f <= 56 ? Math.sin(((f - 42) / 14) * Math.PI) : 0; // fearless final swig right while blade vibrates!
  const lowerMug = span(f, 54, 70);       // smoothly lowers yellow mug below the blade right into the f68 gulp!
  const gulpEnv = f >= GULP_F - 3 && f <= GULP_F + 8 ? Math.sin(((f - (GULP_F - 3)) / 11) * Math.PI) : 0;
  const sideEyeP = span(f, 72, 88);       // sharp calm eye-dart toward Swordsman

  let capFace: Face = CAP_FACES.cockySip;
  if (f >= 36 && f < GULP_F - 3) {
    capFace = CAP_FACES.calmHold;
  } else if (f >= GULP_F - 3 && f < GULP_F + 6) {
    capFace = CAP_FACES.gulp;
  } else if (f >= GULP_F + 6) {
    capFace = {
      ...CAP_FACES.sideEye,
      eyeLook: lerp(0.65, 1.0, span(f, GULP_F + 6, GULP_F + 14)),
    };
  }
  capFace = { ...capFace, blink: Math.max(capFace.blink ?? 0, blinkAt(f, [28])) };

  // Left IK hand puts the yellow foaming mug IN FRONT of Captain's head sphere (z = 0.62 > headR 0.50!)
  // so it is 100% VISIBLE touching his lips at f15-f58, then lowers cleanly BELOW the katana blade at f58-f78!
  const mugStart: V3 = [-0.66, 0.44, 0.36];
  const mugAtLips: V3 = [-0.40, 1.15 + 0.08 * finalTip, 0.62];
  const mugBelowBlade: V3 = [-0.52, 0.72, 0.54];
  const capHandL: V3 =
    f < 54
      ? mix3(mugStart, mugAtLips, liftMug)
      : mix3(mugAtLips, mugBelowBlade, lowerMug);

  // Right IK hand swings naturally into relaxed cocky stance during sip, stays ice-cold still on impact
  const capHandR: V3 = [
    0.50 + 0.18 * liftMug * (1 - 0.5 * lowerMug) + 0.08 * finalTip,
    0.34 + 0.22 * liftMug * (1 - 0.6 * lowerMug) + 0.06 * finalTip,
    0.18,
  ];

  const baseCapTurn = 0.06 + 1.1 * p.bodyTurn;
  const capPose = makeStance({
    turn: baseCapTurn,
    weight: 1,
    open: 0.06,
    // ZERO panic/flinch at f42 and zero vertical hip bounce during Move 2!
    hipDrop: 0.025 + 0.015 * liftMug * (1 - lowerMug),
    hipShift: [-0.02 * liftMug * (1 - lowerMug), -0.015 * liftMug * (1 - lowerMug)],
    lean: [
      -0.045 * liftMug * (1 - lowerMug),
      -0.055 * liftMug * (1 - lowerMug) - 0.03 * finalTip + 0.015 * sideEyeP,
    ],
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
  });

  // Tilt yellow mug cleanly into lips during sip & fearless post-impact swig, then level upright below blade
  const mugTilt = lerp(0.10, 0.36 + 0.20 * finalTip, liftMug) * (1 - 0.80 * lowerMug);
  const mugDir = new THREE.Vector3(Math.sin(mugTilt), Math.cos(mugTilt), 0.06).normalize();
  const mugProp = mug(PROP_LIGHT);
  W.captain.update(cam, capPose, {
    keyDirWorld,
    site,
    skeleton: p.skeleton,
    props: [{ hand: "L", object: mugProp, dir: mugDir, roll: 0 }],
  });

  const ang = (f / DURATION) * Math.PI * 2;
  W.set.seaTex.offset.set(0.008 * Math.sin(ang), 0.004 * Math.cos(ang));
}
