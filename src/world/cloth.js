// A human skin as cloth, for the skin scene (src/world/skins.js; 5.6 in docs/design.md).
//
// A small Verlet cloth: tubes of particles (a trunk running up into a head, two legs, two
// arms, stitched together at the waist and the shoulders), held by springs along and round
// each tube, falling under gravity, sliding over spheres and capsules on the skeleton's bones,
// and lying on the ground. Every particle also knows where it would sit on the body if the skin
// were on (its place in its bone's frame). How far the skin is pulled on is a "hem" along the
// body, from the ankles (0) to the crown (1): everything below the hem is drawn to its place
// (with a little lag, so it settles and wobbles like flesh); everything above it hangs loose
// from the hem, folded down over the front, the empty face dangling. Pull the hem up and the
// skin slithers up over the bones; drop it and the skin slumps into a heap round the feet.
//
// All of it is worked in the skeleton's own frame (its group's local space), where the ground
// is y = 0 and "down" is −y.

import * as THREE from 'three';
import { ps1Phong } from '../render/ps1.js';

const U = 12; // particles round each ring
const GRAVITY = -2.4; // in the skeleton's frame (a skeleton is about 0.42 tall): slow, heavy, wet
const STEP = 1 / 60;
const ITER = 8;

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export class SoftSkin {
  /** @param {THREE.Group} sk  a skeleton (makeSkeleton), in its rest pose */
  constructor(sk) {
    this.sk = sk;
    const p = sk.userData;
    this.p = p;
    this.P = []; // { x, prev, bone, local, order, target }
    this.C = []; // [i, j, rest, stiffness]
    this.tubes = []; // { first, rings } for the mesh
    this.bones = new Map(); // bone → matrix into the skeleton's frame, refreshed each frame
    this.hem = 0.41; // how far up the body it's on (0 ankles … 0.41 hips … 1 crown)
    this.acc = 0;

    // the skeleton in its rest pose, for laying the skin out on it (through the same bone
    // transforms the skin is later drawn back to)
    this.allBones = [p.body, p.skull, ...p.shoulders, ...p.elbows, ...p.hips, ...p.knees];
    for (const o of this.allBones) o.rotation.set(0, 0, 0);
    this.holds = []; // { ids, at: () => Vector3 } bits of it held in his hands
    this.holdStrength = 0;
    this.refreshBones();

    // the trunk, from the hips up through the neck into the head (eyes and mouth marked dark)
    const trunk = this.tube([
      [p.body, 0.0, 0.031, 0.043, 0.42],
      [p.body, 0.035, 0.027, 0.036, 0.46],
      [p.body, 0.075, 0.032, 0.041, 0.52],
      [p.body, 0.115, 0.037, 0.046, 0.6],
      [p.body, 0.15, 0.033, 0.054, 0.68],
      [p.body, 0.172, 0.022, 0.034, 0.73],
      [p.body, 0.188, 0.014, 0.014, 0.77],
      [p.skull, -0.03, 0.022, 0.024, 0.81],
      [p.skull, -0.012, 0.035, 0.034, 0.86],
      [p.skull, 0.008, 0.038, 0.035, 0.91],
      [p.skull, 0.026, 0.032, 0.03, 0.95],
      [p.skull, 0.038, 0.018, 0.017, 0.98],
      [p.skull, 0.044, 0.004, 0.004, 1.0],
    ]);
    // the face: two empty eyes, a slack open mouth (vertex colours, on the rings facing +x)
    this.face = new Map();
    const mark = (ring, a, col) => {
      const k = Math.round((a / (Math.PI * 2)) * U + U) % U;
      this.face.set(trunk.first + ring * U + k, col);
    };
    for (const ring of [9, 10]) {
      mark(ring, 0.52, 'eye');
      mark(ring, -0.52, 'eye');
    }
    for (const a of [-0.52, 0, 0.52]) mark(8, a, 'mouth');
    mark(7, 0, 'mouth');

    // legs, hip to ankle; arms, shoulder to wrist
    const legs = [0, 1].map((i) =>
      this.tube([
        [p.hips[i], 0.0, 0.021, 0.021, 0.4],
        [p.hips[i], -0.035, 0.019, 0.019, 0.34],
        [p.hips[i], -0.07, 0.016, 0.016, 0.28],
        [p.knees[i], -0.005, 0.014, 0.014, 0.22],
        [p.knees[i], -0.04, 0.013, 0.013, 0.14],
        [p.knees[i], -0.075, 0.011, 0.011, 0.07],
        [p.knees[i], -0.098, 0.011, 0.011, 0.01],
      ]),
    );
    const arms = [0, 1].map((i) =>
      this.tube([
        [p.shoulders[i], 0.0, 0.016, 0.016, 0.7],
        [p.shoulders[i], -0.035, 0.013, 0.013, 0.72],
        [p.shoulders[i], -0.07, 0.011, 0.011, 0.74],
        [p.elbows[i], -0.01, 0.01, 0.01, 0.76],
        [p.elbows[i], -0.045, 0.009, 0.009, 0.78],
        [p.elbows[i], -0.085, 0.009, 0.009, 0.8],
      ]),
    );
    // stitched on: each leg's top to the trunk's hips, each arm's top to its shoulders
    for (const leg of legs) this.stitch(leg.first, trunk.first);
    for (const arm of arms) this.stitch(arm.first, trunk.first + 4 * U);
    // where his hands take hold of it: the shoulders of the trunk, either side
    this.shoulderRing = trunk.first + 4 * U;

    // the mesh: one geometry, its positions rewritten every frame
    const n = this.P.length;
    this.positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const base = new THREE.Color(0xe9c3b0);
    const flush = new THREE.Color(0xd8908a);
    const vein = new THREE.Color(0xb8b8d0);
    for (let i = 0; i < n; i++) {
      const c = base.clone();
      // blotches of flush and the odd blue vein: skin, not a sheet
      const h = Math.sin(i * 12.9898) * 43758.5453;
      const r = h - Math.floor(h);
      if (r < 0.18) c.lerp(flush, 0.5);
      else if (r > 0.92) c.lerp(vein, 0.45);
      const f = this.face.get(i);
      if (f === 'eye') c.set(0x0a0404);
      if (f === 'mouth') c.set(0x3a0a0a);
      c.toArray(colors, i * 3);
    }
    const index = [];
    for (const t of this.tubes) {
      for (let r = 0; r < t.rings - 1; r++) {
        for (let k = 0; k < U; k++) {
          const a = t.first + r * U + k;
          const b = t.first + r * U + ((k + 1) % U);
          const c = a + U;
          const d = b + U;
          index.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(index);
    this.geometry = geo;
    // a moist, faintly shining hide, smooth-shaded so it folds and creases softly
    this.mesh = new THREE.Mesh(
      geo,
      ps1Phong({ color: 0xffffff, vertexColors: true, specular: 0x5a3a34, shininess: 38, side: THREE.DoubleSide, flatShading: false }),
    );
    this.mesh.frustumCulled = false;
    sk.add(this.mesh);

    // let it fall and settle into its hang before it's first seen
    this.refreshBones();
    this.handAt = this.hands();
    for (const q of this.P) {
      q.x.copy(this.targetOf(q));
      q.prev.copy(q.x);
    }
    for (let i = 0; i < 150; i++) this.step();
    this.write();
  }

  /** A tube of rings: each [bone, y in the bone's frame, radius across (x), radius wide (z), order along the body]. */
  tube(rings) {
    const first = this.P.length;
    for (const [bone, y, rx, rz, order] of rings) {
      for (let k = 0; k < U; k++) {
        const a = (k / U) * Math.PI * 2;
        const local = new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz);
        const inSk = local.clone().applyMatrix4(this.bones.get(bone));
        this.P.push({ x: inSk.clone(), prev: inSk.clone(), bone, local, order, target: new THREE.Vector3() });
      }
    }
    const n = rings.length;
    for (let r = 0; r < n; r++) {
      for (let k = 0; k < U; k++) {
        const i = first + r * U + k;
        // round the ring: it can crumple (empty, it goes limp and flat) but not stretch
        this.link(i, first + r * U + ((k + 1) % U), 1, true);
        if (r < n - 1) {
          this.link(i, i + U, 1); // along the tube
          this.link(i, first + (r + 1) * U + ((k + 1) % U), 0.5, true); // shear
        }
        if (r < n - 2) this.link(i, i + 2 * U, 0.08); // soft: it folds
      }
    }
    const t = { first, rings: n };
    this.tubes.push(t);
    return t;
  }

  /** slack: it can be shorter than at rest (it only resists stretching). */
  link(i, j, stiffness, slack = false) {
    this.C.push([i, j, this.P[i].x.distanceTo(this.P[j].x), stiffness, slack]);
  }

  /** Stitch a tube's top ring to the nearest particles of another ring. */
  stitch(top, ring) {
    for (let k = 0; k < U; k++) {
      const i = top + k;
      let best = ring;
      for (let m = 0; m < U; m++) if (this.P[ring + m].x.distanceToSquared(this.P[i].x) < this.P[best].x.distanceToSquared(this.P[i].x)) best = ring + m;
      this.link(i, best, 1);
    }
  }

  refreshBones() {
    this.sk.updateMatrixWorld(true);
    const toSk = tmpM.copy(this.sk.matrixWorld).invert();
    for (const bone of this.allBones) {
      let m = this.bones.get(bone);
      if (!m) this.bones.set(bone, (m = new THREE.Matrix4()));
      m.multiplyMatrices(toSk, bone.matrixWorld);
    }
    // the bones it slides over, in the skeleton's frame
    const p = this.p;
    const at = (bone, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(this.bones.get(bone));
    this.spheres = [
      [at(p.body, 0.0, 0.01, 0), 0.03],
      [at(p.body, 0.006, 0.09, 0), 0.034],
      [at(p.body, 0.01, 0.135, 0), 0.038],
      [at(p.body, 0.01, 0.165, -0.045), 0.014],
      [at(p.body, 0.01, 0.165, 0.045), 0.014],
      [at(p.skull, 0.002, 0.002, 0), 0.034],
    ];
    this.capsules = [];
    for (let i = 0; i < 2; i++) {
      this.capsules.push([at(p.shoulders[i], 0, 0, 0), at(p.elbows[i], 0, 0, 0), 0.008]);
      this.capsules.push([at(p.elbows[i], 0, 0, 0), at(p.elbows[i], 0, -0.09, 0), 0.007]);
      this.capsules.push([at(p.hips[i], 0, 0, 0), at(p.knees[i], 0, 0, 0), 0.009]);
      this.capsules.push([at(p.knees[i], 0, 0, 0), at(p.knees[i], 0, -0.1, 0), 0.008]);
    }
  }

  targetOf(q) {
    return q.target.copy(q.local).applyMatrix4(this.bones.get(q.bone));
  }

  /** His hands holding up the skin's shoulders (strength 0 … 1: let go … held). */
  hold(strength) {
    this.holdStrength = strength;
  }

  /** Where his hands are, in the skeleton's frame. */
  hands() {
    const p = this.p;
    return p.elbows.map((e) => new THREE.Vector3(0.006, -0.09, 0).applyMatrix4(this.bones.get(e)));
  }

  /** dt: real time. hem: how far up the body it's on (see the top of this file). */
  update(dt, hem) {
    this.hem = hem;
    this.handAt = this.hands();
    this.refreshBones();
    this.acc = Math.min(this.acc + dt, STEP * 4);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step();
    }
    this.write();
  }

  step() {
    const g = GRAVITY * STEP * STEP;
    const hem = this.hem;
    for (const q of this.P) {
      // inertia (damped), and gravity
      tmp.subVectors(q.x, q.prev).multiplyScalar(0.985);
      q.prev.copy(q.x);
      q.x.add(tmp);
      q.x.y += g;
      // below the hem, drawn to its place on the body (above it, loose)
      const w = Math.min(1, Math.max(0, (hem - q.order) / 0.06));
      if (w > 0) q.x.lerp(this.targetOf(q), 0.22 * w);
    }
    // held in his hands by the shoulders (the side either way round the ring: z− and z+)
    if (this.holdStrength > 0 && this.handAt) {
      const k = 0.35 * this.holdStrength;
      for (const [side, n] of [[0, Math.round((3 * U) / 4)], [1, Math.round(U / 4)]]) {
        for (const d of [-1, 0, 1]) this.P[this.shoulderRing + ((n + d + U) % U)].x.lerp(this.handAt[side], d ? k * 0.5 : k);
      }
    }
    for (let it = 0; it < ITER; it++) {
      for (const [i, j, rest, k, slack] of this.C) {
        const a = this.P[i].x;
        const b = this.P[j].x;
        tmp.subVectors(b, a);
        const d = tmp.length() || 1e-6;
        if (slack && d < rest) continue;
        const corr = ((d - rest) / d) * 0.5 * k;
        a.addScaledVector(tmp, corr);
        b.addScaledVector(tmp, -corr);
      }
    }
    // it slides over the bones and lies on the ground
    const pad = 0.004;
    for (const q of this.P) {
      const x = q.x;
      for (const [c, r] of this.spheres) {
        tmp.subVectors(x, c);
        const d = tmp.length();
        if (d < r + pad && d > 1e-6) x.copy(c).addScaledVector(tmp, (r + pad) / d);
      }
      for (const [a, b, r] of this.capsules) {
        tmp2.subVectors(b, a);
        const t = Math.max(0, Math.min(1, tmp.subVectors(x, a).dot(tmp2) / tmp2.lengthSq()));
        const c = tmp2.multiplyScalar(t).add(a);
        tmp.subVectors(x, c);
        const d = tmp.length();
        if (d < r + pad && d > 1e-6) x.copy(c).addScaledVector(tmp, (r + pad) / d);
      }
      if (x.y < 0.003) {
        x.y = 0.003;
        // and drags on it
        q.prev.x += (x.x - q.prev.x) * 0.5;
        q.prev.z += (x.z - q.prev.z) * 0.5;
      }
    }
  }

  write() {
    const a = this.positions;
    for (let i = 0; i < this.P.length; i++) {
      const x = this.P[i].x;
      a[i * 3] = x.x;
      a[i * 3 + 1] = x.y;
      a[i * 3 + 2] = x.z;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
  }
}

const tmpM = new THREE.Matrix4();
