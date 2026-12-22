// THE CAST — Pure cartoon-shorts-kit Style3 & Face definitions (references/character_sheet.md §1-§9).
// Full 4-pirate 15-joint 3D IK ensemble for the 60-second Bahasa Indonesia short (and 2-pirate Hook):
//  1. CAPTAIN_STYLE       : 3D straw hat, open red vest, yellow sash, brass buttons, stitch scar, golden mug
//  2. SWORDSMAN_STYLE     : 3D spiky emerald hair + 6 tufts, slash scar, swaying gold earring, emerald tunic, katana
//  3. QUARTERMASTER_STYLE : 3D navy tricorn hat with gold trim, navy admiral coat, mustache, brass spyglass
//  4. COOK_STYLE          : 3D crimson polka-dot bandana, blue/white striped shirt, canvas apron, frying pan / wooden spoon
import type { Style3 } from "./character/build";
import type { Face } from "./character/skeleton";

const SKIN = "#FBF6F1";
const INNER = "#F8F1E7";
const LILAC_SHADE: [number, number, number] = [0.90, 0.88, 0.95];

const BASE = {
  stripeA: "#E54826",
  stripeB: "#F9F0E7",
  bandana: "#E13525",
  dots: "#FBEDE6",
  skin: SKIN,
  skinShade: LILAC_SHADE,
};

export const CAPTAIN_STYLE: Style3 = {
  ...BASE,
  width: 1.04,
  seed: 17,
  clothes: [
    { t: "plain", color: "#2856B6" },
    { t: "band", s0: 0.30, s1: 1.28, color: "#E3352B" },
    { t: "open", s0: 0.44, s1: 1.28, a0: 0.08, a1: 0.28, inner: INNER },
    { t: "buttons", ang: 0.38, s0: 0.60, s1: 0.88, n: 2, r: 0.036, color: "#F2B92E" },
    { t: "band", s0: 0.28, s1: 0.45, color: "#F2B92E" },
    { t: "tail", ang: 0.58, s0: 0.07, s1: 0.31, width: 0.13, color: "#F2B92E" },
  ],
  hat: { t: "straw", color: "#F2C13A", band: "#E3352B" },
  hair: { color: "#28202A", theta: 0.92, spikes: 6, amp: 0.13 },
  mark: { t: "scar", side: 1 },
};

export const CAP_FACES = {
  cockySip: {
    eyes: "moon", lid: 0.56, eyeLook: 0.15, mouth: "smirk", mouthTilt: -0.18, mouthScale: 1.32,
    brows: { ang: 0.06, height: 0.045, asym: 0.032 }, eyesY: 0.02,
  } as Face,
  calmHold: {
    eyes: "moon", lid: 0.44, eyeLook: 0.25, mouth: "smirk", mouthTilt: -0.14, mouthScale: 1.22,
    brows: { ang: -0.05, height: 0.028, asym: 0.026 }, eyesY: 0.02,
  } as Face,
  gulp: {
    eyes: "moon", lid: 0.34, eyeLook: 0.65, mouth: "line", mouthTilt: -0.04, mouthScale: 0.72,
    brows: { ang: -0.04, height: 0.032, asym: 0.022 }, eyesY: 0.025,
  } as Face,
  sideEye: {
    eyes: "moon", lid: 0.42, eyeLook: 1.0, mouth: "smirk", mouthTilt: -0.16, mouthScale: 1.30,
    brows: { ang: -0.08, height: 0.026, asym: 0.032 }, eyesY: 0.022,
  } as Face,
  speak: {
    eyes: "moon", lid: 0.48, eyeLook: 0.0, mouth: "teeth", mouthOpen: 0.65,
    brows: { ang: 0.04, height: 0.035, asym: 0.025 }, eyesY: 0.02,
  } as Face,
  dizzy: {
    eyes: "O", mouth: "wavy", mouthScale: 1.12,
    brows: { ang: 0.22, height: 0.055 }, eyesY: 0.025,
  } as Face,
  triumph: {
    eyes: "arc", mouth: "smile", mouthScale: 1.15,
    brows: { ang: 0.12, height: 0.04 }, eyesY: 0.02,
  } as Face,
};

export const SWORDSMAN_STYLE: Style3 = {
  ...BASE,
  width: 1.08,
  size: 1.05,
  seed: 29,
  clothes: [
    { t: "plain", color: "#1C3829" },
    { t: "band", s0: 0.26, s1: 1.28, color: "#1F7A4C" },
    { t: "open", s0: 0.48, s1: 1.28, a0: 0.04, a1: 0.24, inner: INNER },
    { t: "band", s0: 0.27, s1: 0.48, color: "#B82548" },
    { t: "tail", ang: -0.68, s0: 0.06, s1: 0.30, width: 0.12, color: "#B82548" },
  ],
  hat: null,
  hair: { color: "#34A853", theta: 0.86, spikes: 7, amp: 0.13, tufts: 6, vol: 0.024 },
  mark: { t: "slash", side: 1 },
  earring: { side: -1, color: "#F2B92E" },
};

export const SW_FACES = {
  cold: {
    eyes: "moon", lid: 0.30, eyeLook: -0.40, mouth: "line", mouthTilt: 0.08, mouthScale: 1.04,
    brows: { ang: -0.34, height: -0.024 }, eyesY: 0.022,
  } as Face,
  slash: {
    eyes: "moon", lid: 0.24, eyeLook: -0.55, mouth: "line", mouthTilt: 0.10, mouthScale: 1.12,
    brows: { ang: -0.42, height: -0.032 }, eyesY: 0.024,
  } as Face,
  intimidate: {
    eyes: "moon", lid: 0.22, eyeLook: -0.75, mouth: "line", mouthTilt: 0.11, mouthScale: 1.08,
    brows: { ang: -0.44, height: -0.034 }, eyesY: 0.024,
  } as Face,
  skeptic: {
    eyes: "moon", lid: 0.38, eyeLook: -0.20, mouth: "smirk", mouthTilt: 0.10, mouthScale: 0.95,
    brows: { ang: -0.22, height: -0.01 }, eyesY: 0.022,
  } as Face,
  sick: {
    eyes: "chevron", mouth: "wavy", mouthScale: 1.18,
    brows: { ang: 0.24, height: 0.05 }, eyesY: 0.026,
  } as Face,
};

/** QUARTERMASTER / JURU MUDI (Skeptic / Peragu):
 *  3D navy tricorn hat with gold trim, navy admiral coat, gold buttons, crimson sash, handlebar mustache, brass spyglass. */
export const QUARTERMASTER_STYLE: Style3 = {
  ...BASE,
  width: 1.06,
  size: 1.03,
  seed: 41,
  clothes: [
    { t: "plain", color: "#232A42" },
    { t: "open", s0: 0.42, s1: 1.28, a0: 0.08, a1: 0.28, inner: "#F5EEE4" },
    { t: "buttons", ang: 0.36, s0: 0.56, s1: 0.96, n: 3, r: 0.034, color: "#F2B92E" },
    { t: "buttons", ang: -0.36, s0: 0.56, s1: 0.96, n: 3, r: 0.034, color: "#F2B92E" },
    { t: "band", s0: 0.26, s1: 0.43, color: "#C9303E" },
    { t: "tail", ang: 0.62, s0: 0.06, s1: 0.28, width: 0.11, color: "#C9303E" },
  ],
  hat: { t: "tricorn", color: "#232A42", trim: "#F2B92E" },
  hair: { color: "#3A2628", theta: 0.95, spikes: 4, amp: 0.08 },
  mark: { t: "mustache" },
};

export const QM_FACES = {
  skeptic: {
    eyes: "moon", lid: 0.40, eyeLook: -0.35, mouth: "line", mouthTilt: 0.08, mouthScale: 0.95,
    brows: { ang: -0.24, height: -0.012, asym: -0.025 }, eyesY: 0.02,
  } as Face,
  mockLaugh: {
    eyes: "arc", mouth: "laugh", mouthOpen: 0.92,
    brows: { ang: 0.18, height: 0.045 }, eyesY: 0.02,
  } as Face,
  smugWin: {
    eyes: "moon", lid: 0.48, eyeLook: -0.45, mouth: "teeth", mouthOpen: 0.72,
    brows: { ang: -0.14, height: 0.02, asym: 0.025 }, eyesY: 0.02,
  } as Face,
  stomachShock: {
    eyes: "chevron", mouth: "wavy", mouthScale: 1.24,
    brows: { ang: 0.26, height: 0.055 }, eyesY: 0.026,
  } as Face,
  sick: {
    eyes: "blank", mouth: "wavy", mouthScale: 1.15,
    brows: { ang: 0.22, height: 0.048 }, eyesY: 0.026,
  } as Face,
};

/** SHIP COOK / JURU MASAK (Fresh-water drinker):
 *  3D volumetric crimson polka-dot bandana, blue-and-white striped shirt, warm canvas apron, iron frying pan / wooden spoon. */
export const COOK_STYLE: Style3 = {
  ...BASE,
  bandana: "#D93829",
  dots: "#FFF2E6",
  width: 1.02,
  size: 0.96,
  seed: 53,
  clothes: [
    { t: "stripes", a: "#2B5B9E", b: "#F7F1E8" },
    { t: "panel", s0: 0.06, s1: 0.64, a: 0.68, color: "#A26B3C" },
    { t: "band", s0: 0.58, s1: 0.67, color: "#7B4A26" },
  ],
  // hat omitted -> build.ts automatically renders the 3D knotted polka-dot pirate bandana!
};

export const COOK_FACES = {
  worried: {
    eyes: "O", mouth: "o", mouthOpen: 0.55,
    brows: { ang: 0.20, height: 0.048 }, eyesY: 0.022,
  } as Face,
  cheer: {
    eyes: "arc", mouth: "smile", mouthScale: 1.12,
    brows: { ang: 0.12, height: 0.04 }, eyesY: 0.02,
  } as Face,
  smug: {
    eyes: "moon", lid: 0.52, eyeLook: 0.35, mouth: "smile", mouthScale: 0.92,
    brows: { ang: 0.06, height: 0.025 }, eyesY: 0.02,
  } as Face,
  sick: {
    eyes: "blank", mouth: "wavy", mouthScale: 1.20,
    brows: { ang: 0.26, height: 0.055 }, eyesY: 0.026,
  } as Face,
};
