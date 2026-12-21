// RiggedPuppet — Bridges cartoon-shorts-kit's 15-joint 3D two-bone IK character builder (in D units, 1 D = 0.5 m)
// into our Three.js / Remotion stage (in metres), while keeping full compatibility with checks/collisions.ts,
// checks/rig_contacts.ts, and live Remotion Studio skeleton debug overlays.
import * as THREE from "three";
import { buildCharacter, disposeCharacter, type Env, type Style3 } from "./character/build";
import { addSkeletonOverlay } from "./character/debug";
import { applySiteLight, type SiteLight } from "./character/paint";
import { DIM, local, type Face, type Joints, type Pose3, type V3 } from "./character/skeleton";

/** 1 D (head skin width) = 0.5 m: standing character ~3.3 D = 1.65 m (references/character_sheet.md §1). */
export const D_SCALE = 0.5;
export const m2D = (m: number) => m / D_SCALE;

export type StanceOpts = {
  turn: number;               // body turn in radians (0 = +z towards camera)
  weight?: 1 | -1;            // asymmetric weight shift (+1 = right leg, -1 = left leg; never symmetric coat-hanger!)
  open?: number;              // extra free-foot spread in D
  hipDrop?: number;           // knee-bend crouch in D (0 = standing 1.21 D; >0 bends real IK knees while feet stay planted!)
  hipShift?: [number, number];// lateral/forward hip sway in D (ankles stay locked on deck!)
  lean?: [number, number];    // torso lean (world x, z) in radians
  bend?: [number, number];    // quadratic spine curve in D
  head?: Pose3["head"];
  handR: V3;                  // right hand target relative to hips (right, up, front in D)
  handL: V3;                  // left hand target relative to hips (right, up, front in D)
  handRAt?: V3;               // optional absolute local-D target
  handLAt?: V3;
  elbowR?: V3;
  elbowL?: V3;
  face: Face;
};

const FREE_TOE = 0.42;
const FREE_TOE_LIFT = DIM.foot * Math.sin(FREE_TOE);

/** Asymmetric planted-foot stance in local D space (origin [0,0,0] at actor.group):
 *  support ankle sits at y = 0.034 D (stroke radius above deck), free foot opens forward resting on its curved hook toe. */
export function makeStance(o: StanceOpts): Pose3 {
  const g = o.turn;
  const w = o.weight ?? 1;
  const shift = o.hipShift ?? [0, 0];
  const hips = local([0, 1.21 - (o.hipDrop ?? 0), 0], g, 0.10 * w + shift[0], 0, shift[1]);
  const floor: V3 = [0, 0.034, 0];

  const support = { p: local(floor, g, 0.28 * w, 0, -0.02), heading: g - 0.52 * w, toe: 0 };
  const free = {
    p: local(floor, g, -(0.34 + (o.open ?? 0)) * w, FREE_TOE_LIFT, 0.22),
    heading: g + 0.52 * w,
    toe: FREE_TOE,
  };
  const dl = (right: number, up: number, front: number): V3 => local([0, 0, 0], g, right, up, front);
  const kneeA = dl(0.85 * w, 0, 0.48);
  const kneeB = dl(-0.28 * w, 0, 0.95);

  return {
    hips,
    turn: g,
    lean: o.lean,
    bend: o.bend,
    head: o.head,
    footR: w > 0 ? support : free,
    footL: w > 0 ? free : support,
    kneePoleR: w > 0 ? kneeA : kneeB,
    kneePoleL: w > 0 ? kneeB : kneeA,
    handR: o.handRAt ?? local(hips, g, ...o.handR),
    handL: o.handLAt ?? local(hips, g, ...o.handL),
    elbowPoleR: o.elbowR ?? dl(0.95, -0.25, -0.35),
    elbowPoleL: o.elbowL ?? dl(-0.95, -0.25, -0.35),
    face: o.face,
  };
}

export type HandAttachment = {
  hand: "L" | "R";
  object: THREE.Object3D;   // built in D units (e.g. katana(light) or mug(light) from character/props3.ts)
  /** Direction the prop's +Y axis points in local D space (if omitted, points upright or along forearm). */
  dir?: THREE.Vector3;
  roll?: number;
};

export class RiggedPuppet {
  /** Metre-scale outer group placed at (x, 0, z) on the stage: keeps checks/collisions.ts matrix math 1:1! */
  readonly group = new THREE.Group();
  /** D-scale inner group (1 D = 0.5 m) holding the rebuilt character mesh hierarchy each frame. */
  readonly rigRoot = new THREE.Group();
  readonly H: number;
  readonly halfWidth: number;

  private currentBuilt: THREE.Group | null = null;
  private currentHands: THREE.Mesh[] = [];
  private currentJoints: Joints | null = null;

  constructor(public readonly style: Style3) {
    const sz = style.size ?? 1;
    this.H = 3.28 * D_SCALE * sz;
    this.halfWidth = DIM.rmax * (style.width ?? 1) * D_SCALE * sz;
    this.rigRoot.scale.setScalar(D_SCALE);
    this.group.add(this.rigRoot);
  }

  get handMeshes(): THREE.Mesh[] {
    return this.currentHands;
  }

  get joints(): Joints | null {
    return this.currentJoints;
  }

  /** World position [x, y, z] in metres of any solved joint (for checks/rig_contacts.ts). */
  jointWorld(pick: (jt: Joints) => THREE.Vector3): [number, number, number] {
    this.group.updateMatrixWorld(true);
    if (!this.currentJoints) return [this.group.position.x, 0, this.group.position.z];
    const p = pick(this.currentJoints).clone();
    if (this.currentBuilt) p.applyMatrix4(this.currentBuilt.matrixWorld);
    else p.applyMatrix4(this.rigRoot.matrixWorld);
    return [p.x, p.y, p.z];
  }

  /** Rebuilds the character for the current frame's Pose3 (pure function of frame). */
  update(
    camera: THREE.Camera,
    pose: Pose3,
    o: {
      keyDirWorld?: THREE.Vector3;
      site?: SiteLight;
      skeleton?: boolean;
      props?: HandAttachment[];
    } = {},
  ) {
    this.group.updateMatrixWorld(true);
    const camWorld = camera.getWorldPosition(new THREE.Vector3());
    const camD = this.rigRoot.worldToLocal(camWorld.clone());

    const keyW = (o.keyDirWorld ?? new THREE.Vector3(0.55, 0.42, 0.72)).clone().normalize();
    const qInv = this.rigRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const keyD = keyW.applyQuaternion(qInv).normalize();

    const env: Env = {
      cam: [camD.x, camD.y, camD.z],
      light: [keyD.x, keyD.y, keyD.z],
      ground: 0,
      shadow: "#3A221A",
      shadowStrength: 0.38,
      shadowLength: 1.25,
      site: o.site,
    };

    if (this.currentBuilt) {
      this.rigRoot.remove(this.currentBuilt);
      disposeCharacter(this.currentBuilt);
      this.currentBuilt = null;
    }

    const built = buildCharacter(pose, this.style, env);
    if (o.skeleton) addSkeletonOverlay(built);

    const jt = built.userData.joints as Joints;
    this.currentJoints = jt;
    this.currentHands = (built.userData.handMeshes as THREE.Mesh[]) ?? [];

    // Attach 3D hand props right onto the dark ball hands (sheet §5: ball rests on the handle/grip!)
    for (const att of o.props ?? []) {
      const handPos = att.hand === "R" ? jt.handR : jt.handL;
      const holder = new THREE.Group();
      holder.position.copy(handPos);
      if (att.dir) {
        const d = att.dir.clone().normalize();
        holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      }
      if (att.roll) holder.rotateY(att.roll);
      holder.add(att.object);
      applySiteLight(att.object, o.site);
      built.add(holder);
    }

    this.rigRoot.add(built);
    this.currentBuilt = built;
    this.group.updateMatrixWorld(true);
  }
}
