// THE CAST — Pure cartoon-shorts-kit Style3 & Face definitions (references/character_sheet.md §1-§9).
// Updated for NOTES.md #6 (tense cinematic hook: cocky smirk + ice-cold side-eye for Captain;
// cold/intimidating serious gaze with NO laugh for Swordsman).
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

/** CAPTAIN (Protagonist, left):
 *  3D painted straw hat with crimson band over spiky dark fringe, open crimson pirate vest over light shirt,
 *  cobalt shorts base, golden sash with hanging side tail & brass buttons, curved stitch mark under left eye. */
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

/** Captain face repertoire (NOTES.md #6):
 *  - cockySip: relaxed/cocky raised brow + crooked smirk while lifting yellow mug to lips (0.0-1.0s)
 *  - calmHold: ice-cold unbothered gaze as katana stops under chin — ZERO panic or flinch (1.0-2.2s)
 *  - gulp: deliberate throat swallow mid-beat (2.2-2.6s)
 *  - sideEye: sharp side-glance right toward Swordsman (eyeLook = +1.0), cool cocky smirk (2.6-4.0s hold) */
export const CAP_FACES = {
  cockySip: {
    eyes: "moon",
    lid: 0.56,
    eyeLook: 0.15,
    mouth: "smirk",
    mouthTilt: -0.18,
    mouthScale: 1.32,
    brows: { ang: 0.06, height: 0.045, asym: 0.032 },
    eyesY: 0.02,
  } as Face,
  calmHold: {
    eyes: "moon",
    lid: 0.44,
    eyeLook: 0.25,
    mouth: "smirk",
    mouthTilt: -0.14,
    mouthScale: 1.22,
    brows: { ang: -0.05, height: 0.028, asym: 0.026 },
    eyesY: 0.02,
  } as Face,
  gulp: {
    eyes: "moon",
    lid: 0.34,
    eyeLook: 0.65,
    mouth: "line",
    mouthTilt: -0.04,
    mouthScale: 0.72,
    brows: { ang: -0.04, height: 0.032, asym: 0.022 },
    eyesY: 0.025,
  } as Face,
  sideEye: {
    eyes: "moon",
    lid: 0.42,
    eyeLook: 1.0,
    mouth: "smirk",
    mouthTilt: -0.16,
    mouthScale: 1.30,
    brows: { ang: -0.08, height: 0.026, asym: 0.032 },
    eyesY: 0.022,
  } as Face,
};

/** SWORDSMAN (Crewmate, right):
 *  3D volumetric spiky emerald hair with crown tufts, closed slash-scar left eye, swaying gold hoop earring,
 *  open emerald tunic over light collar, wide crimson waist Haramaki sash & hanging tie. */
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

/** Swordsman face repertoire (NOTES.md #6): strictly cold, sharp, and intimidating — laugh REMOVED! */
export const SW_FACES = {
  cold: {
    eyes: "moon",
    lid: 0.30,
    eyeLook: -0.40,
    mouth: "line",
    mouthTilt: 0.08,
    mouthScale: 1.04,
    brows: { ang: -0.34, height: -0.024 },
    eyesY: 0.022,
  } as Face,
  slash: {
    eyes: "moon",
    lid: 0.24,
    eyeLook: -0.55,
    mouth: "line",
    mouthTilt: 0.10,
    mouthScale: 1.12,
    brows: { ang: -0.42, height: -0.032 },
    eyesY: 0.024,
  } as Face,
  intimidate: {
    eyes: "moon",
    lid: 0.22,
    eyeLook: -0.75,
    mouth: "line",
    mouthTilt: 0.11,
    mouthScale: 1.08,
    brows: { ang: -0.44, height: -0.034 },
    eyesY: 0.024,
  } as Face,
};
