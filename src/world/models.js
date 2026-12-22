// Low-poly meshes for the box, lock, egg, straw and the stranger.
// Sizes are in metres-ish world units. The box sits on the ground at the origin.

import * as THREE from 'three';
import { ps1Lambert, ps1Basic, ps1Phong } from '../render/ps1.js';
import { tuning } from '../tuning.js';
import {
  woodTexture,
  innerWoodTexture,
  rustTexture,
  eggTexture,
  strawTexture,
  crackedEggTexture,
  yolkTexture,
  gooTexture,
  bandageTexture,
  robeTexture,
  handTexture,
  faceTexture,
  bruegelFaceTexture,
  flameTexture,
  pageTexture,
  ballTexture,
  puffTexture,
  rng,
} from '../render/textures.js';

/** The straw bed is a shallow bowl: this high in the middle, rising by `rise` at the walls. */
export const NEST = { centre: 0.09, rise: 0.045 };

export const BOX = {
  w: 1.2, // x
  d: 0.8, // z
  h: 0.5, // y, top of the walls
  wall: 0.05,
  lid: 0.07, // lid thickness
};

const mat = {};
function materials() {
  if (mat.wood) return mat;
  mat.wood = ps1Lambert({ map: woodTexture() });
  mat.inner = ps1Lambert({ map: innerWoodTexture() });
  mat.rust = ps1Phong({ map: rustTexture(), specular: 0x4a545e, shininess: 22 }); // iron, with a cold glint
  mat.egg = ps1Lambert({ map: eggTexture(), flatShading: false, emissive: new THREE.Color(0x000000) });
  mat.straw = ps1Lambert({ map: strawTexture(), side: THREE.DoubleSide });
  mat.strand = ps1Lambert({ color: 0xffffff });
  mat.robe = ps1Lambert({ map: robeTexture() });
  mat.face = ps1Lambert({ map: faceTexture(), flatShading: false });
  // (the face texture is projected flat onto the front of the head: see makeBoschHeadGeometry)
  mat.hat = ps1Lambert({ color: 0x1c1614 });
  mat.cap = ps1Lambert({ color: 0xd2cabe }); // pale, like the cap in the portrait
  mat.hand = ps1Lambert({ map: handTexture(), color: 0xffffff, flatShading: false });
  mat.button = ps1Lambert({ color: 0xc8beac });
  mat.seam = ps1Basic({ color: 0x120a0c });
  mat.cuff = ps1Lambert({ map: robeTexture(), color: 0x8a7a78, side: THREE.DoubleSide });
  mat.hair = ps1Lambert({ color: 0x6e6862 });
  mat.shadow = ps1Basic({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false });
  return mat;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

/**
 * The box without its lid. Returns { base, walls }: the base (bottom, inner floor,
 * shadow) and four wall groups, each built around its own centre so it can fall.
 * The iron corner bands belong to the front and back walls; the staple to the front.
 */
export function makeBoxBody() {
  const m = materials();
  const { w, d, h, wall } = BOX;
  const base = new THREE.Group();
  base.add(box(w, wall, d, m.wood, 0, wall / 2, 0)); // bottom
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * wall, d - 2 * wall), m.inner);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = wall + 0.002;
  base.add(inner);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 10), m.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1, 0.72, 1);
  shadow.position.y = 0.004;
  base.add(shadow);

  const wallGroup = (name, size, centre) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...centre);
    g.add(box(...size, m.wood));
    g.userData.size = size;
    return g;
  };
  const walls = {
    front: wallGroup('front', [w, h, wall], [0, h / 2, d / 2 - wall / 2]),
    back: wallGroup('back', [w, h, wall], [0, h / 2, -d / 2 + wall / 2]),
    left: wallGroup('left', [wall, h, d - 2 * wall], [-w / 2 + wall / 2, h / 2, 0]),
    right: wallGroup('right', [wall, h, d - 2 * wall], [w / 2 - wall / 2, h / 2, 0]),
  };
  for (const g of [walls.front, walls.back]) {
    for (const sx of [-1, 1]) g.add(box(0.07, h + 0.01, 0.07, m.rust, sx * (w / 2 - 0.025), 0.005, 0));
  }
  walls.front.add(box(0.05, 0.05, 0.03, m.rust, 0, h / 2 - 0.04, wall / 2 + 0.012)); // staple for the lock
  return { base, walls };
}

/** The lid, built around its own centre, with the hasp strap at the front. */
export function makeLid() {
  const m = materials();
  const { w, d, lid } = BOX;
  const g = new THREE.Group();
  g.add(box(w + 0.02, lid, d + 0.02, m.wood));
  g.add(box(w + 0.03, lid + 0.01, 0.06, m.rust, 0, 0, d / 2 - 0.05)); // front iron band
  g.add(box(w + 0.03, lid + 0.01, 0.06, m.rust, 0, 0, -d / 2 + 0.05)); // back iron band
  g.add(box(0.07, 0.13, 0.012, m.rust, 0, -0.05, d / 2 + 0.018)); // hasp strap
  return g;
}

/** A padlock. Origin at the centre of its body. */
export function makeLock() {
  const m = materials();
  const g = new THREE.Group();
  g.add(box(0.13, 0.12, 0.05, m.rust));
  const keyhole = box(0.016, 0.035, 0.01, ps1Basic({ color: 0x0a0604 }), 0, -0.015, 0.026);
  g.add(keyhole);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 4, 8, Math.PI), m.rust);
  shackle.position.y = 0.055;
  g.add(shackle);
  g.userData.shackle = shackle;
  return g;
}

/** The egg, long axis along x, origin at its centre. */
export function makeEgg() {
  const m = materials();
  const L = 0.17; // half length
  const R = 0.12; // max radius
  const pts = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = -L + 2 * L * t;
    const u = y / L;
    const r = R * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.24 * u) * (u > 0 ? 1 - 0.18 * u * u : 1); // (the big end round, the point drawn out: 5.4)
    pts.push(new THREE.Vector2(Math.max(0.0001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateZ(Math.PI / 2);
  const egg = new THREE.Mesh(geo, m.egg);
  egg.userData.radius = R;
  return egg;
}

/** The straw bed: a bowl-shaped mat plus loose strands. Returns a group. */
export function makeStraw() {
  const m = materials();
  const { w, d, wall } = BOX;
  const g = new THREE.Group();
  const iw = w - 2 * wall - 0.01;
  const id = d - 2 * wall - 0.01;

  const bed = new THREE.PlaneGeometry(iw, id, 8, 6);
  bed.rotateX(-Math.PI / 2);
  const p = bed.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (iw / 2);
    const z = p.getZ(i) / (id / 2);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    p.setY(i, NEST.centre + NEST.rise * edge * edge);
  }
  bed.computeVertexNormals();
  g.add(new THREE.Mesh(bed, m.straw));
  g.userData.bed = bed; // also the physics shape of the nest

  // loose strands as thin instanced sticks
  const count = 90; // the lining; most of the straw is loose tufts (makeTuft)
  const stick = new THREE.BoxGeometry(0.012, 0.006, 0.16);
  const strands = new THREE.InstancedMesh(stick, m.strand, count);
  const r = rng(31);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const shades = [0xc9a44a, 0xa8842f, 0xe0c06a, 0x8a6a26, 0xb89540];
  for (let i = 0; i < count; i++) {
    // more strands near the walls, a hollow in the middle for the egg
    let x;
    let z;
    do {
      x = (r() * 2 - 1) * (iw / 2 - 0.04);
      z = (r() * 2 - 1) * (id / 2 - 0.04);
    } while (Math.hypot(x / 0.24, z / 0.18) < 1 && r() > 0.15);
    const edge = Math.max(Math.abs(x / (iw / 2)), Math.abs(z / (id / 2)));
    dummy.position.set(x, NEST.centre + 0.01 + NEST.rise * edge * edge + r() * 0.04, z);
    dummy.rotation.set((r() - 0.5) * 0.9, r() * Math.PI, (r() - 0.5) * 0.5);
    dummy.updateMatrix();
    strands.setMatrixAt(i, dummy.matrix);
    strands.setColorAt(i, color.setHex(shades[Math.floor(r() * shades.length)]));
  }
  g.add(strands);
  return g;
}

/** The stranger: a robed, hatted figure. Origin at his feet. */
export function makeStranger() {
  const m = materials();
  const g = new THREE.Group();
  // a long coat, turned on a lathe from hem to collar: wide skirts, a narrow waist,
  // a full chest and sloping shoulders, flattened front to back
  const profile = [
    [0.42, 0.0],
    [0.4, 0.15],
    [0.34, 0.45],
    [0.27, 0.8],
    [0.215, 1.0],
    [0.225, 1.12],
    [0.245, 1.24],
    [0.24, 1.32],
    [0.19, 1.39],
    [0.11, 1.43],
    [0.075, 1.45],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const coat = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), m.robe);
  coat.scale.set(1.05, 1, 0.74);
  g.add(coat);
  // rounded shoulders
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), m.robe);
    shoulder.position.set(sx * 0.225, 1.31, 0);
    shoulder.scale.set(1, 0.8, 0.95);
    g.add(shoulder);
  }
  // the coat buttons down the front, like the portrait's, with a dark seam
  const radiusAt = (y) => {
    for (let i = 1; i < profile.length; i++) {
      if (y <= profile[i].y) {
        const a = profile[i - 1];
        const b = profile[i];
        return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
      }
    }
    return profile[profile.length - 1].x;
  };
  for (let i = 0; i < 7; i++) {
    const y = 1.38 - i * 0.07;
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 4), m.button);
    button.position.set(0, y, radiusAt(y) * 0.74 + 0.006);
    g.add(button);
  }
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1.0, 0.004), m.seam);
  seam.position.set(0.018, 0.92, 0.0);
  seam.rotation.x = 0; // placed on the surface below
  g.add(seam);
  seam.userData.follow = radiusAt;
  // a sculpted head wearing the face from the Recueil d'Arras portrait of Bosch
  const head = new THREE.Mesh(makeBoschHeadGeometry(), m.face);
  head.position.y = 1.63;
  g.add(head);
  // grey hair to the collar, in soft waves at the sides and back
  for (const [x, y, z, sc] of [
    [-0.115, 1.58, -0.01, 0.06],
    [0.115, 1.58, -0.01, 0.06],
    [-0.1, 1.51, -0.03, 0.055],
    [0.1, 1.51, -0.03, 0.055],
    [-0.06, 1.55, -0.1, 0.07],
    [0.06, 1.55, -0.1, 0.07],
    [0, 1.6, -0.11, 0.08],
  ]) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), m.hair);
    lock.position.set(x, y, z);
    lock.scale.set(sc * 0.8, sc * 1.3, sc);
    g.add(lock);
  }
  // a neck and a high, stand-up collar like the portrait's coat
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6), m.hand);
  neck.position.y = 1.47;
  g.add(neck);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.07, 8, 1, true), m.robe);
  collar.position.y = 1.45;
  g.add(collar);
  // his soft cap: fitted to the head, a little nub on top, the brim rolled up at the sides
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m.cap);
  cap.scale.set(0.95, 0.85, 0.98);
  cap.position.y = 1.755;
  cap.rotation.z = 0.06;
  g.add(cap);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.016, 4, 12), m.cap);
  brim.rotation.x = Math.PI / 2;
  brim.scale.set(1, 1.05, 1);
  brim.position.y = 1.757;
  g.add(brim);
  const nub = new THREE.Mesh(new THREE.SphereGeometry(0.011, 4, 3), m.cap);
  nub.position.set(0.008, 1.88, 0);
  g.add(nub);
  for (const sx of [-1, 1]) {
    const tab = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 5), m.cap);
    tab.rotation.z = Math.PI / 2 + sx * 0.25;
    tab.position.set(sx * 0.15, 1.77 + (sx > 0 ? -0.008 : 0.01), 0.04);
    g.add(tab);
  }
  // arms held out in front, palms up, offering: sleeves bend at the elbow and widen
  // into turned-back cuffs, and old, bony hands come out of them
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Vector3(sx * 0.24, 1.3, 0.0);
    const elbow = new THREE.Vector3(sx * 0.28, 1.04, 0.1);
    const wrist = new THREE.Vector3(sx * 0.17, 0.99, 0.36);
    g.add(limb(shoulder, elbow, 0.065, 0.06, m.robe));
    g.add(limb(elbow, wrist, 0.06, 0.07, m.robe));
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), m.robe);
    elbowJoint.position.copy(elbow);
    g.add(elbowJoint);
    const cuffEnd = wrist.clone().add(wrist.clone().sub(elbow).setLength(0.04));
    g.add(limb(wrist, cuffEnd, 0.078, 0.08, m.cuff, true));
    const hand = makeHand(sx);
    hand.scale.setScalar(1.25);
    hand.position.copy(cuffEnd);
    hand.lookAt(cuffEnd.clone().add(wrist.clone().sub(elbow)));
    hand.rotateZ(sx * -0.15);
    g.add(hand);
  }
  // put the front seam on the coat's surface
  seam.position.z = radiusAt(0.92) * 0.74 + 0.003;
  return g;
}

/** A cylinder from a to b, radius ra at a and rb at b. */
function limb(a, b, ra, rb, mat, open = false) {
  const len = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, 8, 1, open), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

/**
 * An old, bony hand, palm up and fingers loosely curled, as if offering something.
 * Points along +z (the way the forearm points); `side` is -1 left, 1 right.
 */
export function makeHand(side) {
  const m = materials();
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.075), m.hand);
  palm.position.z = 0.04;
  g.add(palm);
  // knuckles: little bumps along the back of the hand
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), m.hand);
    k.position.set(-0.026 + i * 0.0175, -0.008, 0.077);
    g.add(k);
  }
  // four fingers of three joints each, long and thin, curling up
  for (let i = 0; i < 4; i++) {
    let parent = g;
    const lengths = [0.032, 0.024, 0.018].map((l) => l * (i === 0 || i === 3 ? 0.85 : 1));
    lengths.forEach((len, k) => {
      const joint = new THREE.Group();
      if (k === 0) joint.position.set(-0.026 + i * 0.0175, 0.002, 0.077);
      else joint.position.z = lengths[k - 1];
      joint.rotation.x = -(0.25 + 0.18 * k); // curl upward, the palm facing the sky
      joint.rotation.y = (i - 1.5) * 0.06;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, len, 5), m.hand);
      seg.rotation.x = Math.PI / 2;
      seg.position.z = len / 2;
      joint.add(seg);
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 4, 3), m.hand);
      joint.add(knuckle);
      parent.add(joint);
      parent = joint;
    });
  }
  // the thumb, on the outer side (palm up, held out in front, a thumb's on the outside: `side`'s
  // side of the body), angled a little out and forward
  let parent = g;
  [0.03, 0.022].forEach((len, k) => {
    const joint = new THREE.Group();
    if (k === 0) {
      joint.position.set(side * 0.036, 0.004, 0.025);
      joint.rotation.y = side * 0.45;
    } else joint.position.z = 0.03;
    joint.rotation.x = -0.3;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0085, len, 5), m.hand);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = len / 2;
    joint.add(seg);
    parent.add(joint);
    parent = joint;
  });
  // the wrist, bony, going back into the cuff
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.04, 6), m.hand);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.z = -0.005;
  g.add(wrist);
  return g;
}

export function eggMaterial() {
  return materials().egg;
}

/** Undo charring and browning left on the shared materials by a previous run. */
export function resetMaterials() {
  const m = materials();
  m.straw.color.setRGB(1, 1, 1);
  m.strand.color.setRGB(1, 1, 1);
  m.egg.color.setRGB(1, 1, 1);
  m.egg.emissive.setRGB(0, 0, 0);
  if (m.eggCracked) {
    m.eggCracked.color.setRGB(1, 1, 1);
    m.eggCracked.emissive.setRGB(0, 0, 0);
  }
}

/** Material for the egg once its shell has hairline cracks. */
export function crackedEggMaterial() {
  const m = materials();
  if (!m.eggCracked) m.eggCracked = ps1Lambert({ map: crackedEggTexture(), flatShading: false, emissive: new THREE.Color(0x000000) });
  return m.eggCracked;
}

/** A curved piece of broken shell. */
export function makeShellShard(r) {
  const m = materials();
  const geo = new THREE.SphereGeometry(0.12, 4, 3, 0, 0.9 + r() * 0.8, 0, 0.8 + r() * 0.7);
  geo.center(); // the piece sits on its own centre, where its physics body is
  const mat = m.shellInside ?? (m.shellInside = ps1Lambert({ map: eggTexture(), side: THREE.DoubleSide }));
  return new THREE.Mesh(geo, mat);
}

/** The dead, unborn creature: a curled, glistening lump with an outsized head. */
export function makeFetus() {
  const skin = ps1Lambert({ color: 0xb08a80, flatShading: false });
  const dark = ps1Basic({ color: 0x1e0e10 });
  const vein = ps1Lambert({ color: 0x8a3a40 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), skin);
  body.scale.set(1.4, 0.8, 1);
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), skin);
  head.position.set(0.065, 0.012, 0.005);
  g.add(head);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 5, 4), dark);
  eye.position.set(0.082, 0.03, 0.03);
  g.add(eye);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.035, 4), vein);
  beak.position.set(0.11, 0.0, 0.01);
  beak.rotation.z = -Math.PI / 2 - 0.4;
  g.add(beak);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 4), skin);
  tail.position.set(-0.08, -0.005, -0.01);
  tail.rotation.z = Math.PI / 2 + 0.5;
  g.add(tail);
  for (const [x, z] of [
    [0.02, 0.04],
    [-0.025, 0.04],
  ]) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.04, 4), skin);
    limb.position.set(x, -0.025, z);
    limb.rotation.x = 1.1;
    g.add(limb);
  }
  return g;
}

/** A puddle of bloody yolk, flat on the straw. */
export function makeYolkPuddle() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 10),
    ps1Lambert({ map: yolkTexture(), transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** Charred straw texture swap: darkens every straw material toward ash. */
export function charStraw(amount) {
  const m = materials();
  const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.08, 0.06, 0.05), amount);
  m.straw.color.copy(c);
  m.strand.color.copy(c);
}

/** The box's wood going to rot: 0 sound … 1 dark, damp and mossy. */
export function rotWood(amount) {
  const m = materials();
  const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.38, 0.42, 0.28), amount);
  m.wood.color.copy(c);
  m.inner.color.copy(c);
}

/** The bedding straw greening over, as grass comes up through it. */
export function greenStraw(amount) {
  const m = materials();
  const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.45, 0.75, 0.3), amount);
  m.straw.color.copy(c);
  m.strand.color.copy(c);
}

/** A patch of moss: a few soft green blobs, lying flat in its own xy plane (face along +z). */
export function makeMoss(seed = 1, size = 0.06) {
  const r = rng(seed);
  const g = new THREE.Group();
  const greens = [0x4a6a24, 0x5a7a2c, 0x3a5a1e];
  for (let i = 0; i < 4; i++) {
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(size * (0.35 + r() * 0.4), 6),
      ps1Lambert({ color: greens[i % 3], side: THREE.DoubleSide }),
    );
    blob.position.set((r() - 0.5) * size, (r() - 0.5) * size, 0.001 * i);
    blob.scale.set(1, 0.6 + r() * 0.5, 1);
    g.add(blob);
  }
  return g;
}

/** What a rotted board leaves: a low mound under moss and grass, the length of the board along x. */
export function makeMossMound(seed = 1, length = 0.5, width = 0.1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), ps1Lambert({ color: 0x4a6a28 }));
  mound.scale.set(length, 0.05, width * 1.4);
  g.add(mound);
  const grass = ps1Lambert({ color: 0x6a9a3a });
  for (let i = 0; i < Math.round(length * 40); i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.03 + r() * 0.03, 3), grass);
    blade.position.set((r() - 0.5) * length, 0.02, (r() - 0.5) * width * 1.2);
    blade.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
    g.add(blade);
  }
  const rot = ps1Lambert({ color: 0x3a2e1c });
  for (let i = 0; i < 3; i++) {
    const stub = new THREE.Mesh(new THREE.BoxGeometry(0.05 + r() * 0.06, 0.01, 0.02), rot);
    stub.position.set((r() - 0.5) * length * 0.8, 0.015, (r() - 0.5) * width);
    stub.rotation.y = r() * 3;
    g.add(stub);
  }
  return g;
}

/** A loose tuft of straw: a clump of strands. Origin at its centre. */
export function makeTuft(seed) {
  const m = materials();
  const r = rng(seed);
  const count = 34;
  const stick = new THREE.BoxGeometry(0.012, 0.007, 0.17);
  const tuft = new THREE.InstancedMesh(stick, m.strand, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const shades = [0xe8c860, 0xd8b450, 0xf4d878, 0xc09a3a, 0xe0bc58]; // fresher than the lining
  for (let i = 0; i < count; i++) {
    dummy.position.set((r() - 0.5) * 0.11, (r() - 0.5) * 0.05, (r() - 0.5) * 0.09);
    dummy.rotation.set((r() - 0.5) * 0.8, r() * Math.PI, (r() - 0.5) * 0.6);
    dummy.updateMatrix();
    tuft.setMatrixAt(i, dummy.matrix);
    tuft.setColorAt(i, color.setHex(shades[Math.floor(r() * shades.length)]));
  }
  // Instanced meshes need a bounding sphere that covers every strand for picking.
  tuft.computeBoundingSphere();
  return tuft;
}

/** A jagged hole in the shell, with something pale glinting inside. Faces +z. */
export function makeEggHole() {
  const r = rng(71);
  const shape = new THREE.Shape();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = 0.03 + r() * 0.022;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad * 0.85;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), ps1Basic({ color: 0x0c0605 })));
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.008, 5), ps1Basic({ color: 0xd8c8a8 }));
  glint.position.set(0.008, 0.004, 0.002);
  g.add(glint);
  g.userData.glint = glint;
  return g;
}

/** Charred egg shell, for the burned egg cracking open. */
export function charredShellMaterial() {
  const m = materials();
  if (!m.charShell) m.charShell = ps1Lambert({ color: 0x1c1714, side: THREE.DoubleSide });
  return m.charShell;
}

/** Blackened little bones: a beaked skull and a few long bones. Returns an array of meshes. */
export function makeCharredBones(seed = 81) {
  const r = rng(seed);
  const bone = ps1Lambert({ color: 0x5a5048, emissive: new THREE.Color(0x1a0602) });
  const ash = ps1Lambert({ color: 0xb0a898 });
  const parts = [];
  const skull = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 4), bone);
  skull.add(cranium);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.06, 4), bone);
  beak.rotation.z = -Math.PI / 2;
  beak.position.x = 0.045;
  skull.add(beak);
  const socket = new THREE.Mesh(new THREE.SphereGeometry(0.009, 4, 3), ps1Basic({ color: 0x050302 }));
  socket.position.set(0.016, 0.01, 0.018);
  skull.add(socket);
  parts.push(skull);
  for (let i = 0; i < 6; i++) {
    const len = 0.035 + r() * 0.04;
    const b = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 4), r() > 0.7 ? ash : bone);
    shaft.rotation.z = Math.PI / 2;
    b.add(shaft);
    for (const s of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.009, 4, 3), bone);
      knob.position.x = (s * len) / 2;
      b.add(knob);
    }
    b.userData.length = len;
    parts.push(b);
  }
  return parts;
}

/** A puddle of red and white goo. */
export function makeGooPuddle() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 10),
    ps1Lambert({ map: gooTexture(), transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * The first beest: a small, naked, bird-headed imp after the hybrids in Bosch's
 * Garden of Earthly Delights. Long dark beak, round staring eyes, pale bare body,
 * thin legs with bird feet, stubby wings. Faces +x, feet at y = 0. Its parts are in
 * userData for animation.
 */
export function makeBeest() {
  const skin = ps1Lambert({ color: 0xd8b4a0, flatShading: false });
  const shin = ps1Lambert({ color: 0xc08c78 });
  const horn = ps1Lambert({ color: 0x3e2f22 });
  const white = ps1Basic({ color: 0xece4d4 });
  const black = ps1Basic({ color: 0x0a0605 });
  const g = new THREE.Group();

  const body = new THREE.Group();
  body.position.y = 0.1;
  g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), skin);
  torso.scale.set(1.15, 0.95, 0.9);
  body.add(torso);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 4), skin);
  tail.rotation.z = Math.PI / 2 + 0.5;
  tail.position.set(-0.07, 0.015, 0);
  body.add(tail);
  const wings = [];
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.025), skin);
    wing.position.set(-0.01, 0.01, s * 0.05);
    wing.rotation.set(s * 0.6, 0, -0.35);
    body.add(wing);
    wings.push(wing);
  }

  const head = new THREE.Group();
  head.position.set(0.05, 0.065, 0);
  body.add(head);
  // the neck: its own bone, from its shoulders (fixed in the body) to the back of its skull (in the
  // head), stretched between them every frame (fitNeck), so it stays joined however the head moves
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, NECK_LENGTH, 5), skin);
  body.add(neck);
  neck.userData.base = new THREE.Vector3(0.0284, 0.0274, 0); // (in the body: its shoulders)
  neck.userData.top = new THREE.Vector3(-0.0024, -0.0024, 0); // (in the head: inside its skull)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), skin);
  head.add(skull);
  // the beak: broad at its root, sunk into the face, so it grows out of it
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.0145, 0.09, 6), horn);
  beak.rotation.z = -Math.PI / 2 - 0.25;
  beak.position.set(0.07, -0.012, 0);
  head.add(beak);
  // the lining of its mouth, a nestling's bright gape: the palate under the beak, the tongue in
  // the lower half (hidden shut, seen open)
  const gapeRed = ps1Lambert({ color: 0xd8484a });
  const palate = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.08, 6), gapeRed);
  palate.position.set(0.0028, -0.004, 0); // (local +x is down, along the cone)
  palate.scale.set(0.8, 1, 0.85);
  beak.add(palate);
  // the lower half of the beak, hinged so it can open (whimpering, chewing)
  const jaw = new THREE.Group();
  jaw.position.set(0.028, -0.02, 0);
  const lower = new THREE.Mesh(new THREE.ConeGeometry(0.0105, 0.07, 6), horn);
  lower.rotation.z = -Math.PI / 2 - 0.3;
  lower.position.set(0.034, -0.008, 0);
  jaw.add(lower);
  const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.058, 6), gapeRed);
  tongue.position.set(-0.0055, -0.005, 0); // (local -x is up, into the mouth)
  tongue.scale.set(0.55, 1, 1.15); // (flat and broad: the floor of its mouth)
  lower.add(tongue);
  head.add(jaw);
  // the soft corners of its mouth, pale, joining beak to face (they stretch as it opens)
  const flange = ps1Lambert({ color: 0xf0d8a0 });
  const gapes = [];
  for (const s of [-1, 1]) {
    const corner = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), flange);
    corner.position.set(0.029, -0.019, s * 0.0128);
    corner.scale.set(1.25, 0.7, 0.5);
    corner.userData.baseScale = corner.scale.clone();
    head.add(corner);
    gapes.push(corner);
  }
  const eyes = [];
  const pupils = [];
  const fine = { fine: tuning.render.faceSnap };
  const eyeWhite = ps1Basic({ color: 0xf2ebdc }, fine);
  const pupilMat = ps1Basic({ color: 0x0a0605 }, fine);
  const glintMat = ps1Basic({ color: 0xffffff }, fine);
  const lidMat = ps1Lambert({ color: 0xd8b4a0, flatShading: false }, fine); // (its skin's colour, kept in step: session.js)
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.018, 0.012, s * 0.0255);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeWhite);
    eye.add(ball);
    // the pupil: a dark disc on the eye's surface, turned (aim) to look about
    const aim = new THREE.Group();
    eye.add(aim);
    const holder = new THREE.Group();
    aim.add(holder);
    const pupilGeo = new THREE.SphereGeometry(0.0068, 10, 6);
    pupilGeo.scale(1, 1, 0.4);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.userData.home = pupil.position.clone();
    holder.add(pupil);
    pupils.push(pupil);
    // a glint of light in it, high on the pupil
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0019, 5, 4), glintMat);
    glint.position.set(0.0022, 0.0028, 0.0018);
    holder.add(glint);
    // the upper lid: a cap of skin over the eye, swung down to blink and narrow, tilted with its mood
    const lid = new THREE.Group();
    eye.add(lid);
    const hinge = new THREE.Group();
    lid.add(hinge);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0129, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    hinge.add(cap);
    eye.userData = { ball, aim, holder, glint, lid, hinge, side: s };
    setEyeHome(eye, new THREE.Vector3(0.62, 0.1, s * 0.78)); // (a little forward of sideways: it can look at you)
    head.add(eye);
    eyes.push(eye);
  }

  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.005, 0.07, s * 0.022);
    g.add(hip);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.066, 4), shin);
    leg.position.y = -0.033;
    hip.add(leg);
    for (const a of [-0.5, 0, 0.5]) {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.005), shin);
      toe.position.set(0.01, -0.066, 0);
      toe.rotation.y = a;
      toe.position.x += Math.cos(a) * 0.006;
      toe.position.z += -Math.sin(a) * 0.006;
      hip.add(toe);
    }
    legs.push(hip);
  }

  g.userData = { body, torso, tail, wings, head, neck, skull, beak, jaw, eyes, pupils, legs, skin, shin, gapes, lidMat, mouth: [palate, tongue] };
  fitNeck(g.userData);
  return g;
}

/**
 * Which way an eye of the beest looks when it looks straight ahead (`dir`, in the head): its
 * pupil sits there on the eye's surface, its glint up and forward of it, its lid hinged across it.
 */
export function setEyeHome(eye, dir) {
  const u = eye.userData;
  const h = dir.clone().normalize();
  const r = 0.0118;
  u.home = h;
  u.holder.position.copy(h).multiplyScalar(r);
  u.holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), h);
  // the lid's frame: its z along the gaze, its y up (as near as can be)
  const z = h.clone();
  const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
  const y = z.clone().cross(x);
  u.lid.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  u.lidBase = u.lid.quaternion.clone();
  u.aim.quaternion.identity();
}

/**
 * Small teeth for a snout, tucked inside the beak's edges so they show only when it opens: an
 * upper row hanging from just inside the upper beak's rim, a lower row standing in the lower
 * half (which moves with the jaw). `a`: how bestial (more, and further back on a shorter snout).
 */
function addTeeth(p, mat, a) {
  const geo = new THREE.ConeGeometry(0.0032, 0.011, 3);
  const row = (cone, parent, down, n) => {
    // along the cone from near its root toward its tip, just inside its rim, in `parent`'s space
    cone.updateMatrix();
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(cone.quaternion); // (root to tip)
    const len = cone.geometry.parameters.height * cone.scale.y;
    const rad = cone.geometry.parameters.radius;
    const root = cone.position.clone().addScaledVector(axis, -len / 2);
    const dn = new THREE.Vector3(1, 0, 0).applyQuaternion(cone.quaternion); // (the cone's local x: down)
    for (let i = 0; i < n; i++) {
      const k = 0.18 + (i / Math.max(1, n - 1)) * 0.45;
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(geo, mat);
        const at = root.clone().addScaledVector(axis, len * k).addScaledVector(dn, (down ? 1 : -1) * rad * (1 - k) * 0.55);
        at.z += s * rad * (1 - k) * 0.55;
        t.position.copy(at);
        t.rotation.z = down ? Math.PI : 0; // (pointing down from above, up from below)
        parent.add(t);
      }
    }
  };
  const n = 2 + Math.round(a);
  row(p.beak, p.head, true, n);
  row(p.jaw.children[0], p.jaw, false, n);
}

const NECK_LENGTH = 0.04;

/**
 * Stretch the beest's neck from its shoulders to its head, wherever the head is and however it's
 * turned (call after posing the head). `p`: the beest's parts (its mesh's userData).
 */
export function fitNeck(p) {
  const neck = p.neck;
  if (!neck) return;
  const head = p.head;
  const a = neck.userData.base;
  const b = neck.userData.top.clone().multiply(head.scale).applyQuaternion(head.quaternion).add(head.position);
  const span = b.clone().sub(a);
  const len = Math.max(1e-4, span.length());
  neck.position.copy(a).addScaledVector(span, 0.5);
  neck.quaternion.setFromUnitVectors(UP_Y, span.divideScalar(len));
  neck.scale.y = len / NECK_LENGTH;
}
const UP_Y = new THREE.Vector3(0, 1, 0);

const BASE_SKIN = new THREE.Color(0xd8b4a0);
const SICKLY_SKIN = new THREE.Color(0xb4b894);
const FLUSHED_SKIN = new THREE.Color(0xe0806c);
const COOKED_SKIN = new THREE.Color(0x8a5a3a);
// The colours rolling the egg can give it, out of Bosch's palette (the Garden of Earthly Delights):
// each way, a middle colour and, at the far end, an extreme.
//   up:    toward lead white (the pale bodies of the Garden), all the way to pure white
//   down:  through raw umber (his earths) to jet (the black of the Hell panel)
//   right: through a pale, grey lapis to aquarium blue (the blue-green of his waters and globes)
//   left:  through the Garden's rose flesh-pink to crimson (madder, the red of the Hell panel)
// (up and down it goes grey, with a touch of yellow: the whites a little cooler than they look, as
// the box's amber light warms them)
const WHITE_SKIN = new THREE.Color(0xe4eafc); // ivory
const PALE_GREY_SKIN = new THREE.Color(0xa8b0c2); // halfway up: a pale, warm grey
const UMBER_SKIN = new THREE.Color(0x4c5262); // halfway down: a dark, warm grey
const JET_SKIN = new THREE.Color(0x0b0909);
// (the blues are a little purer and more violet than they look, against the box's amber light)
const ROBIN_SKIN = new THREE.Color(0x8cd4f4); // a robin's eggshell
const LAPIS_SKIN = new THREE.Color(0x2f62d8); // lapis, ultramarine
const NAVY_SKIN = new THREE.Color(0x101c6a); // deep navy
const ROSE_SKIN = new THREE.Color(0xe0988c);
const CRIMSON_SKIN = new THREE.Color(0xa40f1c);

/** `color` toward `mid` over the first half of x (0 … 1), then on toward `end`; times amount. */
function toward(color, x, mid, end, amount) {
  if (x <= 0) return color;
  const target = mid.clone().lerp(end, Math.max(0, (x - 0.5) / 0.5));
  return color.lerp(target, Math.min(1, x / 0.5) * amount);
}

/** The colour shifts from how the egg was rolled: hue −1 red … +1 blue, lightness −1 dark … +1 light. */
export function rollTint(color, hue = 0, lightness = 0, amount = 1) {
  // all the way to pure white or jet at the ends (rolled up or down the full way)
  if (lightness > 0) toward(color, lightness, PALE_GREY_SKIN, WHITE_SKIN, amount);
  else if (lightness < 0) toward(color, -lightness, UMBER_SKIN, JET_SKIN, amount);
  if (hue > 0) {
    // blue: its blue chosen by how light it is, from a robin's eggshell (rolled up) through lapis
    // to a deep navy (rolled down), and well on the way to it by halfway (not through a grey: the
    // box's amber light greys a pale blue as it is)
    const end = lightness >= 0 ? LAPIS_SKIN.clone().lerp(ROBIN_SKIN, lightness) : LAPIS_SKIN.clone().lerp(NAVY_SKIN, -lightness);
    color.lerp(end, (1 - Math.pow(1 - hue, 1.6)) * amount);
  } else if (hue < 0) {
    // red: through the Garden's rose flesh-pink to crimson, lightened or darkened to suit (a dark
    // red stays dark: darker than it was, never lighter)
    const shade = (c) => c.clone().lerp(lightness > 0 ? WHITE_SKIN : JET_SKIN, 0.45 * Math.abs(lightness));
    const end = shade(CRIMSON_SKIN);
    const mid = lightness >= 0 ? shade(ROSE_SKIN) : color.clone().lerp(end, 0.5);
    toward(color, -hue, mid, end, amount);
  }
  return color;
}

const POISONED_SKIN = new THREE.Color(0x7a9a3a);
const COLD_SKIN = new THREE.Color(0xc4ccd4);

/** Skin: pale and greenish when sickly, flushed when manic, browned if it was cooked, tinted by rolling. */
export function shapeBeestSkin(mesh, t, poison = 0) {
  const p = mesh.userData;
  const skin = BASE_SKIN.clone()
    .lerp(SICKLY_SKIN, (1 - t.vigour) * 0.7)
    .lerp(FLUSHED_SKIN, t.mania * 0.45)
    .lerp(COOKED_SKIN, t.cooked * 0.65);
  if (t.cold) skin.lerp(COLD_SKIN, 0.6); // never warmed: pale, grey-blue, bloodless
  rollTint(skin, t.hue, t.lightness);
  if (poison > 0) skin.lerp(POISONED_SKIN, Math.min(0.7, poison * 0.6)); // poisoned: a bilious green
  p.skin.color.copy(skin);
  p.shin.color.copy(skin).multiplyScalar(0.88);
}

/**
 * Its beak and neck, from how the egg was handled (5.4): the more it was rolled about (any way),
 * the longer its beak; the more it was turned over, the longer its neck (never turned: a stubby
 * one). The head rides up the neck's line, and its resting height is kept in head.userData.restY.
 */
function shapeBeestNeckAndBeak(p, t) {
  const cfg = tuning.traits;
  // the beak (and its lower half), stretched from its base
  const b = cfg.beakScale[0] + (cfg.beakScale[1] - cfg.beakScale[0]) * (t.beak ?? cfg.beakDefault);
  const stretch = (cone, length) => {
    const axis = new THREE.Vector3(0, 1, 0).applyEuler(cone.rotation); // (from base to point)
    cone.scale.y *= b;
    cone.position.addScaledVector(axis, (length / 2) * (b - 1));
  };
  stretch(p.beak, 0.09);
  stretch(p.jaw.children[0], 0.07);
  // the neck: longer, the head higher up it; shorter, the head down on its shoulders (the neck
  // stretches between them: fitNeck)
  const n = t.neck ?? cfg.neckDefault;
  const more = n >= 0 ? n * cfg.neckLong : n * NECK_LENGTH * (1 - cfg.neckShort);
  const axis = p.head.position.clone().add(p.neck.userData.top).sub(p.neck.userData.base).normalize(); // (from shoulders to head)
  p.head.position.addScaledVector(axis, more);
  p.head.userData.restY = p.head.position.y;
  fitNeck(p);
}

/**
 * Give a beest the look its traits call for (5.4): sickly, flushed or cooked skin,
 * malformation, and eyes that show its wits and mania. Pass `dead` for a stillbirth.
 * Returns per-part rest values that the animation builds on.
 */
/**
 * Human legs in place of a bird's (5.4: the egg stood on end): pale, plump-thighed, knees bent a
 * little forward, flat feet with toes. The bird's leg and toes are hidden; each hip's human leg is
 * marked (hip.userData.human) so later changes leave it be.
 */
function giveHumanLegs(p) {
  const flesh = ps1Lambert({ color: 0xf0d0be }); // (a pale man's, whatever colour the rest of it is)
  for (const hip of p.legs) {
    for (const c of hip.children) c.visible = false;
    const leg = new THREE.Group();
    leg.userData.humanLeg = true;
    hip.add(leg);
    const knee = new THREE.Vector3(0.007, -0.033, 0);
    const ankle = new THREE.Vector3(0, -0.062, 0);
    leg.add(limb(new THREE.Vector3(0, 0.002, 0), knee, 0.014, 0.009, flesh)); // (a plump thigh)
    leg.add(limb(knee, ankle, 0.0088, 0.005, flesh));
    const calf = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 4), flesh); // (the swell of the calf)
    calf.position.set(0.0, -0.043, 0);
    calf.scale.set(1, 1.7, 1);
    leg.add(calf);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 5, 4), flesh);
    cap.position.copy(knee);
    leg.add(cap);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.013), flesh);
    foot.position.set(0.008, -0.0642, 0);
    leg.add(foot);
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 5, 3), flesh);
    heel.position.set(-0.002, -0.063, 0);
    leg.add(heel);
    for (let i = 0; i < 4; i++) {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0035, 0.0022), flesh);
      toe.position.set(0.0225, -0.0652, -0.0048 + i * 0.0032);
      leg.add(toe);
    }
    hip.userData.human = true;
  }
}

/**
 * Stubby human forearms in place of its wings (5.4: the egg balanced on its point): short, pale,
 * pudgy arms from its shoulders, bent at the elbow, with little five-fingered hands. Each wing
 * is left as an unseen pivot (it still flutters: the arm with it) and marked (userData.human).
 */
function giveHumanArms(p) {
  const flesh = ps1Lambert({ color: 0xf0d0be });
  const none = new THREE.MeshBasicMaterial({ visible: false });
  for (const wing of p.wings) {
    const s = wing.position.z < 0 ? -1 : 1;
    wing.material = none;
    // (set straight and to size against the wing's own turn and squash, to hang as an arm)
    const unsquash = new THREE.Group();
    unsquash.scale.set(1 / Math.max(0.05, wing.scale.x), 1 / Math.max(0.05, wing.scale.y), 1 / Math.max(0.05, wing.scale.z));
    wing.add(unsquash);
    const arm = new THREE.Group();
    arm.quaternion.copy(wing.quaternion).invert();
    arm.userData.humanArm = true;
    unsquash.add(arm);
    const shoulder = new THREE.Vector3(0.004, 0.002, -s * 0.004);
    const elbow = new THREE.Vector3(0.005, -0.014, s * 0.008);
    const wrist = new THREE.Vector3(0.019, -0.019, s * 0.007);
    arm.add(limb(shoulder, elbow, 0.0085, 0.0068, flesh)); // (a short, plump upper arm)
    arm.add(limb(elbow, wrist, 0.0066, 0.0048, flesh)); // (a pudgy forearm)
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 5, 4), flesh);
    joint.position.copy(elbow);
    arm.add(joint);
    const hand = new THREE.Group();
    hand.position.copy(wrist);
    hand.rotation.set(s * 0.3, 0, -0.5);
    arm.add(hand);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 5, 4), flesh);
    palm.scale.set(1.2, 0.55, 1);
    hand.add(palm);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.0022, 0.0019), flesh);
      finger.position.set(0.0068, -0.0006, (-1.5 + f) * 0.0024);
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.0022, 0.002), flesh);
    thumb.position.set(0.003, 0, -s * 0.0062);
    thumb.rotation.y = s * 0.7;
    hand.add(thumb);
    wing.userData.human = true;
  }
}

export function shapeBeest(mesh, t, seed = 1) {
  const p = mesh.userData;
  const r = rng(seed);
  const side = r() < 0.5 ? -1 : 1; // which side the malformation favours

  shapeBeestSkin(mesh, t);
  shapeBeestNeckAndBeak(p, t);

  // Malformation: everything a little wrong, and on one side more than the other.
  const m = 1 - t.symmetry;
  p.torso.scale.set(1.15 * (1 + 0.15 * m * r()), 0.95 * (1 - 0.1 * m), 0.9 * (1 + 0.35 * m));
  p.torso.position.z = side * 0.012 * m;
  p.torso.userData.baseY = p.torso.scale.y;
  p.head.rotation.x = side * 0.45 * m;
  p.beak.rotation.y = side * 0.5 * m;
  p.beak.scale.set(1, 1 - 0.3 * m * r(), 1);
  const [eyeA, eyeB] = side < 0 ? p.eyes : [...p.eyes].reverse();
  eyeA.scale.setScalar(1 + 0.7 * m);
  eyeB.scale.setScalar(1 - 0.35 * m);
  eyeB.position.y -= 0.01 * m;
  const [wingA, wingB] = side < 0 ? p.wings : [...p.wings].reverse();
  wingA.scale.set(1 - 0.9 * m, 1, 1 - 0.6 * m); // shrivelled stub
  wingB.scale.set(1 + 0.3 * m, 1, 1);
  if (t.humanLegs) giveHumanLegs(p);
  if (t.humanArms) giveHumanArms(p);
  const [legA] = side < 0 ? p.legs : [...p.legs].reverse();
  legA.scale.y = 1 - 0.35 * m; // one short leg: it limps
  p.tail.rotation.y = side * 0.8 * m;

  // Eyes: manic ones are wide with pinprick pupils; witless ones wander apart.
  for (const pupil of p.pupils) pupil.scale.setScalar(1 - 0.5 * t.mania);
  const daft = Math.max(0, 0.6 - t.wit) / 0.6;
  p.pupils.forEach((pupil, i) => {
    const s = i === 0 ? 1 : -1;
    pupil.position.copy(pupil.userData.home);
    pupil.position.y += s * 0.008 * daft;
    pupil.position.x -= 0.004 * daft;
  });
  // ...and it holds its head at a vacant tilt, with heavy lids.
  p.head.rotation.x += -side * 0.4 * daft;
  const lids = 1 - 0.35 * daft;
  eyeA.scale.y *= lids;
  eyeB.scale.y *= lids;
  // A crooked, drooping beak on a malformed one.
  p.beak.rotation.z += 0.35 * m;

  // Spots, from blood dabbed on the egg: dark red-brown blotches over body and head.
  const spotCount = Math.round((t.spots ?? 0) * 16);
  const spotMat = ps1Lambert({ color: 0x5a1410, flatShading: false });
  for (let i = 0; i < spotCount; i++) {
    const onHead = i % 4 === 3;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.006 + r() * 0.006, 5, 3), spotMat);
    const d = new THREE.Vector3(r() - 0.5, onHead ? r() * 0.8 : r() - 0.3, r() - 0.5).normalize();
    spot.position.copy(d.clone().multiplyScalar(onHead ? 0.034 : 0.055));
    spot.scale.set(1, 0.35, 1);
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    (onHead ? p.skull : p.torso).add(spot);
  }

  return {
    side,
    malformed: m,
    legScale: legA.scale.y,
    eyeOpen: [eyeA.scale.y, eyeB.scale.y],
    eyeScale: [eyeA.scale.x, eyeB.scale.x],
    eyeRefs: [eyeA, eyeB],
  };
}

/** A gaunt shadow hand, rising from the dark. Fingers point up (+y) and curl toward +z. */
export function makeShadowHand(seed = 1) {
  const r = rng(seed);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000 }); // pure black, against the dim dark
  const g = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.3, 5), mat);
  arm.position.y = -0.16;
  g.add(arm);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.014), mat);
  palm.position.y = 0.0;
  g.add(palm);
  const fingers = [];
  for (let i = 0; i < 5; i++) {
    const thumb = i === 4;
    const root = new THREE.Group();
    root.position.set(thumb ? 0.034 : -0.021 + i * 0.014, thumb ? 0.0 : 0.03, 0);
    if (thumb) root.rotation.z = -0.9;
    g.add(root);
    let parent = root;
    const segs = [];
    for (let k = 0; k < (thumb ? 2 : 3); k++) {
      const len = (thumb ? 0.025 : 0.03 + r() * 0.012) * (k === 2 ? 0.8 : 1);
      const joint = new THREE.Group();
      if (k > 0) joint.position.y = segs[k - 1].userData.len;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, len, 4), mat);
      seg.position.y = len / 2;
      joint.add(seg);
      joint.userData.len = len;
      parent.add(joint);
      parent = joint;
      segs.push(joint);
    }
    fingers.push(segs);
  }
  g.userData.fingers = fingers;
  return g;
}

/**
 * A dropping. quality 1 is a firm brown log; toward 0 it's a runny, greenish-brown mess.
 * Origin at its centre, lying along x.
 */
export function makePoop(quality, seed = 1) {
  const r = rng(seed);
  // dark and glossy, so it stands out from straw and wood: chocolate-brown when healthy,
  // a bilious olive green when not
  const healthy = new THREE.Color(0x2e180a);
  const sickly = new THREE.Color(0x5a6a14);
  const colour = sickly.clone().lerp(healthy, quality);
  const mat = ps1Phong({ color: colour, flatShading: false, specular: 0x8a7a50, shininess: 50 });
  const g = new THREE.Group();
  // a log of a few lumps, curving; sicklier ones slump flat and spread
  const lumps = 3 + Math.floor(r() * 2);
  const slump = 1 - quality;
  for (let i = 0; i < lumps; i++) {
    const f = i / (lumps - 1) - 0.5;
    const lump = new THREE.Mesh(new THREE.SphereGeometry(0.025 + 0.005 * r(), 6, 4), mat);
    lump.position.set(f * 0.095 * (1 + slump * 0.6), 0, Math.sin(f * 3) * 0.016);
    lump.scale.set(1.3 + slump * 0.8, 1 - slump * 0.6, 1 + slump * 0.9);
    g.add(lump);
  }
  if (slump > 0.4) {
    // a wet sheen of runny edge
    const edge = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), ps1Phong({ color: colour.clone().multiplyScalar(1.25), specular: 0x9a9a60, shininess: 60, transparent: true, opacity: 0.85, depthWrite: false }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = -0.012;
    edge.scale.set(1.3, 1, 1);
    g.add(edge);
  }
  return g;
}

/** A bead of blood. */
export function makeBloodDrop() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), ps1Lambert({ color: 0x9a0a0e, emissive: new THREE.Color(0x2a0002), flatShading: false }));
  mesh.scale.set(1, 0.8, 1);
  return mesh;
}

/** A pool of blood left by a bleeding finger held down: an irregular dark puddle, lying flat. */
export function makeBloodPool(seed = 1, radius = 0.045) {
  const r = rng(seed);
  const shape = new THREE.Shape();
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = radius * (0.75 + r() * 0.35);
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const g = new THREE.Group();
  const pool = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    ps1Lambert({ color: 0x7a0508, emissive: new THREE.Color(0x1a0002), transparent: true, opacity: 0.95, depthWrite: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  g.add(pool);
  // a wet shine on it
  const shine = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.22, 5), ps1Basic({ color: 0xc04040, transparent: true, opacity: 0.6, depthWrite: false }));
  shine.rotation.x = -Math.PI / 2;
  shine.position.set(-radius * 0.25, 0.0005, -radius * 0.2);
  shine.scale.set(1.4, 0.7, 1);
  g.add(shine);
  return g;
}

/** A small splash of blood on the ground. */
export function makeBloodSplat() {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.02, 6), ps1Lambert({ color: 0x6a0608, transparent: true, opacity: 0.9, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * The torn iron left when the fallen lock is broken: a long, thin, blade-like
 * spike with jagged teeth around its root, the torn edges showing bright metal.
 * Points along +y; its tip is in userData.tip.
 */
export function makeLockSpike() {
  const m = materials();
  const bright = ps1Basic({ color: 0xd8d0c4 });
  const g = new THREE.Group();
  // the main blade: a long cone flattened into a sliver
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.11, 4), m.rust);
  blade.scale.z = 0.3;
  blade.position.y = 0.055;
  g.add(blade);
  // its bright cutting edge
  const edge = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.07, 3), bright);
  edge.scale.z = 0.4;
  edge.position.set(0.006, 0.075, 0);
  edge.rotation.z = -0.06;
  g.add(edge);
  // jagged teeth around the root, torn every which way
  for (const [x, z, tilt, len] of [
    [-0.02, 0.006, 0.7, 0.04],
    [0.022, -0.004, -0.6, 0.035],
    [-0.008, -0.01, 0.25, 0.03],
    [0.012, 0.01, -0.35, 0.028],
  ]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.007, len, 3), m.rust);
    tooth.position.set(x, len / 2, z);
    tooth.rotation.z = tilt;
    g.add(tooth);
    const glint = new THREE.Mesh(new THREE.ConeGeometry(0.002, len * 0.4, 3), bright);
    glint.position.set(x - Math.sin(tilt) * len * 0.45, len * 0.85, z);
    glint.rotation.z = tilt;
    g.add(glint);
  }
  g.userData.tip = new THREE.Vector3(0.002, 0.11, 0);
  return g;
}

/**
 * A low-poly head shaped to the Recueil d'Arras portrait: long and gaunt, with a
 * long nose, a heavy brow, deep-set eyes, hollow cheeks and a narrow jaw. The face
 * texture is projected flat from the front so the drawing sits undistorted on the
 * features; the sides and back take the grey hair at the texture's edge.
 * Centred on the middle of the head; the face looks along +z.
 */
export function makeBoschHeadGeometry() {
  const geo = new THREE.SphereGeometry(1, 28, 22);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const R = { x: 0.125, y: 0.19, z: 0.13 };
  // where the features are in the face texture, turned into head space
  const HW = 0.13; // half-width the texture covers
  const TOP = 0.16; // y at the texture's top edge
  const SPAN = 0.36; // height the texture covers
  const bump = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * R.x;
    const y = pos.getY(i) * R.y;
    let z = pos.getZ(i) * R.z;
    // a narrower jaw and chin
    if (y < -0.04) x *= 1 - 0.32 * Math.min(1, (-0.04 - y) / 0.15);
    const front = Math.max(0, z / R.z);
    if (front > 0) {
      let d = 0;
      d += 0.05 * bump(x, y, -0.006, -0.01, 0.014, 0.03); // the long nose
      d += 0.015 * bump(x, y, -0.006, -0.035, 0.02, 0.012); // its fleshy tip
      d += 0.01 * bump(x, y, 0, 0.088, 0.07, 0.012); // heavy brow
      d -= 0.016 * bump(x, y, -0.055, 0.055, 0.02, 0.016); // deep-set eyes
      d -= 0.016 * bump(x, y, 0.052, 0.055, 0.02, 0.016);
      d -= 0.012 * bump(x, y, -0.072, -0.035, 0.02, 0.03); // hollow cheeks
      d -= 0.012 * bump(x, y, 0.072, -0.035, 0.02, 0.03);
      d += 0.006 * bump(x, y, 0, -0.066, 0.03, 0.01); // lips
      d += 0.012 * bump(x, y, 0, -0.13, 0.035, 0.02); // chin
      z += d * front;
    }
    pos.setXYZ(i, x, y, z);
    // flat projection from the front; the back of the head takes the hair colour
    if (front > 0.15) {
      const u = 0.5 + x / (2 * HW);
      const v = (TOP - y) / SPAN;
      uv.setXY(i, Math.min(1, Math.max(0, u)), 1 - Math.min(1, Math.max(0, v)));
    } else {
      uv.setXY(i, 0.02, 0.5);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** A small smear of blood, facing +z, for things touched with a bleeding finger. */
export function makeBloodSmear(seed = 1) {
  const r = rng(seed);
  const shape = new THREE.Shape();
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = 0.006 + r() * 0.006;
    const x = Math.cos(a) * rad * 1.5; // a fingertip's smear, longer than wide
    const y = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const mat = ps1Basic({ color: 0x7a0a0c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
  mesh.rotation.z = r() * Math.PI;
  return mesh;
}

/** A fly: a fat black body, a red-brown head and two glassy wings (in userData.wings). */
/**
 * A great warty toad of a frog, of the sort Bosch sets squatting in his marshes and hells:
 * squat and broad, mud-brown and olive, a wide flat head with a lipped gape, bulging gold eyes
 * with black slits on top, folded hind legs with webbed feet, little front legs, warts all
 * over, a pale throat that swells as it croaks. Facing +x, sitting with its belly at y ≈ 0.01,
 * about 0.15 long. userData: body, head, jaw, throat, eyes[2], hind [{ thigh, shin }], front[2], tongue.
 */
export function makeFrog(seed = 5) {
  const r = rng(seed);
  const skin = ps1Lambert({ color: 0x5a5a30 });
  const back = ps1Lambert({ color: 0x46482a });
  const belly = ps1Lambert({ color: 0xc8b884 });
  const wart = ps1Lambert({ color: 0x6e5a30 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.04;
  g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), skin);
  torso.scale.set(0.06, 0.036, 0.052);
  torso.rotation.z = 0.22;
  body.add(torso);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), back);
  hump.scale.set(0.045, 0.022, 0.04);
  hump.position.set(-0.012, 0.022, 0);
  body.add(hump);
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), belly);
  under.scale.set(0.05, 0.022, 0.044);
  under.position.set(0.004, -0.016, 0);
  body.add(under);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.0045 + r() * 0.004, 4, 3), wart);
    w.position.set(-0.04 + r() * 0.08, 0.014 + r() * 0.018, Math.cos(a) * 0.04);
    body.add(w);
  }
  // the wide flat head and its gape
  const head = new THREE.Group();
  head.position.set(0.05, 0.012, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 5), skin);
  skull.scale.set(0.036, 0.02, 0.046);
  head.add(skull);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.003, 3, 10, Math.PI), ps1Lambert({ color: 0x8a7a48 }));
  lip.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
  lip.scale.set(1, 0.75, 1);
  lip.position.set(0.002, -0.004, 0);
  head.add(lip);
  // the lower jaw and the pale throat, which swells as it croaks
  const jaw = new THREE.Group();
  jaw.position.set(-0.01, -0.006, 0);
  head.add(jaw);
  const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), belly);
  jawMesh.scale.set(0.042, 0.012, 0.044);
  jawMesh.position.x = 0.012;
  jaw.add(jawMesh);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), ps1Lambert({ color: 0xd8c898 }));
  throat.scale.set(0.022, 0.012, 0.026);
  throat.position.set(0.0, -0.012, 0);
  jaw.add(throat);
  // a pink tongue, rolled up in the mouth (stretched out to catch)
  const tongue = new THREE.Group();
  tongue.position.set(0.02, -0.004, 0);
  head.add(tongue);
  const tongueMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5), ps1Lambert({ color: 0xd06070 }));
  tongueMesh.rotation.z = -Math.PI / 2;
  tongueMesh.position.x = 0.5;
  tongue.add(tongueMesh);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), ps1Lambert({ color: 0xe07080 }));
  tip.position.x = 1;
  tongue.add(tip);
  tongue.scale.set(0.001, 1, 1);
  tongue.visible = false;
  tongue.userData = { tip };
  // bulging gold eyes on top, black slits
  const eyes = [];
  for (const sd of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.004, 0.018, sd * 0.024);
    head.add(eye);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.013, 7, 5), skin);
    eye.add(lid);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.011, 7, 5), ps1Phong({ color: 0xc8a020, specular: 0xffffff, shininess: 60 }));
    ball.position.set(0.004, 0.003, sd * 0.002);
    eye.add(ball);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.012), ps1Basic({ color: 0x050403 }));
    slit.position.set(0.0145, 0.003, sd * 0.002);
    eye.add(slit);
    eyes.push(eye);
  }
  // folded hind legs with long webbed feet
  const hind = [];
  for (const sd of [-1, 1]) {
    const thigh = new THREE.Group();
    thigh.position.set(-0.04, 0.03, sd * 0.04);
    g.add(thigh);
    const t = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), skin);
    t.scale.set(0.034, 0.016, 0.016);
    t.position.x = 0.026;
    thigh.add(t);
    const shin = new THREE.Group();
    shin.position.set(0.05, 0, 0);
    thigh.add(shin);
    const sm = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), skin);
    sm.scale.set(0.03, 0.01, 0.01);
    sm.position.x = -0.026;
    shin.add(sm);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.003, 0.026), back);
    foot.position.set(-0.04, -0.012, sd * 0.006);
    shin.add(foot);
    thigh.rotation.z = -0.35;
    shin.rotation.z = 0.0;
    hind.push({ thigh, shin, foot });
  }
  // small front legs, splayed
  const front = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0.04, 0.03, sd * 0.032);
    g.add(leg);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.032, 5), skin);
    m.position.y = -0.016;
    leg.add(m);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.003, 0.016), back);
    hand.position.set(0.004, -0.032, 0);
    leg.add(hand);
    leg.rotation.x = sd * 0.35;
    leg.rotation.z = -0.25;
    front.push(leg);
  }
  g.userData = { body, head, jaw, throat, eyes, hind, front, tongue };
  return g;
}

/**
 * A little blunderbuss for the grown frog to hold, in its own units (frog-sized), along +x: a
 * dark wooden stock, an iron lock, a brass barrel flaring to a bell mouth. `userData.muzzle` is
 * the bell's mouth, where the shot comes out.
 */
export function makeBlunderbuss() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x5a3418 });
  const brass = ps1Phong({ color: 0xb08a38, specular: 0xfff0b0, shininess: 50 });
  const iron = ps1Lambert({ color: 0x2c2a28 });
  // the stock: a wedge, deeper at the butt
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.008), wood);
  butt.position.set(-0.02, -0.006, 0);
  butt.rotation.z = 0.25;
  g.add(butt);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.008), wood);
  fore.position.set(0.016, 0, 0);
  g.add(fore);
  // the lock and its hammer
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.007, 0.002), iron);
  lock.position.set(0.0, 0.002, 0.005);
  g.add(lock);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.008, 0.002), iron);
  hammer.position.set(-0.004, 0.008, 0.005);
  hammer.rotation.z = -0.4;
  g.add(hammer);
  // the barrel, and its bell mouth
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.07, 6), brass);
  barrel.rotation.z = -Math.PI / 2;
  barrel.position.set(0.045, 0.006, 0);
  g.add(barrel);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.0045, 0.022, 8, 1, true), brass);
  bell.material = brass.clone();
  bell.material.side = THREE.DoubleSide;
  bell.rotation.z = -Math.PI / 2;
  bell.position.set(0.09, 0.006, 0);
  g.add(bell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0046, 0.0012, 3, 6), brass);
  band.rotation.y = Math.PI / 2;
  band.position.set(0.03, 0.006, 0);
  g.add(band);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.102, 0.006, 0);
  g.add(muzzle);
  g.userData = { muzzle };
  return g;
}

/**
 * Dress a frog in a nun's habit, after the pig in a nun's veil in the bottom right corner of the
 * Hell panel of Bosch's Garden of Earthly Delights: a black veil over the back of its head,
 * falling down its back, a stiff white wimple framing its wide face and gathered under its chin,
 * a white band across its brow, and a string of wooden beads round its neck.
 */
export function addNunHabit(frog) {
  const p = frog.userData;
  const black = ps1Lambert({ color: 0x1a1618, side: THREE.DoubleSide });
  const white = ps1Lambert({ color: 0xe8e4d8, side: THREE.DoubleSide });
  const habit = new THREE.Group();
  p.head.add(habit);
  // the veil: a hood over the back of its head, behind the eyes, and a long fall down its back
  // (phi from −π/2 to π/2 is the −x half: the back of its head)
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.043, 9, 6, -Math.PI / 2, Math.PI, 0, Math.PI * 0.62), black);
  hood.scale.set(1, 0.72, 1.12);
  hood.position.set(-0.004, 0.006, 0);
  habit.add(hood);
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.075, 9, 1, true, Math.PI, Math.PI), black);
  fall.position.set(-0.04, -0.02, 0);
  fall.rotation.z = 0.95;
  habit.add(fall);
  // the white band across the brow, under the veil's edge
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 3, 12, Math.PI), white);
  band.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  band.scale.set(1, 1, 0.5);
  band.position.set(-0.004, 0.012, 0);
  habit.add(band);
  // the wimple: stiff white linen round the face and gathered under the chin
  const wimple = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 4, 12), white);
  wimple.rotation.set(0, Math.PI / 2, 0);
  wimple.scale.set(1, 0.75, 1);
  wimple.position.set(-0.002, -0.006, 0);
  habit.add(wimple);
  const bib = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
  bib.scale.set(0.9, 0.7, 1.2);
  bib.position.set(0.004, -0.018, 0);
  p.jaw.add(bib);
  // beads round its neck
  const wood = ps1Lambert({ color: 0x5a3a1c });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI + Math.PI / 2;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 4, 3), wood);
    bead.position.set(0.05 + Math.cos(a) * 0.012, -0.004 - Math.abs(Math.sin(a)) * 0.012, Math.sin(a) * 0.04);
    p.body.add(bead);
  }
  frog.userData.habit = habit;
  return frog;
}

export function makeFly() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.007, 5, 4), ps1Lambert({ color: 0x14141a }));
  body.scale.set(1.5, 0.9, 1);
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 4, 3), ps1Lambert({ color: 0x5a1a12 }));
  head.position.x = 0.01;
  g.add(head);
  const wingMat = ps1Basic({ color: 0xb8c0c8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wings = [];
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.006), wingMat);
    wing.position.set(-0.002, 0.006, s * 0.006);
    wing.rotation.x = Math.PI / 2;
    g.add(wing);
    wings.push(wing);
  }
  g.userData.wings = wings;
  return g;
}

/** A small welt raised by a fly bite. */
export function makeWelt() {
  return new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), ps1Lambert({ color: 0xc84a4a, flatShading: false }));
}

/** A smear of runny dung stuck to the beest. */
export function makeDirtSpot(seed = 1) {
  const r = rng(seed);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.012 + r() * 0.008, 5, 3), ps1Lambert({ color: 0x5a5222 }));
  mesh.scale.set(1.4, 0.5, 1.1);
  return mesh;
}

/** The hidden seed: a glossy dark husk with a pale stripe. Origin at its centre. */
export function makeSeed() {
  const g = new THREE.Group();
  const husk = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 4), ps1Lambert({ color: 0x3a2412, flatShading: false }));
  husk.scale.set(1.6, 0.9, 1);
  g.add(husk);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.0025, 3, 8), ps1Basic({ color: 0xe8d8a0 }));
  stripe.rotation.y = Math.PI / 2;
  stripe.scale.set(1, 0.9, 1);
  g.add(stripe);
  return g;
}

/**
 * The plant that grows from a seed in dung: a seedling with two leaves, and later a
 * strange flower in the manner of the Garden of Earthly Delights: a swollen pink pod on
 * a tall stem, splitting into spiky petals around a glossy red-black heart.
 * Returns { group, seedling, flower, head }: show seedling or flower by growth.
 */
export function makePlant() {
  const green = ps1Lambert({ color: 0x5a7a2a });
  const dark = ps1Lambert({ color: 0x3a5a1a });
  const pink = ps1Lambert({ color: 0xe08a9a, flatShading: false });
  const deep = ps1Lambert({ color: 0x6a0a1a, emissive: new THREE.Color(0x200004), flatShading: false });
  const group = new THREE.Group();

  const seedling = new THREE.Group();
  const shoot = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.05, 4), green);
  shoot.position.y = 0.025;
  seedling.add(shoot);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 3), green);
    leaf.scale.set(1.6, 0.25, 0.8);
    leaf.position.set(s * 0.014, 0.05, 0);
    leaf.rotation.z = s * 0.4;
    seedling.add(leaf);
  }
  group.add(seedling);

  const flower = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.14, 5), green);
  stem.position.y = 0.07;
  stem.rotation.z = 0.08;
  flower.add(stem);
  for (const [s, y] of [
    [-1, 0.04],
    [1, 0.07],
  ]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 3), dark);
    leaf.scale.set(1.8, 0.2, 0.7);
    leaf.position.set(s * 0.02, y, 0);
    leaf.rotation.z = s * 0.5;
    flower.add(leaf);
  }
  const head = new THREE.Group();
  head.position.set(0.008, 0.145, 0);
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pink);
  pod.scale.set(1, 1.2, 1);
  head.add(pod);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.04, 4), pink);
    petal.position.set(Math.cos(a) * 0.018, 0.018, Math.sin(a) * 0.018);
    petal.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
    head.add(petal);
  }
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), deep);
  heart.position.y = 0.02;
  head.add(heart);
  flower.add(head);
  flower.visible = false;
  group.add(flower);
  return { group, seedling, flower, head };
}

// ------------------------------------------------------------------ skeletons

const boneMats = {};
function boneMat() {
  if (!boneMats.bone) {
    boneMats.bone = ps1Lambert({ color: 0xd2c4a4 });
    boneMats.dark = ps1Basic({ color: 0x0c0806 });
  }
  return boneMats;
}

/** A bone from a to b: a shaft with knobbly ends. */
function boneBetween(a, b, r, mat) {
  const g = new THREE.Group();
  const len = a.distanceTo(b);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, len, 5), mat);
  g.add(shaft);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(r * 1.25, 5, 3), mat);
    knob.position.y = (s * len) / 2;
    g.add(knob);
  }
  g.position.copy(a).add(b).multiplyScalar(0.5);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return g;
}

/**
 * A small skeleton pest, after the hordes in Bruegel's Triumph of Death: a grinning
 * skull with a hanging jaw, a bent spine, a cage of ribs, a pelvis, and long bony arms
 * and legs. About 0.42 tall, feet at y = 0, facing +x. Limbs are pivot groups in
 * userData for the walk: hips[2], knees[2], shoulders[2], elbows[2], plus skull and jaw.
 */
export function makeSkeleton() {
  const { bone, dark } = boneMat();
  const g = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const body = new THREE.Group(); // everything above the hips; leans and bobs
  body.position.y = 0.2;
  g.add(body);
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 4, 8, Math.PI), bone);
  pelvis.rotation.x = Math.PI / 2;
  pelvis.rotation.z = Math.PI / 2;
  body.add(pelvis);
  // spine: a stack of vertebrae, curved forward
  for (let i = 0; i < 7; i++) {
    const v = new THREE.Mesh(new THREE.SphereGeometry(0.011, 4, 3), bone);
    v.position.set(-0.004 + i * 0.002, 0.014 + i * 0.022, 0);
    v.scale.set(1, 0.7, 1);
    body.add(v);
  }
  // ribs: arcs round the chest
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.032 - i * 0.002, 0.004, 3, 8, Math.PI * 1.2), bone);
    rib.position.set(0.008, 0.08 + i * 0.022, 0);
    rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.1 - Math.PI / 2);
    body.add(rib);
  }
  // collarbones
  body.add(boneBetween(V(0.01, 0.165, -0.045), V(0.01, 0.165, 0.045), 0.005, bone));
  // skull and grinning jaw
  const skull = new THREE.Group();
  skull.position.set(0.02, 0.2, 0);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 5), bone);
  cranium.scale.set(1.05, 1, 0.9);
  skull.add(cranium);
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 3), dark);
    socket.position.set(0.028, 0.004, s * 0.013);
    skull.add(socket);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.01, 3), dark);
  nose.position.set(0.033, -0.01, 0);
  nose.rotation.z = Math.PI;
  skull.add(nose);
  const jaw = new THREE.Group();
  jaw.position.set(0.0, -0.02, 0);
  const jawBone = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.038), bone);
  jawBone.position.set(0.016, -0.006, 0);
  jaw.add(jawBone);
  for (let i = 0; i < 5; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.007, 0.004), bone);
    tooth.position.set(0.03, 0.002, -0.012 + i * 0.006);
    jaw.add(tooth);
  }
  skull.add(jaw);
  body.add(skull);

  const limb = (len1, len2, r) => {
    const root = new THREE.Group();
    const upper = boneBetween(V(0, 0, 0), V(0, -len1, 0), r, bone);
    root.add(upper);
    const joint = new THREE.Group();
    joint.position.y = -len1;
    joint.add(boneBetween(V(0, 0, 0), V(0, -len2, 0), r * 0.85, bone));
    root.add(joint);
    return { root, joint };
  };
  const hips = [];
  const knees = [];
  const shoulders = [];
  const elbows = [];
  for (const s of [-1, 1]) {
    const leg = limb(0.1, 0.1, 0.007);
    leg.root.position.set(0, 0.2, s * 0.022);
    g.add(leg.root);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.007, 0.014), bone);
    foot.position.set(0.012, -0.1, 0);
    leg.joint.add(foot);
    hips.push(leg.root);
    knees.push(leg.joint);
    const arm = limb(0.085, 0.085, 0.006);
    arm.root.position.set(0.01, 0.165, s * 0.05);
    body.add(arm.root);
    // long bony fingers
    for (let f = 0; f < 3; f++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.03, 3), bone);
      finger.position.set(0.004 * (f - 1), -0.1, 0.004 * (f - 1));
      arm.joint.add(finger);
    }
    shoulders.push(arm.root);
    elbows.push(arm.joint);
  }
  g.userData = { body, skull, jaw, hips, knees, shoulders, elbows };
  return g;
}

const SKIN_TONES = [0xf0d8c8, 0xe8c8b4, 0xf2dcd0, 0xe4c0a8];
const HAIR_TONES = [0x5a3a20, 0xc8a050, 0x2a1a10, 0x8a4a20];

/**
 * Cover a skeleton in skin: one of the pale, slender naked folk of Bosch's Garden. Plain and
 * smooth, like a mannequin, with a small head, dark eyes, a cap of hair (long, sometimes). The
 * flesh hangs off the same joints as the bones (so every pose still works) and the bones beneath
 * are hidden. Not for a bannerman (his hat and banner stay a skeleton's).
 */
export function dressInSkin(g, seed = 1) {
  const r = rng(seed);
  const p = g.userData;
  const bones = [];
  g.traverse((o) => o.isMesh && bones.push(o));
  for (const b of bones) b.visible = false;
  const skin = ps1Lambert({ color: SKIN_TONES[Math.floor(r() * SKIN_TONES.length)] });
  const hairMat = ps1Lambert({ color: HAIR_TONES[Math.floor(r() * HAIR_TONES.length)] });
  const dark = ps1Basic({ color: 0x1a1008 });
  const cap = (parent, r0, len, y, x = 0) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r0, len, 3, 6), skin);
    m.position.set(x, y, 0);
    parent.add(m);
    return m;
  };
  // the trunk: hips to shoulders, a little narrow in the waist
  const trunk = cap(p.body, 0.03, 0.12, 0.09, 0.006);
  trunk.scale.set(0.8, 1, 1.25);
  const hipsMesh = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 5), skin);
  hipsMesh.scale.set(0.85, 0.7, 1.15);
  hipsMesh.position.set(0.0, 0.01, 0);
  p.body.add(hipsMesh);
  const neck = cap(p.body, 0.011, 0.02, 0.18, 0.016);
  void neck;
  // the head, over the skull: a smooth face, dark eyes, a cap of hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), skin);
  head.scale.set(1.05, 1.12, 0.92);
  p.skull.add(head);
  for (const sd of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 4, 3), dark);
    eye.position.set(0.031, 0.006, sd * 0.011);
    p.skull.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.012, 4), skin);
  nose.position.set(0.036, -0.004, 0);
  nose.rotation.z = -Math.PI / 2 + 0.3;
  p.skull.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.012), ps1Basic({ color: 0x8a4038 }));
  mouth.position.set(0.032, -0.004, 0);
  p.jaw.add(mouth);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(-0.004, 0.006, 0);
  hair.rotation.z = 0.35;
  p.skull.add(hair);
  if (r() < 0.5) {
    // long hair down the back
    const long = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.08, 0.05), hairMat);
    long.position.set(-0.03, -0.03, 0);
    p.skull.add(long);
  }
  // arms and legs, segment by segment, with hands and feet
  for (const sh of p.shoulders) cap(sh, 0.0105, 0.065, -0.042);
  for (const el of p.elbows) {
    cap(el, 0.0085, 0.065, -0.042);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 4), skin);
    hand.scale.set(0.8, 1.3, 0.6);
    hand.position.y = -0.092;
    el.add(hand);
  }
  for (const h of p.hips) cap(h, 0.014, 0.07, -0.05);
  for (const k of p.knees) {
    cap(k, 0.0105, 0.07, -0.048);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.009, 0.016), skin);
    foot.position.set(0.012, -0.1, 0);
    k.add(foot);
  }
  g.userData.skinned = true;
  return g;
}

/**
 * A bannerman: a skeleton in a dented kettle-hat, a tattered banner on a long pole held up in
 * its right hand, as in Bruegel's Triumph of Death. userData adds banner (the cloth, to sway).
 */
export function makeBannerman() {
  const g = makeSkeleton();
  const p = g.userData;
  const iron = ps1Lambert({ color: 0x4a4a48 });
  // the helmet: a wide-brimmed iron hat, knocked askew
  const hat = new THREE.Group();
  hat.position.set(0.0, 0.03, 0);
  hat.rotation.z = 0.25;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), iron);
  hat.add(crown);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.004, 10), iron);
  hat.add(brim);
  p.skull.add(hat);
  // the pole, in the right hand, standing up
  const hand = p.elbows[1];
  const { pole, banner } = makeBannerStaff();
  pole.position.set(0, -0.09, 0);
  hand.add(pole);
  // held upright whatever the arm does
  pole.userData.upright = true;
  p.banner = banner;
  p.pole = pole;
  return g;
}

/**
 * The bannerman's banner on its pole: a ragged swallow-tailed cloth, dark red with a pale disc,
 * at the top of a long staff with an iron tip. The pole's origin is at the hand, 0.15 below the
 * staff's middle; the staff runs up +y. Returns { pole, banner } (the cloth, to sway).
 */
export function makeBannerStaff() {
  const iron = ps1Lambert({ color: 0x4a4a48 });
  const pole = new THREE.Group();
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.6, 5), ps1Lambert({ color: 0x3a2a1a }));
  staff.position.y = 0.15;
  pole.add(staff);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.04, 4), iron);
  tip.position.y = 0.47;
  pole.add(tip);
  // the banner: a ragged swallow-tailed cloth, dark red, a pale disc on it
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.2, 0.01);
  shape.lineTo(0.15, -0.06);
  shape.lineTo(0.21, -0.13);
  shape.lineTo(0.12, -0.12);
  shape.lineTo(0.06, -0.15);
  shape.lineTo(0, -0.14);
  shape.lineTo(0, 0);
  const banner = new THREE.Group();
  banner.position.y = 0.43;
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(shape), ps1Lambert({ color: 0x6a1410, side: THREE.DoubleSide }));
  banner.add(cloth);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.03, 8), ps1Lambert({ color: 0xc8b890, side: THREE.DoubleSide }));
  disc.position.set(0.07, -0.06, 0.002);
  banner.add(disc);
  pole.add(banner);
  return { pole, banner };
}

/** The banner, torn from its bearer and lying loose: origin at the staff's middle, along y. */
export function makeLooseBanner() {
  const g = new THREE.Group();
  const { pole, banner } = makeBannerStaff();
  pole.position.y = -0.15;
  g.add(pole);
  g.userData = { banner };
  return g;
}

/** A skull, loose: the skeleton's cranium with its upper teeth and no jaw. Facing +x, origin at its middle. */
export function makeLooseSkull() {
  const { bone, dark } = boneMat();
  const g = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 5), bone);
  cranium.scale.set(1.05, 0.95, 0.9);
  g.add(cranium);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.026, 0.04), bone);
  face.position.set(0.024, -0.016, 0);
  g.add(face);
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 3), dark);
    socket.position.set(0.029, 0.002, s * 0.013);
    g.add(socket);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.007, 4, 3), bone);
    cheek.position.set(0.028, -0.012, s * 0.019);
    g.add(cheek);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.01, 3), dark);
  nose.position.set(0.035, -0.011, 0);
  nose.rotation.z = Math.PI;
  g.add(nose);
  for (let i = 0; i < 5; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.008, 0.005), bone);
    tooth.position.set(0.034, -0.03, -0.012 + i * 0.006);
    g.add(tooth);
  }
  g.position.y = 0;
  return g;
}

/**
 * A mausoleum altar of three skulls: a little stone tomb-house with a pitched roof and a dark
 * arched door on a plinth, the three skulls set in a row on the ledge in front. Front faces +z
 * (toward the viewer), feet at y = 0, about 0.29 tall. userData: stones (materials to stain),
 * top (where offerings go in, in local space), door.
 */
export function makeMausoleum() {
  const stone = ps1Lambert({ color: 0x77726a });
  const dark = ps1Lambert({ color: 0x5c5850 });
  const black = ps1Basic({ color: 0x080605 });
  const g = new THREE.Group();
  const box = (w, h, d, y, mat = stone, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(0, y, z);
    g.add(m);
    return m;
  };
  box(0.24, 0.03, 0.2, 0.015, dark); // plinth
  box(0.18, 0.09, 0.12, 0.075, stone, -0.02); // tomb chest
  box(0.21, 0.018, 0.15, 0.129, dark, -0.02); // lid slab
  box(0.12, 0.06, 0.08, 0.168, stone, -0.02); // the little house on top
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 3), dark);
  roof.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  roof.position.set(0, 0.228, -0.02);
  g.add(roof);
  // the arched door, dark as a grave
  const door = new THREE.Group();
  door.position.set(0, 0.158, 0.021);
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.034), black);
  door.add(doorway);
  const arch = new THREE.Mesh(new THREE.CircleGeometry(0.017, 8, 0, Math.PI), black);
  arch.position.y = 0.017;
  door.add(arch);
  g.add(door);
  // a carved band round the chest, and a little iron finial
  box(0.185, 0.008, 0.125, 0.1, dark, -0.02);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.04, 4), ps1Lambert({ color: 0x3e3a36 }));
  finial.position.set(0, 0.3, -0.02);
  g.add(finial);
  // the three skulls, in a row on the ledge, staring out
  for (const x of [-0.065, 0, 0.065]) {
    const sk = makeLooseSkull();
    sk.rotation.y = -Math.PI / 2;
    sk.position.set(x, 0.062, 0.06);
    g.add(sk);
  }
  g.userData = { stones: [stone, dark], top: new THREE.Vector3(0, 0.2, 0.03), door };
  return g;
}

/**
 * Turn a mausoleum altar into a sewage shrine: sludge brims out of the door and slops down the
 * front over the skulls, streaks run down its sides, the stone goes a sour green, and a brown
 * pool spreads round its foot. userData.pool (the pool) and bubbles (to rise and pop).
 */
export function addSewage(g) {
  const sludge = ps1Phong({ color: 0x4a3a1c, specular: 0x403820, shininess: 40 });
  const green = ps1Phong({ color: 0x3e4a1c, specular: 0x303818, shininess: 30 });
  for (const m of g.userData.stones) m.color.lerp(new THREE.Color(0x56603a), 0.45);
  // out of the door, over the lid, down the front
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.05), sludge);
  tongue.position.set(0, 0.141, 0.04);
  g.add(tongue);
  const fall = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.1, 0.006), sludge);
  fall.position.set(0, 0.09, 0.056);
  g.add(fall);
  // streaks down the chest and the plinth
  for (const [x, z, h] of [[-0.07, 0.042, 0.08], [0.05, 0.042, 0.06], [-0.092, -0.03, 0.07], [0.092, 0.0, 0.05]]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(z) > 0.04 ? 0.01 : 0.004, h, Math.abs(z) > 0.04 ? 0.004 : 0.01), green);
    st.position.set(x, 0.12 - h / 2, z);
    g.add(st);
  }
  // the pool round its foot
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10), sludge);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.set(1.15, 0.85, 1);
  pool.position.set(0, 0.032, 0.06);
  g.add(pool);
  const bubbles = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 3), green);
    b.visible = false;
    g.add(b);
    bubbles.push(b);
  }
  g.userData.pool = pool;
  g.userData.bubbles = bubbles;
  return g;
}

/** The banner planted on the shrine's roof. Returns the cloth, to sway. */
export function plantBanner(g) {
  const { pole, banner } = makeBannerStaff();
  pole.position.set(0.075, 0.03, -0.06);
  pole.scale.setScalar(0.9);
  g.add(pole);
  return banner;
}

/** A brass cog, from inside the broken lock. Lying flat, origin at its centre. */
export function makeCog() {
  const brass = ps1Phong({ color: 0xb08838, specular: 0xffe8b0, shininess: 50 });
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 4, 12), brass);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.008, 0.008), brass);
    tooth.position.set(Math.cos(a) * 0.031, 0, Math.sin(a) * 0.031);
    tooth.rotation.y = -a;
    g.add(tooth);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6), brass);
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.005, 0.004), brass);
    spoke.rotation.y = (i / 3) * Math.PI;
    g.add(spoke);
  }
  return g;
}

/**
 * A cherub: a plump, pink, curly-haired infant with small white wings, a white sash across it,
 * rosy cheeks. About a third the beest's height. Origin under it; it faces +x.
 * userData: body (bobs), wings[2] (beat; userData.s is the side).
 */
export function makeCherub() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const skin = ps1Lambert({ color: 0xf0c0a8, flatShading: false });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skin);
  torso.position.y = 0.05;
  torso.scale.set(1, 1.15, 1);
  body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), skin);
  head.position.y = 0.1;
  body.add(head);
  const gold = ps1Lambert({ color: 0xe8c060 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 3), gold);
    curl.position.set(Math.cos(a) * 0.018 - 0.004, 0.115 + Math.abs(Math.sin(a)) * 0.006, Math.sin(a) * 0.018);
    body.add(curl);
  }
  const dark = ps1Basic({ color: 0x2a1a10 });
  const rosy = ps1Basic({ color: 0xe88a90 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.003, 4, 3), dark);
    eye.position.set(0.022, 0.104, s * 0.009);
    body.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.005, 4, 3), rosy);
    cheek.position.set(0.02, 0.095, s * 0.014);
    cheek.scale.set(0.5, 0.7, 1);
    body.add(cheek);
    // stubby arms and legs
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.02, 2, 4), skin);
    arm.position.set(0.012, 0.06, s * 0.03);
    arm.rotation.x = s * 0.5;
    body.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.018, 2, 4), skin);
    leg.position.set(0.006, 0.018, s * 0.012);
    leg.rotation.z = 0.4;
    body.add(leg);
  }
  // a white sash, over one shoulder and round the middle
  const cloth = ps1Lambert({ color: 0xf4f0e8, side: THREE.DoubleSide });
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.007, 4, 10), cloth);
  sash.position.y = 0.045;
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(1, 1, 1.3);
  body.add(sash);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 4, 10), cloth);
  strap.position.y = 0.06;
  strap.rotation.set(0, 0, 0.7);
  body.add(strap);
  // small white wings
  const feather = ps1Lambert({ color: 0xffffff, side: THREE.DoubleSide });
  const wings = [];
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(-0.02, 0.075, s * 0.012);
    body.add(wing);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(-0.02, 0.04, -0.05, 0.035);
    shape.lineTo(-0.04, 0.02);
    shape.lineTo(-0.045, 0.008);
    shape.lineTo(-0.03, 0.0);
    shape.lineTo(0, 0);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), feather);
    w.rotation.y = s * Math.PI / 2;
    wing.add(w);
    wing.userData.s = s;
    wings.push(wing);
  }
  g.userData = { body, wings };
  return g;
}

/** A little patch of garden: green turf, blades of grass, a few flowers. Lying flat, origin at its centre. */
export function makeGarden(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  // the turf: not a neat circle but a ragged, lumpy patch, its edge wandering in and out, two
  // greens mottled over it, and a few stray clumps out past its edge
  const lumpy = (radius, segs, rough) => {
    const geo = new THREE.CircleGeometry(radius, segs);
    const pos = geo.attributes.position;
    const ph = [r() * 6.3, r() * 6.3, r() * 6.3];
    const colors = [];
    const a1 = new THREE.Color(0x4a7a2a);
    const a2 = new THREE.Color(0x3a6420);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const d = Math.hypot(x, y);
      if (d > 1e-6) {
        const a = Math.atan2(y, x);
        const k = 1 + rough * (0.5 * Math.sin(a * 3 + ph[0]) + 0.3 * Math.sin(a * 5 + ph[1]) + 0.2 * Math.sin(a * 9 + ph[2])) + rough * 0.5 * (r() - 0.5);
        pos.setXY(i, x * k, y * k);
      }
      const c = a1.clone().lerp(a2, r() * 0.8);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, ps1Lambert({ vertexColors: true }));
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  g.add(lumpy(0.2, 28, 0.32));
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) {
    const a = r() * Math.PI * 2;
    const clump = lumpy(0.025 + r() * 0.03, 9, 0.4);
    clump.position.set(Math.cos(a) * (0.2 + r() * 0.05), 0.001, Math.sin(a) * (0.2 + r() * 0.05));
    g.add(clump);
  }
  const grass = ps1Lambert({ color: 0x6a9a3a });
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.18;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.03 + r() * 0.025, 3), grass);
    blade.position.set(Math.cos(a) * d, 0.015, Math.sin(a) * d);
    blade.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
    g.add(blade);
  }
  const petals = [0xf0e8f8, 0xf8d040, 0xe07080, 0xa0a0f0];
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.16;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.04, 3), grass);
    stem.position.set(Math.cos(a) * d, 0.02, Math.sin(a) * d);
    g.add(stem);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 3), ps1Basic({ color: petals[i % petals.length] }));
    bloom.position.set(Math.cos(a) * d, 0.042, Math.sin(a) * d);
    bloom.scale.set(1, 0.5, 1);
    g.add(bloom);
  }
  return g;
}

// ------------------------------------------------------------------ the merchant's second wares

/** A red apple with a stalk and a leaf. Origin at its centre. */
export function makeApple() {
  const g = new THREE.Group();
  const skin = ps1Lambert({ color: 0xb02818, flatShading: false });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.03, 9, 7), skin);
  body.scale.set(1, 0.9, 1);
  g.add(body);
  const blush = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 3), ps1Lambert({ color: 0xd8b040 }));
  blush.position.set(0.02, 0.008, 0.012);
  blush.scale.set(0.6, 1, 1);
  g.add(blush);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.018, 3), ps1Lambert({ color: 0x4a3018 }));
  stalk.position.y = 0.032;
  stalk.rotation.z = 0.2;
  g.add(stalk);
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.009, 5), ps1Lambert({ color: 0x3a6a20, side: THREE.DoubleSide }));
  leaf.position.set(0.008, 0.036, 0);
  leaf.scale.set(1.6, 0.7, 1);
  leaf.rotation.set(0.5, 0, 0.6);
  g.add(leaf);
  // bites, taken one by one: pale flesh scooped out of the side (hidden until bitten)
  const flesh = ps1Lambert({ color: 0xf0e0b0 });
  const pipMat = ps1Lambert({ color: 0x3a2008 });
  const bites = [];
  for (const [a, y] of [[0.3, 0.004], [-1.9, -0.004], [2.4, 0.006]]) {
    const bite = new THREE.Group();
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), flesh);
    scoop.scale.set(0.45, 1.05, 1.05);
    bite.add(scoop);
    const pip = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 4, 3), pipMat);
    pip.position.set(0.006, 0.002, 0.004);
    bite.add(pip);
    bite.position.set(Math.cos(a) * 0.027, y, -Math.sin(a) * 0.027);
    bite.rotation.y = a;
    bite.visible = false;
    g.add(bite);
    bites.push(bite);
  }
  g.userData = { body, blush, bites };
  return g;
}

/**
 * An apple core: what's left when the beest's eaten it all round: a pale waist of flesh,
 * the red skin left at the top and the bottom, the stalk, and pips showing.
 */
export function makeAppleCore() {
  const g = new THREE.Group();
  const flesh = ps1Lambert({ color: 0xe8d4a0 });
  const skin = ps1Lambert({ color: 0xa02818 });
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.036, 6), flesh);
  g.add(waist);
  for (const sd of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(sd > 0 ? 0.012 : 0.024, sd > 0 ? 0.024 : 0.012, 0.012, 8), flesh);
    cap.position.y = sd * 0.022;
    g.add(cap);
    const rind = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 4, 0, Math.PI * 2, sd > 0 ? 0 : Math.PI * 0.62, Math.PI * 0.38), skin);
    rind.position.y = sd * 0.006;
    g.add(rind);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const pip = new THREE.Mesh(new THREE.SphereGeometry(0.003, 4, 3), ps1Phong({ color: 0x3a2008, specular: 0x806040, shininess: 30 }));
    pip.scale.set(1, 1.6, 0.8);
    pip.position.set(Math.cos(a) * 0.009, (i % 2 ? 0.004 : -0.004), Math.sin(a) * 0.009);
    g.add(pip);
  }
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.016, 3), ps1Lambert({ color: 0x4a3018 }));
  stalk.position.y = 0.036;
  stalk.rotation.z = 0.25;
  g.add(stalk);
  return g;
}

/** A sapling: a thin green stem with a few leaves, out of a little mound of dark earth. */
export function makeSapling() {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), ps1Lambert({ color: 0x5a4028 }));
  mound.scale.y = 0.35;
  g.add(mound);
  const stemMat = ps1Lambert({ color: 0x5a6a2a });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.004, 0.09, 4), stemMat);
  stem.position.y = 0.045;
  stem.rotation.z = 0.08;
  g.add(stem);
  const leaf = ps1Lambert({ color: 0x62b03a, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.012, 5), leaf);
    l.scale.set(1.7, 0.7, 1);
    const a = i * 2.4;
    l.position.set(Math.cos(a) * 0.012, 0.04 + i * 0.012, Math.sin(a) * 0.012);
    l.rotation.set(0.6, -a, 0.4);
    g.add(l);
  }
  return g;
}

/** An apple pip: a small, glossy brown teardrop. */
export function makeAppleSeed() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), ps1Phong({ color: 0x4a2a10, specular: 0xa08060, shininess: 40 }));
  m.scale.set(1.5, 0.7, 0.9);
  return m;
}

/** A small apple tree: a twisted trunk and a round green crown. grow 0 … 1 scales it up from a sprout. */
export function makeAppleTree(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bark = ps1Lambert({ color: 0x4a3420 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.22, 6), bark);
  trunk.position.y = 0.11;
  trunk.rotation.z = (r() - 0.5) * 0.2;
  g.add(trunk);
  for (const s of [-1, 1]) {
    const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.1, 5), bark);
    bough.position.set(s * 0.03, 0.2, 0);
    bough.rotation.z = -s * 0.7;
    g.add(bough);
  }
  const leaves = ps1Lambert({ color: 0x3a6a24 });
  const crown = new THREE.Group();
  crown.position.y = 0.27;
  g.add(crown);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const clump = new THREE.Mesh(new THREE.SphereGeometry(0.045 + r() * 0.02, 6, 5), leaves);
    clump.position.set(Math.cos(a) * 0.05, (r() - 0.3) * 0.04, Math.sin(a) * 0.05);
    crown.add(clump);
  }
  // (a top clump; Object3D.add returns the parent, so it's placed on its own line)
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), leaves);
  top.position.y = 0.04;
  crown.add(top);
  g.userData.crown = crown;
  return g;
}

/**
 * An iron kettle (a cauldron) on three stubby legs, with a bail handle. userData.contents: a
 * disc inside showing what's in it (hidden when empty), userData.bubbles for a boil.
 */
export function makeKettle() {
  const iron = ps1Lambert({ color: 0x2a2826 });
  const g = new THREE.Group();
  const pts = [
    [0.0, 0.0],
    [0.04, 0.004],
    [0.058, 0.025],
    [0.062, 0.05],
    [0.055, 0.075],
    [0.06, 0.082],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const pot = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), ps1Lambert({ color: 0x2a2826, side: THREE.DoubleSide }));
  pot.position.y = 0.012;
  g.add(pot);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.016, 4), iron);
    leg.position.set(Math.cos(a) * 0.03, 0.006, Math.sin(a) * 0.03);
    g.add(leg);
  }
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.0025, 4, 12, Math.PI), iron);
  bail.position.y = 0.094;
  bail.rotation.y = Math.PI / 2;
  bail.rotation.z = -0.4;
  g.add(bail);
  const contents = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), ps1Lambert({ color: 0x6a4a2a }));
  contents.rotation.x = -Math.PI / 2;
  contents.position.y = 0.07;
  contents.visible = false;
  g.add(contents);
  const bubbles = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.006, 4, 3), ps1Lambert({ color: 0x8a6a40 }));
    b.position.set((Math.random() - 0.5) * 0.06, 0.072, (Math.random() - 0.5) * 0.06);
    bubbles.add(b);
  }
  bubbles.visible = false;
  g.add(bubbles);
  g.userData = { contents, bubbles };
  return g;
}

/** A spade: a long ash handle with a crossbar grip and an iron blade. Lying along x, blade at +x. */
export function makeShovel() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x8a6a40 });
  const iron = ps1Lambert({ color: 0x4a4a48 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.24, 5), wood);
  handle.rotation.z = Math.PI / 2;
  g.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.04, 4), wood);
  grip.position.x = -0.12;
  grip.rotation.x = Math.PI / 2;
  g.add(grip);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.05), iron);
  blade.position.x = 0.145;
  g.add(blade);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.004, 8, 1, false, 0, Math.PI), iron);
  tip.position.x = 0.175;
  tip.rotation.y = Math.PI / 2;
  g.add(tip);
  return g;
}

/**
 * A hole dug in the ground, down into the abyss: a black mouth in a wide spill of fresh, lighter
 * earth and a ring of clods, and far below, a red glow. Lying flat, origin at its centre.
 * userData: glow (shown once it's open).
 */
export function makeHole(radius = 0.13) {
  const g = new THREE.Group();
  const spill = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.9, 14), ps1Lambert({ color: 0x5a3e24 }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.y = 0.002;
  g.add(spill);
  const earth = ps1Lambert({ color: 0x7a5432 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.2;
    const clod = new THREE.Mesh(new THREE.SphereGeometry(0.018 + Math.random() * 0.012, 5, 3), earth);
    clod.position.set(Math.cos(a) * radius * 1.2, 0.01, Math.sin(a) * radius * 1.2);
    clod.scale.set(1.4, 0.7, 1.1);
    g.add(clod);
  }
  const pit = new THREE.Mesh(new THREE.CircleGeometry(radius, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = 0.004;
  g.add(pit);
  // pitch black, but for red: a thin ring of it far down, and a few glints of it on the lip
  // (opened, its material's opacity goes up: wares2.js)
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x7a1006, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(new THREE.RingGeometry(radius * 0.26, radius * 0.34, 16), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.005;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.random() * 1.2;
    const lip = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius * 0.97, 5, 1, a, 0.35 + Math.random() * 0.35), glowMat);
    glow.add(lip);
  }
  g.add(glow);
  g.userData = { pit, glow };
  return g;
}

/** A small lizard: a long low body, a tapering tail, four splayed legs. Faces +x. userData.legs, tail. */
export function makeLizard(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const skin = ps1Lambert({ color: new THREE.Color(0x5a6a2a).lerp(new THREE.Color(0x7a5a2a), r()) });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), skin);
  body.scale.set(2.2, 0.6, 1);
  body.position.y = 0.01;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), skin);
  head.scale.set(1.6, 0.7, 1);
  head.position.set(0.036, 0.011, 0);
  g.add(head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.002, 3, 2), ps1Basic({ color: 0xd8c040 }));
    eye.position.set(0.04, 0.015, s * 0.005);
    g.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.06, 5), skin);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-0.058, 0.009, 0);
  g.add(tail);
  const legs = [];
  for (const [x, s] of [
    [0.018, -1],
    [0.018, 1],
    [-0.016, -1],
    [-0.016, 1],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.018), skin);
    leg.position.set(x, 0.004, s * 0.014);
    g.add(leg);
    legs.push(leg);
  }
  g.userData = { legs, tail };
  return g;
}

/**
 * Reptile traits, from a lizard eaten: overlapping scales down its back, a frill of skin round its
 * neck, slit pupils, a sallow-olive tinge. Returns nothing; done once.
 */
export function addReptileTraits(mesh, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  p.skin.color.lerp(new THREE.Color(0x7a7a40), 0.3);
  const scale = ps1Lambert({ color: p.skin.color.clone().multiplyScalar(0.6) });
  for (let i = 0; i < 12; i++) {
    const f = i / 11 - 0.5;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.003, 0.02 + r() * 0.01), scale);
    plate.position.set(f * 0.1, 0.053 - Math.abs(f) * 0.04, (r() - 0.5) * 0.01);
    plate.rotation.set(0, r(), -f * 0.6);
    p.torso.add(plate);
  }
  const frill = new THREE.Mesh(
    new THREE.CircleGeometry(0.035, 10, Math.PI * 0.15, Math.PI * 1.7),
    ps1Lambert({ color: 0xa06a30, side: THREE.DoubleSide }),
  );
  frill.position.set(-0.012, -0.01, 0);
  frill.rotation.y = Math.PI / 2;
  p.head.add(frill);
  for (const pupil of p.pupils) pupil.scale.set(0.35, 1.3, 1);
}

/**
 * More of a reptile (eggs eaten, after the first: 5.6, the altar's focus): a few more plates
 * down its back and flanks, its skin greener and duller. `k`: how far along (0 … 1).
 */
export function addReptileScales(mesh, seed = 1, k = 0.5) {
  const r = rng(seed);
  const p = mesh.userData;
  p.skin.color.lerp(new THREE.Color(0x6a7a48), 0.18);
  const scale = ps1Lambert({ color: p.skin.color.clone().multiplyScalar(0.55) });
  for (let i = 0; i < 6; i++) {
    const u = (r() - 0.5) * 0.11;
    const side = r() < 0.5 ? -1 : 1;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.016), scale);
    plate.position.set(u, 0.03 - Math.abs(u) * 0.2 - r() * 0.02 * k, side * (0.03 + r() * 0.02 * k));
    plate.rotation.set(side * (0.6 + r() * 0.4), r(), -u * 6);
    p.torso.add(plate);
  }
}

/**
 * The merchant's book (5.7b): a thick little book bound in red leather, with brass clasps, lying
 * flat, its spine along z at x = 0. Two halves, hinged at the spine: the right one (userData.cover)
 * turned over onto the left when closed (rotation.z = π), flat beside it when open (0). Each
 * half's page block shows a page of blackletter. userData: cover, pages (the left half's block,
 * which thins as pages are torn out).
 */
export function makeBook() {
  const g = new THREE.Group();
  const leather = ps1Lambert({ color: 0x7a1414 });
  const W = 0.06; // a half's width (x)
  const L = 0.085; // its length (z)
  const T = 0.012; // a half's page block
  const half = (side) => {
    const h = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(W + 0.004, 0.004, L + 0.006), leather);
    board.position.set((side * (W + 0.004)) / 2, 0.002, 0);
    h.add(board);
    const block = new THREE.Mesh(new THREE.BoxGeometry(W - 0.002, T, L - 0.004), ps1Lambert({ color: 0xdccca0 }));
    block.position.set((side * W) / 2, 0.004 + T / 2, 0);
    h.add(block);
    const page = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.006, L - 0.01), ps1Basic({ map: pageTexture(side > 0 ? 2 : 1) }));
    page.rotation.x = -Math.PI / 2;
    page.position.set((side * W) / 2, 0.004 + T + 0.0005, 0);
    h.add(page);
    h.userData = { block, page };
    return h;
  };
  const left = half(-1);
  g.add(left);
  const cover = half(1);
  g.add(cover);
  // brass clasps on the cover's edge
  const brass = ps1Phong({ color: 0xb89040, specular: 0xffe0a0, shininess: 50 });
  for (const z of [-0.025, 0.025]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.005, 0.008), brass);
    clasp.position.set(W + 0.006, 0.003, z);
    cover.add(clasp);
  }
  // a raised band or two on the spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L + 0.006, 6, 1, false, 0, Math.PI), leather);
  spine.rotation.x = Math.PI / 2;
  spine.rotation.y = Math.PI / 2;
  g.add(spine);
  cover.rotation.z = Math.PI; // closed
  cover.position.y = 2 * (0.004 + T) + 0.004; // (turned over onto the left half)
  // a leaf being torn out: hinged at the spine, lying on the right-hand page; it lifts as it's
  // pulled (rotation.z), hidden till then
  const leaf = new THREE.Group();
  leaf.position.y = 0.004 + T + 0.001;
  const leafPage = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.006, L - 0.01), ps1Basic({ map: pageTexture(3), side: THREE.DoubleSide }));
  leafPage.rotation.x = -Math.PI / 2;
  leafPage.position.x = W / 2;
  leaf.add(leafPage);
  leaf.visible = false;
  g.add(leaf);
  g.userData = { cover, left, leaf, pages: left.userData.block, coverPages: cover.userData.block, W, T };
  return g;
}

/** A page torn out of the book: a leaf of blackletter, a little curled. Origin at its middle. */
export function makePage(seed = 1) {
  const g = new THREE.Group();
  const mat = ps1Basic({ map: pageTexture(1 + (seed % 3)), side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.075), mat);
    leaf.rotation.x = -Math.PI / 2;
    leaf.rotation.y = s * 0.18; // (a gentle curl along it)
    leaf.position.x = s * 0.0125;
    leaf.position.y = 0.002;
    g.add(leaf);
  }
  return g;
}

/** The merchant's ball: a leather ball, red and cream, stitched. Origin at its middle; radius 0.03. */
export function makeBall() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 7), ps1Lambert({ map: ballTexture(), flatShading: false }));
  g.add(ball);
  g.userData = { ball };
  return g;
}

/**
 * The rat that was inside the ball: a little grey-brown body, pink ears and nose, a long pink tail,
 * black bead eyes, four little legs. Faces +x, feet at y = 0. userData: body, head, tail (segments),
 * legs, ears.
 */
export function makeRat(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const fur = ps1Lambert({ color: new THREE.Color(0x5e5048).lerp(new THREE.Color(0x7a6a58), r()), flatShading: false });
  const pink = ps1Lambert({ color: 0xd89a94 });
  const black = ps1Basic({ color: 0x050303 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), fur);
  body.scale.set(1.5, 0.9, 1);
  body.position.y = 0.022;
  g.add(body);
  const head = new THREE.Group();
  head.position.set(0.03, 0.026, 0);
  g.add(head);
  const skull = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 7), fur);
  skull.rotation.z = -Math.PI / 2;
  skull.position.x = 0.01;
  head.add(skull);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.004, 5, 4), pink);
  nose.position.x = 0.028;
  head.add(nose);
  const ears = [];
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.007, 7), pink);
    ear.position.set(-0.002, 0.011, s * 0.008);
    ear.rotation.y = s * 0.4;
    ear.material.side = THREE.DoubleSide;
    head.add(ear);
    ears.push(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 4, 3), black);
    eye.position.set(0.012, 0.005, s * 0.006);
    head.add(eye);
  }
  // the long tail, in segments (so it can swish)
  const tail = [];
  let parent = g;
  let at = new THREE.Vector3(-0.032, 0.02, 0);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.copy(at);
    parent.add(seg);
    const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0025, 0.018, 4), pink);
    piece.rotation.z = Math.PI / 2;
    piece.position.x = -0.009;
    seg.add(piece);
    tail.push(seg);
    parent = seg;
    at = new THREE.Vector3(-0.018, 0, 0);
  }
  const legs = [];
  for (const [x, s] of [
    [0.018, -1],
    [0.018, 1],
    [-0.016, -1],
    [-0.016, 1],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.014, 4), pink);
    leg.position.set(x, 0.007, s * 0.012);
    g.add(leg);
    legs.push(leg);
  }
  g.userData = { body, head, tail, legs, ears };
  return g;
}

/**
 * Mammal traits, from the rat eaten (5.7b, the ball): tufts of brownish fur over its back, round
 * pink-lined ears, whiskers at the base of its beak, its skin a warmer brown. `more` (a second):
 * shaggier. Returns nothing.
 */
export function addMammalTraits(mesh, more = false, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  p.skin.color.lerp(new THREE.Color(0x8a6a50), more ? 0.25 : 0.3);
  const fur = ps1Lambert({ color: 0x5e4a3a });
  for (let i = 0; i < (more ? 14 : 10); i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.016 + r() * 0.01, 4), fur);
    const d = new THREE.Vector3((r() - 0.5) * 1.6, 0.5 + r() * 0.6, (r() - 0.5) * 1.4).normalize();
    tuft.position.copy(d).multiplyScalar(0.053);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().lerp(new THREE.Vector3(-1, 0, 0), 0.4).normalize());
    p.torso.add(tuft);
  }
  if (more) return;
  const pink = ps1Lambert({ color: 0xc88a80, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.014, 8), pink);
    ear.position.set(-0.012, 0.03, s * 0.02);
    ear.rotation.y = s * 0.5;
    p.skull.add(ear);
    for (const k of [-1, 1]) {
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.0005, 0.0005, 0.035, 3), ps1Basic({ color: 0x2a2018 }));
      whisker.rotation.set(s * 1.2, 0, Math.PI / 2 + k * 0.2);
      whisker.position.set(0.035, -0.012, s * 0.016);
      p.head.add(whisker);
    }
  }
}

/**
 * A brazier (5.5, light and dark): a wrought-iron fire basket on three splayed legs, its bowl a
 * cage of iron bands full of black coals. Lit, a fire burns in it (userData.flame, a big
 * makeFlame, hidden till then) and the coals glow (userData.coals). Origin at its feet; about
 * 0.34 tall, the bowl's rim at userData.rimY.
 */
export function makeBrazier(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const iron = ps1Lambert({ color: 0x2a2622 });
  const H = 0.26; // the bowl's foot
  // three splayed legs, with little curled feet
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + r() * 0.2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, H + 0.02, 4), iron);
    leg.position.set(Math.cos(a) * 0.05, H / 2, Math.sin(a) * 0.05);
    leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.003, 3, 6, Math.PI * 1.4), iron);
    foot.position.set(Math.cos(a) * 0.085, 0.008, Math.sin(a) * 0.085);
    foot.rotation.y = -a;
    g.add(foot);
  }
  // the bowl: a cage of iron bands
  const bowl = new THREE.Group();
  bowl.position.y = H;
  g.add(bowl);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.012, 7), iron);
  bowl.add(base);
  for (const [y, rad] of [
    [0.03, 0.06],
    [0.065, 0.085],
  ]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.0045, 3, 10), iron);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    bowl.add(band);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.075, 0.005), iron);
    rib.position.set(Math.cos(a) * 0.058, 0.035, Math.sin(a) * 0.058);
    rib.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    bowl.add(rib);
  }
  // the coals heaped in it
  const coalMat = ps1Lambert({ color: 0x141010, emissive: new THREE.Color(0x000000) });
  for (let i = 0; i < 9; i++) {
    const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.014 + r() * 0.008, 0), coalMat);
    const a = r() * Math.PI * 2;
    const d = r() * 0.045;
    coal.position.set(Math.cos(a) * d, 0.035 + r() * 0.02, Math.sin(a) * d);
    coal.rotation.set(r() * 3, r() * 3, r() * 3);
    bowl.add(coal);
  }
  const flame = makeFlame();
  flame.scale.setScalar(3.2);
  flame.position.y = 0.05;
  flame.visible = false;
  bowl.add(flame);
  g.userData = { flame, coals: coalMat, rimY: H + 0.07, bowl };
  return g;
}

/**
 * The moth-winged demon (drawn by three lights or more: 5.5): a little grotesque, pot-bellied
 * thing with a long-beaked bird's head, spindly arms and legs, feathery antennae, on two pairs of
 * broad, mottled moth wings, dusty brown with an eyespot on each forewing. Faces +x. userData:
 * wings ([left fore, left hind, right fore, right hind] pivots), body, head.
 */
export function makeMothDemon(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const flesh = ps1Lambert({ color: 0x9a8070 });
  const dark = ps1Lambert({ color: 0x3a2a20 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), flesh);
  body.scale.set(1.1, 1.25, 1);
  g.add(body);
  const head = new THREE.Group();
  head.position.set(0.02, 0.05, 0);
  g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), dark);
  head.add(skull);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.06, 5), ps1Lambert({ color: 0x5a4a30 }));
  beak.rotation.z = -Math.PI / 2 - 0.4;
  beak.position.set(0.035, -0.012, 0);
  head.add(beak);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.005, 4, 3), ps1Basic({ color: 0xe8d070 }));
    eye.position.set(0.014, 0.006, s * 0.011);
    head.add(eye);
    // feathery antennae, swept back
    const ant = new THREE.Group();
    ant.position.set(0.004, 0.018, s * 0.008);
    ant.rotation.set(s * 0.4, 0, 0.5);
    head.add(ant);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 3), dark);
    stalk.position.y = 0.025;
    ant.add(stalk);
    for (let i = 0; i < 4; i++) {
      const barb = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.012, 3), dark);
      barb.position.y = 0.012 + i * 0.01;
      barb.rotation.z = 1.2;
      ant.add(barb);
    }
  }
  // spindly limbs, dangling
  for (const [x, y, s] of [
    [0.015, -0.01, -1],
    [0.015, -0.01, 1],
    [-0.01, -0.035, -1],
    [-0.01, -0.035, 1],
  ]) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.0015, 0.05, 3), flesh);
    limb.position.set(x, y - 0.02, s * 0.018);
    limb.rotation.x = s * 0.2;
    g.add(limb);
  }
  // the wings: dusty brown, mottled, an eyespot on each forewing
  const tex = new THREE.CanvasTexture(
    (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const x = c.getContext('2d');
      x.fillStyle = '#7a6044';
      x.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 40; i++) {
        x.fillStyle = r() < 0.5 ? 'rgba(60,40,24,0.6)' : 'rgba(170,140,100,0.5)';
        x.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 2, 2);
      }
      x.fillStyle = '#2a1a10';
      x.beginPath();
      x.arc(20, 14, 5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#d8b060';
      x.beginPath();
      x.arc(20, 14, 2.5, 0, Math.PI * 2);
      x.fill();
      return c;
    })(),
  );
  tex.magFilter = THREE.NearestFilter;
  const wingMat = ps1Lambert({ map: tex, side: THREE.DoubleSide });
  const wings = [];
  for (const s of [-1, 1]) {
    for (const [fore, len, wid, back] of [
      [true, 0.14, 0.1, 0.0],
      [false, 0.1, 0.08, -0.04],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(back + 0.005, 0.02, s * 0.012);
      g.add(pivot);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(wid * 0.9, len * 0.4, wid * 0.5, len);
      shape.quadraticCurveTo(-wid * 0.3, len * 0.8, -wid * 0.35, len * 0.2);
      shape.lineTo(0, 0);
      const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape, 5), wingMat);
      // lying out sideways (along ±z), flat (in the xz plane)
      wing.rotation.x = s * Math.PI / 2;
      wing.rotation.z = fore ? 0.1 : -0.5;
      pivot.add(wing);
      pivot.userData.side = s;
      wings.push(pivot);
    }
  }
  g.userData = { wings, body, head };
  return g;
}

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * A peacock fan flower (5.5), after the Garden of Earthly Delights: a crown of feathery red-orange
 * leaves like tongues of flame, a pale stalk curving up out of them, and at its top a cream
 * thistle head bristling with long spines that open out like a sunburst, over a great dark teal
 * fan speckled like a peacock's tail. The fan's speckles and the head glimmer faintly (`glow`), so
 * it shows out in the dark. Faces +z, about 0.5 m tall. userData: stem (the swaying stalk), crown
 * (at its top), grow(t) (0 a shoot … 1 full-grown, the spines open).
 */
export function makeFanFlower(seed = 1, glow = 0.5) {
  const r = rng(seed);
  const g = new THREE.Group();
  const paint = (size, fn) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    fn(c.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  };
  // shape uvs are in metres: stretch them over the texture
  const fitUv = (geo, w, h, y0 = 0) => {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, (pos.getY(i) - y0) / h);
    uv.needsUpdate = true;
  };

  // --- the leaves: feathery tongues of flame, red at the foot, orange and gold at the tips
  const leafTex = paint(32, (x, n) => {
    const grad = x.createLinearGradient(0, n, 0, 0);
    grad.addColorStop(0, '#5a120c');
    grad.addColorStop(0.45, '#b8361a');
    grad.addColorStop(0.8, '#e07a2c');
    grad.addColorStop(1, '#f2c060');
    x.fillStyle = grad;
    x.fillRect(0, 0, n, n);
    x.strokeStyle = 'rgba(250,210,140,0.7)';
    x.beginPath();
    x.moveTo(n / 2, n);
    x.lineTo(n / 2, 2);
    for (let k = 0; k < 6; k++) {
      const y = n - 4 - k * 5;
      x.moveTo(n / 2, y);
      x.lineTo(n / 2 - 9, y - 5);
      x.moveTo(n / 2, y);
      x.lineTo(n / 2 + 9, y - 5);
    }
    x.stroke();
  });
  const leafMat = ps1Lambert({ map: leafTex, emissive: 0xffffff, emissiveMap: leafTex, emissiveIntensity: glow * 0.25, side: THREE.DoubleSide });
  const leaves = new THREE.Group();
  g.add(leaves);
  const nLeaves = 6 + Math.floor(r() * 3);
  for (let i = 0; i < nLeaves; i++) {
    const L = 0.14 + r() * 0.1;
    const W = 0.022 + r() * 0.01;
    // a serrated, deep-lobed outline, widest a third of the way up
    const sh = new THREE.Shape();
    const lobes = 5;
    sh.moveTo(0, 0);
    for (let k = 1; k <= lobes; k++) {
      const f = k / (lobes + 1);
      const w = W * Math.sin(Math.PI * Math.pow(f, 0.7));
      sh.lineTo(w, L * (f - 0.06));
      sh.lineTo(w * 0.45, L * f);
    }
    sh.lineTo(0, L);
    for (let k = lobes; k >= 1; k--) {
      const f = k / (lobes + 1);
      const w = W * Math.sin(Math.PI * Math.pow(f, 0.7));
      sh.lineTo(-w * 0.45, L * f);
      sh.lineTo(-w, L * (f - 0.06));
    }
    sh.lineTo(0, 0);
    const geo = new THREE.ShapeGeometry(sh, 1);
    fitUv(geo, W * 2.2, L);
    // curling outward toward the tip, and twisting a little
    const pos = geo.attributes.position;
    const curl = 0.25 + r() * 0.35;
    for (let j = 0; j < pos.count; j++) {
      const y = pos.getY(j) / L;
      pos.setZ(j, curl * L * y * y + Math.abs(pos.getX(j)) * -0.4);
    }
    geo.computeVertexNormals();
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / nLeaves) * Math.PI * 2 + r() * 0.5;
    leaves.add(pivot);
    const leaf = new THREE.Mesh(geo, leafMat);
    leaf.rotation.x = 0.12 + r() * 0.4; // leaning out, a plume
    pivot.add(leaf);
  }

  // --- the stalk, curving up out of the leaves
  const stem = new THREE.Group();
  g.add(stem);
  const H = 0.4 + r() * 0.08;
  const lean = (r() - 0.5) * 0.06;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02 + lean, H * 0.35, -0.005),
    new THREE.Vector3(-0.012 + lean, H * 0.7, 0.008),
    new THREE.Vector3(0.015 + lean * 2, H, 0.015),
  ]);
  const stalkMat = ps1Lambert({ color: 0xc8b48a });
  stem.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0075, 4, false), stalkMat));
  // a leaf or two up the stalk
  for (const f of [0.3, 0.55]) {
    if (r() < 0.35) continue;
    const p = curve.getPoint(f);
    const small = leaves.children[Math.floor(r() * leaves.children.length)].children[0].clone();
    small.scale.setScalar(0.45);
    small.position.copy(p);
    small.rotation.set(0.9, r() * Math.PI * 2, 0);
    stem.add(small);
  }
  const crown = new THREE.Group();
  crown.position.copy(curve.getPoint(1));
  stem.add(crown);

  // --- the fan: a great teardrop, dark navy to teal, speckled in rows like a peacock's tail
  // small speckles in rows curving round from the stalk (canvas: the stalk at the bottom middle)
  const spots = [];
  for (let ring = 0; ring < 12; ring++) {
    const rr = 6 + ring * 4.6;
    const count = 4 + ring * 2;
    for (let k = 0; k < count; k++) {
      const a = -1.15 + ((k + (ring % 2) * 0.5) / count) * 2.3;
      spots.push({ x: 32 + Math.sin(a) * rr * 0.75, y: 64 - Math.cos(a) * rr, cream: (k + ring) % 3 === 0 || r() < 0.2, big: ring > 6 && r() < 0.3 });
    }
  }
  const spotsAt = (x, n) => {
    for (const sp of spots) {
      x.fillStyle = sp.cream ? '#ece2c0' : '#58c0c8';
      x.fillRect(Math.round(sp.x), Math.round(sp.y), sp.big ? 2 : 1, sp.big ? 2 : 1);
    }
  };
  const fanTex = paint(64, (x, n) => {
    const grad = x.createRadialGradient(n / 2, n, 2, n / 2, n, n);
    grad.addColorStop(0, '#2a6a6a');
    grad.addColorStop(0.45, '#1c4462');
    grad.addColorStop(0.85, '#122440');
    grad.addColorStop(1, '#2c4a3a');
    x.fillStyle = grad;
    x.fillRect(0, 0, n, n);
    // ribs fanning out from the stalk
    x.strokeStyle = 'rgba(8,14,26,0.7)';
    for (let k = 0; k < 11; k++) {
      const a = -0.9 + k * 0.18;
      x.beginPath();
      x.moveTo(n / 2, n);
      x.lineTo(n / 2 + Math.sin(a) * n, n - Math.cos(a) * n);
      x.stroke();
    }
    spotsAt(x, n);
  });
  const fanGlow = paint(64, (x, n) => {
    x.fillStyle = '#000';
    x.fillRect(0, 0, n, n);
    spotsAt(x, n);
  });
  const fanMat = ps1Lambert({ map: fanTex, emissive: 0xffffff, emissiveMap: fanGlow, emissiveIntensity: glow, side: THREE.DoubleSide });
  const FL = 0.19 + r() * 0.04;
  const fanShape = new THREE.Shape();
  fanShape.moveTo(0, 0);
  fanShape.bezierCurveTo(FL * 0.45, FL * 0.15, FL * 0.62, FL * 0.82, 0, FL);
  fanShape.bezierCurveTo(-FL * 0.62, FL * 0.82, -FL * 0.45, FL * 0.15, 0, 0);
  const fanGeo = new THREE.ShapeGeometry(fanShape, 6);
  fitUv(fanGeo, FL * 0.9, FL);
  {
    // cupped, the rim curling forward
    const pos = fanGeo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const fx = pos.getX(j) / FL;
      const fy = pos.getY(j) / FL;
      pos.setZ(j, FL * (0.5 * fx * fx + 0.15 * fy * fy));
    }
    fanGeo.computeVertexNormals();
  }
  const fan = new THREE.Mesh(fanGeo, fanMat);
  const fanPivot = new THREE.Group();
  fanPivot.position.set(0, -0.012, -0.018);
  fanPivot.rotation.z = Math.PI + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.4); // hanging, off to one side
  fanPivot.add(fan);
  crown.add(fanPivot);

  // --- the head: a cream thistle in a tan calyx, bristling with long spines
  const cream = ps1Lambert({ color: 0xe8dcb4, emissive: 0x6a5c40, emissiveIntensity: glow });
  const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.035, 7), ps1Lambert({ color: 0x8a7a4a }));
  calyx.rotation.x = Math.PI;
  calyx.position.y = 0.005;
  crown.add(calyx);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 5), cream);
  head.scale.set(1, 0.85, 0.9);
  head.position.y = 0.028;
  crown.add(head);
  const spineMat = ps1Lambert({ color: 0xf0e6c8, emissive: 0x5a5038, emissiveIntensity: glow });
  const tipMat = ps1Lambert({ color: 0xb88a50 });
  const spines = [];
  const nSpines = 20 + Math.floor(r() * 6);
  for (let i = 0; i < nSpines; i++) {
    const pivot = new THREE.Group();
    pivot.position.y = 0.028;
    crown.add(pivot);
    const len = 0.05 + r() * 0.04;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0028, len, 3), spineMat);
    spine.position.y = len / 2 + 0.02;
    pivot.add(spine);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 4, 3), tipMat);
    tip.position.y = len + 0.02;
    pivot.add(tip);
    // a sunburst, fullest at the top, a few round the sides and down
    const phi = -1.9 + (i / (nSpines - 1)) * 3.8 + (r() - 0.5) * 0.15;
    pivot.userData.open = { z: phi, x: (r() - 0.5) * 0.9 };
    pivot.userData.shut = { z: phi * 0.12, x: 0 };
    spines.push(pivot);
  }

  const grow = (t) => {
    leaves.scale.setScalar(Math.max(0.001, smooth(t / 0.3)));
    stem.scale.setScalar(Math.max(0.001, smooth((t - 0.1) / 0.5)));
    crown.scale.setScalar(Math.max(0.001, smooth((t - 0.45) / 0.35)));
    const open = smooth((t - 0.65) / 0.35);
    fanPivot.scale.set(0.3 + 0.7 * open, 0.55 + 0.45 * open, 1);
    for (const p of spines) {
      const o = p.userData.open;
      const sh = p.userData.shut;
      p.rotation.z = sh.z + (o.z - sh.z) * open;
      p.rotation.x = sh.x + (o.x - sh.x) * open;
    }
  };
  grow(1);
  g.userData = { stem, crown, spines, grow };
  return g;
}

/** The gems the skeletons dig up (5.6, gems): Bosch's crimson, his aquamarine, a green, a violet. */
export const GEM_COLOURS = [0xc0182a, 0x2a9cc0, 0x2f9a58, 0x8a4ab8];

/**
 * A gem dug up out of the dark: a cut stone, faceted (a stretched octahedron), glassy, and a
 * glint that comes and goes. Origin at its middle; about 0.04 tall. userData.glint.
 */
export function makeGem(colour = GEM_COLOURS[0], seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const c = new THREE.Color(colour);
  const stone = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.017, 0),
    ps1Phong({ color: c, emissive: c.clone().multiplyScalar(0.25), specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.9 }),
  );
  stone.scale.set(1, 1.25, 0.8);
  stone.rotation.y = r() * Math.PI;
  g.add(stone);
  // a table cut across its top
  const table = new THREE.Mesh(new THREE.CircleGeometry(0.007, 6), ps1Basic({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.5), side: THREE.DoubleSide }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = 0.017;
  g.add(table);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glint.position.set(0.006, 0.012, 0.006);
  glint.scale.setScalar(0.03);
  g.add(glint);
  g.userData.glint = glint;
  return g;
}

/**
 * Crystals sprouting on a beest that has eaten gems: a cluster of glassy shards, the gem's colour,
 * on its back and its head (more with each gem). `n`: which gem this is (they go in different
 * places).
 */
export function addCrystals(mesh, colour, n = 0, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const c = new THREE.Color(colour);
  const glass = ps1Phong({ color: c, emissive: c.clone().multiplyScalar(0.3), specular: 0xffffff, shininess: 100, transparent: true, opacity: 0.85 });
  const shards = [];
  for (let i = 0; i < 4; i++) {
    const onHead = (n + i) % 4 === 3;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.008 + r() * 0.005, 0.035 + r() * 0.03, 4), glass);
    // out of its skin, along its back (or on its crown)
    const d = onHead ? new THREE.Vector3(r() - 0.6, 0.8 + r() * 0.4, (r() - 0.5) * 0.8) : new THREE.Vector3((r() - 0.5) * 1.6, 0.7 + r() * 0.5, (r() - 0.5) * 1.1);
    d.normalize();
    shard.position.copy(d).multiplyScalar(onHead ? 0.032 : 0.052);
    shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    shard.userData.crystal = true;
    (onHead ? p.skull : p.torso).add(shard);
    shards.push(shard);
  }
  return shards;
}

/**
 * A roach: a flat, glossy dark-brown oval with a paler shield behind its head, two long
 * antennae and six spindly legs. Faces +x, belly at y = 0. userData: legs, antennae.
 */
export function makeRoach(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const shell = ps1Phong({ color: new THREE.Color(0x4a2a14).lerp(new THREE.Color(0x6a3a1a), r()), specular: 0x9a7050, shininess: 60 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 5), shell);
  body.scale.set(1.9, 0.45, 1.15);
  body.position.y = 0.006;
  g.add(body);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), ps1Phong({ color: 0x8a6030, specular: 0x9a7050, shininess: 40 }));
  shield.scale.set(1, 0.4, 1.3);
  shield.position.set(0.018, 0.007, 0);
  g.add(shield);
  const dark = ps1Basic({ color: 0x1a0e06 });
  const antennae = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.025, 0.007, s * 0.003);
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0008, 0.04, 3), dark);
    strand.position.x = 0.02;
    strand.rotation.z = -Math.PI / 2;
    a.add(strand);
    a.rotation.y = s * 0.35;
    a.rotation.z = 0.25;
    g.add(a);
    antennae.push(a);
  }
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1;
    const leg = new THREE.Group();
    leg.position.set(0.012 - Math.floor(i / 2) * 0.011, 0.004, s * 0.008);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.018, 3), dark);
    seg.position.z = s * 0.008;
    seg.rotation.x = Math.PI / 2;
    leg.add(seg);
    leg.rotation.y = (Math.floor(i / 2) - 1) * -0.5 * s;
    leg.rotation.x = s * -0.3;
    g.add(leg);
    legs.push(leg);
  }
  g.userData = { legs, antennae };
  return g;
}

/**
 * Bug traits, from roaches eaten: a glossy brown shell in plates over its back, long antennae
 * from its brow, and a second pair of spindly legs under it. amount 0 … 1.
 */
export function addBugTraits(mesh, amount = 1, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const shell = ps1Phong({ color: 0x4a2a14, specular: 0x9a7050, shininess: 60 });
  const plates = 3 + Math.round(3 * amount);
  for (let i = 0; i < plates; i++) {
    const f = plates === 1 ? 0 : i / (plates - 1) - 0.5;
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), shell);
    plate.scale.set(0.7, 0.35, 1.25);
    plate.position.set(f * 0.08, 0.035 - Math.abs(f) * 0.02, 0);
    plate.rotation.z = -f * 0.6;
    p.torso.add(plate);
  }
  const dark = ps1Basic({ color: 0x1a0e06 });
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.012, 0.028, s * 0.012);
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0016, 0.08 + 0.04 * amount, 3), dark);
    strand.position.y = (0.08 + 0.04 * amount) / 2;
    a.add(strand);
    a.rotation.set(s * 0.4, 0, -0.6);
    p.skull.add(a);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.002, 0.07, 4), dark);
      leg.position.set(-0.01 - i * 0.025, -0.04, s * 0.04);
      leg.rotation.set(s * 0.5, 0, (r() - 0.5) * 0.4);
      p.torso.add(leg);
    }
  }
}

/** One loose bone from a broken skeleton. Origin at its middle, lying along x. */
export function makeLooseBone(seed = 1) {
  const r = rng(seed);
  const { bone } = boneMat();
  const len = 0.05 + r() * 0.05;
  const g = boneBetween(new THREE.Vector3(-len / 2, 0, 0), new THREE.Vector3(len / 2, 0, 0), 0.007, bone);
  g.userData.length = len;
  return g;
}

/**
 * Change a beest's model into its evolved form (see src/sim/evolution.js). Works on
 * the existing parts, so everything it was born with stays. Returns notes for the
 * animation (e.g. a long weak neck to droop) and anything that fell off.
 */
export function evolveBeestModel(mesh, evo, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const notes = { longNeck: false, beakFell: false };
  const boneMat = ps1Lambert({ color: 0xd8cdb0 });
  const add = (parent, geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };

  // Staring into the mirror: it stands up like its reflection. Longer, straighter legs on flat
  // feet, the body tipped upright, and little bare arms with hands in place of its wings.
  if (evo.biped) {
    const b = evo.biped;
    const k = 1 + 0.7 * b;
    for (const hip of p.legs) {
      hip.scale.y = k;
      hip.position.y = 0.066 * k + 0.004;
      if (b > 0.45 && !hip.userData.human) {
        hip.children.forEach((c, i) => i > 0 && (c.visible = false)); // (the bird's toes)
        add(hip, new THREE.BoxGeometry(0.034, 0.005 / k, 0.016), p.shin, [0.01, -0.066, 0]);
      }
    }
    notes.standUp = 0.066 * (k - 1);
    notes.upright = 0.65 * b;
    if (b > 0.35) {
      for (const w of p.wings) w.visible = false;
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(0.02, 0.02, s * 0.048);
        arm.rotation.set(s * 0.25, 0, -0.35);
        arm.userData.mirrorArm = true; // (round four's arms take their place)
        p.torso.add(arm);
        add(arm, new THREE.CylinderGeometry(0.005, 0.004, 0.045, 4), p.skin, [0, -0.022, 0]);
        add(arm, new THREE.SphereGeometry(0.007, 5, 4), p.skin, [0.003, -0.047, 0], [0, 0, 0], [1, 1.3, 0.7]);
        for (let f = 0; f < 3; f++) add(arm, new THREE.CylinderGeometry(0.0015, 0.0012, 0.012, 3), p.skin, [0.006, -0.055, (f - 1) * 0.004], [0, 0, 0.3]);
      }
    }
  }

  // Straw keeps it a bird: a crest of quills, feathered wings, a fanned tail, a longer beak.
  if (evo.bird) {
    const feather = ps1Lambert({ color: p.skin.color.clone().lerp(new THREE.Color(0x6a3a1a), 0.55) });
    for (let i = 0; i < 3; i++) add(p.skull, new THREE.ConeGeometry(0.006, 0.05 + 0.02 * evo.bird, 4), feather, [-0.01 - i * 0.012, 0.035, (i - 1) * 0.006], [0, 0, 0.5 + i * 0.25]);
    // real feathered wings in place of the stubs, folded along its sides
    notes.wings = [];
    for (const [i, w] of p.wings.entries()) {
      const s = i === 0 ? -1 : 1;
      const fw = makeFeatherWing(s, feather.color, 0.5 + 0.3 * evo.bird);
      fw.position.set(0.015, 0.025, s * 0.045);
      p.torso.add(fw);
      notes.wings.push(fw);
      w.visible = false;
    }
    for (let i = 0; i < 3; i++) add(p.body, new THREE.ConeGeometry(0.006, 0.06, 3), feather, [-0.085, 0.02, (i - 1) * 0.014], [(i - 1) * 0.3, 0, Math.PI / 2 + 0.6]);
    p.beak.scale.y *= 1 + 0.35 * evo.bird;
  }

  // Blood makes it less of a bird: the beak shrinks to a toothy snout, ears grow, the
  // wings wither, the tail grows long and bare, the skin reddens.
  if (evo.bestial) {
    const a = evo.bestial;
    p.beak.scale.y *= 1 - 0.6 * a;
    p.beak.position.x -= 0.025 * a;
    p.jaw.scale.multiplyScalar(1 - 0.4 * a);
    const tooth = ps1Basic({ color: 0xf0e8d8 });
    addTeeth(p, tooth, a);
    for (const s of [-1, 1]) add(p.skull, new THREE.ConeGeometry(0.01, 0.035 * (0.6 + a), 4), p.skin, [-0.01, 0.03, s * 0.022], [s * 0.4, 0, 0.35]);
    for (const wing of p.wings) wing.scale.multiplyScalar(1 - 0.75 * a);
    for (const wing of notes.wings ?? []) wing.scale.multiplyScalar(1 - 0.5 * a);
    p.tail.scale.set(0.7, 1 + 1.8 * a, 0.7);
    p.skin.color.lerp(new THREE.Color(0xb85a48), 0.4 * a);
  }

  // Mostly flies: frog traits on the same odd little demon, not a frog. Its beak stays,
  // but under it hangs a pale throat sac that swells and sags (notes.sac); its eyes bulge
  // up out of its skull, one higher than the other; warts come up across its back in a
  // sickly olive; its feet grow long webbed toes and its thighs thicken; and it keeps a long
  // sticky tongue rolled up in its mouth (notes.tongue).
  if (evo.frog) {
    const a = evo.frog;
    p.skull.scale.set(1.05, 0.9, 1.15); // a little broader and flatter
    p.jaw.scale.z *= 1.6; // a wider gape under the beak
    p.eyes.forEach((eye, i) => {
      eye.position.y += i ? 0.02 : 0.011; // lopsided
      eye.position.x -= 0.004;
      add(p.head, new THREE.SphereGeometry(0.013, 6, 4), p.skin, [eye.position.x - 0.002, eye.position.y - 0.007, eye.position.z], [0, 0, 0], [1, 0.7, 1]);
    });
    notes.eyeBulge = 1.2 + 0.15 * a;
    const sacMat = ps1Lambert({ color: p.skin.color.clone().lerp(new THREE.Color(0xe8dcb0), 0.6), flatShading: false });
    const sac = add(p.head, new THREE.SphereGeometry(0.02, 7, 5), sacMat, [0.022, -0.032, 0], [0, 0, 0], [1, 0.8, 1.1]);
    notes.sac = sac;
    const wart = ps1Lambert({ color: p.skin.color.clone().lerp(new THREE.Color(0x5a6a2a), 0.65) });
    const warts = 6 + Math.round(8 * a);
    for (let i = 0; i < warts; i++) {
      const u = r() * Math.PI * 2;
      const v = 0.1 + r() * 1.1;
      const w = 0.005 + r() * 0.006;
      add(p.torso, new THREE.SphereGeometry(w, 4, 3), wart, [Math.cos(u) * 0.052 * Math.cos(v), Math.sin(v) * 0.05, Math.sin(u) * 0.05 * Math.cos(v)]);
    }
    for (let i = 0; i < 3; i++) add(p.skull, new THREE.SphereGeometry(0.004 + r() * 0.003, 4, 3), wart, [-0.01 + r() * 0.02, 0.03, (r() - 0.5) * 0.04]);
    p.skin.color.lerp(new THREE.Color(0x8a8a5a), 0.2 * a); // only a sallow tinge
    for (const leg of p.legs) {
      add(leg, new THREE.SphereGeometry(0.013, 6, 4), p.skin, [-0.003, -0.014, 0], [0, 0, 0], [1.2, 1.1, 1]); // a thick thigh
      if (!leg.userData.human) add(leg, new THREE.BoxGeometry(0.04, 0.002, 0.03), p.shin, [0.018, -0.066, 0]); // long webbed toes
    }
    notes.tongue = addTongue(p);
  }

  // Mushrooms eaten: pale and spongy. Its skin blanches to a mushroom's off-white, its body puffs
  // up soft, and its hide is pitted all over with pores; it squashes like a sponge (in the session).
  if (evo.spongy) {
    const a = evo.spongy;
    p.skin.color.lerp(new THREE.Color(0xe6dccb), 0.55 * a);
    p.shin.color.lerp(new THREE.Color(0xd0c4b0), 0.45 * a);
    puffUp(p, a);
    const pore = ps1Basic({ color: 0x8a7a62 });
    const pit = (parent, n, rad) => {
      for (let i = 0; i < n; i++) {
        const u = r() * Math.PI * 2;
        const v = (r() - 0.3) * 1.4;
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.0035 + r() * 0.003, 4, 3), pore);
        d.position.set(Math.cos(u) * Math.cos(v) * rad, Math.sin(v) * rad, Math.sin(u) * Math.cos(v) * rad);
        d.scale.set(1, 1, 0.5);
        parent.add(d);
      }
    };
    pit(p.torso, Math.round(14 + 14 * a), 0.055);
    pit(p.skull, Math.round(4 + 5 * a), 0.034);
  }

  // A cog eaten: clockwork. A brass wind-up key in its back that turns as it goes, a cog
  // turning in a window in its side, rivets (notes.key, notes.cogs: the session turns them).
  if (evo.clockwork) {
    const brass = ps1Phong({ color: 0xb08838, specular: 0xffe8b0, shininess: 50 });
    const key = new THREE.Group();
    key.position.set(-0.02, 0.06, 0);
    p.torso.add(key);
    add(key, new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5), brass, [0, 0.015, 0]);
    for (const s of [-1, 1]) add(key, new THREE.TorusGeometry(0.011, 0.003, 4, 8), brass, [0, 0.036, s * 0.012], [0, Math.PI / 2, 0]);
    notes.key = key;
    const cogs = [];
    for (const s of [-1, 1]) {
      const cog = makeCog();
      cog.scale.setScalar(0.7);
      cog.position.set(0, -0.005, s * 0.05);
      cog.rotation.x = Math.PI / 2;
      p.torso.add(cog);
      add(p.torso, new THREE.CircleGeometry(0.024, 10), ps1Basic({ color: 0x140c06, side: THREE.DoubleSide }), [0, -0.005, s * 0.049]);
      cogs.push(cog);
    }
    notes.cogs = cogs;
    for (let i = 0; i < 8; i++) {
      const a = r() * Math.PI * 2;
      add(p.torso, new THREE.SphereGeometry(0.003, 4, 3), brass, [Math.cos(a) * 0.05, (r() - 0.5) * 0.06, Math.sin(a) * 0.05]);
    }
  }

  // Calcium stiffens it: bony spines down its back, knobbly joints, a hard, angular hide.
  if (evo.rigid) {
    const spines = 2 + Math.round(evo.rigid * 6);
    for (let i = 0; i < spines; i++) {
      const f = i / (spines - 1) - 0.5;
      add(p.torso, new THREE.ConeGeometry(0.008, 0.03 + 0.015 * evo.rigid, 4), boneMat, [f * 0.08, 0.052 - Math.abs(f) * 0.03, 0], [0, 0, -f * 0.6]);
    }
    for (const leg of p.legs) add(leg, new THREE.SphereGeometry(0.012, 5, 3), boneMat, [0, -0.03, 0]);
    p.skin.flatShading = true;
    p.skin.needsUpdate = true;
  }

  // Poor health: some parts grow and others don't.
  for (const wrong of evo.uneven) {
    if (wrong === 'distended limb') {
      if (r() < 0.6) {
        const leg = p.legs[Math.floor(r() * 2)];
        leg.scale.set(2, 1.5, 2); // a swollen, overlong leg
      } else {
        const ws = notes.wings ?? p.wings;
        ws[Math.floor(r() * 2)].scale.multiplyScalar(notes.wings ? 1.8 : 2.8); // one huge, useless wing
      }
    } else if (wrong === 'weak long neck') {
      // (thin, and long: it hangs its head nearly to the ground, the neck stretched to it: fitNeck)
      p.neck.scale.x *= 0.75;
      p.neck.scale.z *= 0.75;
      notes.longNeck = true;
    } else if (wrong === 'beak falls off') {
      p.beak.visible = false;
      p.jaw.visible = false;
      notes.beakFell = true;
    }
  }

  // A flower eaten: it blooms. A great pink pod bursts from its back, a frill of petals
  // rings its neck, and its skin takes a lilac sheen.
  if (evo.bloom) {
    const pink = ps1Lambert({ color: 0xe08a9a, flatShading: false });
    const deep = ps1Lambert({ color: 0x6a0a1a, emissive: new THREE.Color(0x300008), flatShading: false });
    const pod = new THREE.Group();
    pod.position.set(-0.01, 0.06, 0);
    p.torso.add(pod);
    add(pod, new THREE.SphereGeometry(0.03, 8, 6), pink, [0, 0.02, 0], [0, 0, 0], [1, 1.3, 1]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(pod, new THREE.ConeGeometry(0.01, 0.055, 4), pink, [Math.cos(a) * 0.026, 0.05, Math.sin(a) * 0.026], [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]);
    }
    add(pod, new THREE.SphereGeometry(0.016, 6, 4), deep, [0, 0.05, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(p.head, new THREE.ConeGeometry(0.006, 0.03, 3), pink, [-0.02 + Math.cos(a) * 0.022, -0.02, Math.sin(a) * 0.022], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2]);
    }
    p.skin.color.lerp(new THREE.Color(0xc8a0d8), 0.35);
    notes.pod = pod;
  }
  return notes;
}

/** A long sticky tongue rolled up in the beest's mouth: a pink shaft (scaled along x to its length) and a tip. */
function addTongue(p) {
  const pink = ps1Lambert({ color: 0xd86a7a, flatShading: false });
  const tongue = new THREE.Group();
  tongue.position.set(0.035, -0.02, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 1, 5), pink);
  shaft.geometry.rotateZ(-Math.PI / 2);
  shaft.geometry.translate(0.5, 0, 0);
  tongue.add(shaft);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), ps1Lambert({ color: 0xe88a98, emissive: new THREE.Color(0x200508), flatShading: false }));
  tongue.add(tip);
  tongue.visible = false;
  tongue.userData = { shaft, tip };
  p.head.add(tongue);
  return tongue;
}

/** One long feather: a tapering vane along +y, from its quill at the origin. */
export function featherShape(length, width) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width, length * 0.35, width * 0.35, length * 0.85);
  s.lineTo(0, length);
  s.lineTo(-width * 0.3, length * 0.8);
  s.quadraticCurveTo(-width * 0.7, length * 0.35, 0, 0);
  return new THREE.ShapeGeometry(s);
}

/**
 * A bird's wing made of feathers, at the shoulder (the origin): long flight feathers with dark
 * tips, shorter coverts over them. Folded, it lies back along the body; userData.spread (0 … 1,
 * set each frame) raises it and fans the feathers. userData: s (side), feathers.
 */
export function makeFeatherWing(side, colour, size = 1) {
  const g = new THREE.Group();
  const flight = ps1Lambert({ color: colour, side: THREE.DoubleSide });
  const tip = ps1Lambert({ color: colour.clone().multiplyScalar(0.45), side: THREE.DoubleSide });
  const covert = ps1Lambert({ color: colour.clone().lerp(new THREE.Color(0xe8d8c0), 0.25), side: THREE.DoubleSide });
  const feathers = [];
  // the flight feathers, longest at the front
  for (let i = 0; i < 6; i++) {
    const len = (0.13 - i * 0.012) * size;
    const f = new THREE.Group();
    const vane = new THREE.Mesh(featherShape(len, 0.016 * size), flight);
    f.add(vane);
    const end = new THREE.Mesh(featherShape(len * 0.3, 0.012 * size), tip);
    end.position.y = len * 0.7;
    end.position.z = side * 0.001;
    f.add(end);
    f.position.x = -i * 0.008 * size;
    f.userData.i = i;
    g.add(f);
    feathers.push(f);
  }
  // the coverts, short and pale, over the roots
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(featherShape(0.045 * size, 0.014 * size), covert);
    c.position.set(-i * 0.012 * size, 0, side * 0.002);
    c.rotation.z = Math.PI / 2 + 0.2 + i * 0.15;
    g.add(c);
  }
  g.userData = { s: side, feathers, spread: 0 };
  poseFeatherWing(g, 0);
  return g;
}

/** Fold (0) or spread (1) a feathered wing. */
export function poseFeatherWing(wing, spread) {
  const { s, feathers } = wing.userData;
  wing.userData.spread = spread;
  // the wing's plane: along the body's side when folded, raised up and out when spread
  wing.rotation.x = s * (0.15 + 1.25 * spread);
  for (const f of feathers) {
    // pointing back along the body, fanning wider (up and back) as it spreads
    f.rotation.z = Math.PI / 2 + 0.1 + f.userData.i * (0.06 + 0.2 * spread) - spread * 0.6;
  }
}

/**
 * Shorten a cone (the beak, or its lower half) to `k` of its length, its root kept where it was,
 * so it stays rooted in the face.
 */
function shortenCone(cone, k) {
  const axis = new THREE.Vector3(0, 1, 0).applyEuler(cone.rotation);
  const len = cone.geometry.parameters.height * cone.scale.y;
  const root = cone.position.clone().addScaledVector(axis, -len / 2);
  cone.scale.y *= k;
  cone.position.copy(root).addScaledVector(axis, (len * k) / 2);
}

/**
 * Mushrooms eaten (`a` 0 … 1): puffier, and less of a bird. Its body and head round and soft, its
 * legs thick as stalks, its beak a short blunt nub gone soft and pale, its wings and tail stubs.
 */
function puffUp(p, a) {
  p.torso.userData.baseY = (p.torso.userData.baseY ?? p.torso.scale.y) * (1 + 0.2 * a);
  p.torso.scale.x *= 1 + 0.28 * a;
  p.torso.scale.z *= 1 + 0.3 * a;
  p.skull.scale.multiplyScalar(1 + 0.16 * a);
  shortenCone(p.beak, 1 - 0.5 * a);
  p.beak.scale.x *= 1 + 0.25 * a;
  p.beak.scale.z *= 1 + 0.25 * a;
  if (p.jaw.children[0]) shortenCone(p.jaw.children[0], 1 - 0.5 * a);
  // (its horn gone soft and pale, more like the rest of it)
  p.beak.material = p.beak.material.clone();
  p.beak.material.color.lerp(new THREE.Color(0xb8a088), 0.6 * a);
  if (p.jaw.children[0]) p.jaw.children[0].material = p.beak.material;
  for (const w of p.wings ?? []) w.scale.multiplyScalar(1 - 0.5 * a);
  if (p.tail) p.tail.scale.multiplyScalar(1 - 0.6 * a);
  for (const leg of p.legs ?? []) {
    leg.scale.x *= 1 + 0.6 * a;
    leg.scale.z *= 1 + 0.6 * a;
  }
}

/**
 * A fungal beest's own cap (its head grown into a mushroom, on a mostly mushroom diet): a broad
 * brown dome flecked with cream, pale gills under the brim, on top of its skull like a hat.
 */
function growCap(p, seed) {
  const r = rng(seed + 77);
  const cap = new THREE.Group();
  const brown = ps1Lambert({ color: 0x8a5a36, flatShading: false });
  const cream = ps1Lambert({ color: 0xece2c8 });
  const gills = ps1Lambert({ color: 0xd8c8a8, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), brown);
  dome.scale.y = 0.62;
  cap.add(dome);
  const under = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.052, 16, 2), gills);
  under.rotation.x = Math.PI / 2;
  under.position.y = 0.001;
  cap.add(under);
  for (let i = 0; i < 11; i++) {
    const u = r() * Math.PI * 2;
    const v = 0.25 + r() * 1.1;
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.005 + r() * 0.004, 5, 3), cream);
    f.position.set(Math.cos(u) * Math.cos(v) * 0.052, Math.sin(v) * 0.052 * 0.62, Math.sin(u) * Math.cos(v) * 0.052);
    f.scale.set(1, 0.4, 1);
    cap.add(f);
  }
  cap.position.set(-0.004, 0.02, 0);
  cap.rotation.z = 0.14; // (tipped back a little)
  p.skull.add(cap);
  return cap;
}

/**
 * The second evolution (5.7, round two): one path, the strongest thing in its life so far,
 * shapes it again, bigger. Layered on top of whatever it already is.
 * Returns notes for the session: parts to animate (flames, gears, pipes, wings, brackets).
 */
export function evolveBeestModel2(mesh, evo2, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const notes = {};
  const add = (parent, geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };
  const along = (n, fn) => {
    for (let i = 0; i < n; i++) fn(n === 1 ? 0 : i / (n - 1) - 0.5, i);
  };
  switch (evo2.path) {
    case 'fire': {
      // an ember fiend: black horns, a crest of living flame down its back, burning eyes
      p.skin.color.lerp(new THREE.Color(0x2a1410), 0.5);
      const horn = ps1Lambert({ color: 0x140c0a });
      for (const s of [-1, 1]) add(p.skull, new THREE.ConeGeometry(0.009, 0.05, 5), horn, [-0.01, 0.03, s * 0.02], [s * 0.3, 0, 0.5]);
      notes.flames = [];
      along(4, (f) => {
        const fl = makeFlame();
        fl.scale.setScalar(1.6 - Math.abs(f) * 0.8);
        fl.position.set(f * 0.08, 0.05 - Math.abs(f) * 0.02, 0);
        p.torso.add(fl);
        notes.flames.push(fl);
      });
      for (const pupil of p.pupils) pupil.material = ps1Basic({ color: 0xff8020 });
      break;
    }
    case 'ice': {
      // frost-bitten: pale blue skin, a crown and ridge of icicles, frost on its brow
      p.skin.color.lerp(new THREE.Color(0xb8d4ec), 0.5);
      const ice = ps1Phong({ color: 0xc8e8ff, specular: 0xffffff, shininess: 80, transparent: true, opacity: 0.85 });
      along(5, (f) => add(p.torso, new THREE.ConeGeometry(0.008, 0.05 + r() * 0.03, 4), ice, [f * 0.09, 0.05 - Math.abs(f) * 0.03, (r() - 0.5) * 0.02], [0, 0, -f * 0.5]));
      along(3, (f) => add(p.skull, new THREE.ConeGeometry(0.005, 0.03, 4), ice, [-0.005, 0.03, f * 0.03], [f * 0.6, 0, 0.2]));
      p.beak.material = ice;
      notes.frost = true;
      break;
    }
    case 'flight': {
      // a high-flier: two great feathered wings, folded along its sides (spread as it leaps), and
      // a long fanned tail; its old stubby wings are hidden under them
      const base = p.skin.color.clone().lerp(new THREE.Color(0x5a3a1e), 0.55);
      notes.wings = [];
      for (const s of [-1, 1]) {
        const wing = makeFeatherWing(s, base, 1.0);
        wing.position.set(0.02, 0.035, s * 0.05);
        p.torso.add(wing);
        notes.wings.push(wing);
      }
      for (const w of p.wings) w.visible = false;
      const tail = new THREE.Group();
      tail.position.set(-0.06, 0.01, 0);
      p.torso.add(tail);
      const tailMat = ps1Lambert({ color: base.clone().multiplyScalar(0.8), side: THREE.DoubleSide });
      along(5, (f) => {
        const fe = new THREE.Mesh(featherShape(0.11 - Math.abs(f) * 0.04, 0.014), tailMat);
        fe.rotation.set(Math.PI / 2, 0, Math.PI / 2 + 0.25 + f * 0.7); // lying flat, fanned out behind
        tail.add(fe);
      });
      break;
    }
    case 'flies': {
      // a toad-tongue: its throat sac swells huge, warts crowd its back, its eyes bulge further
      p.skin.color.lerp(new THREE.Color(0x7a8a4a), 0.3);
      const wart = ps1Lambert({ color: 0x4a5a2a });
      for (let i = 0; i < 14; i++) {
        const u = r() * Math.PI * 2;
        const v = r() * 1.2;
        add(p.torso, new THREE.SphereGeometry(0.006 + r() * 0.007, 4, 3), wart, [Math.cos(u) * 0.055 * Math.cos(v), Math.sin(v) * 0.05, Math.sin(u) * 0.05 * Math.cos(v)]);
      }
      notes.bigSac = true;
      if (!evo2.hasTongue) notes.tongue = addTongue(p); // the tongue, if it hadn't one yet
      break;
    }
    case 'mushroom': {
      // fungal: puffier still, the beak nearly gone, shelves of bracket fungus up its flanks;
      // on a mostly mushroom diet, its own head grown into a mushroom cap, and spores
      puffUp(p, 0.6);
      p.skin.color.lerp(new THREE.Color(0xe6dccb), 0.3);
      const shelf = ps1Lambert({ color: 0xd8c8a0, emissive: new THREE.Color(0x1a1e10), side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const s = i % 2 ? 1 : -1;
        add(p.torso, new THREE.CircleGeometry(0.025 + r() * 0.012, 8, 0, Math.PI), shelf, [-0.03 + r() * 0.05, -0.01 + r() * 0.04, s * 0.06], [Math.PI / 2, 0, s > 0 ? 0 : Math.PI]);
      }
      if (evo2.capped) {
        notes.cap = growCap(p, seed);
        notes.spores = true;
      }
      break;
    }
    case 'blood': {
      // a gnasher: tusks, a hump of muscle, raw red skin, hooked claws
      p.skin.color.lerp(new THREE.Color(0x9a3020), 0.45);
      const tusk = ps1Lambert({ color: 0xe8dcc0 });
      for (const s of [-1, 1]) add(p.jaw, new THREE.ConeGeometry(0.0055, 0.036, 5), tusk, [0.014, 0.008, s * 0.019], [s * 0.35, 0, -0.55]); // (from the lower jaw, up beside the beak)
      add(p.torso, new THREE.SphereGeometry(0.04, 7, 5), p.skin, [-0.01, 0.04, 0], [0, 0, 0], [1.1, 0.7, 0.9]);
      for (const leg of p.legs) for (const a of [-0.5, 0, 0.5]) add(leg, new THREE.ConeGeometry(0.003, 0.016, 3), tusk, [0.03 + Math.cos(a) * 0.006, -0.066, -Math.sin(a) * 0.006], [0, a, -Math.PI / 2]);
      break;
    }
    case 'music': {
      // a choir-beest: a row of brass organ pipes risen from its back, a gold sheen
      const brass = ps1Phong({ color: 0xc8a048, specular: 0xfff0c0, shininess: 60 });
      notes.pipes = [];
      along(5, (f, i) => {
        const h = 0.07 - Math.abs(f) * 0.06;
        const pipe = add(p.torso, new THREE.CylinderGeometry(0.006, 0.006, h, 6), brass, [-0.02, 0.05 + h / 2, f * 0.06]);
        add(pipe, new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 6), ps1Basic({ color: 0x1a1008 }), [0, h / 2, 0]);
        notes.pipes.push(pipe);
      });
      p.skin.color.lerp(new THREE.Color(0xf0d8a0), 0.25);
      break;
    }
    case 'clockwork': {
      // more machine than beest: brass plates, gears turning on its flanks and back, a key
      const brass = ps1Phong({ color: 0xb08838, specular: 0xffe8b0, shininess: 50 });
      for (let i = 0; i < 5; i++) {
        const u = r() * Math.PI * 2;
        add(p.torso, new THREE.BoxGeometry(0.03, 0.002, 0.025), brass, [Math.cos(u) * 0.05, 0.02 + r() * 0.02, Math.sin(u) * 0.05], [r(), u, r()]);
      }
      notes.gears = [];
      for (const [x, y, z, s] of [
        [-0.02, 0.055, 0, 0.9],
        [0.02, 0.01, 0.055, 0.6],
        [0.02, 0.01, -0.055, 0.6],
      ]) {
        const cog = makeCog();
        cog.scale.setScalar(s);
        cog.position.set(x, y, z);
        if (z) cog.rotation.x = Math.PI / 2;
        p.torso.add(cog);
        notes.gears.push(cog);
      }
      p.skin.color.lerp(new THREE.Color(0x8a7050), 0.35);
      break;
    }
    case 'poop': {
      // a dung beest: crusted with it, a cloud of flies about it
      const dung = ps1Lambert({ color: 0x4a3418 });
      for (let i = 0; i < 9; i++) {
        const u = r() * Math.PI * 2;
        const v = r() * 1.0 - 0.2;
        add(p.torso, new THREE.SphereGeometry(0.01 + r() * 0.01, 5, 3), dung, [Math.cos(u) * 0.055 * Math.cos(v), Math.sin(v) * 0.05, Math.sin(u) * 0.05 * Math.cos(v)], [0, 0, 0], [1, 0.6, 1]);
      }
      p.skin.color.lerp(new THREE.Color(0x6a5a30), 0.35);
      notes.stink = true;
      notes.orbiters = [];
      for (let i = 0; i < 3; i++) {
        const f = makeFly();
        f.scale.setScalar(0.6);
        mesh.add(f);
        notes.orbiters.push(f);
      }
      break;
    }
    default:
      break;
  }
  return notes;
}

// ------------------------------------------------------------------ the merchant

/**
 * The merchant: a red devil wound in dirty bandages, so only glimpses of him show: red
 * skin through the gaps, two burning eyes in a slit, a mouthful of sharp teeth, horns
 * poking through. Hunched, long-armed, about as tall as the stranger. Feet at y = 0,
 * facing +z. userData: head, jaw, eyes, arms[2], tails (loose bandage ends).
 */
export function makeMerchant() {
  const bandage = ps1Lambert({ map: bandageTexture(), flatShading: false });
  const red = ps1Lambert({ color: 0xa8140c, flatShading: false });
  const dark = ps1Basic({ color: 0x140404 });
  const ember = ps1Basic({ color: 0xffb020 });
  const horn = ps1Lambert({ color: 0x4a3a2c });
  const tooth = ps1Basic({ color: 0xeee6d2 });
  const g = new THREE.Group();

  // a hunched, wrapped body
  const body = new THREE.Group();
  g.add(body);
  const profile = [
    [0.3, 0.0],
    [0.27, 0.3],
    [0.22, 0.7],
    [0.2, 0.95],
    [0.24, 1.15],
    [0.26, 1.28],
    [0.2, 1.36],
    [0.1, 1.42],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), bandage);
  torso.scale.set(1.05, 1, 0.8);
  body.add(torso);
  body.rotation.x = 0.18; // hunched toward you
  // glimpses of red: a bare patch on the chest and one at the waist
  const patch = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), red);
  patch.position.set(0.07, 1.18, 0.2);
  patch.scale.set(1, 0.6, 0.3);
  body.add(patch);
  const patch2 = patch.clone();
  patch2.position.set(-0.1, 0.8, 0.17);
  patch2.scale.set(1.3, 0.4, 0.3);
  body.add(patch2);

  // the head: long-chinned, wound tight
  const head = new THREE.Group();
  head.position.set(0, 1.58, 0.08);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 9), bandage);
  skull.scale.set(0.9, 1.12, 0.95);
  head.add(skull);
  const chin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 8), bandage);
  chin.position.set(0, -0.13, 0.03);
  chin.rotation.x = Math.PI + 0.25;
  head.add(chin);
  // the eye slit: a gap in the wrappings with two burning eyes
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.05), dark);
  slit.position.set(0, 0.03, 0.105);
  head.add(slit);
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), ember);
    eye.position.set(s * 0.045, 0.03, 0.125);
    eye.scale.set(1.3, 0.7, 0.6);
    head.add(eye);
    eyes.push(eye);
    const skin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 3), red); // red skin round the eye
    skin.position.set(s * 0.045, 0.03, 0.112);
    skin.scale.set(1.6, 0.9, 0.4);
    head.add(skin);
  }
  // the mouth gap: red lips, sharp teeth
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.06, 0.1);
  head.add(jaw);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.04), dark);
  jaw.add(mouth);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.012, 0.045), red);
  lip.position.y = -0.018;
  jaw.add(lip);
  for (let i = 0; i < 7; i++) {
    const up = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.022, 3), tooth);
    up.position.set(-0.045 + i * 0.015, 0.008, 0.02);
    up.rotation.x = Math.PI;
    jaw.add(up);
    const down = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.018, 3), tooth);
    down.position.set(-0.04 + i * 0.014, -0.01, 0.02);
    jaw.add(down);
  }
  // horns poking through the bandages
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.17, 6), horn);
    h.position.set(s * 0.075, 0.15, 0.0);
    h.rotation.set(-0.2, 0, -s * 0.45);
    head.add(h);
    // red skin where the horn breaks through the wrappings
    const sore = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 4), red);
    sore.position.set(s * 0.066, 0.095, 0.0);
    sore.scale.set(1, 0.45, 1);
    sore.rotation.z = -s * 0.45;
    head.add(sore);
  }
  // loose ends of bandage hanging from the head and arms
  const tails = [];
  const strip = ps1Lambert({ map: bandageTexture(), side: THREE.DoubleSide });
  for (const [x, y, z, len] of [
    [0.08, 0.08, -0.08, 0.22],
    [-0.1, 0.02, -0.06, 0.3],
  ]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.035, len), strip);
    t.geometry.translate(0, -len / 2, 0);
    t.position.set(x, y, z);
    head.add(t);
    tails.push(t);
  }

  // long wrapped arms, red clawed fingertips showing
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.25, 1.3, 0.02);
    body.add(shoulder);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.38, 7), bandage);
    upper.position.y = -0.19;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.38;
    shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.36, 7), bandage);
    fore.position.y = -0.18;
    elbow.add(fore);
    for (let f = 0; f < 4; f++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.07, 4), f % 2 ? red : horn);
      claw.position.set(-0.02 + f * 0.013, -0.39, 0.01);
      claw.rotation.x = Math.PI;
      elbow.add(claw);
    }
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.2), strip);
    tail.geometry.translate(0, -0.1, 0);
    tail.position.set(0, -0.25, -0.03);
    elbow.add(tail);
    tails.push(tail);
    shoulder.rotation.x = -0.5; // arms held forward, as if presenting
    elbow.rotation.x = -0.6;
    arms.push({ shoulder, elbow });
  }
  g.userData = { body, head, jaw, eyes, arms, tails };
  return g;
}

/** Old iron shears, open. Pivot at the origin, blades along -z (pointing away). userData: blades[2]. */
export function makeScissors() {
  const iron = ps1Phong({ color: 0x6a7078, specular: 0x9aa4ae, shininess: 40 });
  const g = new THREE.Group();
  const blades = [];
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.13, 3), iron);
    blade.rotation.x = -Math.PI / 2;
    blade.position.z = -0.065;
    blade.scale.set(1, 1, 0.35);
    half.add(blade);
    const shank = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, 0.05), iron);
    shank.position.z = 0.025;
    half.add(shank);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 4, 8), iron);
    loop.position.set(s * 0.012, 0, 0.062);
    loop.rotation.x = Math.PI / 2;
    half.add(loop);
    half.rotation.y = s * 0.3; // open
    g.add(half);
    blades.push(half);
  }
  const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.005, 4, 3), iron);
  g.add(rivet);
  g.userData.blades = blades;
  return g;
}

/**
 * The player's own hand, reaching out palm down: four fingers and a thumb along -z.
 * userData.fingers: [index, middle, ring, little], each { root, tip } (tip can come off).
 */
export function makePlayerHand() {
  const skin = ps1Lambert({ color: 0xd8a888, flatShading: false });
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.09), skin);
  g.add(palm);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.12, 7), skin);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.z = 0.1;
  g.add(wrist);
  const fingers = [];
  const lengths = [0.075, 0.085, 0.078, 0.06];
  for (let i = 0; i < 4; i++) {
    const root = new THREE.Group();
    root.position.set(-0.03 + i * 0.02, 0, -0.045);
    root.rotation.y = (i - 1.5) * 0.08;
    g.add(root);
    const len = lengths[i];
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, len * 0.55, 6), skin);
    base.rotation.x = Math.PI / 2;
    base.position.z = -len * 0.275;
    root.add(base);
    const tip = new THREE.Group(); // the part beyond the middle knuckle
    tip.position.z = -len * 0.55;
    root.add(tip);
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, len * 0.45, 6), skin);
    end.rotation.x = Math.PI / 2;
    end.position.z = -len * 0.225;
    tip.add(end);
    const nail = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.003, 0.012), ps1Lambert({ color: 0xe8c8b8 }));
    nail.position.set(0, 0.007, -len * 0.38);
    tip.add(nail);
    fingers.push({ root, tip });
  }
  // the thumb, jointed like the fingers (fingers[4]: the merchant may have it too, 5.9)
  {
    const root = new THREE.Group();
    root.position.set(-0.05, -0.004, -0.005);
    root.rotation.y = 0.75;
    g.add(root);
    const len = 0.062;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.011, len * 0.55, 6), skin);
    base.rotation.x = Math.PI / 2;
    base.position.z = -len * 0.275;
    root.add(base);
    const tip = new THREE.Group();
    tip.position.z = -len * 0.55;
    root.add(tip);
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, len * 0.45, 6), skin);
    end.rotation.x = Math.PI / 2;
    end.position.z = -len * 0.225;
    tip.add(end);
    const nail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.003, 0.012), ps1Lambert({ color: 0xe8c8b8 }));
    nail.position.set(0, 0.008, -len * 0.38);
    tip.add(nail);
    fingers.push({ root, tip });
  }
  g.userData.fingers = fingers; // 0 the pointer, 1 middle, 2 ring, 3 little, 4 the thumb
  return g;
}

// ------------------------------------------------------------------ wares

/** A bronze hand bell with a wooden grip and a clapper. Mouth down, origin at its centre. userData.clapper */
export function makeBell() {
  const bronze = ps1Phong({ color: 0xa87a30, specular: 0xffe0a0, shininess: 50, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const pts = [
    [0.045, -0.04],
    [0.04, -0.03],
    [0.028, 0.0],
    [0.022, 0.025],
    [0.012, 0.035],
    [0.0, 0.037],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 10), bronze));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.05, 6), ps1Lambert({ map: woodTexture() }));
  grip.position.y = 0.06;
  g.add(grip);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), bronze);
  clapper.position.y = -0.032;
  g.add(clapper);
  g.userData.clapper = clapper;
  return g;
}

/** A dimpled brass thimble. Origin at its centre. */
export function makeThimble() {
  const brass = ps1Phong({ color: 0xc8a048, specular: 0xfff0c0, shininess: 60, flatShading: false });
  const g = new THREE.Group();
  const pts = [
    [0.016, -0.02],
    [0.016, 0.01],
    [0.013, 0.02],
    [0.0, 0.024],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 10), brass));
  const dimple = ps1Basic({ color: 0x5a4018 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.002, 3, 2), dimple);
    d.position.set(Math.cos(a) * 0.0162, 0.0 + (i % 2) * 0.008, Math.sin(a) * 0.0162);
    g.add(d);
  }
  return g;
}

/** A stub of tallow candle on an iron dish, with a flame (userData.flame). Origin at the dish. */
export function makeCandle() {
  const m = materials();
  const g = new THREE.Group();
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.008, 10), m.rust);
  g.add(dish);
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.07, 8), ps1Lambert({ color: 0xe8dcc0, flatShading: false }));
  wax.position.y = 0.039;
  g.add(wax);
  const drip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 4, 3), ps1Lambert({ color: 0xe8dcc0 }));
  drip.position.set(0.013, 0.06, 0.004);
  drip.scale.set(0.8, 2, 0.8);
  g.add(drip);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.01, 3), ps1Basic({ color: 0x1a1008 }));
  wick.position.y = 0.079;
  g.add(wick);
  g.userData.flame = makeFlame();
  g.userData.flame.position.y = 0.086;
  g.add(g.userData.flame);
  return g;
}

/**
 * A small live flame: a blue root, a white-hot core, a glowing teardrop of yellow inside one of
 * orange, and a soft halo of light round it. Origin at the root; it rises along +y.
 * userData: core, inner, outer, halo (to flicker).
 */
export function makeFlame() {
  const g = new THREE.Group();
  const glow = (tex, color, opacity, sx, sy, y, additive = true) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    s.scale.set(sx, sy, 1);
    s.position.y = y;
    g.add(s);
    return s;
  };
  const root = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 5, 3), ps1Basic({ color: 0x2a48c8 }));
  root.scale.set(1, 0.6, 1);
  g.add(root);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.018, 5), ps1Basic({ color: 0xfffae8 }));
  core.position.y = 0.009;
  g.add(core);
  const halo = glow(puffTexture(), 0xff7020, 0.4, 0.11, 0.11, 0.014);
  // the body of the flame is drawn solid, not added, so it stays orange against bright straw
  const outer = glow(flameTexture(), 0xff5a10, 0.9, 0.036, 0.075, 0.024, false);
  const inner = glow(flameTexture(), 0xffc030, 0.95, 0.022, 0.046, 0.016, false);
  g.userData = { core, inner, outer, halo };
  return g;
}

/**
 * A plot of the skeletons' wheat: a square of dark tilled earth, and on it a little stand of
 * stalks with bearded ears, green when young, gold when ripe. Feet at y = 0. userData: soil,
 * stalks (a group: scale it to grow), stalkMat and earMat (to colour as it ripens).
 */
export function makeWheatPlot(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, 0.1), ps1Lambert({ color: 0x3a2a1a }));
  soil.position.y = 0.004;
  g.add(soil);
  for (let i = 0; i < 4; i++) {
    const furrow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 0.006), ps1Lambert({ color: 0x2a1c10 }));
    furrow.position.set(0, 0.009, -0.035 + i * 0.023);
    g.add(furrow);
  }
  const stalks = new THREE.Group();
  stalks.position.y = 0.008;
  g.add(stalks);
  const stalkMat = ps1Lambert({ color: 0x6a9a3a });
  const earMat = ps1Lambert({ color: 0x8aaa4a });
  for (let i = 0; i < 9; i++) {
    const x = -0.032 + (i % 3) * 0.032 + (r() - 0.5) * 0.012;
    const z = -0.032 + Math.floor(i / 3) * 0.032 + (r() - 0.5) * 0.012;
    const h = 0.1 + r() * 0.03;
    const stalk = new THREE.Group();
    stalk.position.set(x, 0, z);
    stalk.rotation.set((r() - 0.5) * 0.15, 0, (r() - 0.5) * 0.15);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.002, h, 3), stalkMat);
    stem.position.y = h / 2;
    stalk.add(stem);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.006, 4, 3), earMat);
    ear.scale.set(0.7, 2.6, 0.7);
    ear.position.y = h + 0.012;
    stalk.add(ear);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.02, 3), earMat);
    beard.position.y = h + 0.03;
    stalk.add(beard);
    stalks.add(stalk);
  }
  g.userData = { soil, stalks, stalkMat, earMat };
  return g;
}

/** A sheaf of cut wheat, bound round its middle: gold stalks, the bearded ears at one end. Along x. */
export function makeSheaf(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const straw = ps1Lambert({ color: 0xd8b050 });
  const ears = ps1Lambert({ color: 0xc89838 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rr = 0.006 + r() * 0.008;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.13, 3), straw);
    stalk.rotation.z = Math.PI / 2 + (r() - 0.5) * 0.15;
    stalk.position.set(-0.01, Math.cos(a) * rr, Math.sin(a) * rr);
    g.add(stalk);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.006, 4, 3), ears);
    ear.scale.set(2.4, 0.8, 0.8);
    ear.position.set(0.065, Math.cos(a) * rr * 1.6, Math.sin(a) * rr * 1.6);
    g.add(ear);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 3, 8), ps1Lambert({ color: 0x8a6a30 }));
  band.rotation.y = Math.PI / 2;
  g.add(band);
  return g;
}

/**
 * Arm a skeleton as a guard: a dented iron helmet with a nose-guard, and a short sword in its
 * right hand. userData.sword (to swing).
 */
export function armGuard(g) {
  const p = g.userData;
  const iron = ps1Phong({ color: 0x6a6a6e, specular: 0x9a9aa0, shininess: 40 });
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), iron);
  helm.position.set(-0.002, 0.008, 0);
  helm.scale.set(1.05, 1.0, 1.05);
  p.skull.add(helm);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.004, 3, 10), iron);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(-0.002, 0.008, 0);
  p.skull.add(rim);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.006), iron);
  nose.position.set(0.04, -0.004, 0);
  p.skull.add(nose);
  // the sword, in the right hand, pointing out along the forearm
  const sword = makeSword();
  sword.position.set(0, -0.09, 0);
  p.elbows[1].add(sword);
  g.userData.sword = sword;
  return g;
}

/**
 * The reaper: a giant skeleton in a ragged hooded robe, carrying a scythe, a long crooked snath
 * with a great curved blade. Built on a skeleton (makeSkeleton), so it poses the same. userData
 * adds scythe (in its right hand).
 */
export function makeReaper() {
  const g = makeSkeleton();
  const p = g.userData;
  const cloth = ps1Lambert({ color: 0x2a2220, side: THREE.DoubleSide });
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 0.24, 9, 1, true), cloth);
  robe.position.set(0, 0.06, 0);
  p.body.add(robe);
  for (let i = 0; i < 7; i++) {
    const rag = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 3), cloth);
    const a = (i / 7) * Math.PI * 2;
    rag.position.set(Math.cos(a) * 0.08, -0.07, Math.sin(a) * 0.08);
    rag.rotation.x = Math.PI;
    p.body.add(rag);
  }
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.05, 9, 6, Math.PI * 0.6, Math.PI * 1.8, 0, Math.PI * 0.7), cloth);
  hood.position.set(-0.008, 0.008, 0);
  hood.scale.set(1.1, 1.15, 1.05);
  p.skull.add(hood);
  const scythe = new THREE.Group();
  scythe.position.set(0, -0.09, 0);
  p.elbows[1].add(scythe);
  const wood = ps1Lambert({ color: 0x4a3420 });
  const snath = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.36, 5), wood);
  snath.position.y = 0.05;
  snath.rotation.z = 0.08;
  scythe.add(snath);
  const blade = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.006, 3, 12, Math.PI * 0.55),
    ps1Phong({ color: 0x9a9aa0, specular: 0xffffff, shininess: 60 }),
  );
  blade.scale.set(1, 1, 0.35);
  blade.position.set(-0.005, 0.23, 0);
  blade.rotation.z = Math.PI * 0.62;
  scythe.add(blade);
  g.userData.scythe = scythe;
  return g;
}

/**
 * An emaciated cow, after the starved cattle of Bosch's and Bruegel's lean years: a long bony
 * frame of a pale dun hide, ribs and hip bones standing out, knobbled knees, a long drooping
 * head with curving horns, a slack pink udder. Facing +x, hooves at y = 0, about 0.32 long.
 * userData: body (to fatten: scale z), neck, head, jaw, legs [{ hip, knee, front }], tail, udder.
 */
export function makeCow(seed = 3) {
  const r = rng(seed);
  const hide = ps1Lambert({ color: 0xb8a888 });
  const dark = ps1Lambert({ color: 0x5a4a38 });
  const bone = ps1Lambert({ color: 0xd8ccb0 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.17;
  g.add(body);
  const barrel = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), hide);
  barrel.scale.set(0.11, 0.045, 0.036);
  body.add(barrel);
  // ribs and hips standing out of it
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.05, 0.003), bone);
      rib.position.set(0.04 - i * 0.017, -0.005, sd * 0.035);
      rib.rotation.z = -0.2;
      body.add(rib);
    }
    const hip = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.022, 4), bone);
    hip.position.set(-0.085, 0.035, sd * 0.03);
    body.add(hip);
    for (let i = 0; i < 2; i++) {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.012 + r() * 0.01, 5, 3), dark);
      patch.scale.set(1.4, 0.8, 0.4);
      patch.position.set(-0.07 + r() * 0.13, 0.015 + r() * 0.015, sd * 0.03);
      body.add(patch);
    }
  }
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.006, 0.008), bone);
  spine.position.y = 0.044;
  body.add(spine);
  // the udder, slack and pink
  const udder = new THREE.Group();
  udder.position.set(-0.05, -0.045, 0);
  body.add(udder);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.018, 7, 5), ps1Lambert({ color: 0xd89a94 }));
  bag.scale.set(1, 0.7, 0.9);
  udder.add(bag);
  for (const [dx, dz] of [[-0.008, -0.008], [-0.008, 0.008], [0.008, -0.008], [0.008, 0.008]]) {
    const teat = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.002, 0.012, 4), ps1Lambert({ color: 0xc88078 }));
    teat.position.set(dx, -0.014, dz);
    udder.add(teat);
  }
  // the neck and drooping head, with curving horns
  const neck = new THREE.Group();
  neck.position.set(0.1, 0.01, 0);
  body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.07, 6), hide);
  neckMesh.position.set(0.025, 0.005, 0);
  neckMesh.rotation.z = -1.1;
  neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.set(0.06, -0.01, 0);
  neck.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.028, 0.03), hide);
  skull.position.set(0.02, 0, 0);
  skull.rotation.z = -0.4;
  head.add(skull);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.028), ps1Lambert({ color: 0x8a6a5a }));
  muzzle.position.set(0.048, -0.014, 0);
  head.add(muzzle);
  for (const sd of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.004, 4, 3), ps1Basic({ color: 0x100804 }));
    eye.position.set(0.012, 0.008, sd * 0.015);
    head.add(eye);
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 3, 6, Math.PI * 0.6), bone);
    horn.position.set(-0.004, 0.012, sd * 0.02);
    horn.rotation.set(sd * 1.2, 0, 0.4);
    head.add(horn);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.02, 3), hide);
    ear.position.set(-0.004, 0.0, sd * 0.024);
    ear.rotation.x = sd * 1.4;
    head.add(ear);
  }
  const jaw = new THREE.Group();
  jaw.position.set(0.04, -0.022, 0);
  head.add(jaw);
  // thin legs with knobbled knees
  const legs = [];
  for (const [x, sd] of [[0.075, -1], [0.075, 1], [-0.08, -1], [-0.08, 1]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.15, sd * 0.024);
    g.add(hip);
    const front = x > 0;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 0.075, 5), hide);
    thigh.position.y = -0.036;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.072;
    hip.add(knee);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), bone);
    knee.add(knob);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.07, 5), hide);
    shin.position.y = -0.035;
    knee.add(shin);
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.01), dark);
    hoof.position.set(0.002, -0.072, 0);
    knee.add(hoof);
    legs.push({ hip, knee, front });
  }
  const tail = new THREE.Group();
  tail.position.set(-0.11, 0.03, 0);
  body.add(tail);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.1, 3), hide);
  tailMesh.position.y = -0.05;
  tail.add(tailMesh);
  const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), dark);
  tuft.scale.set(0.8, 1.6, 0.8);
  tuft.position.y = -0.1;
  tail.add(tuft);
  g.userData = { body, neck, head, jaw, legs, tail, udder };
  return g;
}

/**
 * The Fountain of Life, after the one in the Paradise panel of Bosch's Garden of Earthly
 * Delights: a slender rose-pink spire, Gothic and half grown, standing on a dark blue rock in a
 * pool. At its foot a hollow pink globe, and in the dark round hole in it an owl looks out. Its
 * shaft rises in tiers, ringed and set with spiny crockets, and from its top curl branches,
 * budding, round a crescent moon. Feet at y = 0 (the floor of the pool), about 0.6 tall.
 * userData: spouts (where water jets from, in the fountain's frame), owl (its eyes, to blink),
 * pool (the water, iw × id, to ripple), rim.
 */
export function makeFountain(iw = 0.55, id = 0.35, level = 0.05, scale = 1) {
  const pink = ps1Phong({ color: 0xe8a4a8, specular: 0x806060, shininess: 18 });
  const deep = ps1Lambert({ color: 0xc87e86 });
  const rock = ps1Lambert({ color: 0x2a3a6a });
  const g = new THREE.Group();
  // the pool: still blue-green water, a rim of pale pink stone round it
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(iw * 2, id * 2, 12, 8),
    ps1Phong({ color: 0x3a7a98, specular: 0xcfe8ff, shininess: 70, transparent: true, opacity: 0.82, flatShading: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = level;
  g.add(pool);
  const rimMat = ps1Lambert({ color: 0xe0c0b8 });
  for (const [x, z, w, d] of [[0, id, iw * 2 + 0.04, 0.03], [0, -id, iw * 2 + 0.04, 0.03], [iw, 0, 0.03, id * 2], [-iw, 0, 0.03, id * 2]]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), rimMat);
    rim.position.set(x, level + 0.006, z);
    g.add(rim);
  }
  // the rock it stands on, half out of the water
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 5), rock);
  base.scale.set(1.2, 0.5, 1);
  base.position.y = level - 0.005;
  g.add(base);
  base.userData.grow = { stage: 0 };
  // the hollow globe, and the owl in its hole
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 9), pink);
  globe.position.y = level + 0.085;
  g.add(globe);
  globe.userData.grow = { stage: 0 };
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.034, 12), ps1Basic({ color: 0x0c0606 }));
  hole.position.set(0, level + 0.08, 0.0745);
  g.add(hole);
  hole.userData.grow = { stage: 2 };
  const owl = new THREE.Group();
  owl.position.set(0, level + 0.075, 0.06);
  g.add(owl);
  owl.userData.grow = { stage: 2 };
  const owlBody = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 5), ps1Lambert({ color: 0x6a5038 }));
  owlBody.scale.set(1, 1.15, 0.8);
  owl.add(owlBody);
  const owlEyes = [];
  for (const sd of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.009, 8), ps1Basic({ color: 0xe8d8b0 }));
    disc.position.set(sd * 0.009, 0.006, 0.018);
    owl.add(disc);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 8), ps1Basic({ color: 0xf0a020 }));
    eye.position.set(sd * 0.009, 0.006, 0.0185);
    owl.add(eye);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0028, 6), ps1Basic({ color: 0x050302 }));
    pupil.position.set(sd * 0.009, 0.006, 0.019);
    owl.add(pupil);
    owlEyes.push(eye, pupil);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.008, 3), ps1Basic({ color: 0x3a3020 }));
  beak.position.set(0, -0.002, 0.02);
  beak.rotation.x = Math.PI;
  owl.add(beak);
  // the shaft, in tiers, ringed, set with crockets
  let y = level + 0.15;
  const tiers = [
    [0.026, 0.07],
    [0.022, 0.075],
    [0.018, 0.08],
    [0.014, 0.075],
    [0.01, 0.065],
  ];
  const spouts = [];
  const tierTops = []; // the top of each tier (before scaling, about the water)
  for (const [i, [r, h]] of tiers.entries()) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, h, 6), i % 2 ? deep : pink);
    seg.position.y = y + h / 2;
    seg.rotation.y = i * 0.4;
    g.add(seg);
    seg.userData.grow = { stage: 0, tier: i };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.004, 3, 8), deep);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y + h;
    g.add(ring);
    ring.userData.grow = { stage: 1, tier: i };
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + i * 0.6;
      const crocket = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.02, 3), pink);
      crocket.position.set(Math.cos(a) * r, y + h * 0.6, Math.sin(a) * r);
      crocket.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      g.add(crocket);
      crocket.userData.grow = { stage: 3, tier: i };
    }
    // little spouts at the second tier, where the water jets out
    if (i === 1) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.022, 4), deep);
        spout.position.set(Math.cos(a) * (r + 0.008), y + h * 0.5, Math.sin(a) * (r + 0.008));
        spout.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
        g.add(spout);
        spout.userData.grow = { stage: 2, tier: i };
        spouts.push({ at: new THREE.Vector3(Math.cos(a) * (r + 0.02), y + h * 0.5, Math.sin(a) * (r + 0.02)), dir: new THREE.Vector3(Math.cos(a), 0.6, Math.sin(a)) });
      }
    }
    y += h;
    tierTops.push(y - level);
  }
  // from its top, curling branches, budding, round a crescent moon
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    let parent = g;
    let at = new THREE.Vector3(0, y - 0.01, 0);
    let dir = new THREE.Vector3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6).normalize();
    for (let j = 0; j < 5; j++) {
      const len = 0.03 - j * 0.003;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.004 - j * 0.0004, len, 4), pink);
      const mid = at.clone().addScaledVector(dir, len / 2);
      b.position.copy(mid);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      parent.add(b);
      b.userData.grow = { stage: 4 };
      at = at.clone().addScaledVector(dir, len);
      // curling outward and down
      dir = new THREE.Vector3(dir.x * 1.25, dir.y - 0.35, dir.z * 1.25).normalize();
    }
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.007, 5, 4), ps1Lambert({ color: 0x9ac070 }));
    bud.position.copy(at);
    g.add(bud);
    bud.userData.grow = { stage: 4 };
  }
  const moon = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 4, 10, Math.PI * 1.2), ps1Phong({ color: 0xe8d070, specular: 0xffffff, shininess: 60 }));
  moon.position.y = y + 0.03;
  moon.rotation.z = Math.PI * 0.9;
  g.add(moon);
  moon.userData.grow = { stage: 5 };
  // all but the pool and its rim scaled up together, about the water's surface
  const spire = new THREE.Group();
  spire.position.y = level;
  spire.scale.setScalar(scale);
  const keep = new Set([pool]);
  for (const c of g.children) if (c.geometry?.type === 'BoxGeometry' && Math.abs(c.position.y - (level + 0.006)) < 1e-6) keep.add(c);
  for (const c of [...g.children]) {
    if (keep.has(c)) continue;
    c.position.y -= level;
    spire.add(c);
  }
  g.add(spire);
  for (const sp of spouts) sp.at.y -= level; // (in the spire's own frame, which grows)
  g.userData = { spouts, owlEyes, owl, pool, top: level + (y - level) * scale, scale, spire, tierTops };
  return g;
}

/**
 * A unicorn after Bosch's, the pale beast that drinks at the pool in the Paradise panel of the
 * Garden of Earthly Delights: slender and milk-white, more goat than horse in the face, with a
 * goat's beard, cloven hooves, a lion's tufted tail, a short pale mane, and one long straight
 * ivory horn, ringed in a spiral. Facing +x, hooves at y = 0, about 0.3 long and 0.3 to the top
 * of its head. userData: body, neck, head, jaw, legs [{ hip, knee, front }], tail [segments], horn.
 */
export function makeUnicorn() {
  const white = ps1Lambert({ color: 0xf2efe6 });
  const shade = ps1Lambert({ color: 0xd8d2c4 });
  const ivory = ps1Phong({ color: 0xf4ead0, specular: 0xffffff, shininess: 50 });
  const hoof = ps1Lambert({ color: 0x4a4440 });
  const dark = ps1Basic({ color: 0x14100c });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.17;
  g.add(body);
  const blob = (parent, mat, x, y, z, sx, sy, sz, rz = 0) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = rz;
    parent.add(m);
    return m;
  };
  blob(body, white, 0.0, 0.0, 0, 0.1, 0.045, 0.04);
  blob(body, white, 0.065, 0.005, 0, 0.045, 0.048, 0.042);
  blob(body, white, -0.07, 0.006, 0, 0.045, 0.045, 0.04);
  // the neck, up and forward, with a short pale mane along its crest
  const neck = new THREE.Group();
  neck.position.set(0.09, 0.025, 0);
  body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.1, 7), white);
  neckMesh.position.set(0.025, 0.04, 0);
  neckMesh.rotation.z = -0.55;
  neck.add(neckMesh);
  for (let i = 0; i < 6; i++) {
    const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.006), shade);
    tuft.position.set(0.0 + i * 0.011, 0.055 + i * 0.012 - i * i * 0.0006, 0);
    tuft.rotation.z = 0.5;
    neck.add(tuft);
  }
  // the head: long and narrow, more goat than horse
  const head = new THREE.Group();
  head.position.set(0.06, 0.085, 0);
  neck.add(head);
  blob(head, white, 0.0, 0.0, 0, 0.022, 0.019, 0.017);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 0.05, 7), white);
  muzzle.rotation.z = -Math.PI / 2 - 0.35;
  muzzle.position.set(0.03, -0.01, 0);
  head.add(muzzle);
  const nose = blob(head, shade, 0.054, -0.019, 0, 0.007, 0.006, 0.009);
  void nose;
  for (const sd of [-1, 1]) {
    const eye = blob(head, dark, 0.012, 0.006, sd * 0.016, 0.004, 0.004, 0.003);
    void eye;
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.022, 4), white);
    ear.position.set(-0.008, 0.02, sd * 0.012);
    ear.rotation.set(sd * 0.3, 0, 0.3);
    head.add(ear);
  }
  // the jaw (to graze with), and a goat's beard under it
  const jaw = new THREE.Group();
  jaw.position.set(0.01, -0.016, 0);
  head.add(jaw);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.007, 0.014), white);
  jawMesh.position.set(0.02, -0.004, 0);
  jawMesh.rotation.z = -0.35;
  jaw.add(jawMesh);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.03, 4), shade);
  beard.position.set(0.026, -0.026, 0);
  beard.rotation.z = Math.PI;
  jaw.add(beard);
  // the horn: long, straight, ivory, ringed in a spiral
  const horn = new THREE.Group();
  horn.position.set(0.012, 0.018, 0);
  horn.rotation.z = -0.75;
  head.add(horn);
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.1, 6), ivory);
  shaft.position.y = 0.05;
  horn.add(shaft);
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0055 - i * 0.0008, 0.0012, 3, 7), ivory);
    ring.position.y = 0.008 + i * 0.014;
    ring.rotation.set(Math.PI / 2 + 0.35, 0, i * 0.6);
    horn.add(ring);
  }
  // slender legs, cloven hooves
  const legs = [];
  for (const [x, sd] of [[0.07, -1], [0.07, 1], [-0.075, -1], [-0.075, 1]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.15, sd * 0.026);
    g.add(hip);
    const front = x > 0;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(front ? 0.011 : 0.015, 0.007, 0.075, 6), white);
    thigh.position.y = -0.036;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.072;
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.068, 5), white);
    shin.position.y = -0.034;
    knee.add(shin);
    for (const c of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.01, 0.005), hoof);
      h.position.set(0.003, -0.072, c * 0.003);
      knee.add(h);
    }
    legs.push({ hip, knee, front });
  }
  // a lion's tail: long and thin with a tuft at its end
  const tail = [];
  let parent = body;
  let at = new THREE.Vector3(-0.11, 0.015, 0);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.copy(at);
    parent.add(seg);
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.035, 4), white);
    bone.rotation.z = Math.PI / 2;
    bone.position.x = -0.0175;
    seg.add(bone);
    seg.rotation.z = i === 0 ? 1.15 : 0.08; // (hanging down behind, with a little curl)
    tail.push(seg);
    parent = seg;
    at = new THREE.Vector3(-0.035, 0, 0);
  }
  const tuft = blob(parent, shade, -0.04, 0, 0, 0.012, 0.018, 0.012);
  void tuft;
  g.userData = { body, neck, head, jaw, legs, tail, horn };
  return g;
}

/**
 * A hound of Hell, after the lean hunting dogs that turn on the damned in the Hell panel of
 * Bosch's Garden of Earthly Delights: gaunt, deep-chested and tuck-bellied, a long narrow
 * muzzle full of teeth, tall pointed ears, a whip of a tail, a spiked iron collar, ribs
 * showing through a mottled hide. colour: 'grey' or 'green'. Facing +x, feet at y = 0, about
 * 0.36 long and 0.17 to the shoulder. userData: body, neck, head, jaw, ears[2], eyes (material),
 * legs [{ hip, knee }] (front left, front right, back left, back right), tail [segments],
 * hackles (to bristle).
 */
export function makeHellhound(colour = 'grey', seed = 1) {
  const r = rng(seed);
  const hide = colour === 'green' ? 0x5c6a4a : 0x77756c;
  const shade = colour === 'green' ? 0x2e3a26 : 0x3e3c38;
  const skin = ps1Lambert({ color: hide });
  const dark = ps1Lambert({ color: shade });
  const mottle = ps1Lambert({ color: new THREE.Color(hide).lerp(new THREE.Color(shade), 0.45) });
  const mouth = ps1Basic({ color: 0x3a0a08 });
  const tooth = ps1Lambert({ color: 0xd8ccb0 });
  const iron = ps1Lambert({ color: 0x2c2a28 });
  const eyes = ps1Basic({ color: 0xd8c860 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.15;
  g.add(body);
  const blob = (parent, mat, x, y, z, sx, sy, sz, rz = 0) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = rz;
    parent.add(m);
    return m;
  };
  // a deep chest that drops low, a thin waist tucked up high, narrow haunches
  blob(body, skin, 0.06, -0.014, 0, 0.066, 0.07, 0.046, 0.25);
  blob(body, skin, -0.03, 0.014, 0, 0.065, 0.03, 0.03, 0.1);
  blob(body, skin, -0.09, 0.008, 0, 0.048, 0.046, 0.038, -0.2);
  // ribs showing through the hide, and a faint mottling
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.05 - i * 0.008, 0.003), mottle);
      rib.position.set(0.062 - i * 0.02, -0.012 + i * 0.006, sd * (0.044 - i * 0.004));
      rib.rotation.z = -0.25;
      body.add(rib);
    }
    for (let i = 0; i < 3; i++) blob(body, mottle, -0.1 + r() * 0.17, 0.012 + r() * 0.02, sd * (0.03 + r() * 0.005), 0.012 + r() * 0.008, 0.008, 0.006);
  }
  // hackles: a ridge of bristles down the spine, raised when it's angry
  const hackles = new THREE.Group();
  hackles.position.y = 0.04;
  body.add(hackles);
  for (let i = 0; i < 9; i++) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.022, 3), dark);
    h.position.set(0.08 - i * 0.02, 0.012 + (i < 4 ? 0.012 : 0), 0);
    h.rotation.z = 0.5;
    hackles.add(h);
  }
  // the neck reaches up and forward from the chest
  const neck = new THREE.Group();
  neck.position.set(0.1, 0.02, 0);
  body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.085, 6), skin);
  neckMesh.position.set(0.018, 0.034, 0);
  neckMesh.rotation.z = -0.5;
  neck.add(neckMesh);
  // a spiked iron collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.006, 4, 10), iron);
  collar.position.set(0.012, 0.018, 0);
  collar.rotation.set(0, Math.PI / 2, -0.7);
  neck.add(collar);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.016, 3), iron);
    const out = new THREE.Vector3(Math.sin(a) * 0.4, Math.cos(a), Math.sin(a)).normalize();
    sp.position.set(0.012 + out.x * 0.03, 0.018 + out.y * 0.03 * 0.75, out.z * 0.03);
    sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    neck.add(sp);
  }
  // the head: a narrow skull and a long, lean muzzle
  const head = new THREE.Group();
  head.position.set(0.04, 0.074, 0);
  neck.add(head);
  blob(head, skin, 0, 0, 0, 0.034, 0.03, 0.03);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.026), skin);
  muzzle.position.set(0.05, -0.006, 0);
  muzzle.rotation.z = -0.12;
  head.add(muzzle);
  const nose = blob(head, ps1Basic({ color: 0x141010 }), 0.088, -0.009, 0, 0.008, 0.007, 0.009);
  nose.name = 'nose';
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.05), dark);
  brow.position.set(0.012, 0.018, 0);
  brow.rotation.z = -0.25;
  head.add(brow);
  for (const sd of [-1, 1]) {
    const eye = blob(head, eyes, 0.024, 0.008, sd * 0.019, 0.006, 0.005, 0.005);
    eye.name = 'eye';
    // upper fangs along the muzzle
    for (let i = 0; i < 3; i++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.012, 3), tooth);
      fang.position.set(0.035 + i * 0.016, -0.02, sd * 0.01);
      fang.rotation.z = Math.PI;
      head.add(fang);
    }
  }
  // tall, pointed ears
  const ears = [];
  for (const sd of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(-0.01, 0.022, sd * 0.016);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.052, 4), skin);
    cone.position.y = 0.024;
    cone.scale.z = 0.4;
    ear.add(cone);
    ear.rotation.x = sd * 0.25;
    ear.rotation.z = 0.2;
    head.add(ear);
    ears.push(ear);
  }
  // the lower jaw, hinged, with its own teeth and a dark wet mouth
  const jaw = new THREE.Group();
  jaw.position.set(0.012, -0.016, 0);
  head.add(jaw);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.022), skin);
  jawMesh.position.set(0.035, -0.006, 0);
  jaw.add(jawMesh);
  const gullet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.016), mouth);
  gullet.position.set(0.035, 0.001, 0);
  jaw.add(gullet);
  for (let i = 0; i < 4; i++) {
    for (const sd of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.01, 3), tooth);
      t.position.set(0.018 + i * 0.015, 0.004, sd * 0.009);
      jaw.add(t);
    }
  }
  // long thin legs: thigh and shin, with dark paws and claws
  const legs = [];
  for (const [x, sd] of [[0.075, -1], [0.075, 1], [-0.095, -1], [-0.095, 1]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.13, sd * 0.03);
    g.add(hip);
    const front = x > 0;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(front ? 0.011 : 0.016, 0.008, 0.075, 5), skin);
    thigh.position.y = -0.036;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.072;
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.065, 5), skin);
    shin.position.y = -0.03;
    knee.add(shin);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.014), dark);
    paw.position.set(0.006, -0.062, 0);
    knee.add(paw);
    legs.push({ hip, knee, front });
  }
  // a long whip of a tail
  const tail = [];
  let parent = body;
  let at = new THREE.Vector3(-0.13, 0.01, 0);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.copy(at);
    parent.add(seg);
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.004 - i * 0.0005, 0.006 - i * 0.0007, 0.04, 4), i === 4 ? dark : skin);
    bone.rotation.z = Math.PI / 2;
    bone.position.x = -0.02;
    seg.add(bone);
    seg.rotation.z = i === 0 ? 0.5 : 0.12;
    tail.push(seg);
    parent = seg;
    at = new THREE.Vector3(-0.04, 0, 0);
  }
  g.userData = { body, neck, head, jaw, ears, eyes, legs, tail, hackles };
  return g;
}

/** A rift into Hell: a jagged black crack in the ground, glowing red-hot at its edges. */
export function makeRift() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = (i % 2 ? 0.09 : 0.14) * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.3)));
    const p = [Math.cos(a) * r * 1.3, Math.sin(a) * r];
    if (i === 0) shape.moveTo(...p);
    else shape.lineTo(...p);
  }
  const glow = new THREE.Mesh(new THREE.ShapeGeometry(shape), ps1Basic({ color: 0xff4a10, transparent: true, opacity: 1 }));
  glow.rotation.x = -Math.PI / 2;
  glow.scale.setScalar(1.25);
  g.add(glow);
  const pit = new THREE.Mesh(new THREE.ShapeGeometry(shape), ps1Basic({ color: 0x0a0202 }));
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = 0.002;
  g.add(pit);
  g.userData = { glow, pit };
  return g;
}

/**
 * A skeleton's torch: a crooked stick with a head of pitch-soaked rags, burning. Origin at the
 * grip (a third of the way up), the stick rising along +y. userData: flame (to flicker), head.
 */
export function makeTorch() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x3a2614 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.17, 5), wood);
  stick.position.y = 0.03;
  stick.rotation.z = 0.06;
  g.add(stick);
  const head = new THREE.Group();
  head.position.y = 0.12;
  const rags = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.034, 6), ps1Lambert({ color: 0x241810 }));
  head.add(rags);
  for (const y of [-0.01, 0.006]) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 3, 7), ps1Lambert({ color: 0x4a3420 }));
    wrap.rotation.x = Math.PI / 2;
    wrap.position.y = y;
    head.add(wrap);
  }
  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 3), ps1Basic({ color: 0xff7018 }));
  embers.position.y = 0.016;
  embers.scale.set(1, 0.5, 1);
  head.add(embers);
  g.add(head);
  const flame = makeFlame();
  flame.scale.setScalar(2.4);
  flame.position.y = 0.135;
  g.add(flame);
  g.userData = { flame, head, embers };
  return g;
}

/**
 * A hand mirror: a round glass in a dark bronze rim with a short handle, lying face up. Its glass
 * shows a reflection, the PS1 way: a little camera of its own at the glass, at the height of
 * whatever looks into it, renders that face (small and blocky, like everything else) and the
 * glass shows it, flipped as a mirror flips it. Set userData.glass.userData.look to a point in the
 * world (the beest's head) to have it reflected, or null for dark glass.
 * userData.glint: a star of light that flashes on the glass; userData.glass: the glass.
 */
export function makeMirror(res = 96) {
  const g = new THREE.Group();
  const bronze = ps1Phong({ color: 0x6a4a20, specular: 0xd0a060, shininess: 40 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 16), bronze);
  g.add(rim);
  const glass = makeMirrorGlass(0.031, res);
  glass.rotation.x = -Math.PI / 2;
  glass.position.y = 0.0042;
  g.add(glass);
  g.userData.glass = glass;
  // an ornate bronze ring round the glass: little bosses
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.003, 4, 3), bronze);
    boss.position.set(Math.cos(a) * 0.034, 0.005, Math.sin(a) * 0.034);
    g.add(boss);
  }
  // a faint smudge of age on the glass
  const sheen = new THREE.Mesh(new THREE.CircleGeometry(0.012, 6), ps1Basic({ color: 0xd8e4ec, transparent: true, opacity: 0.18 }));
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(-0.01, 0.005, -0.008);
  sheen.scale.set(1.4, 0.6, 1);
  g.add(sheen);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.045), bronze);
  handle.position.z = 0.055;
  g.add(handle);
  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: flameTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glint.position.set(0.008, 0.02, -0.006);
  glint.visible = false;
  g.add(glint);
  g.userData.glint = glint;
  return g;
}

/** The mirror's glass, with its little camera (see makeMirror). */
function makeMirrorGlass(radius, res) {
  const rt = new THREE.WebGLRenderTarget(res, res, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  // (flipped left to right, as a mirror flips things)
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.repeat.x = -1;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), new THREE.MeshBasicMaterial({ map: rt.texture, color: 0x1a2028 }));
  const cam = new THREE.PerspectiveCamera(42, 1, 0.01, 4);
  const at = new THREE.Vector3();
  glass.userData.look = null;
  glass.onBeforeRender = (renderer, scene) => {
    const look = glass.userData.look;
    if (glass.userData.busy) return;
    glass.userData.busy = true;
    glass.getWorldPosition(at);
    if (look) {
      // at the glass, up at the height of the face looking into it, looking at the face
      cam.position.set(at.x, Math.max(at.y + 0.02, look.y), at.z);
      cam.up.set(0, 1, 0);
      cam.lookAt(look);
      glass.material.color.setHex(0xd8e2ea); // (a bright old silvering)
    } else glass.material.color.setHex(0x1a2028); // (nothing looking in: dark glass)
    if (look) {
      const was = renderer.getRenderTarget();
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      glass.visible = false;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(was);
      renderer.xr.enabled = xr;
      glass.visible = true;
    }
    glass.userData.busy = false;
  };
  return glass;
}

/**
 * A mushroom, about 8 cm tall, origin at its foot. kind:
 * - 'mushroom': the common one, a brown cap flecked with cream over a cream stem and skirt
 * - 'toadstool': poisonous, a bright red cap thick with white warts over a white stem
 * - 'healcap': medicine, a slender pale stem under a small pale-blue bell of a cap that glimmers
 *   (userData.glimmer: a sprite to twinkle)
 */
export function makeMushroom(seed = 1, kind = 'mushroom') {
  const r = rng(seed);
  const g = new THREE.Group();
  if (kind === 'healcap') {
    const pale = ps1Lambert({ color: 0xdce4ec, emissive: new THREE.Color(0x1a2230), flatShading: false });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.085, 7), pale);
    stem.position.y = 0.0425;
    stem.rotation.z = (r() - 0.5) * 0.25;
    g.add(stem);
    const capMat = ps1Lambert({ color: new THREE.Color(0x8aa4d8).lerp(new THREE.Color(0xa898d0), r() * 0.5), emissive: new THREE.Color(0x24305a) });
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.04, 10, 1, true), capMat);
    cap.material.side = THREE.DoubleSide;
    cap.position.y = 0.095;
    g.add(cap);
    const gills = new THREE.Mesh(new THREE.CircleGeometry(0.029, 10), ps1Basic({ color: 0x5a6a9a, side: THREE.DoubleSide }));
    gills.rotation.x = Math.PI / 2;
    gills.position.y = 0.076;
    g.add(gills);
    const glimmer = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: 0xc8e0ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glimmer.position.set(0.01, 0.11, 0.01);
    glimmer.scale.setScalar(0.03);
    g.add(glimmer);
    g.userData.glimmer = glimmer;
    return g;
  }
  const toad = kind === 'toadstool';
  const cream = ps1Lambert({ color: toad ? 0xf2eee4 : 0xe8dcc0, emissive: new THREE.Color(0x1c2214), flatShading: false });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.019, 0.07, 8), cream);
  stem.position.y = 0.035;
  stem.rotation.z = (r() - 0.5) * 0.3;
  g.add(stem);
  // a ring (the skirt) round the stem below the cap
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.006, 8), cream);
  ring.position.y = 0.055;
  g.add(ring);
  const capColor = toad ? new THREE.Color(0xc8200c).lerp(new THREE.Color(0xe04010), r() * 0.5) : new THREE.Color(0xa87840).lerp(new THREE.Color(0x8a5a30), r());
  const capMat = ps1Lambert({ color: capColor, emissive: new THREE.Color(toad ? 0x2a0604 : 0x16140c) });
  const R = toad ? 0.056 : 0.05;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.position.y = 0.066;
  cap.scale.set(1, (toad ? 0.6 : 0.68) + r() * 0.15, 1);
  cap.rotation.z = (r() - 0.5) * 0.25;
  g.add(cap);
  // the gills underneath, and the rim of the cap
  const gills = new THREE.Mesh(new THREE.CircleGeometry(R - 0.001, 12), ps1Basic({ color: toad ? 0xe8e0c8 : 0x3a2a1c, side: THREE.DoubleSide }));
  gills.rotation.x = Math.PI / 2;
  gills.position.y = 0.0655;
  g.add(gills);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.001, 0.004, 4, 14), capMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.066;
  g.add(rim);
  const fleck = ps1Basic({ color: toad ? 0xffffff : 0xf0e6d0 });
  for (let i = 0; i < (toad ? 14 : 7); i++) {
    const a = r() * Math.PI * 2;
    const v = 0.35 + r() * 0.9;
    const d = new THREE.Mesh(new THREE.SphereGeometry((toad ? 0.006 : 0.005) + r() * 0.003, 4, 3), fleck);
    d.position.set(Math.cos(a) * Math.cos(v) * R, Math.sin(v) * R, Math.sin(a) * Math.cos(v) * R);
    d.scale.set(1, toad ? 0.6 : 0.4, 1);
    cap.add(d);
  }
  return g;
}

/**
 * A sponge, squashed together out of two mushrooms: a lumpy, pale ochre pad, pocked all over with
 * dark pores. Origin at its middle; about 0.07 across.
 */
export function makeSponge(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(0.03, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.85 + r() * 0.3; // (lumpy)
    p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.7, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const flesh = new THREE.Mesh(geo, ps1Lambert({ color: 0xc8a85a, emissive: new THREE.Color(0x1a1408) }));
  g.add(flesh);
  // the pores: little dark pits all over it
  const pore = ps1Basic({ color: 0x4a3414 });
  for (let i = 0; i < 16; i++) {
    const d = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize();
    const pit = new THREE.Mesh(new THREE.CircleGeometry(0.003 + r() * 0.004, 5), pore);
    pit.position.set(d.x * 0.036, d.y * 0.02, d.z * 0.03);
    pit.lookAt(pit.position.clone().multiplyScalar(2));
    g.add(pit);
  }
  return g;
}

/**
 * A skeleton's short sword: a rusty iron blade, a crossguard and a bound grip. Held, it hangs
 * point down from the grip at its origin (as in a skeleton's hand); userData.length.
 */
export function makeSword() {
  const sword = new THREE.Group();
  const iron = ps1Phong({ color: 0x6a6a6e, specular: 0x9a9aa0, shininess: 40 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.025, 4), ps1Lambert({ color: 0x3a2a1a }));
  sword.add(grip);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.005, 5, 4), iron);
  pommel.position.y = 0.014;
  sword.add(pommel);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.04), iron);
  guard.position.y = -0.014;
  sword.add(guard);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.11, 0.012), ps1Phong({ color: 0xa8a49c, specular: 0xffffff, shininess: 70 }));
  blade.position.y = -0.072;
  sword.add(blade);
  // spots of rust along it
  const rust = ps1Lambert({ color: 0x7a3a18 });
  for (const [y, z] of [
    [-0.05, 0.003],
    [-0.09, -0.002],
    [-0.11, 0.002],
  ]) {
    const spot = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.01, 0.005), rust);
    spot.position.set(0, y, z);
    sword.add(spot);
  }
  sword.userData.length = 0.14;
  return sword;
}

/** A pale, dusty moth: a furry body and two broad wings (userData.wings: [{ wing, s }]). */
export function makeMoth() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 4), ps1Lambert({ color: 0x9a8a6a }));
  body.scale.set(1.8, 0.9, 0.9);
  g.add(body);
  const wingMat = ps1Lambert({ color: 0xd8ccb0, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const wings = [];
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.CircleGeometry(0.022, 5), wingMat);
    wing.geometry.translate(0, 0.02, 0); // hinged at the body: rotation.x = side * angle spreads it
    wing.position.set(0.002, 0.004, 0);
    wing.scale.set(1, 0.8, 1);
    wing.rotation.x = s * 1.2;
    g.add(wing);
    wings.push({ wing, s });
  }
  g.userData.wings = wings;
  return g;
}

/** A splinter of broken board. */
export function makeSplinter(seed = 1) {
  const r = rng(seed);
  const m = materials();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.02 + r() * 0.05, 0.008, 0.012 + r() * 0.02), m.wood);
  return mesh;
}

/**
 * The skeletons' windmill: a squat round tower of grey fieldstone, twelve skulls mortared into its
 * wall in a ring, grinning out; a cap of black, weathered boards; four lattice sails of rotten
 * cloth on a wooden cross; a low dark door at its foot. Feet at y = 0, about 0.42 tall.
 * userData: sails (spin about x), door (where loaves come out, local), rise (for the rising).
 */
export function makeWindmill(seed = 5) {
  const r = rng(seed);
  const g = new THREE.Group();
  const stone = ps1Lambert({ color: 0x7a746a });
  const dark = ps1Lambert({ color: 0x5a554c });
  const wood = ps1Lambert({ color: 0x3a2a1c });
  const cloth = ps1Lambert({ color: 0xc8b89a, side: THREE.DoubleSide });
  const black = ps1Basic({ color: 0x080605 });
  // the tower, a little tapered, in courses of stone
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.3, 10), stone);
  tower.position.y = 0.15;
  g.add(tower);
  for (let i = 0; i < 4; i++) {
    const course = new THREE.Mesh(new THREE.CylinderGeometry(0.1 - i * 0.0075 + 0.003, 0.1 - i * 0.0075 + 0.003, 0.012, 10), dark);
    course.position.y = 0.03 + i * 0.075;
    g.add(course);
  }
  // twelve skulls set in the wall, in a ring two thirds of the way up, grinning out
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (r() - 0.5) * 0.1;
    const y = 0.12 + (i % 2) * 0.05;
    const rad = 0.1 - (y / 0.3) * 0.025 + 0.004;
    const sk = makeLooseSkull();
    sk.scale.setScalar(0.75);
    sk.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    sk.rotation.set(0, -a, (r() - 0.5) * 0.2);
    g.add(sk);
  }
  // the door
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.06), black);
  door.position.set(0, 0.03, 0.0985);
  g.add(door);
  const arch = new THREE.Mesh(new THREE.CircleGeometry(0.02, 8, 0, Math.PI), black);
  arch.position.set(0, 0.06, 0.0985);
  g.add(arch);
  // the cap: a cone of black boards
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.1, 10), wood);
  cap.position.y = 0.35;
  g.add(cap);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 4), wood);
  finial.position.y = 0.405;
  g.add(finial);
  // the sails, on a stub of axle out of the cap's front
  const sails = new THREE.Group();
  sails.position.set(0, 0.33, 0.1);
  g.add(sails);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), wood);
  hub.rotation.x = Math.PI / 2;
  sails.add(hub);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2 + 0.3;
    sails.add(arm);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.24, 0.006), wood);
    stock.position.y = 0.12;
    arm.add(stock);
    // a lattice, and rags of sailcloth over part of it (torn, some more than others)
    for (let j = 0; j < 5; j++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.003, 0.003), wood);
      bar.position.set(0.025, 0.06 + j * 0.04, 0);
      arm.add(bar);
    }
    const torn = 0.5 + r() * 0.5;
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.17 * torn), cloth);
    sail.position.set(0.026, 0.06 + 0.085 * torn, 0.003);
    arm.add(sail);
  }
  g.userData = { sails, door: new THREE.Vector3(0, 0.02, 0.13) };
  return g;
}

/** A round loaf of coarse dark bread, scored across the top. */
export function makeLoaf(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const crust = ps1Lambert({ color: 0x8a5a2a });
  const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), crust);
  loaf.scale.set(1.1 + r() * 0.15, 0.62, 1);
  loaf.position.y = 0.012;
  g.add(loaf);
  const score = ps1Lambert({ color: 0xd8b880 });
  for (let i = 0; i < 3; i++) {
    const cut = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.03), score);
    cut.position.set(-0.012 + i * 0.012, 0.031, 0);
    cut.rotation.y = 0.3;
    g.add(cut);
  }
  return g;
}

/**
 * A little carp, dull bronze-olive, darker along its back, with a forked tail fin, a ragged dorsal
 * fin and a round staring eye. Nose along +x, about 0.07 long, its middle at y = 0.
 * userData: tail (to waggle about y), body.
 */
export function makeFish(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const scale = ps1Phong({ color: new THREE.Color(0x8a7a3a).lerp(new THREE.Color(0x5a6a3a), r()), specular: 0x6a6a50, shininess: 40 });
  const dark = ps1Lambert({ color: 0x3a3a22 });
  const fin = ps1Lambert({ color: 0x9a6a3a, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 5), scale);
  body.scale.set(2.2, 0.85, 0.7);
  g.add(body);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), dark);
  back.scale.set(2.1, 0.7, 0.62);
  back.position.y = 0.002;
  g.add(back);
  // the dorsal fin, ragged
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.016, 3), fin);
  dorsal.scale.set(1.8, 1, 0.15);
  dorsal.position.set(-0.004, 0.018, 0);
  g.add(dorsal);
  // the tail: a forked fin, on its own pivot
  const tail = new THREE.Group();
  tail.position.set(-0.033, 0, 0);
  g.add(tail);
  for (const s of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.022, 3), fin);
    lobe.scale.set(1, 1, 0.15);
    lobe.rotation.z = Math.PI / 2 + s * 0.5;
    lobe.position.set(-0.009, s * 0.006, 0);
    tail.add(lobe);
  }
  // round staring eyes
  const white = ps1Basic({ color: 0xd8d0a0 });
  const black = ps1Basic({ color: 0x050403 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 5, 4), white);
    eye.position.set(0.024, 0.004, s * 0.008);
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.002, 4, 3), black);
    pupil.position.set(0.025, 0.004, s * 0.0105);
    g.add(pupil);
  }
  // a little gaping mouth
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0012, 3, 6), dark);
  mouth.rotation.y = Math.PI / 2;
  mouth.position.set(0.035, -0.001, 0);
  g.add(mouth);
  g.userData = { tail, body };
  return g;
}

/**
 * A fish grown legs (after the fish walking on land in Bosch's Garden): a fish stood up on its
 * tail, leaning forward, on a pair of pale plump human legs, as a mermaid turned about, fish
 * above and a man's below. Its own units: the fish as makeFish's; it stands on y = 0 and
 * walks toward +x. userData: { legs: [{ hip, knee }], tail, fish }.
 */
export function makeLegfish(seed = 1) {
  const g = new THREE.Group();
  const fish = makeFish(seed);
  fish.rotation.z = Math.PI / 2 - 0.35; // (on its tail, its face up and forward)
  fish.position.set(0.004, 0.064 + 0.03, 0);
  g.add(fish);
  const flesh = ps1Lambert({ color: 0xf0d0be });
  const legs = [];
  for (const sd of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 0.066, sd * 0.0075);
    g.add(hip);
    const knee = new THREE.Group();
    knee.position.set(0.004, -0.031, 0);
    hip.add(knee);
    hip.add(limb(new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0.004, -0.031, 0), 0.0085, 0.0055, flesh)); // (a plump thigh)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0056, 5, 4), flesh);
    knee.add(cap);
    knee.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.003, -0.031, 0), 0.0054, 0.0032, flesh));
    const calf = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), flesh); // (the swell of the calf)
    calf.position.set(-0.002, -0.012, 0);
    calf.scale.set(1, 1.7, 1);
    knee.add(calf);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.008), flesh);
    foot.position.set(0.002, -0.032, 0);
    knee.add(foot);
    legs.push({ hip, knee });
  }
  g.userData = { legs, tail: fish.userData.tail, fish };
  return g;
}

/**
 * A fish grown wings (a garden's fish): makeFish with a pair of pale feathered wings at its
 * shoulders, each on its own pivot to beat. userData: { wings: [pivot, pivot], tail, fish }.
 */
export function makeWingfish(seed = 1) {
  const g = new THREE.Group();
  const fish = makeFish(seed);
  g.add(fish);
  const feather = ps1Lambert({ color: 0xe8e0cc, side: THREE.DoubleSide });
  const tip = ps1Lambert({ color: 0xb8c8d8, side: THREE.DoubleSide });
  const wings = [];
  for (const sd of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.006, 0.008, sd * 0.009);
    g.add(pivot);
    // a wing out to the side: broad at the root, tapering to a rounded tip, the trailing edge
    // scalloped into feathers; a darker bar along its leading edge
    const sh = new THREE.Shape();
    sh.moveTo(0.01, 0);
    sh.quadraticCurveTo(0.012, 0.03, 0.002, 0.05);
    for (let i = 0; i < 5; i++) {
      const z0 = 0.05 - i * 0.01;
      sh.quadraticCurveTo(-0.012 - (i < 2 ? 0.004 : 0), z0 - 0.003, -0.008 + i * 0.001, z0 - 0.01);
    }
    sh.lineTo(-0.012, 0);
    sh.lineTo(0.01, 0);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(sh, 4), feather);
    wing.rotation.x = sd * (Math.PI / 2); // (flat, out to its side)
    pivot.add(wing);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.002, 0.048), tip);
    bar.position.set(0.008, 0.0005, sd * 0.024);
    pivot.add(bar);
    wings.push(pivot);
  }
  g.userData = { wings, tail: fish.userData.tail, fish };
  return g;
}

/**
 * Fish traits for a beest raised on fish (5.7): scales over its body in a dull silver-green, a
 * ragged fin down its back, its wings turned to pectoral fins, a forked tail fin, gill slits at
 * its throat, round lidless staring eyes. amount 0..1.
 */
export function addFishTraits(mesh, amount = 1, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const scaleMat = ps1Phong({ color: p.skin.color.clone().lerp(new THREE.Color(0x8a9a7a), 0.6), specular: 0x8a8a70, shininess: 50 });
  const fin = ps1Lambert({ color: p.skin.color.clone().lerp(new THREE.Color(0x9a6a3a), 0.5), side: THREE.DoubleSide });
  p.skin.color.lerp(new THREE.Color(0x8a9a8a), 0.35 * amount);
  // scales: rows of little overlapping half-discs over its back and flanks
  const n = 22 + Math.round(18 * amount);
  for (let i = 0; i < n; i++) {
    const u = r() * Math.PI * 2;
    const v = -0.2 + r() * 1.4;
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.012, 5, 0, Math.PI), scaleMat);
    const at = new THREE.Vector3(Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v)).multiplyScalar(0.0565);
    sc.position.copy(at);
    sc.lookAt(at.clone().multiplyScalar(3));
    p.torso.add(sc);
  }
  // a ragged fin down its back
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.025 + 0.015 * amount - i * 0.003, 3), fin);
    f.scale.set(1.4, 1, 0.12);
    f.position.set(0.02 - i * 0.018, 0.058 - i * 0.004, 0);
    f.rotation.z = 0.4;
    p.torso.add(f);
  }
  // wings to pectoral fins: flattened, splayed, fin-coloured
  for (const w of p.wings) {
    w.traverse((o) => o.material && (o.material = fin));
    w.scale.set(w.scale.x * 1.1, w.scale.y * 0.3, w.scale.z * 1.3);
  }
  // the tail: a forked fin
  for (const s of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04 + 0.02 * amount, 3), fin);
    lobe.scale.set(1, 1, 0.12);
    lobe.rotation.set(0, 0, Math.PI / 2 + s * 0.55);
    lobe.position.set(-0.085, 0.02 + s * 0.012, 0);
    p.body.add(lobe);
  }
  // gill slits at the throat
  const slit = ps1Basic({ color: 0x3a1a1a });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.016, 0.002), slit);
      g.position.set(-0.012 - i * 0.006, -0.012, s * 0.036);
      g.rotation.x = s * 0.3;
      p.head.add(g);
    }
  }
  // round, lidless, staring eyes
  for (const eye of p.eyes) eye.scale.multiplyScalar(1 + 0.3 * amount);
}

/**
 * The adult (5.7, round three). Rounder and fuller: a broad round body, a bigger head, thick legs.
 * Its family shows (bone: pale plates and a ridge of knuckled vertebrae down its back; garden: a
 * mantle of moss and leaves with a few flowers in it), and so does its personality:
 *   royalty  - a crown (gold, or for the bone family a crown of finger bones) and a red mantle
 *              trimmed with ermine
 *   nurturer - a wreath of leaves and small flowers round its neck
 *   tyrant   - a black crown of iron spikes, a spiked collar, tusks, red eyes, darker skin
 * Neglected, it stays lumpen and lopsided. Returns notes: { crown, mantle, eyeScale }.
 */
export function evolveBeestModel3(mesh, evo3, seed = 1) {
  const r = rng(seed);
  const p = mesh.userData;
  const notes = {};
  const add = (parent, geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };
  // rounder and fuller
  p.torso.scale.x *= 1.18;
  p.torso.scale.z *= 1.28;
  p.torso.userData.baseY = (p.torso.userData.baseY ?? p.torso.scale.y) * 1.14;
  p.torso.scale.y = p.torso.userData.baseY;
  p.head.scale.multiplyScalar(1.12);
  for (const leg of p.legs) {
    leg.scale.x *= 1.4;
    leg.scale.z *= 1.4;
  }
  const bone = ps1Lambert({ color: 0xd8cdb0 });
  if (evo3.family === 'bone') {
    p.skin.color.lerp(new THREE.Color(0xcfc4a8), 0.25);
    for (let i = 0; i < 6; i++) add(p.torso, new THREE.SphereGeometry(0.009, 5, 4), bone, [0.03 - i * 0.014, 0.056 - Math.abs(i - 2.5) * 0.003, 0], [0, 0, 0], [1, 0.8, 1.3]);
    for (const s of [-1, 1]) add(p.torso, new THREE.SphereGeometry(0.022, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), bone, [0.015, 0.03, s * 0.035], [s * 0.6, 0, 0], [1.2, 0.4, 0.8]);
  } else if (evo3.family === 'garden') {
    p.skin.color.lerp(new THREE.Color(0x8a9a5a), 0.15);
    const moss = ps1Lambert({ color: 0x4a6a2a });
    const leaf = ps1Lambert({ color: 0x5a8a3a, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const u = r() * Math.PI * 2;
      const v = 0.5 + r() * 0.9;
      add(p.torso, new THREE.SphereGeometry(0.014, 5, 3), moss, [Math.cos(u) * Math.cos(v) * 0.05, Math.sin(v) * 0.05, Math.sin(u) * Math.cos(v) * 0.052], [0, 0, 0], [1.2, 0.45, 1.2]);
    }
    for (let i = 0; i < 6; i++) {
      const u = r() * Math.PI * 2;
      add(p.torso, new THREE.CircleGeometry(0.012, 4), leaf, [Math.cos(u) * 0.04, 0.045, Math.sin(u) * 0.04], [-1.2 + r() * 0.4, u, 0], [1.6, 0.7, 1]);
    }
    const petal = [ps1Basic({ color: 0xf0c8d8 }), ps1Basic({ color: 0xf4f0e0 })];
    for (let i = 0; i < 4; i++) {
      const u = r() * Math.PI * 2;
      add(p.torso, new THREE.SphereGeometry(0.006, 5, 3), petal[i % 2], [Math.cos(u) * 0.035, 0.055, Math.sin(u) * 0.035]);
    }
  }
  // its personality
  if (evo3.personality === 'royalty') {
    const gold = ps1Phong({ color: 0xd8a830, specular: 0xfff0a0, shininess: 80 });
    const crown = new THREE.Group();
    crown.position.set(-0.004, 0.036, 0);
    p.skull.add(crown);
    add(crown, new THREE.CylinderGeometry(0.022, 0.024, 0.01, 10, 1, true), gold, [0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(crown, new THREE.ConeGeometry(0.004, 0.016, 4), evo3.family === 'bone' ? bone : gold, [Math.cos(a) * 0.022, 0.012, Math.sin(a) * 0.022]);
    }
    add(crown, new THREE.SphereGeometry(0.004, 5, 4), ps1Basic({ color: 0xc01020 }), [0.023, 0.002, 0]);
    notes.crown = crown;
    // a red mantle over its back, trimmed with ermine
    const red = ps1Lambert({ color: 0x8a1018, side: THREE.DoubleSide });
    const mantle = add(p.torso, new THREE.SphereGeometry(0.061, 10, 5, Math.PI * 0.5, Math.PI, 0, Math.PI * 0.55), red, [-0.012, 0.004, 0], [0, 0, 0], [1.05, 1, 1.05]);
    const ermine = ps1Basic({ color: 0xf4f0e8 });
    const spot = ps1Basic({ color: 0x101010 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.5 + (i / 8) * Math.PI;
      const at = [Math.cos(a) * 0.058 - 0.012, -0.018, -Math.sin(a) * 0.06];
      add(p.torso, new THREE.SphereGeometry(0.007, 5, 3), ermine, at, [0, 0, 0], [1, 0.7, 1]);
      if (i % 2) add(p.torso, new THREE.SphereGeometry(0.002, 3, 2), spot, [at[0] * 1.08, at[1], at[2] * 1.08]);
    }
    notes.mantle = mantle;
  } else if (evo3.personality === 'nurturer') {
    const green = ps1Lambert({ color: 0x4a7a2a });
    const wreath = add(p.head, new THREE.TorusGeometry(0.03, 0.006, 4, 10), green, [-0.03, -0.02, 0], [0, Math.PI / 2, 0.3]);
    const flower = [ps1Basic({ color: 0xf0e080 }), ps1Basic({ color: 0xe8a0c0 }), ps1Basic({ color: 0xf4f0e0 })];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(wreath, new THREE.SphereGeometry(0.005, 4, 3), flower[i % 3], [Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.004]);
    }
    notes.eyeScale = 1.12; // big soft eyes
  } else {
    const iron = ps1Phong({ color: 0x1a1816, specular: 0x605a50, shininess: 50 });
    p.skin.color.lerp(new THREE.Color(0x4a2a22), 0.25);
    const crown = new THREE.Group();
    crown.position.set(-0.004, 0.036, 0);
    p.skull.add(crown);
    add(crown, new THREE.CylinderGeometry(0.022, 0.025, 0.008, 8, 1, true), iron, [0, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(crown, new THREE.ConeGeometry(0.004, 0.025 + r() * 0.01, 4), iron, [Math.cos(a) * 0.022, 0.016, Math.sin(a) * 0.022], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]);
    }
    notes.crown = crown;
    const collar = add(p.head, new THREE.TorusGeometry(0.034, 0.006, 4, 10), iron, [-0.03, -0.022, 0], [0, Math.PI / 2, 0.3]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(collar, new THREE.ConeGeometry(0.003, 0.014, 3), iron, [Math.cos(a) * 0.038, Math.sin(a) * 0.038, 0], [0, 0, a - Math.PI / 2]);
    }
    const tusk = ps1Basic({ color: 0xf0e8d0 });
    for (const s of [-1, 1]) add(p.jaw, new THREE.ConeGeometry(0.004, 0.022, 4), tusk, [0.008, 0.006, s * 0.018], [s * 0.25, 0, -0.45]); // (from the lower jaw, beside the beak)
    for (const pupil of p.pupils) pupil.material = ps1Basic({ color: 0xd01010 });
  }
  // neglected: lumpen and lopsided still
  if (evo3.neglected) {
    const lump = p.skin;
    for (let i = 0; i < 5; i++) {
      const u = r() * Math.PI * 2;
      const v = (r() - 0.3) * 1.2;
      add(p.torso, new THREE.SphereGeometry(0.012 + r() * 0.01, 5, 4), lump, [Math.cos(u) * Math.cos(v) * 0.05, Math.sin(v) * 0.05, Math.sin(u) * Math.cos(v) * 0.05]);
    }
    p.legs[0].scale.y *= 0.85;
    notes.lopsided = true;
  }
  return notes;
}

/**
 * The hell-hare, after the monstrous hare in the Hell panel of Bosch's Garden of Earthly Delights
 * that goes about with a hunting horn and a sinner trussed to a pole: a great gaunt hare, grey-brown,
 * long-eared, red-eyed, its haunches huge, a brass hunting horn slung at its chest on a cord, and
 * over its back a pole with a pale naked soul bound to it by wrists and ankles, hanging. Facing +x,
 * feet at y = 0, about 0.32 long. userData: body, head, jaw, ears, legs [{ hip, knee, front }],
 * tail, horn, soul (to sway).
 */
export function makeHellHare(seed = 11) {
  const r = rng(seed);
  const fur = ps1Lambert({ color: new THREE.Color(0x6a5a4a).lerp(new THREE.Color(0x5a5048), r()) });
  const pale = ps1Lambert({ color: 0x9a8a78 });
  const dark = ps1Basic({ color: 0x100a08 });
  const red = ps1Basic({ color: 0xc01810 });
  const brass = ps1Phong({ color: 0xa8802a, specular: 0xffe090, shininess: 70 });
  const wood = ps1Lambert({ color: 0x4a3420 });
  const flesh = ps1Lambert({ color: 0xe8c8b0 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.145;
  g.add(body);
  const blob = (parent, mat, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  };
  // a gaunt back, huge haunches, a narrow chest; the ribs show
  blob(body, fur, 0, 0.01, 0, 0.09, 0.05, 0.045);
  blob(body, fur, -0.07, 0.0, 0, 0.065, 0.065, 0.055); // haunches
  blob(body, pale, 0.06, -0.01, 0, 0.04, 0.042, 0.034); // chest
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0025, 3, 8, Math.PI), fur);
    rib.position.set(0.03 - i * 0.017, 0.0, 0);
    rib.rotation.set(0, Math.PI / 2, Math.PI);
    body.add(rib);
  }
  // the head, up on a short thick neck: a hare's, but too big, red-eyed, buck-toothed
  const head = new THREE.Group();
  head.position.set(0.1, 0.05, 0);
  body.add(head);
  blob(head, fur, 0, 0, 0, 0.04, 0.032, 0.03);
  blob(head, pale, 0.035, -0.012, 0, 0.018, 0.016, 0.02); // muzzle
  blob(head, dark, 0.052, -0.006, 0, 0.004, 0.004, 0.005); // nose
  for (const sd of [-1, 1]) {
    blob(head, red, 0.016, 0.01, sd * 0.024, 0.008, 0.008, 0.004);
    blob(head, dark, 0.019, 0.01, sd * 0.027, 0.003, 0.004, 0.002);
  }
  const ears = [];
  for (const sd of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(-0.01, 0.026, sd * 0.014);
    ear.rotation.set(sd * 0.25, 0, 0.45);
    head.add(ear);
    blob(ear, fur, 0, 0.055, 0, 0.012, 0.055, 0.005);
    blob(ear, ps1Lambert({ color: 0x9a6a6a }), 0, 0.055, sd * 0.002, 0.007, 0.045, 0.003);
    ears.push(ear);
  }
  const jaw = new THREE.Group();
  jaw.position.set(0.03, -0.026, 0);
  head.add(jaw);
  blob(jaw, pale, 0.006, -0.003, 0, 0.014, 0.006, 0.012);
  for (const sd of [-1, 1]) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.005), ps1Basic({ color: 0xe8dcb8 }));
    tooth.position.set(0.045, -0.026, sd * 0.003);
    head.add(tooth);
  }
  // the hunting horn, brass, slung at its chest on a cord
  const horn = new THREE.Group();
  horn.position.set(0.075, -0.035, 0.03);
  body.add(horn);
  const hornTube = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 4, 10, Math.PI * 1.2), brass);
  horn.add(hornTube);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.02, 8, 1, true), brass);
  bell.position.set(0.022, -0.006, 0);
  bell.rotation.z = Math.PI;
  horn.add(bell);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.0015, 3, 10), wood);
  cord.position.set(0.06, 0.01, 0);
  cord.rotation.y = Math.PI / 2;
  body.add(cord);
  // the pole over its back, a pale soul bound to it, hanging
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.34, 5), wood);
  pole.rotation.z = Math.PI / 2 + 0.25;
  pole.position.set(-0.01, 0.07, 0.025);
  body.add(pole);
  const soul = new THREE.Group();
  soul.position.set(-0.09, 0.05, 0.025);
  body.add(soul);
  blob(soul, flesh, 0, -0.03, 0, 0.012, 0.028, 0.01); // the body, hanging
  blob(soul, flesh, 0, -0.065, 0, 0.009, 0.009, 0.009); // the head, lolling
  for (const sd of [-1, 1]) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 4), flesh);
    limb.position.set(sd * 0.012, -0.002, 0);
    limb.rotation.z = sd * 0.5;
    soul.add(limb);
  }
  // legs: thin forelegs, the hind ones long and folded
  const legs = [];
  for (const [x, sd, front] of [[0.07, -1, true], [0.07, 1, true], [-0.075, -1, false], [-0.075, 1, false]]) {
    const hip = new THREE.Group();
    hip.position.set(x, front ? 0.11 : 0.15, sd * 0.032);
    g.add(hip);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(front ? 0.009 : 0.022, 0.007, front ? 0.05 : 0.06, 6), fur);
    thigh.position.y = front ? -0.025 : -0.03;
    if (!front) thigh.rotation.z = 0.6;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.set(front ? 0 : -0.03, front ? -0.05 : -0.055, 0);
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, front ? 0.05 : 0.08, 5), fur);
    shin.position.y = front ? -0.025 : -0.04;
    if (!front) shin.rotation.z = -0.9;
    knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(front ? 0.018 : 0.05, 0.008, 0.012), pale);
    foot.position.set(front ? 0.006 : 0.02, front ? -0.054 : -0.07, 0);
    knee.add(foot);
    legs.push({ hip, knee, front });
  }
  const tail = blob(body, pale, -0.135, 0.02, 0, 0.018, 0.016, 0.016);
  g.userData = { body, head, jaw, ears, legs, tail, horn, soul };
  return g;
}

/**
 * A great cat, after the lean spotted cat in the Paradise panel of Bosch's Garden of Earthly
 * Delights that slinks off with a rat in its jaws: long and low, tawny, dark-spotted, a small head
 * with tall ears and pale eyes, a long ringed tail. Facing +x, feet at y = 0, about 0.3 long.
 * userData: body, head, jaw, legs [{ hip, knee, front }], tail (segments), rat (in its jaws; hide it).
 */
export function makeGiantCat(seed = 7) {
  const r = rng(seed);
  const fur = ps1Lambert({ color: new THREE.Color(0xb08850).lerp(new THREE.Color(0x9a8a6a), r() * 0.6) });
  const belly = ps1Lambert({ color: 0xd8c8a0 });
  const spot = ps1Basic({ color: 0x3a2a18 });
  const dark = ps1Basic({ color: 0x0c0806 });
  const eye = ps1Basic({ color: 0xd8d090 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.11;
  g.add(body);
  const blob = (parent, mat, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  };
  // long and low
  blob(body, fur, 0, 0, 0, 0.1, 0.036, 0.034);
  blob(body, fur, 0.06, 0.004, 0, 0.04, 0.038, 0.034);
  blob(body, fur, -0.065, 0.002, 0, 0.042, 0.04, 0.036);
  blob(body, belly, 0, -0.02, 0, 0.085, 0.018, 0.026);
  // dark spots, scattered over its back and flanks
  for (let i = 0; i < 18; i++) {
    const u = (r() - 0.5) * 0.17;
    const a = r() * Math.PI * 0.9 - Math.PI * 0.45;
    blob(body, spot, u, Math.cos(a) * 0.034, Math.sin(a) * 0.033, 0.006, 0.004, 0.006);
  }
  // the head: small, round, tall ears, pale eyes
  const head = new THREE.Group();
  head.position.set(0.1, 0.03, 0);
  body.add(head);
  blob(head, fur, 0, 0, 0, 0.028, 0.025, 0.026);
  blob(head, belly, 0.022, -0.008, 0, 0.012, 0.01, 0.014); // muzzle
  blob(head, dark, 0.033, -0.004, 0, 0.003, 0.003, 0.004); // nose
  for (const sd of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.024, 4), fur);
    ear.position.set(-0.004, 0.026, sd * 0.014);
    ear.rotation.set(sd * 0.2, 0, -0.1);
    head.add(ear);
    blob(head, eye, 0.018, 0.007, sd * 0.014, 0.0045, 0.0035, 0.003);
    blob(head, dark, 0.02, 0.007, sd * 0.0155, 0.0015, 0.003, 0.0015); // slit pupils
  }
  const jaw = new THREE.Group();
  jaw.position.set(0.018, -0.018, 0);
  head.add(jaw);
  blob(jaw, belly, 0.006, 0, 0, 0.012, 0.004, 0.01);
  // the rat in its jaws, hanging by the scruff
  const rat = new THREE.Group();
  rat.position.set(0.03, -0.022, 0);
  head.add(rat);
  const ratFur = ps1Lambert({ color: 0x5a5048 });
  blob(rat, ratFur, 0, -0.012, 0, 0.01, 0.018, 0.009);
  blob(rat, ratFur, 0, -0.03, 0, 0.006, 0.006, 0.006);
  const ratTail = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0008, 0.04, 3), ps1Lambert({ color: 0xb08080 }));
  ratTail.position.set(0, -0.05, 0);
  rat.add(ratTail);
  // legs
  const legs = [];
  for (const [x, sd] of [[0.065, -1], [0.065, 1], [-0.07, -1], [-0.07, 1]]) {
    const front = x > 0;
    const hip = new THREE.Group();
    hip.position.set(x, 0.1, sd * 0.024);
    g.add(hip);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(front ? 0.009 : 0.013, 0.007, 0.055, 6), fur);
    thigh.position.y = -0.027;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.054;
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.045, 5), fur);
    shin.position.y = -0.022;
    knee.add(shin);
    blob(knee, belly, 0.004, -0.045, 0, 0.009, 0.004, 0.007); // paw
    legs.push({ hip, knee, front });
  }
  // the long ringed tail, in segments
  const tail = [];
  let parent = body;
  let at = new THREE.Vector3(-0.1, 0.01, 0);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    seg.position.copy(at);
    seg.rotation.z = i === 0 ? 0.6 : 0.12;
    parent.add(seg);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.005 - i * 0.0004, 0.0055 - i * 0.0004, 0.026, 5), i % 2 ? spot : fur);
    m.rotation.z = Math.PI / 2;
    m.position.x = -0.013;
    seg.add(m);
    tail.push(seg);
    parent = seg;
    at = new THREE.Vector3(-0.026, 0, 0);
  }
  g.userData = { body, head, jaw, legs, tail, rat };
  return g;
}

/**
 * The minstrel, a musician out of the Hell panel of Bosch's Garden of Earthly Delights, where the
 * damned are played upon by their own monstrous instruments: a squat, pot-bellied, grey-green
 * creature on bandy clawed legs, a fat head with a long drooping nose, small sly eyes under heavy
 * brows, a wide lipped mouth (with a row of pointed teeth for when it grins), stubby horns and an
 * upturned funnel for a hat; and coiled round its belly a huge brass horn, its mouthpiece at its
 * lips and its great flared bell rearing up over its shoulder. Facing +x, feet at y = 0, about
 * 0.4 tall. userData: body, head, mouth, teeth, brows [l, r], cheeks [l, r], arms [{ shoulder,
 * elbow, hand }] (0 left, 1 right), bell (a little hand-bell in its left hand; hidden), horn,
 * flare, legs [hip, hip].
 */
export function makeMinstrel(seed = 3) {
  const r = rng(seed);
  const skin = ps1Lambert({ color: new THREE.Color(0x7a8a6a).lerp(new THREE.Color(0x8a7a6a), r() * 0.5) });
  const pale = ps1Lambert({ color: 0xb8b090 });
  const dark = ps1Basic({ color: 0x0c0806 });
  const lip = ps1Lambert({ color: 0x8a3a3a });
  const brass = ps1Phong({ color: 0xb8902a, specular: 0xfff0a0, shininess: 80 });
  const iron = ps1Lambert({ color: 0x4a4038 });
  const tooth = ps1Basic({ color: 0xece4c8 });
  const g = new THREE.Group();
  const blob = (parent, mat, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  };
  const body = new THREE.Group();
  body.position.y = 0.14;
  g.add(body);
  // the pot belly
  blob(body, skin, 0, 0.05, 0, 0.075, 0.085, 0.07);
  blob(body, pale, 0.03, 0.03, 0, 0.05, 0.06, 0.055);
  blob(body, dark, 0.075, 0.03, 0, 0.004, 0.004, 0.004); // its navel
  // bandy legs, clawed feet
  const legs = [];
  for (const sd of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 0, sd * 0.035);
    body.add(hip);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.08, 6), skin);
    thigh.position.set(0, -0.04, sd * 0.01);
    thigh.rotation.x = sd * 0.25;
    hip.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.07, 5), skin);
    shin.position.set(0, -0.1, sd * 0.012);
    shin.rotation.x = -sd * 0.2;
    hip.add(shin);
    for (let i = -1; i <= 1; i++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.022, 4), iron);
      claw.rotation.z = -Math.PI / 2;
      claw.position.set(0.012, -0.136, sd * 0.012 + i * 0.008);
      hip.add(claw);
    }
    legs.push(hip);
  }
  // the head, sunk on the shoulders
  const head = new THREE.Group();
  head.position.set(0.01, 0.15, 0);
  body.add(head);
  blob(head, skin, 0, 0, 0, 0.052, 0.048, 0.05);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 6), skin);
  nose.rotation.z = -Math.PI / 2 - 0.6;
  nose.position.set(0.058, -0.004, 0);
  head.add(nose);
  const cheeks = [];
  for (const sd of [-1, 1]) {
    cheeks.push(blob(head, skin, 0.03, -0.02, sd * 0.03, 0.02, 0.018, 0.018));
    // small sly eyes, yellow, under heavy brows
    blob(head, ps1Basic({ color: 0xd8c860 }), 0.042, 0.016, sd * 0.02, 0.006, 0.005, 0.004);
    blob(head, dark, 0.046, 0.016, sd * 0.021, 0.0025, 0.003, 0.0025);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.024, 5), pale);
    horn.position.set(-0.01, 0.045, sd * 0.03);
    horn.rotation.x = sd * 0.5;
    head.add(horn);
  }
  const brows = [-1, 1].map((sd) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.006, 0.012), iron);
    b.position.set(0.044, 0.026, sd * 0.02);
    head.add(b);
    return b;
  });
  // the mouth: wide lips, and a row of pointed teeth behind them (shown when it grins)
  const mouth = new THREE.Group();
  mouth.position.set(0.045, -0.026, 0);
  head.add(mouth);
  const upper = blob(mouth, lip, 0, 0.004, 0, 0.008, 0.004, 0.026);
  const lower = blob(mouth, lip, 0, -0.005, 0, 0.008, 0.005, 0.024);
  const gap = blob(mouth, dark, -0.001, 0, 0, 0.006, 0.003, 0.022);
  const teeth = new THREE.Group();
  mouth.add(teeth);
  for (let i = -4; i <= 4; i++) {
    for (const row of [1, -1]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.0025, 0.007, 3), tooth);
      t.position.set(0.004, row * 0.0015, i * 0.0052);
      t.rotation.z = row > 0 ? Math.PI : 0;
      teeth.add(t);
    }
  }
  teeth.visible = false;
  mouth.userData = { upper, lower, gap };
  // the funnel hat, upturned
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.04, 0.06, 8, 1, true), iron);
  hat.position.set(-0.008, 0.072, 0);
  hat.rotation.z = 0.25;
  head.add(hat);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.05, 6), iron);
  spout.position.set(-0.016, 0.126, 0);
  spout.rotation.z = 0.35;
  head.add(spout);
  // the horn: a great brass coil round its belly, the mouthpiece at its lips, the flared bell
  // rearing up behind its shoulder
  const horn = new THREE.Group();
  body.add(horn);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 6, 16), brass);
  coil.rotation.x = Math.PI / 2;
  coil.position.y = 0.05;
  coil.scale.set(1, 0.85, 1);
  horn.add(coil);
  // (the lead pipe, from the corner of its mouth down to the coil)
  const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.08, 5), brass);
  lead.position.set(0.07, 0.088, 0.024);
  lead.rotation.set(0, 0, 0.35);
  horn.add(lead);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.14, 7), brass);
  neck.position.set(-0.06, 0.13, -0.05);
  neck.rotation.set(-0.35, 0, -0.3);
  horn.add(neck);
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.016, 0.08, 12, 1, true), brass);
  flare.material = brass.clone();
  flare.material.side = THREE.DoubleSide;
  flare.position.set(-0.085, 0.22, -0.075);
  flare.rotation.set(-0.45, 0, -0.35);
  horn.add(flare);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.066, 12), dark);
  hole.position.set(0, 0.035, 0);
  hole.rotation.x = -Math.PI / 2;
  flare.add(hole);
  // long thin arms: the right at the horn's valves, the left free
  const arms = [-1, 1].map((sd) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.005, 0.11, sd * 0.07);
    body.add(shoulder);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.07, 5), skin);
    upperArm.position.y = -0.035;
    shoulder.add(upperArm);
    const elbow = new THREE.Group();
    elbow.position.y = -0.07;
    shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, 0.065, 5), skin);
    fore.position.y = -0.032;
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.y = -0.066;
    elbow.add(hand);
    blob(hand, skin, 0, 0, 0, 0.012, 0.01, 0.01);
    for (let i = -1; i <= 1; i++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0015, 0.024, 3), skin);
      finger.position.set(0.006, -0.012, i * 0.005);
      finger.rotation.z = 0.3;
      hand.add(finger);
    }
    return { shoulder, elbow, hand };
  });
  // the little hand-bell it holds out (hidden till then)
  const bell = new THREE.Group();
  bell.position.set(0.012, -0.03, 0);
  bell.scale.setScalar(1.6); // (big enough to find with a fingertip)
  arms[0].hand.add(bell);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.028, 10, 1, true), brass);
  cup.position.y = -0.016;
  bell.add(cup);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.02, 5), ps1Lambert({ color: 0x3a2818 }));
  handle.position.y = 0.006;
  bell.add(handle);
  blob(bell, iron, 0, -0.03, 0, 0.004, 0.004, 0.004); // the clapper
  bell.visible = false;
  g.userData = { body, head, mouth, teeth, brows, cheeks, arms, bell, horn, flare, legs };
  return g;
}

/**
 * A gold coin, old and thin, a little worn and bent: a cross stamped on it within a ring of dots.
 * Lying flat, its middle at y = 0, about 0.03 across. userData: glint (a star sprite, hidden).
 */
export function makeCoin(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const gold = ps1Phong({ color: 0xd8a830, specular: 0xfff4c0, shininess: 90 });
  const dark = ps1Lambert({ color: 0x8a6418 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.0025, 12), gold);
  disc.rotation.z = (r() - 0.5) * 0.08; // (a little bent)
  g.add(disc);
  for (const [w, d] of [
    [0.018, 0.003],
    [0.003, 0.018],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.001, d), dark);
    bar.position.y = 0.0015;
    g.add(bar);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.001, 0.0018), dark);
    dot.position.set(Math.cos(a) * 0.0125, 0.0015, Math.sin(a) * 0.0125);
    g.add(dot);
  }
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: 0xfff4c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glint.position.y = 0.01;
  glint.visible = false;
  g.add(glint);
  g.userData = { glint };
  return g;
}

// ------------------------------------------------------------------ the bag, the church bell

/**
 * The player's bag: a fat, sagging leather sack, its neck pinched by a drawstring, the crumpled
 * leather above the knot standing up in a frill round a dark mouth. Origin at its middle, about 1
 * across. userData: mouth (the frill: scale it up to open it), petals.
 */
export function makeBag() {
  const g = new THREE.Group();
  const leather = ps1Lambert({ color: 0x5e3a1e, fog: false });
  const dark = ps1Lambert({ color: 0x2e1a0c, fog: false });
  // lumpy with what's in it
  const geo = new THREE.SphereGeometry(0.5, 10, 7);
  const pos = geo.attributes.position;
  const r = rng(77);
  const bumps = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`; // (seams stay shut)
    if (!bumps.has(key)) bumps.set(key, 0.9 + r() * 0.2);
    const k = bumps.get(key);
    // sagging: fuller low down
    const y = pos.getY(i);
    const sag = 1 + 0.18 * Math.max(0, -y / 0.5);
    pos.setXYZ(i, pos.getX(i) * k * sag, y * k, pos.getZ(i) * k * sag);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, leather);
  body.scale.set(1.12, 0.72, 0.85);
  body.position.y = -0.1;
  body.rotation.z = 0.08;
  g.add(body);
  // a crease or two in the leather, and a patch sewn on
  for (const [x, y, rz] of [
    [-0.22, -0.05, 0.5],
    [0.18, -0.2, -0.3],
  ]) {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.03), dark);
    crease.position.set(x, y, 0.39);
    crease.rotation.z = rz;
    g.add(crease);
  }
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.02), ps1Lambert({ color: 0x7a5230, fog: false }));
  patch.position.set(0.15, 0.02, 0.4);
  patch.rotation.set(-0.2, 0.25, 0.15);
  g.add(patch);
  const stitch = ps1Basic({ color: 0xb89868, fog: false });
  for (let i = 0; i < 4; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.012), stitch);
    st.position.set(0.07 + i * 0.055, 0.115 - i * 0.012, 0.42);
    g.add(st);
  }
  // the pinched neck and the drawstring round it, knotted, its ends hanging
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.1, 9), leather);
  neck.position.y = 0.3;
  g.add(neck);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 4, 10), dark);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.36;
  g.add(cord);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 5, 4), dark);
  knot.position.set(0.1, 0.35, 0.11);
  g.add(knot);
  for (const [x, rz] of [
    [0.13, 0.3],
    [0.08, -0.25],
  ]) {
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 4), dark);
    end.position.set(x, 0.24, 0.14);
    end.rotation.z = rz;
    g.add(end);
  }
  // the frill of crumpled leather above it, round the dark mouth
  const mouth = new THREE.Group();
  mouth.position.y = 0.38;
  g.add(mouth);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 9), ps1Basic({ color: 0x0c0603, fog: false }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.05;
  mouth.add(hole);
  const petals = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13);
    pivot.rotation.y = -a;
    mouth.add(pivot);
    const petal = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.13 + (i % 3) * 0.02), i % 2 ? leather : ps1Lambert({ color: 0x6a4424, fog: false }));
    petal.position.y = 0.07;
    pivot.add(petal);
    pivot.userData.lean = 0.25 + (i % 3) * 0.08;
    pivot.rotation.z = -pivot.userData.lean; // (leaning out)
    petals.push(pivot);
  }
  g.userData = { mouth, petals, body };
  return g;
}

/**
 * A church bell in its frame, risen out of the earth: a great bronze bell, waisted and flared,
 * hung from a beam between two rough posts braced with struts, an iron cross on top, on a heap of earth. Origin at the
 * foot, on the ground. userData: bell (swings about the beam), clapper.
 */
export function makeChurchBell(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bronze = ps1Phong({ color: 0x8a6428, specular: 0xe0c080, shininess: 30, side: THREE.DoubleSide });
  const wood = ps1Lambert({ map: woodTexture(), color: 0x9a8060 });
  const earth = ps1Lambert({ color: 0x5a3e24 });
  const H = 0.62; // the beam's height
  for (const x of [-0.2, 0.2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, H + 0.04, 0.035), wood);
    post.position.set(x, (H + 0.04) / 2, 0);
    post.rotation.z = (r() - 0.5) * 0.04;
    g.add(post);
    for (const z of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.32, 0.022), wood);
      strut.position.set(x, 0.14, z * 0.08);
      strut.rotation.x = z * 0.55;
      g.add(strut);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.045), wood);
  beam.position.y = H;
  g.add(beam);
  // a little iron cross on the beam
  const ironMat = ps1Lambert({ color: 0x2a2826 });
  const upright = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), ironMat);
  upright.position.y = H + 0.07;
  g.add(upright);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), ironMat);
  arm.position.y = H + 0.09;
  g.add(arm);
  // the bell hangs from a pivot on the beam
  const pivot = new THREE.Group();
  pivot.position.y = H - 0.03;
  g.add(pivot);
  const pts = [
    [0.15, -0.34],
    [0.14, -0.31],
    [0.11, -0.25],
    [0.085, -0.17],
    [0.08, -0.08],
    [0.075, -0.03],
    [0.05, 0.0],
    [0.0, 0.005],
  ].map(([rr, y]) => new THREE.Vector2(rr, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), bronze);
  pivot.add(shell);
  // a raised band round the lip and the waist, and the crown that hangs it
  for (const [rr, y] of [
    [0.143, -0.3],
    [0.082, -0.12],
  ]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.006, 4, 16), bronze);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    pivot.add(band);
  }
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 4, 8), bronze);
  crown.position.y = 0.005;
  pivot.add(crown);
  const clapper = new THREE.Group();
  pivot.add(clapper);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 4), ps1Lambert({ color: 0x3a3a38 }));
  rod.position.y = -0.13;
  clapper.add(rod);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), ps1Lambert({ color: 0x3a3a38 }));
  ball.position.y = -0.27;
  clapper.add(ball);
  // the heap of earth it came up through
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + r() * 0.3;
    const clod = new THREE.Mesh(new THREE.SphereGeometry(0.03 + r() * 0.025, 5, 3), earth);
    clod.position.set(Math.cos(a) * (0.16 + r() * 0.1), 0.01, Math.sin(a) * (0.12 + r() * 0.08));
    clod.scale.set(1.4, 0.6, 1.1);
    g.add(clod);
  }
  const mound = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), earth);
  mound.rotation.x = -Math.PI / 2;
  mound.position.y = 0.003;
  mound.scale.set(1, 0.75, 1);
  g.add(mound);
  g.userData = { bell: pivot, clapper };
  return g;
}

/**
 * The shovel, broken: the handle snapped near the blade. Two pieces, each origin at its middle:
 * { handle, blade }, the snapped ends splintered.
 */
export function makeBrokenShovel() {
  const wood = ps1Lambert({ color: 0x8a6a40 });
  const pale = ps1Lambert({ color: 0xc8a870 });
  const iron = ps1Lambert({ color: 0x4a4a48 });
  const handle = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.17, 5), wood);
  h.rotation.z = Math.PI / 2;
  handle.add(h);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.04, 4), wood);
  grip.position.x = -0.085;
  grip.rotation.x = Math.PI / 2;
  handle.add(grip);
  const blade = new THREE.Group();
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.06, 5), wood);
  stub.rotation.z = Math.PI / 2;
  stub.position.x = -0.03;
  blade.add(stub);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.05), iron);
  plate.position.x = 0.03;
  blade.add(plate);
  // splinters at the snapped ends
  for (const [grp, x, dir] of [
    [handle, 0.085, 1],
    [blade, -0.06, -1],
  ]) {
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.02, 3), pale);
      sp.rotation.z = -dir * (Math.PI / 2) + (i - 1) * 0.35;
      sp.position.set(x + dir * 0.008, (i - 1) * 0.003, (i - 1) * 0.003);
      grp.add(sp);
    }
  }
  return { handle, blade };
}

/**
 * A giant mushroom, as tall as a sapling: a long pale stem, bent a little, with a ragged skirt,
 * under a broad flecked cap whose gills glow faintly. Origin at the foot. userData: cap, glowMats
 * (the gills' and flecks' materials, to brighten).
 */
export function makeGiantMushroom(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const cream = ps1Lambert({ color: new THREE.Color(0xe0d4b8).lerp(new THREE.Color(0xc8c0a8), r()), emissive: new THREE.Color(0x141a10), flatShading: false });
  const lean = (r() - 0.5) * 0.25;
  const stem = new THREE.Group();
  stem.rotation.z = lean;
  g.add(stem);
  const low = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.24, 8), cream);
  low.position.y = 0.12;
  stem.add(low);
  const high = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.24, 8), cream);
  high.position.set(-lean * 0.1, 0.35, 0);
  high.rotation.z = -lean * 0.6;
  stem.add(high);
  // the ragged skirt hanging off the stem under the cap
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, 0.05, 10, 1, true), ps1Lambert({ color: 0xd8ccb0, side: THREE.DoubleSide }));
  skirt.position.y = 0.4;
  stem.add(skirt);
  const capGroup = new THREE.Group();
  capGroup.position.set(-lean * 0.15, 0.47, 0);
  stem.add(capGroup);
  const hue = r();
  const capMat = ps1Lambert({
    color: new THREE.Color(0x9a6a38).lerp(new THREE.Color(0x6a3a5a), hue * 0.5).lerp(new THREE.Color(0xb08050), r() * 0.3),
    emissive: new THREE.Color(0x100c08),
  });
  const R = 0.2 + r() * 0.06;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.scale.set(1, 0.55 + r() * 0.15, 1);
  capGroup.add(cap);
  const gillMat = ps1Basic({ color: 0x4a6a58, side: THREE.DoubleSide });
  const gills = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 14), gillMat);
  gills.rotation.x = Math.PI / 2;
  gills.position.y = -0.002;
  capGroup.add(gills);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R * 0.98, 0.012, 4, 16), capMat);
  rim.rotation.x = Math.PI / 2;
  capGroup.add(rim);
  const fleckMat = ps1Basic({ color: 0xd8ccb0 });
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2;
    const v = 0.3 + r() * 1.0;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.008 + r() * 0.006, 4, 3), fleckMat);
    d.position.set(Math.cos(a) * Math.cos(v) * R, Math.sin(v) * R, Math.sin(a) * Math.cos(v) * R);
    d.scale.set(1, 0.4, 1);
    cap.add(d);
  }
  g.userData = { cap: capGroup, glowMats: [gillMat, fleckMat], gillBase: gillMat.color.clone(), fleckBase: fleckMat.color.clone() };
  return g;
}

// ------------------------------------------------------------------ the trapdoor

/**
 * An iron ring on a staple, just showing through a patch of earth and dead leaves, catching the
 * light: what gives a buried trapdoor away. Origin at the ground. userData: ring (lifts as it's
 * pulled), glint (a sprite), cover (the earth and leaves).
 */
export function makeTrapRing(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const cover = new THREE.Group();
  g.add(cover);
  const earth = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10), ps1Lambert({ color: 0x3e2c1a }));
  earth.rotation.x = -Math.PI / 2;
  earth.position.y = 0.002;
  earth.scale.set(1, 0.8, 1);
  cover.add(earth);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.025 + r() * 0.015, 5), ps1Lambert({ color: new THREE.Color(0x6a4a20).lerp(new THREE.Color(0x3a2a14), r()), side: THREE.DoubleSide }));
    leaf.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.3, 0, r() * 6);
    leaf.scale.set(1, 0.5, 1);
    const a = r() * Math.PI * 2;
    const d = 0.04 + r() * 0.13;
    leaf.position.set(Math.cos(a) * d, 0.004 + r() * 0.003, Math.sin(a) * d * 0.8);
    cover.add(leaf);
  }
  const brass = ps1Phong({ color: 0x9a7a3a, specular: 0xfff0c0, shininess: 60 });
  const staple = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 4, 8, Math.PI), brass);
  staple.position.y = 0.002;
  g.add(staple);
  const ring = new THREE.Group();
  ring.position.y = 0.006;
  g.add(ring);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 5, 12), brass);
  loop.rotation.x = -Math.PI / 2;
  loop.position.z = 0.03;
  ring.add(loop);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: 0xfff4c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glint.position.set(0, 0.012, 0.03);
  glint.visible = false;
  g.add(glint);
  g.userData = { ring, glint, cover };
  return g;
}

/**
 * A trapdoor set in the earth: a frame of four rough boards round a square opening, and the door,
 * planks with two iron straps, hung on hinges along its far edge (-z), an iron ring near its near
 * edge (+z). Origin at the middle of the opening, on the ground. userData: door (the hinge: rotate
 * it about x, negative to lift the near edge), ring (on the door), size.
 */
export function makeTrapdoor(size = 0.3) {
  const g = new THREE.Group();
  const wood = ps1Lambert({ map: woodTexture(), color: 0x7a6040 });
  const dark = ps1Lambert({ color: 0x3a2a1a });
  const iron = ps1Lambert({ color: 0x2e2c2a });
  const h = size / 2;
  const t = 0.045; // the frame's width
  for (const [x, z, w, d] of [
    [0, -h - t / 2, size + 2 * t, t],
    [0, h + t / 2, size + 2 * t, t],
    [-h - t / 2, 0, t, size],
    [h + t / 2, 0, t, size],
  ]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), dark);
    board.position.set(x, 0.008, z);
    g.add(board);
  }
  const door = new THREE.Group();
  door.position.set(0, 0.012, -h);
  g.add(door);
  const planks = 3;
  for (let i = 0; i < planks; i++) {
    const w = size / planks - 0.004;
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.016, size - 0.004), wood);
    p.position.set(-h + (i + 0.5) * (size / planks), 0, h);
    door.add(p);
  }
  for (const z of [0.25, 0.75]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(size * 0.96, 0.004, 0.022), iron);
    strap.position.set(0, 0.009, size * z);
    door.add(strap);
    for (const x of [-0.4, 0, 0.4]) {
      const nail = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, 0.006), iron);
      nail.position.set(size * x, 0.012, size * z);
      door.add(nail);
    }
  }
  // hinges on the far edge
  for (const x of [-0.3, 0.3]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 5), iron);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(size * x, 0, 0);
    door.add(hinge);
  }
  // the ring, near the near edge, lying flat
  const brass = ps1Phong({ color: 0x9a7a3a, specular: 0xfff0c0, shininess: 60 });
  const ring = new THREE.Group();
  ring.position.set(0, 0.011, size - 0.05);
  door.add(ring);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 5, 12), brass);
  loop.rotation.x = -Math.PI / 2;
  loop.position.z = 0.025;
  ring.add(loop);
  const staple = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 4, 8, Math.PI), brass);
  ring.add(staple);
  g.userData = { door, ring, size };
  return g;
}

// ------------------------------------------------------------------ red fruit (treats, 5.5)

/**
 * One of the Garden's giant strawberries: a fat red cone speckled with pale seeds, a star of green
 * leaves on top. About 0.07 m tall; its middle at the origin.
 */
export function makeStrawberry(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const x = c.getContext('2d');
  x.fillStyle = '#b81c16';
  x.fillRect(0, 0, 16, 16);
  x.fillStyle = '#d83a22';
  for (let i = 0; i < 10; i++) x.fillRect(Math.floor(r() * 16), Math.floor(r() * 16), 2, 1);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      x.fillStyle = r() < 0.7 ? '#f0d878' : '#e8e0b0';
      x.fillRect(col * 4 + (row % 2) * 2 + 1, row * 4 + 1, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  const pts = [
    [0, -0.036],
    [0.01, -0.03],
    [0.02, -0.016],
    [0.027, 0.0],
    [0.027, 0.01],
    [0.02, 0.018],
    [0.008, 0.022],
    [0, 0.022],
  ].map(([a, b]) => new THREE.Vector2(a, b));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 9), ps1Lambert({ map: tex }));
  g.add(body);
  const green = ps1Lambert({ color: 0x3a6a24, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.024, 3), green);
    const a = (i / 6) * Math.PI * 2 + r() * 0.3;
    leaf.position.set(Math.cos(a) * 0.01, 0.022, Math.sin(a) * 0.01);
    leaf.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25);
    leaf.scale.set(1.4, 1, 0.35);
    g.add(leaf);
  }
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0022, 0.014, 4), green);
  stalk.position.y = 0.029;
  stalk.rotation.z = 0.3;
  g.add(stalk);
  return g;
}

/** A pair of glossy dark-red cherries on their joined stalks, with a leaf. About 0.06 m tall. */
export function makeCherries(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const skin = ps1Phong({ color: 0x9a1018, specular: 0xffd0c0, shininess: 70 });
  const stalkMat = ps1Lambert({ color: 0x5a6a24 });
  const top = new THREE.Vector3(0.003, 0.05, 0);
  for (const s of [-1, 1]) {
    const at = new THREE.Vector3(s * 0.016, 0, (r() - 0.5) * 0.008);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 8, 6), skin);
    cherry.position.copy(at);
    cherry.scale.set(1, 0.92, 1);
    g.add(cherry);
    const dimple = at.clone().setY(0.012);
    g.add(limb(dimple, top, 0.0013, 0.0011, stalkMat));
  }
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.01, 6), ps1Lambert({ color: 0x3a6a20, side: THREE.DoubleSide }));
  leaf.position.set(0.012, 0.05, 0);
  leaf.scale.set(1.7, 0.7, 1);
  leaf.rotation.set(0.4, 0, -0.3);
  g.add(leaf);
  return g;
}

/** A little wicker basket, open, about 0.11 m across; things set in it at userData.bed. */
export function makeFruitBasket() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const x = c.getContext('2d');
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      x.fillStyle = (row + col) % 2 ? '#a07a3c' : '#7a5628';
      x.fillRect(col * 2, row * 2, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  const wicker = ps1Lambert({ map: tex, side: THREE.DoubleSide });
  const sides = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.04, 10, 1, true), wicker);
  sides.position.y = 0.02;
  g.add(sides);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10), wicker);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.002;
  g.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.004, 3, 12), ps1Lambert({ color: 0x6a4a20 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  g.add(rim);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 3, 10, Math.PI), ps1Lambert({ color: 0x6a4a20 }));
  handle.position.y = 0.04;
  g.add(handle);
  const bed = new THREE.Group();
  bed.position.y = 0.03;
  g.add(bed);
  g.userData = { bed };
  return g;
}

/**
 * The fruit merchant (5.6e), after the owl in the Garden of Earthly Delights: a great brown owl,
 * mottled and barred, round orange eyes in pale facial discs, ear tufts, a hooked beak, sitting on
 * a nest of pale human legs that splay down to the ground (he walks on them), with more arms
 * coming out from under him: two held out in front, palms up, for his wares, two more at his sides
 * to gesture with. Faces +z, about 1 m tall. userData: body, head, lids, legs (hip pivots),
 * offer ([left, right] shoulder pivots, each with .userData.hand), sideArms (shoulder pivots).
 */
export function makeOwlMerchant(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const feathers = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#7a5630';
    x.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 70; i++) {
      x.fillStyle = r() < 0.5 ? 'rgba(50,30,14,0.7)' : 'rgba(190,150,90,0.6)';
      const px = Math.floor(r() * 32);
      const py = Math.floor(r() * 32);
      x.fillRect(px, py, 2, 1);
      x.fillRect(px + 1, py + 1, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    return t;
  })();
  const breastTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const x = c.getContext('2d');
    x.fillStyle = '#d8b884';
    x.fillRect(0, 0, 16, 16);
    x.fillStyle = '#6a4424';
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) x.fillRect(col * 4 + (row % 2) * 2, row * 2 + 1, 2, 1);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  })();
  const plumage = ps1Lambert({ map: feathers });
  const darkWing = ps1Lambert({ map: feathers, color: 0x9a8a80 });
  const skin = ps1Lambert({ color: 0xe2c4a4 });
  const H = 0.44; // where the body sits, on its legs

  // --- the legs: six (or seven) pale human legs, splayed down from under him
  const legs = [];
  const nLegs = 6 + Math.floor(r() * 2);
  for (let i = 0; i < nLegs; i++) {
    const a = (i / nLegs) * Math.PI * 2 + 0.3 + r() * 0.25;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.06, H, Math.sin(a) * 0.05);
    g.add(pivot);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const hip = new THREE.Vector3();
    const knee = out.clone().multiplyScalar(0.17 + r() * 0.04).setY(-0.13 + r() * 0.05);
    const foot = out.clone().multiplyScalar(0.24 + r() * 0.05).setY(-H + 0.02);
    pivot.add(limb(hip, knee, 0.026, 0.019, skin));
    pivot.add(limb(knee, foot, 0.018, 0.012, skin));
    const kneecap = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 4), skin);
    kneecap.position.copy(knee);
    pivot.add(kneecap);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.06), skin);
    sole.position.copy(foot).add(out.clone().multiplyScalar(0.02)).setY(-H + 0.008);
    sole.rotation.y = Math.atan2(out.x, out.z);
    pivot.add(sole);
    pivot.userData.phase = r() * Math.PI * 2;
    legs.push(pivot);
  }

  // --- the owl
  const body = new THREE.Group();
  body.position.y = H;
  g.add(body);
  const trunk = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), plumage);
  trunk.scale.set(1, 1.2, 0.9);
  trunk.position.y = 0.17;
  body.add(trunk);
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 7), ps1Lambert({ map: breastTex }));
  breast.scale.set(0.95, 1.25, 0.6);
  breast.position.set(0, 0.15, 0.08);
  body.add(breast);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), darkWing);
    wing.scale.set(0.42, 1.25, 0.85);
    wing.position.set(s * 0.14, 0.17, -0.02);
    wing.rotation.z = s * 0.12;
    body.add(wing);
  }
  // the head
  const head = new THREE.Group();
  head.position.y = 0.38;
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), plumage);
  skull.scale.set(1.12, 0.92, 0.9);
  head.add(skull);
  const disc = ps1Lambert({ color: 0xcaa878 });
  const discRim = ps1Lambert({ color: 0x5a3a1c });
  const iris = ps1Lambert({ color: 0xe8901c, emissive: 0x6a3000 });
  const black = ps1Basic({ color: 0x080404 });
  const lids = [];
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.068, 12), discRim);
    rim.position.set(s * 0.058, 0.0, 0.098);
    rim.rotation.y = s * 0.35;
    head.add(rim);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.061, 12), disc);
    face.position.set(s * 0.058, 0.0, 0.1);
    face.rotation.y = s * 0.35;
    head.add(face);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), iris);
    eye.position.set(s * 0.056, 0.008, 0.1);
    eye.scale.z = 0.5;
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), black);
    pupil.position.set(s * 0.054, 0.008, 0.116);
    pupil.scale.z = 0.4;
    head.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.004, 4, 3), ps1Basic({ color: 0xfff0d0 }));
    glint.position.set(s * 0.05 + 0.006, 0.018, 0.125);
    head.add(glint);
    // the lid: a feathered half-shell over the top of the eye, rolling down over it (userData.shut:
    // rotation.x = lidRotation(0 open … 1 shut))
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), plumage);
    lid.position.set(s * 0.056, 0.008, 0.1);
    lid.scale.set(1, 1, 0.7);
    head.add(lid);
    lids.push(lid);
    // the ear tufts
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 4), darkWing);
    tuft.position.set(s * 0.08, 0.11, 0.02);
    tuft.rotation.z = -s * 0.45;
    head.add(tuft);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 5), ps1Lambert({ color: 0x4a4038 }));
  beak.position.set(0, -0.035, 0.12);
  beak.rotation.x = Math.PI + 0.35;
  head.add(beak);

  // --- the arms, coming out from under him: two held out for his wares, two at his sides
  const arm = (shoulderAt, upper, fore, side) => {
    const sh = new THREE.Group();
    sh.position.copy(shoulderAt);
    body.add(sh);
    const elbow = upper.clone();
    const wrist = upper.clone().add(fore);
    sh.add(limb(new THREE.Vector3(), elbow, 0.02, 0.016, skin));
    sh.add(limb(elbow, wrist, 0.015, 0.012, skin));
    const hand = makeHand(side);
    hand.position.copy(wrist);
    hand.scale.setScalar(0.9);
    hand.rotation.y = Math.atan2(fore.x, fore.z);
    sh.add(hand);
    sh.userData.hand = hand;
    return sh;
  };
  const offer = [-1, 1].map((s) => arm(new THREE.Vector3(s * 0.07, 0.03, 0.1), new THREE.Vector3(s * 0.06, -0.01, 0.13), new THREE.Vector3(s * 0.03, 0.1, 0.09), s));
  const sideArms = [-1, 1].map((s) => arm(new THREE.Vector3(s * 0.12, 0.04, -0.02), new THREE.Vector3(s * 0.16, -0.08, 0.02), new THREE.Vector3(s * 0.08, -0.12, 0.06), s));
  g.userData = { body, head, lids, legs, offer, sideArms };
  return g;
}

/**
 * A shiny beetle (5.2, roaches: one in `roach.beetleChance` is one of these): a domed oval shell in
 * two wing-cases, a rounded shield behind its head, short clubbed feelers, six legs; its shell's
 * colour slides through green, gold, blue and violet with the angle and the light (see
 * beetleSheen). Same size and frame as a roach (faces +x). userData: legs, antennae, sheen (the
 * shell's materials, to shimmer).
 */
export function makeBeetle(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const sheen = [];
  const shellMat = () => {
    const m = ps1Phong({ color: 0x2a8a50, specular: 0x9a9a9a, shininess: 110, emissive: 0x08200c });
    sheen.push(m);
    return m;
  };
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 6, 0, Math.PI), shellMat());
    wing.position.set(-0.002, 0.006, 0);
    // (each a half of the dome, meeting at the seam down its back)
    wing.rotation.set(s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0);
    wing.scale.set(1.6, 1, 0.8);
    g.add(wing);
  }
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.0012, 0.0012), ps1Basic({ color: 0x0a140c }));
  seam.position.set(-0.002, 0.0145, 0);
  g.add(seam);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 7, 5), shellMat());
  shield.scale.set(0.8, 0.6, 1.15);
  shield.position.set(0.016, 0.007, 0);
  g.add(shield);
  const dark = ps1Basic({ color: 0x0a0a08 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 4), dark);
  head.position.set(0.024, 0.005, 0);
  g.add(head);
  const antennae = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.027, 0.006, s * 0.002);
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0007, 0.012, 3), dark);
    strand.position.x = 0.006;
    strand.rotation.z = -Math.PI / 2;
    a.add(strand);
    const club = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 4, 3), dark);
    club.position.x = 0.012;
    a.add(club);
    a.rotation.y = s * 0.5;
    a.rotation.z = 0.35;
    g.add(a);
    antennae.push(a);
  }
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1;
    const leg = new THREE.Group();
    leg.position.set(0.01 - Math.floor(i / 2) * 0.01, 0.004, s * 0.008);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.015, 3), dark);
    seg.position.z = s * 0.007;
    seg.rotation.x = Math.PI / 2;
    leg.add(seg);
    leg.rotation.y = (Math.floor(i / 2) - 1) * -0.5 * s;
    leg.rotation.x = s * -0.35;
    g.add(leg);
    legs.push(leg);
  }
  g.userData = { legs, antennae, sheen, phase: r() * Math.PI * 2 };
  return g;
}

const SHEEN = [new THREE.Color(0x0a9a40), new THREE.Color(0xb89a08), new THREE.Color(0x0a40c0), new THREE.Color(0x7a10b0), new THREE.Color(0x0a9a40)];

/** The beetle's shell this frame: its colour slides round green, gold, blue, violet with the view and time. */
export function beetleSheen(mesh, camera, time) {
  const u = mesh.userData;
  const to = camera.position.clone().sub(mesh.getWorldPosition(new THREE.Vector3())).normalize();
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
  const k = ((((fwd.dot(to) + 1) * 1.2 + time * 0.25 + u.phase) % 4) + 4) % 4;
  const i = Math.floor(k);
  const c = SHEEN[i].clone().lerp(SHEEN[i + 1], k - i);
  for (const m of u.sheen) {
    m.color.copy(c);
    m.emissive.copy(c).multiplyScalar(0.32);
  }
}

// ------------------------------------------------------------------ round four: the turn (5.7)

function canvasTex(size, paintFn) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paintFn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/** A small human hand for the beest, fingers along local −y (hanging), palm facing in (toward −side·z). */
function beestHand(side, mat) {
  const holder = new THREE.Group();
  const hand = makeHand(side);
  hand.traverse((o) => o.material && (o.material = mat));
  hand.scale.setScalar(0.2);
  // (makeHand: fingers along +z, palm up: turned so the fingers hang and the palm faces its body)
  hand.rotation.set(Math.PI / 2, 0, side > 0 ? Math.PI : 0);
  holder.add(hand);
  holder.userData.hand = hand;
  // where its palm is, to wound it (in the holder: a little down the hand, on the palm side)
  holder.userData.palm = new THREE.Vector3(0, -0.008, -side * 0.003);
  return holder;
}

/**
 * Round four (5.7): its plan (upright, beast, insect: a scarab or a moth), and its grace (the
 * Creator's aspects: wounded hands, a rose robe, the blessing, his face). Returns notes for how it
 * moves: standUp and upright (as the mirror's), arms ([{ shoulder, elbow, hand, side }]), extraLegs
 * (the scarab's), mothWings, sunDisc, blessLimb (raised in blessing), wounds (where drops fall from).
 */
export function evolveBeestModel4(mesh, evo4, seed = 1, prev = {}) {
  const r = rng(seed);
  const p = mesh.userData;
  const notes = { arms: [], wounds: [], extraLegs: [] };
  const add = (parent, geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };
  const a = evo4.aspects ?? {};
  const a4 = a;
  const fleshOf = () => (a.stigmata && evo4.plan !== 'upright' ? ps1Lambert({ color: 0xe8cfb4 }) : p.skin);
  const woundMat = ps1Basic({ color: 0x8a0a10 });
  const wound = (parent, at, size = 0.004) => {
    const w = add(parent, new THREE.SphereGeometry(size, 5, 3), woundMat, [at.x, at.y, at.z], [0, 0, 0], [1, 1, 0.4]);
    notes.wounds.push(w);
    return w;
  };
  for (const w of p.wings) w.visible = false; // (whatever it grows, its old wing-stubs go)
  // its grown wings stay on the upright one; the beast's become forelegs, the insect's are its own
  if (evo4.plan !== 'upright') for (const w of prev.wings ?? []) w.visible = false;
  notes.upright = 0;
  notes.standUp = 0;
  const shortLegs = () => p.legs.forEach((hip) => (hip.scale.y = 1));

  if (evo4.plan === 'upright') {
    // --- it stands up: long straight legs on flat feet, a longer trunk, arms with hands
    const k = 1.75;
    for (const hip of p.legs) {
      hip.scale.y = k;
      if (hip.userData.human) {
        // (its own human legs, only longer)
        if (a.stigmata) wound(hip.children.find((c) => c.userData.humanLeg), new THREE.Vector3(0.008, -0.061, 0), 0.0032);
        continue;
      }
      hip.children.forEach((c, i) => i > 0 && (c.visible = false)); // (the bird's toes)
      const foot = add(hip, new THREE.BoxGeometry(0.036, 0.006 / k, 0.018), p.shin, [0.01, -0.066, 0]);
      if (a.stigmata) wound(foot, new THREE.Vector3(0.004, 0.004 / k, 0), 0.0035);
    }
    notes.standUp = 0.066 * (k - 1);
    notes.upright = 1.4;
    // its body a trunk: long (along its x, tipped up to stand), flatter front to back, its hips
    // under it and its head on top
    p.torso.scale.set(1.55, 0.78, 0.85);
    notes.trunkUp = 0.035;
    p.tail.visible = false;
    p.head.position.x = 0.128;
    p.head.position.y = p.head.userData.restY = -0.01;
    p.neck.userData.base.set(0.075, -0.004, 0);
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0.062, -0.004, side * 0.052);
      p.body.add(shoulder);
      const flesh = p.skin;
      add(shoulder, new THREE.SphereGeometry(0.016, 5, 4), flesh, [0, 0, 0]);
      add(shoulder, new THREE.CylinderGeometry(0.012, 0.01, 0.055, 5), flesh, [0, -0.0275, 0]);
      const elbow = new THREE.Group();
      elbow.position.y = -0.055;
      shoulder.add(elbow);
      add(elbow, new THREE.SphereGeometry(0.0105, 5, 4), flesh, [0, 0, 0]);
      add(elbow, new THREE.CylinderGeometry(0.01, 0.0075, 0.05, 5), flesh, [0, -0.025, 0]);
      const hand = beestHand(side, flesh);
      hand.scale.setScalar(1.25);
      hand.position.y = -0.052;
      elbow.add(hand);
      if (a.stigmata) {
        wound(hand, hand.userData.palm);
        wound(hand, hand.userData.palm.clone().setZ(side * 0.003)); // (through: on the back too)
      }
      notes.arms.push({ shoulder, elbow, hand, side });
    }
    notes.blessLimb = 'arm';
    p.torso.traverse((o) => o.userData.mirrorArm && (o.visible = false));
  } else if (evo4.plan === 'beast') {
    // --- down on all fours: its wings grown into forelegs, its hind legs set back, heavier, head low
    shortLegs();
    p.torso.traverse((o) => o.userData.mirrorArm && (o.visible = false));
    p.torso.scale.x *= 1.22;
    p.torso.scale.y *= 1.05;
    for (const hip of p.legs) hip.position.x = -0.03;
    const fore = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.05, 0.07, side * 0.03);
      mesh.add(hip);
      add(hip, new THREE.CylinderGeometry(0.011, 0.008, 0.066, 5), p.shin, [0, -0.033, 0]);
      if (a.stigmata) {
        // its forefeet are hands, palm down, wounded
        const hand = beestHand(side, fleshOf());
        hand.rotation.z = Math.PI / 2; // (fingers forward, flat on the ground)
        hand.position.set(0.012, -0.064, 0);
        hip.add(hand);
        wound(hand, hand.userData.palm);
        wound(hand, hand.userData.palm.clone().setZ(side * 0.003));
        notes.arms.push({ shoulder: hip, elbow: null, hand, side, foreleg: true });
      } else add(hip, new THREE.SphereGeometry(0.011, 5, 3), p.shin, [0.006, -0.066, 0], [0, 0, 0], [1.4, 0.5, 1.1]);
      fore.push(hip);
    }
    // (they step with the hind leg on the other side: a trot)
    fore.forEach((hip, i) => (hip.userData.stridePhase = Math.PI));
    p.legs.push(...fore);
    // its head carried low and forward, on a thicker neck
    p.head.position.x = 0.072;
    p.head.position.y = p.head.userData.restY = 0.04;
    p.neck.scale.x = p.neck.scale.z = 1.4;
    notes.blessLimb = 'foreleg';
  } else if (evo4.plan === 'limbs') {
    // --- sprouting: pale human limbs coming out from under it, a few at first, more as it eats
    // (Fourth shows them one by one), like the fruit-selling owl's nest of legs: legs splayed down
    // round it to the ground, and arms from its sides
    const pale = ps1Lambert({ color: 0xf2c2b0, flatShading: false }); // (raw, pinkish flesh)
    notes.sprouts = [];
    const n = tuning.sprout.max;
    for (let i = 0; i < n; i++) {
      const isArm = i % 3 === 1; // (leg, arm, leg, leg, arm, leg…)
      const a = i * 2.39996 + 0.6 + r() * 0.3; // (round it, spread out)
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const pivot = new THREE.Group();
      const holder = new THREE.Group(); // (grows in from nothing)
      pivot.add(holder);
      if (!isArm) {
        // a leg: from under its belly, the knee up and out, the foot flat on the ground
        pivot.position.set(out.x * 0.03, 0.075, out.z * 0.026);
        mesh.add(pivot);
        const knee = out.clone().multiplyScalar(0.052 + r() * 0.012).setY(0.028 + r() * 0.012);
        const foot = out.clone().multiplyScalar(0.088 + r() * 0.015).setY(-0.072);
        holder.add(limb(new THREE.Vector3(), knee, 0.015, 0.011, pale)); // (a plump thigh)
        holder.add(limb(knee, foot, 0.011, 0.0065, pale));
        const cap = add(holder, new THREE.SphereGeometry(0.012, 6, 4), pale, [knee.x, knee.y, knee.z]);
        cap.userData.knee = true;
        const sole = add(holder, new THREE.BoxGeometry(0.014, 0.006, 0.026), pale, [foot.x + out.x * 0.008, -0.072, foot.z + out.z * 0.008], [0, Math.atan2(out.x, out.z), 0]);
        if (a4.stigmata) wound(sole, new THREE.Vector3(0, 0.004, 0.004), 0.0035);
      } else {
        // an arm: from its side, hanging down and out, with a hand
        const side = out.z >= 0 ? 1 : -1;
        pivot.position.set(out.x * 0.04, 0.0, side * 0.05);
        p.body.add(pivot);
        holder.rotation.set(-side * 1.0, 0, 0); // (reaching out from its side)
        holder.add(limb(new THREE.Vector3(), new THREE.Vector3(0, -0.042, 0), 0.01, 0.008, pale));
        const elbow = new THREE.Group();
        elbow.position.y = -0.042;
        holder.add(elbow);
        elbow.add(limb(new THREE.Vector3(), new THREE.Vector3(0, -0.038, 0), 0.008, 0.006, pale));
        const hand = beestHand(side, pale);
        hand.scale.setScalar(1.1);
        hand.position.y = -0.04;
        elbow.add(hand);
        if (a4.stigmata) wound(hand, hand.userData.palm);
        notes.arms.push({ shoulder: pivot, elbow, hand, side, sprout: true, index: i });
      }
      pivot.userData = { arm: isArm, out, phase: r() * Math.PI * 2, holder };
      pivot.visible = false;
      notes.sprouts.push(pivot);
    }
    notes.blessLimb = 'sprout';
  } else if (evo4.insect === 'scarab') {
    // --- the scarab: a domed shell of lapis and gold, more legs, clubbed feelers, a sun disc
    shortLegs();
    const lapis = ps1Phong({ color: 0x1c3a8c, specular: 0xb0c0ff, shininess: 60 });
    const gold = ps1Phong({ color: 0xd8a830, specular: 0xfff0c0, shininess: 80, emissive: 0x302008 });
    for (const side of [-1, 1]) {
      add(p.torso, new THREE.SphereGeometry(0.06, 9, 6, 0, Math.PI), lapis, [-0.004, 0.012, side * 0.001], [side > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0], [1.15, 1, 0.95]);
    }
    add(p.torso, new THREE.BoxGeometry(0.13, 0.004, 0.006), gold, [-0.004, 0.072, 0]); // (the seam)
    add(p.torso, new THREE.TorusGeometry(0.068, 0.004, 3, 16), gold, [-0.004, 0.012, 0], [Math.PI / 2, 0, 0], [1.15, 0.95, 1]); // (its rim)
    const dark = ps1Basic({ color: 0x0c0a08 });
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const leg = new THREE.Group();
      leg.position.set(0.035 - Math.floor(i / 2) * 0.05, 0.0, side * 0.055);
      p.body.add(leg);
      add(leg, new THREE.CylinderGeometry(0.004, 0.003, 0.06, 4), dark, [0, -0.03, side * 0.012], [side * 0.5, 0, 0]);
      leg.userData.phase = r() * Math.PI * 2;
      notes.extraLegs.push(leg);
    }
    for (const side of [-1, 1]) {
      const ant = add(p.skull, new THREE.CylinderGeometry(0.0015, 0.0015, 0.03, 3), dark, [0.02, 0.03, side * 0.012], [side * 0.4, 0, -0.5]);
      add(ant, new THREE.SphereGeometry(0.005, 5, 3), dark, [0, 0.016, 0], [0, 0, 0], [1, 1.6, 1]);
    }
    for (const eye of p.eyes) add(eye, new THREE.TorusGeometry(0.013, 0.0025, 3, 10), dark, [0, 0, 0], [0, Math.PI / 2, 0]); // (kohl)
    // the sun disc, above its head
    const sun = add(p.head, new THREE.SphereGeometry(0.026, 10, 8), ps1Basic({ color: 0xffd060 }), [-0.005, 0.075, 0], [0, 0, 0], [1, 1, 0.3]);
    add(sun, new THREE.TorusGeometry(0.027, 0.003, 3, 16), gold, [0, 0, 0]);
    notes.sunDisc = sun;
    // (its beak shrunk to a scarab's toothed clypeus)
    p.beak.scale.y *= 0.5;
    p.jaw.scale.multiplyScalar(0.6);
    if (a.stigmata) {
      // its front legs end in small hands
      for (const leg of notes.extraLegs.slice(0, 2)) {
        const side = leg.position.z > 0 ? 1 : -1;
        const hand = beestHand(side, fleshOf());
        hand.position.set(0, -0.058, side * 0.028);
        hand.scale.setScalar(0.8);
        leg.add(hand);
        wound(hand, hand.userData.palm);
        notes.arms.push({ shoulder: leg, elbow: null, hand, side, insectLeg: true });
      }
    }
    notes.blessLimb = 'insectLeg';
  } else if (evo4.insect === 'moth') {
    // --- the moth: broad mottled wings (folded back like a roof at rest), feathery feelers, a ruff
    shortLegs();
    const wingTex = canvasTex(32, (x, n) => {
      x.fillStyle = '#8a7258';
      x.fillRect(0, 0, n, n);
      for (let i = 0; i < 90; i++) {
        x.fillStyle = r() < 0.5 ? 'rgba(60,44,30,0.6)' : 'rgba(200,180,150,0.5)';
        x.fillRect(Math.floor(r() * n), Math.floor(r() * n), 2, 1);
      }
      x.fillStyle = '#2a1c12';
      x.beginPath();
      x.arc(n * 0.6, n * 0.5, 5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#d8c070';
      x.beginPath();
      x.arc(n * 0.6, n * 0.5, 2.5, 0, Math.PI * 2);
      x.fill();
    });
    const wingMat = ps1Lambert({ map: wingTex, side: THREE.DoubleSide });
    notes.mothWings = [];
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(0.01, 0.05, side * 0.012);
      p.body.add(hinge);
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.bezierCurveTo(0.05, 0.02, 0.12, 0.05, 0.13, 0.0);
      sh.bezierCurveTo(0.12, -0.06, 0.05, -0.08, 0, -0.05);
      sh.lineTo(0, 0);
      const geo = new THREE.ShapeGeometry(sh, 6);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.13, (pos.getY(i) + 0.08) / 0.13);
      const wing = new THREE.Mesh(geo, wingMat);
      // (the shape lies in its xy: turned to stretch out sideways and back from the hinge)
      wing.rotation.set(-Math.PI / 2, 0, side > 0 ? -2.2 : 2.2);
      wing.scale.set(1, side, 1);
      hinge.add(wing);
      hinge.userData.side = side;
      notes.mothWings.push(hinge);
    }
    const pale = ps1Lambert({ color: 0xe4dcc8 });
    for (let i = 0; i < 10; i++) {
      const u = (i / 10) * Math.PI * 2;
      add(p.body, new THREE.ConeGeometry(0.008, 0.026, 3), pale, [0.04 + Math.cos(u) * 0.006, 0.05, Math.sin(u) * 0.028], [Math.sin(u) * 0.8, 0, -0.9 + Math.cos(u) * 0.3]);
    }
    const dark = ps1Lambert({ color: 0x5a4a38 });
    for (const side of [-1, 1]) {
      const ant = new THREE.Group();
      ant.position.set(0.012, 0.03, side * 0.012);
      ant.rotation.set(side * 0.5, 0, -0.4);
      p.skull.add(ant);
      add(ant, new THREE.CylinderGeometry(0.0012, 0.0012, 0.045, 3), dark, [0, 0.0225, 0]);
      for (let j = 0; j < 7; j++) for (const b of [-1, 1]) add(ant, new THREE.BoxGeometry(0.0008, 0.0008, 0.009), dark, [0, 0.008 + j * 0.005, b * 0.004], [0, 0, 0]);
    }
    if (a.stigmata) {
      for (const side of [-1, 1]) {
        const hand = beestHand(side, fleshOf());
        hand.position.set(0.05, -0.03, side * 0.03);
        hand.scale.setScalar(0.85);
        p.body.add(hand);
        wound(hand, hand.userData.palm);
        notes.arms.push({ shoulder: hand, elbow: null, hand, side, small: true });
      }
    }
    notes.blessLimb = 'small';
  }

  // --- grace: the rose robe
  if (a.robe) {
    const rose = ps1Lambert({ color: 0xc8727a, side: THREE.DoubleSide });
    if (evo4.plan === 'upright') {
      // a long robe from its chest to its feet, standing straight (on the mesh, not the tipped body)
      const top = 0.1 + notes.standUp + notes.trunkUp + 0.06;
      const robe = add(mesh, new THREE.CylinderGeometry(0.045, 0.078, top - 0.004, 9, 1, true), rose, [0.005, (top + 0.004) / 2, 0]);
      notes.robe = robe;
      p.torso.material = rose; // (the body under it: robed too, wherever it shows)
      add(p.body, new THREE.SphereGeometry(0.068, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2.2), rose, [0.03, 0.0, 0], [0, 0, -1.05], [1.05, 0.9, 1.05]); // (over its shoulders)
    } else {
      add(p.torso, new THREE.SphereGeometry(0.06, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2.4), rose, [0, 0.01, 0], [0, 0, 0], [1.08, 1.05, 1.08]);
    }
  }

  // --- grace: the face (upright only): the young Creator's, PS1-plain
  if (a.face) {
    for (const part of [p.beak, p.jaw]) if (part) part.visible = false;
    p.head.traverse((o) => {
      if (o.userData.grown) o.visible = false;
    });
    const flesh = ps1Lambert({ color: 0xe2b896 });
    const hair = ps1Lambert({ color: 0x4a2c18 });
    p.skull.material = flesh;
    p.skull.scale.set(0.95, 1.12, 0.84);
    add(p.skull, new THREE.SphereGeometry(0.037, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2.25), hair, [-0.004, 0.002, 0], [0, 0, 0.45], [1.02, 1.02, 1.05]); // (the hair, parted: back over the crown)
    add(p.skull, new THREE.BoxGeometry(0.03, 0.002, 0.0025), flesh, [0.004, 0.038, 0], [0, 0, 0.3]); // (the parting)
    for (const side of [-1, 1]) add(p.skull, new THREE.BoxGeometry(0.034, 0.06, 0.008), hair, [-0.008, -0.016, side * 0.031], [0, 0, 0.12]); // (long locks to its shoulders)
    add(p.skull, new THREE.BoxGeometry(0.012, 0.06, 0.06), hair, [-0.03, -0.018, 0], [0, 0, -0.1]); // (and down its back)
    add(p.skull, new THREE.SphereGeometry(0.02, 6, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hair, [0.02, -0.016, 0], [0, 0, 0.4], [0.8, 1.15, 1.05]); // (a short beard)
    add(p.skull, new THREE.ConeGeometry(0.005, 0.014, 4), flesh, [0.035, 0.0, 0], [0, 0, -Math.PI / 2]); // (a nose)
    // (calm, dark eyes, on the front of its face, not a bird's on the sides of its head)
    for (const [i, eye] of p.eyes.entries()) {
      eye.position.set(0.027, 0.007, (i ? 1 : -1) * 0.0105);
      if (eye.userData.holder) setEyeHome(eye, new THREE.Vector3(1, 0.04, (i ? 1 : -1) * 0.12));
    }
    for (const pupil of p.pupils) {
      pupil.material = ps1Basic({ color: 0x2a1a10 }, { fine: tuning.render.faceSnap });
      pupil.position.set(0, 0, 0);
      pupil.scale.setScalar(1.35);
      pupil.userData.home = pupil.position.clone();
    }
    notes.face = true;
  }
  return notes;
}

/**
 * The beest's throne (5.7, the throne): high-backed, with arms, facing +z. Built at a nominal size
 * (the seat 0.14 up, 0.24 wide, the back 0.5 high) and scaled to the beest. What it's like comes
 * from the beest's life, and any mix of these shows at once:
 *   foul    a latrine: a round hole in the seat, its legs stood in clay jugs, and under it a great
 *           clay pot (or nothing, over the pit: `pit`)
 *   spikes  iron bands, and iron spikes along its back and arms
 *   mirror  a round mirror set in the top of its back
 *   skulls  skulls on the ends of its arms
 *   gilded  gold in place of oak, a rose cushion and a rose cloth over its back
 *   canopy  (gilded) a rose canopy on two gold posts, and a gold sunburst atop its back
 *   holy    (gilded, and foul or spiked) the reliquary: all of it gold, the skulls gilded, the
 *           sunburst's rays spikes, and under the hole a gold chalice in place of the pot
 * userData: seatY, depth, chute (where what's swallowed comes out, under the seat), pot.
 */
export function makeThrone({ foul = false, pit = false, spikes = false, mirror = false, skulls = false, gilded = false, canopy = false, holy = false } = {}) {
  const SEAT = 0.14;
  const W = 0.24;
  const D = 0.2;
  const BACK = 0.5;
  const ARM = SEAT + 0.075;
  const gold = ps1Phong({ color: 0xc89a38, specular: 0xfff0a0, shininess: 40 });
  const oak = ps1Lambert({ map: woodTexture(), color: 0x8a6440 });
  const frame = gilded ? gold : oak;
  const iron = holy ? gold : ps1Lambert({ color: 0x2c2a2a });
  const rose = ps1Lambert({ color: 0xc06a7a });
  const clay = ps1Lambert({ color: 0x8e5a38 });
  const g = new THREE.Group();
  const box = (w, h, d, x, y, z, m = frame) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  const lathe = (pts, m, segs = 10) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs), m);
  // the legs (a foul one's stood in clay jugs, as the Prince's feet)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      box(0.026, SEAT, 0.026, sx * (W / 2 - 0.013), SEAT / 2, sz * (D / 2 - 0.013));
      if (foul) {
        const jug = lathe([[0, 0], [0.022, 0.002], [0.03, 0.02], [0.026, 0.045], [0.018, 0.055], [0.02, 0.062]], holy ? gold : clay, 8);
        jug.material = jug.material.clone();
        jug.material.side = THREE.DoubleSide;
        jug.position.set(sx * (W / 2 - 0.013), 0, sz * (D / 2 - 0.013));
        g.add(jug);
      }
    }
  // the seat: a slab, or a latrine's, with a round hole in it
  const seatT = 0.022;
  if (foul) {
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, -D / 2);
    shape.lineTo(W / 2, -D / 2);
    shape.lineTo(W / 2, D / 2);
    shape.lineTo(-W / 2, D / 2);
    shape.lineTo(-W / 2, -D / 2);
    const hole = new THREE.Path();
    hole.absarc(0, 0.01, 0.055, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const seat = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: seatT, bevelEnabled: false, curveSegments: 10 }), frame);
    seat.rotation.x = -Math.PI / 2;
    seat.position.y = SEAT - seatT;
    g.add(seat);
    if (gilded) {
      // (a rose ring round the hole, for a cushion)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 4, 12), rose);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, SEAT + 0.004, -0.01);
      g.add(ring);
    }
  } else {
    box(W, seatT, D, 0, SEAT - seatT / 2, 0);
    box(W - 0.02, 0.06, 0.01, 0, SEAT - 0.05, D / 2 - 0.005); // (an apron in front)
    if (gilded) {
      const cushion = box(W - 0.03, 0.022, D - 0.03, 0, SEAT + 0.009, 0.005, rose);
      cushion.scale.y = 1;
    }
  }
  // under the hole: a great clay pot, or the holy tyrant's chalice (nothing, over the pit)
  let pot = null;
  if (foul && !pit) {
    pot = holy
      ? lathe([[0, 0], [0.045, 0.003], [0.02, 0.012], [0.01, 0.03], [0.012, 0.05], [0.05, 0.065], [0.062, 0.1], [0.064, SEAT - 0.03]], gold, 12)
      : lathe([[0, 0], [0.04, 0.004], [0.066, 0.04], [0.07, 0.07], [0.058, SEAT - 0.035], [0.064, SEAT - 0.028]], clay, 10);
    pot.material = pot.material.clone();
    pot.material.side = THREE.DoubleSide;
    pot.position.set(0, 0, -0.01);
    g.add(pot);
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.055, 10), ps1Basic({ color: holy ? 0x3a2008 : 0x1a0e06 }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.set(0, SEAT - 0.05, -0.01);
    g.add(dark);
  }
  // the back: two tall posts and a panel between
  for (const sx of [-1, 1]) box(0.03, BACK, 0.03, sx * (W / 2 - 0.015), BACK / 2, -D / 2 + 0.015);
  box(W - 0.03, BACK - SEAT - 0.04, 0.016, 0, (BACK + SEAT) / 2, -D / 2 + 0.012);
  box(W + 0.03, 0.026, 0.034, 0, BACK - 0.013, -D / 2 + 0.015); // (a cresting rail)
  if (gilded) {
    // a rose cloth hung down its back, gold-fringed
    box(W - 0.07, BACK - SEAT - 0.1, 0.004, 0, (BACK + SEAT) / 2 - 0.01, -D / 2 + 0.023, rose);
    box(W - 0.07, 0.01, 0.006, 0, SEAT + 0.035, -D / 2 + 0.024, gold);
  }
  // the arms
  for (const sx of [-1, 1]) {
    box(0.024, 0.016, D, sx * (W / 2 - 0.012), ARM, 0.005);
    box(0.02, ARM - SEAT, 0.02, sx * (W / 2 - 0.012), (ARM + SEAT) / 2, D / 2 - 0.01);
  }
  const topY = BACK;
  // spikes: iron bands across the back, spikes along its top and down its arms
  if (spikes) {
    for (const y of [SEAT + 0.08, BACK - 0.1]) box(W - 0.02, 0.012, 0.024, 0, y, -D / 2 + 0.016, iron);
    const spike = (x, y, z, h = 0.05) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.008, h, 4), iron);
      c.position.set(x, y + h / 2, z);
      g.add(c);
    };
    for (let i = 0; i < 7; i++) spike(-W / 2 + 0.005 + (i * (W - 0.01)) / 6, topY, -D / 2 + 0.015, i % 2 ? 0.045 : 0.07);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) spike(sx * (W / 2 - 0.012), ARM + 0.008, -D / 2 + 0.05 + i * 0.06, 0.03);
  }
  // a gold sunburst atop its back (the holy tyrant's rays are spikes)
  let burstAt = null;
  if (gilded && canopy) {
    burstAt = new THREE.Vector3(0, topY + 0.06, -D / 2 + 0.02);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), gold);
    disc.position.copy(burstAt);
    g.add(disc);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const len = i % 2 ? 0.035 : 0.06;
      const ray = holy ? new THREE.Mesh(new THREE.ConeGeometry(0.007, len, 4), gold) : new THREE.Mesh(new THREE.BoxGeometry(0.006, len, 0.004), gold);
      ray.position.set(burstAt.x + Math.cos(a) * (0.04 + len / 2), burstAt.y + Math.sin(a) * (0.04 + len / 2), burstAt.z);
      ray.rotation.z = a - Math.PI / 2;
      g.add(ray);
    }
  }
  // a mirror set in the top of its back (in the sunburst, if it has one)
  if (mirror) {
    // (standing up off the top of its back, to be seen over the head of the one sitting)
    const at = burstAt ? burstAt.clone().add(new THREE.Vector3(0, 0, 0.004)) : new THREE.Vector3(0, BACK + 0.1, -D / 2 + 0.015);
    if (!burstAt) box(0.01, 0.08, 0.01, 0, BACK + 0.04, -D / 2 + 0.015, gilded ? gold : iron);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.034, 12), ps1Phong({ color: 0xb8c8d8, specular: 0xffffff, shininess: 90 }));
    glass.position.copy(at);
    g.add(glass);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 4, 12), gilded ? gold : iron);
    rim.position.copy(at);
    g.add(rim);
  }
  // skulls on the ends of its arms (gilded, on the reliquary)
  if (skulls) {
    for (const sx of [-1, 1]) {
      const sk = makeLooseSkull();
      if (holy) sk.traverse((o) => o.isMesh && (o.material = gold));
      sk.rotation.y = -Math.PI / 2;
      sk.scale.setScalar(0.62);
      sk.position.set(sx * (W / 2 - 0.012), ARM + 0.026, D / 2 - 0.008);
      g.add(sk);
    }
  }
  // a rose canopy on two gold posts behind it, reaching out over the seat
  if (gilded && canopy) {
    // (shallow, and tipped up at the front, so it doesn't hide the one sitting from above)
    const CAN = BACK + 0.2;
    const CD = 0.13;
    const cz = -D / 2 + CD / 2 - 0.02;
    for (const sx of [-1, 1]) box(0.014, CAN, 0.014, sx * (W / 2 + 0.03), CAN / 2, -D / 2 - 0.01, gold);
    const roof = box(W + 0.1, 0.014, CD, 0, CAN, cz, rose);
    roof.rotation.x = 0.35;
    const fringe = box(W + 0.1, 0.03, 0.006, 0, CAN + 0.005, cz + CD / 2 - 0.005, gold);
    fringe.position.y += Math.sin(0.35) * (CD / 2);
  }
  g.userData = { seatY: SEAT, depth: D, width: W, back: BACK, chute: new THREE.Vector3(0, 0.02, -0.01), pot };
  return g;
}

/**
 * The giant peach (5.7d): radius 1 (scale it), stem up, its cleft down the front (+z), its skin
 * yellow flushed rose. userData: skin (its material, for bruising), split (the crack down its
 * cleft, hidden), hole (the ragged hole burst in its front, the stone in it: hidden).
 */
export function makeGiantPeach() {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 16, 12);
  const pos = geo.attributes.position;
  const cols = [];
  const yellow = new THREE.Color(0xf0b450);
  const rose = new THREE.Color(0xd2503c);
  const blushDir = new THREE.Vector3(0.6, 0.35, 0.7).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // its cleft: a crease down the front, from the stem to the bottom
    if (v.z > 0) v.multiplyScalar(1 - 0.09 * Math.exp(-((v.x / 0.16) ** 2)) * v.z);
    v.y *= 0.94;
    pos.setXYZ(i, v.x, v.y, v.z);
    const k = Math.max(0, v.clone().normalize().dot(blushDir));
    const c = yellow.clone().lerp(rose, Math.min(1, k * k * 1.3));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const skin = ps1Lambert({ vertexColors: true, flatShading: false, emissive: new THREE.Color(0x2a1406) });
  g.add(new THREE.Mesh(geo, skin));
  // a short woody stem in the dip at the top, and a leaf
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.16, 5), ps1Lambert({ color: 0x5a3a1e }));
  stem.position.y = 0.94;
  stem.rotation.z = 0.2;
  g.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), ps1Lambert({ color: 0x4a7a2a }));
  leaf.scale.set(1, 0.12, 0.45);
  leaf.position.set(0.2, 0.98, 0.05);
  leaf.rotation.set(0.3, 0.4, -0.35);
  g.add(leaf);
  // the split down its cleft (once it's been tapped half open)
  const split = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.3, 0.04), ps1Basic({ color: 0x5a1a08 }));
  split.position.set(0, 0.05, 0.9);
  split.rotation.x = 0.1;
  split.visible = false;
  g.add(split);
  // the hole it bursts open in: ragged, dark, the wrinkled stone in it
  const hole = new THREE.Group();
  const rim = new THREE.Shape();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 0.5 * (0.8 + 0.3 * Math.abs(Math.sin(i * 2.7)));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 1.2;
    if (i === 0) rim.moveTo(x, y);
    else rim.lineTo(x, y);
  }
  const flesh = new THREE.Mesh(new THREE.ShapeGeometry(rim), ps1Lambert({ color: 0xe88a30, side: THREE.DoubleSide }));
  hole.add(flesh);
  const dark = new THREE.Mesh(new THREE.ShapeGeometry(rim), ps1Basic({ color: 0x2a0e04, side: THREE.DoubleSide }));
  dark.scale.setScalar(0.75);
  dark.position.z = 0.01;
  hole.add(dark);
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), ps1Lambert({ color: 0x6a3a22 }));
  stone.scale.set(0.8, 1.1, 0.5);
  stone.position.set(0.03, -0.05, 0.02);
  hole.add(stone);
  hole.position.set(0, -0.05, 0.93);
  hole.visible = false;
  g.add(hole);
  g.userData = { skin, split, hole };
  return g;
}

/**
 * The Tree-Man of the Hell panel (5.7d, the giant peach), as it grows out of the peach: about
 * 0.6 m tall at scale 1, facing +z, its foot at the origin. Its long eggshell body lies along x on
 * two gnarled white trunks, each stood in a half of the peach; its head (Bosch's own face, the
 * stranger's: Belting took the Tree-Man for a self-portrait) at the +x end, turned to look back
 * over its shoulder, a pink disc on it with a bagpipe; its back (the -x end) broken open on a
 * warm-lit tavern, a ladder let down to it. Every part is placed for full growth; the grower
 * scales and shows them (userData: seedling, legs, halves, body, head, hat, back, ladder, door).
 */
export function makeTreeMan(peachRadius = 0.1) {
  const g = new THREE.Group();
  const bark = ps1Lambert({ color: 0xddd6c4 });
  const barkDark = ps1Lambert({ color: 0xb8ae98 });
  const shell = ps1Lambert({ color: 0xeee8da, flatShading: false });
  // the seedling: a pale stem and two pale leaves, between the peach's halves
  const seedling = new THREE.Group();
  const sstem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.07, 4), ps1Lambert({ color: 0xf6f3ea, emissive: new THREE.Color(0x202020) }));
  sstem.position.y = 0.035;
  seedling.add(sstem);
  for (const side of [-1, 1]) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 3), ps1Lambert({ color: 0xf2efe6 }));
    lf.scale.set(1, 0.25, 0.55);
    lf.position.set(side * 0.016, 0.07, 0);
    lf.rotation.z = side * 0.5;
    seedling.add(lf);
  }
  g.add(seedling);
  // the peach's two halves, cut faces up, each a boat for a foot
  const halves = [];
  for (const side of [-1, 1]) {
    const h = new THREE.Group();
    const skin = new THREE.Mesh(new THREE.SphereGeometry(peachRadius, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ps1Lambert({ color: 0xd86a40, side: THREE.DoubleSide }));
    skin.position.y = peachRadius * 0.9;
    h.add(skin);
    const flesh = new THREE.Mesh(new THREE.CircleGeometry(peachRadius * 0.95, 10), ps1Lambert({ color: 0xe8a040 }));
    flesh.rotation.x = -Math.PI / 2;
    flesh.position.y = peachRadius * 0.9;
    h.add(flesh);
    h.position.set(side * (peachRadius + 0.03), 0, 0);
    h.rotation.z = side * 0.25;
    g.add(h);
    halves.push(h);
  }
  // the legs: two gnarled trunks, knees bent, from the halves up to its body
  const BODY_Y = 0.4;
  const trunk = (a, b, r0, r1, mat = bark) => {
    const d = b.clone().sub(a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 6), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return m;
  };
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    const foot = new THREE.Vector3(side * (peachRadius + 0.03), peachRadius * 0.7, 0);
    const shin = new THREE.Vector3(side * (peachRadius + 0.055), 0.12, 0.02);
    const knee = new THREE.Vector3(side * (peachRadius + 0.05), 0.22, 0.045);
    const hip = new THREE.Vector3(side * 0.06, BODY_Y - 0.04, 0);
    // (thick at the foot, crooked, knotted at the knee)
    leg.add(trunk(foot, shin, 0.038, 0.03));
    leg.add(trunk(shin, knee, 0.03, 0.026));
    leg.add(trunk(knee, hip, 0.026, 0.02));
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 4), bark);
    knot.position.copy(knee);
    knot.scale.set(1, 0.8, 1);
    leg.add(knot);
    // a broken-off branch or two
    leg.add(trunk(knee, knee.clone().add(new THREE.Vector3(side * 0.05, 0.035, 0.02)), 0.008, 0.003, barkDark));
    leg.add(trunk(foot.clone().lerp(knee, 0.4), foot.clone().lerp(knee, 0.4).add(new THREE.Vector3(-side * 0.03, 0.02, 0.03)), 0.006, 0.002, barkDark));
    g.add(leg);
    legs.push(leg);
  }
  // the body: a great eggshell lying along x
  const body = new THREE.Group();
  body.position.y = BODY_Y + 0.06;
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), shell);
  egg.scale.set(1.55, 0.95, 1);
  body.add(egg);
  // branches poking out through the shell
  for (const [x, z, a] of [[0.05, 0.04, 0.3], [-0.06, -0.03, -0.4], [0.12, -0.02, 0.8]]) {
    body.add(trunk(new THREE.Vector3(x, 0.05, z), new THREE.Vector3(x + Math.sin(a) * 0.04, 0.2, z), 0.012, 0.004, barkDark));
  }
  // its back, broken open on the tavern (shown once it's grown enough)
  const back = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.085, 9), ps1Basic({ color: 0x1a0a04 }));
  back.add(hole);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), ps1Basic({ color: 0xd87a28 }));
  glow.position.z = 0.004;
  back.add(glow);
  // a little table and a figure at it, in the glow
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), ps1Basic({ color: 0x3a1a08 }));
  table.position.set(0.005, -0.02, 0.008);
  back.add(table);
  const sitter = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 4), ps1Basic({ color: 0x3a1a08 }));
  sitter.position.set(-0.015, -0.003, 0.008);
  back.add(sitter);
  // shards of shell round its ragged edge
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.022 + 0.012 * ((i * 7) % 3), 3), shell);
    sh.position.set(Math.cos(a) * 0.082, Math.sin(a) * 0.082, -0.01);
    sh.rotation.set(0.5, 0, a - Math.PI / 2); // (jagged, curling back in)
    back.add(sh);
  }
  back.position.set(-0.19, 0.01, 0.06);
  back.rotation.y = -0.95; // (opening out behind it, and a little toward the view)
  back.visible = false;
  body.add(back);
  g.add(body);
  // the head: at its front end, turned to look back over its shoulder
  const head = new THREE.Group();
  head.position.set(0.21, BODY_Y + 0.17, 0.02);
  const m = materials();
  const face = new THREE.Mesh(makeBoschHeadGeometry(), m.face);
  face.scale.setScalar(0.45);
  head.add(face);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.06, 6), shell);
  neck.position.y = -0.08;
  head.add(neck);
  // the disc on its head, pink, and the bagpipe on it
  const hat = new THREE.Group();
  const pink = ps1Lambert({ color: 0xd8909a });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.014, 14), pink);
  hat.add(disc);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), ps1Lambert({ color: 0xe0a0a8 }));
  bag.scale.set(1.3, 0.8, 0.9);
  bag.position.set(0.01, 0.035, 0);
  hat.add(bag);
  const drone = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.11, 5), ps1Lambert({ color: 0x5a3a20 }));
  drone.position.set(-0.03, 0.09, 0);
  drone.rotation.z = 0.35;
  hat.add(drone);
  const chanter = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.07, 5), ps1Lambert({ color: 0x5a3a20 }));
  chanter.position.set(0.06, 0.02, 0);
  chanter.rotation.z = -1.2;
  hat.add(chanter);
  hat.position.y = 0.085;
  hat.rotation.z = -0.12;
  head.add(hat);
  head.rotation.y = -1.9; // (over its shoulder: back along its length, toward the view)
  g.add(head);
  // the ladder, let down from its back to the ground (shown once it's open)
  const ladder = new THREE.Group();
  const wood = ps1Lambert({ color: 0x6a4a2a });
  // from the ground out behind it, up to the hole in its back (as it is when grown)
  const holeAt = new THREE.Vector3(-0.19, BODY_Y + 0.07, 0.06);
  const out = new THREE.Vector3(Math.sin(-0.95), 0, Math.cos(-0.95)); // (the way the hole faces)
  const base = holeAt.clone().setY(0).addScaledVector(out, 0.2);
  const up = holeAt.clone().addScaledVector(out, 0.02).sub(base);
  const L = up.length();
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.008, L, 0.008), wood);
    rail.position.set(sx * 0.025, L / 2, 0);
    ladder.add(rail);
  }
  for (let i = 1; i < 8; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.006), wood);
    rung.position.y = (i / 8) * L;
    ladder.add(rung);
  }
  ladder.position.copy(base);
  const yAx = up.clone().normalize();
  const xAx = new THREE.Vector3(out.z, 0, -out.x); // (its rungs across the way to the hole)
  xAx.addScaledVector(yAx, -xAx.dot(yAx)).normalize();
  ladder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, new THREE.Vector3().crossVectors(xAx, yAx)));
  ladder.visible = false;
  g.add(ladder);
  const top = new THREE.Vector3(0, L, 0);
  g.userData = { seedling, legs, halves, body, head, hat, back, ladder, ladderTop: top, bodyY: BODY_Y };
  return g;
}

// ------------------------------------------------------------------ the band (5d, the band)
// All face +x, their feet at the origin, like the minstrel.

const bandBlob = (parent, mat, x, y, z, sx, sy, sz, segs = 10) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, segs, Math.max(5, Math.round(segs * 0.7))), mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
};
const bandStick = (parent, mat, a, b, r0, r1 = r0, segs = 6) => {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), segs), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  parent.add(m);
  return m;
};
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * The pipes: the Tree-Man's pink bagpipe come alive. A bloated pink bag on two thin bird legs,
 * three drones up out of its back with red cords, the chanter hanging in front like a long nose,
 * two small dark eyes. About 0.3 m tall. userData: bag, drones, chanter, legs, eyes.
 */
export function makePipes() {
  const pink = ps1Lambert({ color: 0xe0a0a8, flatShading: false });
  const wood = ps1Lambert({ color: 0x5a3a20 });
  const ivory = ps1Lambert({ color: 0xeee4c8 });
  const red = ps1Lambert({ color: 0xa02020 });
  const shank = ps1Lambert({ color: 0xc89a7a });
  const dark = ps1Basic({ color: 0x0a0605 }, { fine: tuning.render.faceSnap });
  const g = new THREE.Group();
  const bag = new THREE.Group();
  bag.position.y = 0.16;
  g.add(bag);
  bandBlob(bag, pink, 0, 0, 0, 0.085, 0.07, 0.065, 12);
  // the drones, up and back out of it, ivory-ringed, with red cords and tassels
  const drones = [];
  for (const [z, len, lean] of [[-0.03, 0.17, 0.5], [0, 0.2, 0.6], [0.03, 0.15, 0.45]]) {
    const d = new THREE.Group();
    d.position.set(-0.03, 0.04, z);
    d.rotation.set(z * 4, 0, lean);
    bag.add(d);
    bandStick(d, wood, V3(0, 0, 0), V3(0, len, 0), 0.007, 0.0055);
    for (const k of [0.35, 0.7]) bandStick(d, ivory, V3(0, len * k - 0.006, 0), V3(0, len * k + 0.006, 0), 0.0085);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.007, 0.02, 7), ivory);
    bell.position.y = len + 0.008;
    d.add(bell);
    drones.push(d);
  }
  const cord = bandStick(bag, red, V3(-0.04, 0.12, -0.04), V3(-0.08, 0.13, 0.05), 0.003);
  void cord;
  for (const z of [-0.04, 0.05]) {
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03, 5), red);
    tassel.position.set(z < 0 ? -0.04 : -0.08, 0.1, z);
    bag.add(tassel);
  }
  // the chanter, its nose: hanging down in front, holes down it
  const chanter = new THREE.Group();
  chanter.position.set(0.07, -0.01, 0);
  chanter.rotation.z = -0.35;
  bag.add(chanter);
  bandStick(chanter, wood, V3(0, 0, 0), V3(0, -0.11, 0), 0.007, 0.009);
  const cbell = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.018, 7), ivory);
  cbell.position.y = -0.115;
  chanter.add(cbell);
  for (let i = 0; i < 4; i++) bandBlob(chanter, dark, 0.008, -0.03 - i * 0.018, 0, 0.0025, 0.0025, 0.0025, 5);
  // the blowpipe's stock, where it joins the bag (its mouth)
  bandStick(bag, shank, V3(0.065, 0.02, 0), V3(0.085, 0.01, 0), 0.01, 0.009);
  // two small dark eyes, above the chanter
  const eyes = [];
  for (const z of [-1, 1]) {
    const w = bandBlob(bag, ps1Basic({ color: 0xf4ecdc }, { fine: tuning.render.faceSnap }), 0.07, 0.03, z * 0.022, 0.011, 0.011, 0.009, 8);
    bandBlob(w, dark, 0.6, 0.05, 0, 0.55, 0.6, 0.55, 8);
    eyes.push(w);
  }
  // thin bird legs, three-toed
  const legs = [];
  for (const z of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0, 0.11, z * 0.03);
    g.add(leg);
    bandStick(leg, shank, V3(0, 0, 0), V3(0.01, -0.11, 0), 0.0045, 0.0035);
    for (const a of [-0.6, 0, 0.6]) bandStick(leg, shank, V3(0.01, -0.108, 0), V3(0.01 + Math.cos(a) * 0.025, -0.11, Math.sin(a) * 0.025), 0.0025, 0.0015);
    legs.push(leg);
  }
  g.userData = { bag, drones, chanter, legs, eyes, bell: cbell };
  return g;
}

/**
 * The harpist: a being out of heaven, tall and slender in a pale robe, golden-haired, a faint
 * gold halo, great wings of blue, green and gold, a gold harp in its arms. About 0.6 m tall.
 * userData: body, head, wings, harp, strings, arms, halo.
 */
export function makeHarpist() {
  const robe = ps1Lambert({ color: 0xe8eef4, emissive: new THREE.Color(0x182028) });
  const skin = ps1Lambert({ color: 0xf0dcc8, flatShading: false });
  const hair = ps1Lambert({ color: 0xd8b050 });
  const gold = ps1Phong({ color: 0xd0a038, specular: 0xfff0b0, shininess: 60 });
  const glow = ps1Basic({ color: 0xffe8a0, transparent: true, opacity: 0.55 });
  const dark = ps1Basic({ color: 0x302018 }, { fine: tuning.render.faceSnap });
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // the robe: a long bell, the hem a little above the ground (it hangs in the air)
  const robeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 0.38, 10, 1, true), robe);
  robeMesh.material.side = THREE.DoubleSide;
  robeMesh.position.y = 0.24;
  body.add(robeMesh);
  bandBlob(body, robe, 0, 0.43, 0, 0.045, 0.04, 0.05);
  // the head: pale, calm, gold hair
  const head = new THREE.Group();
  head.position.y = 0.5;
  body.add(head);
  bandBlob(head, skin, 0, 0, 0, 0.032, 0.038, 0.032, 12);
  bandBlob(head, hair, -0.008, 0.012, 0, 0.036, 0.034, 0.036, 10);
  bandBlob(head, hair, -0.02, -0.025, 0, 0.025, 0.04, 0.034, 8);
  for (const z of [-1, 1]) bandBlob(head, dark, 0.029, 0.004, z * 0.011, 0.003, 0.0035, 0.003, 6);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.004, 4, 20), glow);
  halo.position.set(-0.015, 0.045, 0);
  halo.rotation.set(Math.PI / 2, 0.35, 0);
  head.add(halo);
  // the wings: long feathers fanned up and back, blue, green and gold
  const wings = [];
  const plumes = [0x3a5aa8, 0x3a8a6a, 0xd0a038, 0x6a4aa0, 0x3a8a6a];
  for (const z of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(-0.03, 0.42, z * 0.03);
    body.add(w);
    plumes.forEach((c, i) => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), ps1Lambert({ color: c }));
      const len = 0.13 + i * 0.025;
      f.scale.set(0.022, len, 0.006);
      f.position.set(-0.02 - i * 0.012, len * 0.75 - 0.04, z * (0.02 + i * 0.012));
      f.rotation.set(z * (0.35 + i * 0.12), 0, 0.5 + i * 0.12);
      w.add(f);
    });
    wings.push(w);
  }
  // the harp, upright before it: a gold frame, a soundbox along its back edge, strings
  const harp = new THREE.Group();
  harp.position.set(0.07, 0.27, 0);
  body.add(harp);
  bandStick(harp, gold, V3(0, -0.09, 0), V3(0.005, 0.13, 0), 0.006); // the pillar
  bandStick(harp, gold, V3(0.005, 0.13, 0), V3(-0.08, 0.09, 0), 0.006); // the neck
  bandStick(harp, gold, V3(-0.08, 0.09, 0), V3(-0.02, -0.09, 0), 0.012, 0.008); // the soundbox
  bandStick(harp, gold, V3(-0.02, -0.09, 0), V3(0, -0.09, 0), 0.006);
  const strings = new THREE.Group();
  harp.add(strings);
  const strMat = ps1Basic({ color: 0xf8f0d8 });
  for (let i = 0; i < 6; i++) {
    const k = (i + 0.5) / 6;
    const top = V3(0.005 + (-0.085) * k, 0.13 - 0.04 * k, 0);
    const bot = V3(-0.02 * k, -0.09 + (0.18 * (1 - k)) * 0.0, 0);
    bandStick(strings, strMat, top, V3(top.x * 0.4 - 0.012 * k, -0.085 + 0.17 * k * k, 0), 0.0012, 0.0012, 3);
    void bot;
  }
  // its arms, round the harp, hands to the strings
  const arms = [];
  for (const z of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0, 0.42, z * 0.04);
    body.add(arm);
    bandStick(arm, robe, V3(0, 0, 0), V3(0.03, -0.09, z * 0.01), 0.012, 0.009);
    bandStick(arm, skin, V3(0.03, -0.09, z * 0.01), V3(0.055, -0.13, -z * 0.012), 0.006, 0.005);
    arms.push(arm);
  }
  g.userData = { body, head, wings, harp, strings, arms, halo };
  return g;
}

/**
 * The hurdy-gurdy man: pale, naked, pot-bellied, a hurdy-gurdy slung across him, turning its
 * crank. About 0.33 m tall. userData: body, head, crank, legs, arms.
 */
export function makeGurdyMan() {
  const skin = ps1Lambert({ color: 0xe8c8b0, flatShading: false });
  const wood = ps1Lambert({ color: 0x8a5a30 });
  const dark = ps1Basic({ color: 0x1a0e08 }, { fine: tuning.render.faceSnap });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.12;
  g.add(body);
  bandBlob(body, skin, 0, 0.06, 0, 0.06, 0.075, 0.055, 12);
  const head = new THREE.Group();
  head.position.set(0.01, 0.17, 0);
  body.add(head);
  bandBlob(head, skin, 0, 0, 0, 0.035, 0.038, 0.034, 10);
  bandBlob(head, skin, 0.034, -0.004, 0, 0.012, 0.016, 0.01, 6); // (a long nose)
  for (const z of [-1, 1]) bandBlob(head, dark, 0.03, 0.012, z * 0.013, 0.004, 0.004, 0.004, 6);
  bandBlob(head, dark, 0.031, -0.018, 0, 0.003, 0.004, 0.012, 6); // (singing, a little)
  // the hurdy-gurdy across his belly: a fat wooden body, the keybox, the wheel's crank at its end
  const box = new THREE.Group();
  box.position.set(0.06, 0.05, 0);
  box.rotation.y = 0.3;
  body.add(box);
  bandBlob(box, wood, 0, 0, 0, 0.03, 0.028, 0.07, 10);
  const keys = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.08), wood);
  keys.position.set(0.005, 0.025, 0.02);
  box.add(keys);
  const crank = new THREE.Group();
  crank.position.set(0, 0, -0.075);
  box.add(crank);
  bandStick(crank, wood, V3(0, 0, 0), V3(0, 0.03, -0.01), 0.003);
  bandStick(crank, wood, V3(0, 0.03, -0.01), V3(0.012, 0.03, -0.02), 0.004);
  const arms = [];
  for (const z of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.01, 0.11, z * 0.05);
    body.add(arm);
    bandStick(arm, skin, V3(0, 0, 0), V3(0.05, -0.05, -z * 0.01), 0.01, 0.007);
    arms.push(arm);
  }
  const legs = [];
  for (const z of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0, 0.01, z * 0.025);
    body.add(leg);
    bandStick(leg, skin, V3(0, 0, 0), V3(0.005, -0.12, 0), 0.013, 0.009);
    bandBlob(leg, skin, 0.012, -0.123, 0, 0.018, 0.006, 0.01, 6);
    legs.push(leg);
  }
  g.userData = { body, head, crank, legs, arms };
  return g;
}

/**
 * The drummer: a squat grey-green demon with little horns, a great drum on his belly, beating
 * it. About 0.3 m tall. userData: body, head, drum, sticks (the two forearms), legs.
 */
export function makeDrummer() {
  const skin = ps1Lambert({ color: 0x6a7a5a });
  const horn = ps1Lambert({ color: 0xd8ccb0 });
  const hide = ps1Lambert({ color: 0xe8dcc0 });
  const rim = ps1Lambert({ color: 0x9a2a1a });
  const wood = ps1Lambert({ color: 0x4a2a14 });
  const eye = ps1Basic({ color: 0xe8c030 }, { fine: tuning.render.faceSnap });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.1;
  g.add(body);
  bandBlob(body, skin, 0, 0.05, 0, 0.06, 0.065, 0.058);
  const head = new THREE.Group();
  head.position.set(0.005, 0.14, 0);
  body.add(head);
  bandBlob(head, skin, 0, 0, 0, 0.04, 0.034, 0.04);
  bandBlob(head, skin, 0.035, -0.008, 0, 0.018, 0.012, 0.022, 7); // (a snout)
  for (const z of [-1, 1]) {
    bandBlob(head, eye, 0.03, 0.012, z * 0.016, 0.006, 0.005, 0.005, 6);
    bandStick(head, horn, V3(0, 0.028, z * 0.02), V3(-0.012, 0.06, z * 0.03), 0.007, 0.001, 5);
  }
  // the drum, slung on his belly, its heads to either side
  const drum = new THREE.Group();
  drum.position.set(0.07, 0.04, 0);
  body.add(drum);
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.075, 12), rim);
  shell.rotation.x = Math.PI / 2;
  drum.add(shell);
  for (const z of [-1, 1]) {
    const head2 = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), hide);
    head2.position.z = z * 0.038;
    head2.rotation.y = z > 0 ? 0 : Math.PI;
    drum.add(head2);
  }
  // his arms, a stick in each fist, over the drum
  const sticks = [];
  for (const z of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.02, 0.1, z * 0.055);
    body.add(arm);
    bandStick(arm, skin, V3(0, 0, 0), V3(0.04, -0.02, z * 0.01), 0.01, 0.008);
    const fore = new THREE.Group();
    fore.position.set(0.04, -0.02, z * 0.01);
    arm.add(fore);
    bandStick(fore, wood, V3(0, 0, 0), V3(0.06, 0.01, -z * 0.03), 0.004, 0.0035);
    bandBlob(fore, hide, 0.062, 0.01, -z * 0.031, 0.007, 0.007, 0.007, 6);
    sticks.push(fore);
  }
  const legs = [];
  for (const z of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0, 0.0, z * 0.03);
    body.add(leg);
    bandStick(leg, skin, V3(0, 0, 0), V3(0.01, -0.1, 0), 0.014, 0.01);
    bandBlob(leg, skin, 0.015, -0.102, 0, 0.02, 0.007, 0.012, 6);
    legs.push(leg);
  }
  g.userData = { body, head, drum, sticks, legs };
  return g;
}

/** A score, for a backside: five staff lines and notes on pale vellum. */
function scoreTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#efe4c8';
  x.fillRect(0, 0, 64, 32);
  x.strokeStyle = '#3a2a1a';
  x.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    x.beginPath();
    x.moveTo(2, 6 + i * 4 + 0.5);
    x.lineTo(62, 6 + i * 4 + 0.5);
    x.stroke();
  }
  x.fillStyle = '#1a100a';
  const notes = [16, 14, 12, 14, 18, 20, 22, 18, 12, 10];
  notes.forEach((y, i) => {
    x.fillRect(5 + i * 5.6, y, 3, 2);
    x.fillRect(7 + i * 5.6, y - 6, 1, 6);
  });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

/**
 * The singing backside: a naked man on all fours, a score written across his backside, and two
 * little singers walking behind him, reading it, mouths open. About 0.15 m tall (the singers
 * 0.17). userData: man, legs (his four), singers (each: { g, mouth }), score.
 */
export function makeBackside() {
  const skin = ps1Lambert({ color: 0xeacab4, flatShading: false });
  const dark = ps1Basic({ color: 0x1a0e08 }, { fine: tuning.render.faceSnap });
  const g = new THREE.Group();
  const man = new THREE.Group();
  man.position.y = 0.08;
  g.add(man);
  bandBlob(man, skin, 0, 0.02, 0, 0.08, 0.04, 0.045, 12); // his back
  bandBlob(man, skin, -0.07, 0.035, 0, 0.045, 0.045, 0.05, 10); // his backside, up
  bandBlob(man, skin, 0.09, 0.0, 0, 0.03, 0.03, 0.028, 10); // his head, hung low
  for (const z of [-1, 1]) bandBlob(man, dark, 0.115, 0.006, z * 0.01, 0.003, 0.003, 0.003, 6);
  // the score across it, facing up and back
  const score = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.04), ps1Lambert({ map: scoreTexture(), side: THREE.DoubleSide }));
  score.position.set(-0.075, 0.078, 0);
  score.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 0.3);
  score.rotation.order = 'YXZ';
  score.rotation.set(-1.2, -Math.PI / 2, 0);
  man.add(score);
  const legs = [];
  for (const [x, z] of [[0.06, -1], [0.06, 1], [-0.08, -1], [-0.08, 1]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0, z * 0.03);
    man.add(leg);
    bandStick(leg, skin, V3(0, 0, 0), V3(0.005, -0.08, z * 0.005), 0.011, 0.008);
    legs.push(leg);
  }
  // two little singers behind, reading it
  const singers = [];
  for (const z of [-1, 1]) {
    const sg = new THREE.Group();
    sg.position.set(-0.17, 0, z * 0.05);
    g.add(sg);
    bandBlob(sg, skin, 0, 0.09, 0, 0.022, 0.04, 0.02, 8);
    bandStick(sg, skin, V3(0, 0.06, -0.008), V3(0, 0, -0.01), 0.007);
    bandStick(sg, skin, V3(0, 0.06, 0.008), V3(0, 0, 0.01), 0.007);
    bandBlob(sg, skin, 0.004, 0.15, 0, 0.02, 0.022, 0.02, 8);
    const mouth = bandBlob(sg, dark, 0.02, 0.143, 0, 0.003, 0.006, 0.006, 6);
    for (const k of [-1, 1]) bandBlob(sg, dark, 0.018, 0.155, k * 0.007, 0.0025, 0.0025, 0.0025, 5);
    singers.push({ g: sg, mouth });
  }
  g.userData = { man, legs, singers, score };
  return g;
}

/**
 * The ears with the knife, out of the Hell panel: two huge pale ears side by side, an arrow run
 * through both (their axle), a long knife blade jutting forward between them. About 0.4 m tall.
 * The ears turn on the arrow (userData.wheels); the blade and arrow (userData.carriage) don't.
 */
export function makeEars() {
  const flesh = ps1Lambert({ color: 0xe6c2a8, flatShading: false });
  const inner = ps1Lambert({ color: 0xb87868, flatShading: false });
  const steel = ps1Phong({ color: 0xd8dce4, specular: 0xffffff, shininess: 90, emissive: new THREE.Color(0x282c34) });
  const wood = ps1Lambert({ color: 0x3a2414 });
  const R = 0.19;
  const g = new THREE.Group();
  const wheels = [];
  for (const z of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(0, R, z * 0.07);
    g.add(w);
    // the ear: a tall flat shell, the helix rolled round its top and back, the ridge inside it,
    // the dark hollow of the concha down toward the front, the soft lobe hanging below
    const ear = new THREE.Group();
    ear.scale.z = z; // (the two are mirror images, their hollows facing out)
    w.add(ear);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 14, 10), flesh);
    shell.scale.set(0.72, 1, 0.2);
    ear.add(shell);
    const helix = new THREE.Mesh(new THREE.TorusGeometry(R * 0.78, R * 0.1, 6, 16, Math.PI * 1.35), flesh);
    helix.scale.set(0.9, 1.2, 1);
    helix.rotation.z = -0.25; // (from the front, over the top, down the back)
    helix.position.set(-0.01, 0.01, 0.025);
    ear.add(helix);
    const antihelix = new THREE.Mesh(new THREE.TorusGeometry(R * 0.45, R * 0.06, 5, 12, Math.PI * 1.1), flesh);
    antihelix.rotation.z = 0.5;
    antihelix.position.set(-0.015, 0.02, 0.03);
    ear.add(antihelix);
    const concha = new THREE.Mesh(new THREE.SphereGeometry(R * 0.36, 10, 8), inner);
    concha.scale.set(0.8, 1, 0.25);
    concha.position.set(0.02, -0.035, 0.03);
    ear.add(concha);
    const canal = new THREE.Mesh(new THREE.SphereGeometry(R * 0.12, 8, 6), ps1Basic({ color: 0x2a1008 }));
    canal.scale.set(1, 1, 0.3);
    canal.position.set(0.04, -0.03, 0.04);
    ear.add(canal);
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(R * 0.26, 8, 6), flesh);
    lobe.scale.set(0.9, 1.1, 0.45);
    lobe.position.set(0.035, -R * 0.82, 0.01);
    ear.add(lobe);
    wheels.push(w);
  }
  // the carriage: the arrow through them both, and the knife between, pointing ahead
  const carriage = new THREE.Group();
  carriage.position.y = R;
  g.add(carriage);
  bandStick(carriage, wood, V3(0, 0, -0.2), V3(0, 0, 0.2), 0.008);
  for (const k of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.02), ps1Lambert({ color: 0xd8d0c0 }));
    fl.position.set(0, k * 0.012, -0.2);
    fl.rotation.x = k * 0.6;
    carriage.add(fl);
  }
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 4), steel);
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.215;
  carriage.add(head);
  const knife = new THREE.Group();
  knife.rotation.z = -0.25; // (tipped down a little, ahead)
  carriage.add(knife);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.02), wood);
  handle.position.set(-0.08, 0, 0);
  knife.add(handle);
  const bladeShape = new THREE.Shape();
  // (a broad blade, its edge underneath, its back straight, its point sweeping up)
  bladeShape.moveTo(0, -0.04);
  bladeShape.lineTo(0.26, -0.03);
  bladeShape.lineTo(0.36, 0.02);
  bladeShape.lineTo(0.2, 0.03);
  bladeShape.lineTo(0, 0.032);
  bladeShape.lineTo(0, -0.04);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.006, bevelEnabled: false }), steel);
  blade.position.set(-0.03, 0, -0.003);
  knife.add(blade);
  g.userData = { wheels, carriage, knife, radius: R, tip: V3(0.31, 0, 0) };
  return g;
}

// ------------------------------------------------------------------ the altar's focus (5.6)

/** A small bird's egg, laid by the altar: pale green-blue, speckled brown. Origin at its middle. */
export function makeBirdEgg(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const shellMat = ps1Lambert({ color: new THREE.Color(0xc8e0d8).lerp(new THREE.Color(0xe8e4d0), r() * 0.5), flatShading: false });
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), shellMat);
  egg.scale.set(1, 1.3, 1);
  g.add(egg);
  const speck = ps1Basic({ color: 0x6a4a2a });
  for (let i = 0; i < 9; i++) {
    const u = r() * Math.PI * 2;
    const v = (r() - 0.3) * 1.3;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.0018 + r() * 0.0014, 4, 3), speck);
    d.position.set(Math.cos(u) * Math.cos(v) * 0.016, Math.sin(v) * 0.0205, Math.sin(u) * Math.cos(v) * 0.016);
    g.add(d);
  }
  g.userData = { egg, shell: shellMat };
  return g;
}

/**
 * A little bird of the Garden: a goldfinch, a hoopoe, a kingfisher or a robin (by `kind`, or at
 * random). Faces +x, its feet at the origin, about 0.06 m tall. userData: body, head, wings, tail,
 * legs, kind.
 */
export function makeLittleBird(seed = 1, kind = null) {
  const r = rng(seed);
  const kinds = {
    goldfinch: { body: 0xb89a6a, breast: 0xe8dcc0, head: 0x1a1210, face: 0xc8282a, wing: 0x1a1410, bar: 0xe8c828 },
    hoopoe: { body: 0xd89a5a, breast: 0xe8b07a, head: 0xd89a5a, face: 0xd89a5a, wing: 0x1a1410, bar: 0xf0ece0, crest: true },
    kingfisher: { body: 0x2a7ab8, breast: 0xd87a2a, head: 0x2a6aa8, face: 0xf0e8d8, wing: 0x2a8ac8, bar: 0x3ab0d8, longBeak: true },
    robin: { body: 0x7a6248, breast: 0xd8662a, head: 0x7a6248, face: 0xd8662a, wing: 0x6a5238, bar: 0x8a7258 },
  };
  kind ??= Object.keys(kinds)[Math.floor(r() * 4)];
  const c = kinds[kind];
  const mat = (hex) => ps1Lambert({ color: hex, flatShading: false });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.025;
  g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mat(c.body));
  torso.scale.set(1.3, 1, 1);
  body.add(torso);
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), mat(c.breast));
  breast.position.set(0.008, -0.004, 0);
  body.add(breast);
  const head = new THREE.Group();
  head.position.set(0.02, 0.014, 0);
  body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), mat(c.head)));
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), mat(c.face));
  face.position.set(0.005, -0.002, 0);
  head.add(face);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.003, c.longBeak ? 0.022 : 0.01, 4), ps1Lambert({ color: kind === 'hoopoe' ? 0x2a2018 : 0x3a3028 }));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.012 + (c.longBeak ? 0.008 : 0.003) + (kind === 'hoopoe' ? 0.005 : 0), -0.001, 0);
  if (kind === 'hoopoe') beak.scale.set(1, 2, 1);
  head.add(beak);
  for (const z of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 5, 4), ps1Basic({ color: 0x0a0605 }, { fine: tuning.render.faceSnap }));
    eye.position.set(0.006, 0.003, z * 0.008);
    head.add(eye);
  }
  if (c.crest) {
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.018, 4), mat(0xd8823a));
      f.position.set(-0.002 - i * 0.003, 0.012, 0);
      f.rotation.z = 0.4 + i * 0.25;
      head.add(f);
    }
  }
  const wings = [];
  for (const z of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(0.002, 0.006, z * 0.014);
    body.add(w);
    const feathers = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 5), mat(c.wing));
    feathers.scale.set(1.4, 0.45, 0.35);
    feathers.position.x = -0.008;
    w.add(feathers);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.004), mat(c.bar));
    bar.position.set(-0.006, 0.001, z * 0.003);
    w.add(bar);
    wings.push(w);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.003, 0.012), mat(c.wing));
  tail.position.set(-0.028, 0.004, 0);
  tail.rotation.z = 0.35;
  body.add(tail);
  const legs = [];
  const legMat = ps1Lambert({ color: 0x5a4030 });
  for (const z of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.016, 3), legMat);
    leg.position.set(0, 0.008, z * 0.006);
    g.add(leg);
    legs.push(leg);
  }
  g.userData = { body, head, wings, tail, legs, kind };
  return g;
}

/**
 * The altar's focus, worn on its top: a crown of wheat (straw) or a nest with a speckled egg in
 * it (eggshell). Returns { straw, shell } groups, added to the altar's mesh at `top`, hidden.
 */
export function addAltarCrowns(g, top) {
  const straw = new THREE.Group();
  const gold = ps1Lambert({ color: 0xd8b050 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.07, 3), gold);
    stalk.position.set(Math.cos(a) * 0.012, 0.03, Math.sin(a) * 0.012);
    stalk.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    straw.add(stalk);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.005, 5, 4), gold);
    ear.scale.set(1, 2.4, 1);
    ear.position.set(Math.cos(a) * 0.024, 0.066, Math.sin(a) * 0.024);
    ear.rotation.copy(stalk.rotation);
    straw.add(ear);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 4, 10), ps1Lambert({ color: 0x8a5a2a }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.012;
  straw.add(band);
  const shell = new THREE.Group();
  const twig = ps1Lambert({ color: 0x8a6a3a });
  const nest = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.009, 5, 12), twig);
  nest.rotation.x = Math.PI / 2;
  nest.position.y = 0.008;
  shell.add(nest);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.024, 10), twig);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.002;
  shell.add(floor);
  const egg = makeBirdEgg(7);
  egg.position.y = 0.018;
  shell.add(egg);
  for (const grp of [straw, shell]) {
    grp.position.copy(top);
    grp.visible = false;
    g.add(grp);
  }
  return { straw, shell };
}

/**
 * The offering altar the skeletons build for the beest in its box (5.6, the offering altar): a
 * low block of rough grey stones with a slab laid on it, two skulls set grinning in its face, a
 * white linen cloth with a red border over the slab and hanging down the front, and a stub of
 * tallow candle at each back corner. Its front faces +z. userData: pieces (in the order they're
 * built), top (the cloth's top, local y), slots (local spots on top for what's laid on it),
 * half ({x, y, z} half-size, for its collider), flames.
 */
export function makeOfferingAltar(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const pieces = [];
  const W = 0.17;
  const D = 0.1;
  const H = 0.038;
  // the base: six rough blocks of grey stone, two rows of three
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Color(0x77716a).multiplyScalar(0.8 + r() * 0.35);
      const b = new THREE.Mesh(new THREE.BoxGeometry(W / 3 - 0.004, H - r() * 0.004, D / 2 - 0.004), ps1Lambert({ color: c }));
      b.position.set((i - 1) * (W / 3) + (r() - 0.5) * 0.004, H / 2, (j - 0.5) * (D / 2));
      b.rotation.y = (r() - 0.5) * 0.08;
      pieces.push(b);
    }
  }
  // two skulls set in its face, grinning out
  for (const sx of [-1, 1]) {
    const sk = makeLooseSkull();
    sk.scale.setScalar(0.5);
    sk.position.set(sx * W * 0.3, H * 0.45, D / 2 + 0.002);
    sk.rotation.set(0, -Math.PI / 2, (r() - 0.5) * 0.2);
    pieces.push(sk);
  }
  // the slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.016, 0.01, D + 0.014), ps1Lambert({ color: 0x8c867b }));
  slab.position.y = H + 0.005;
  pieces.push(slab);
  // the cloth: over the top and down the front, a red border along its hem
  const cloth = new THREE.Group();
  const linen = ps1Lambert({ color: 0xe8e2d2 });
  const red = ps1Lambert({ color: 0x8a1c14 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(W + 0.006, 0.002, D + 0.004), linen);
  top.position.y = H + 0.011;
  cloth.add(top);
  const fall = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.026, 0.002), linen);
  fall.position.set(0, H - 0.002, D / 2 + 0.008);
  cloth.add(fall);
  const hem = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.005, 0.0025), red);
  hem.position.set(0, H - 0.014, D / 2 + 0.008);
  cloth.add(hem);
  const cross = new THREE.Group(); // a little red cross stitched on the fall
  cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.0025), red));
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.003, 0.0025), red);
  arm.position.y = 0.002;
  cross.add(arm);
  cross.position.set(0, H + 0.002, D / 2 + 0.0085);
  cloth.add(cross);
  pieces.push(cloth);
  // two stubs of candle at its back corners, lit
  const flames = [];
  for (const sx of [-1, 1]) {
    const c = new THREE.Group();
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.022 + r() * 0.01, 6), ps1Lambert({ color: 0xe0d2a8 }));
    wax.position.y = wax.geometry.parameters.height / 2;
    c.add(wax);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.012, 5), ps1Basic({ color: 0xffb347 }));
    flame.position.y = wax.geometry.parameters.height + 0.006;
    c.add(flame);
    flames.push(flame);
    c.position.set(sx * (W / 2 - 0.004), H + 0.012, -D / 2 + 0.006);
    pieces.push(c);
  }
  for (const p of pieces) g.add(p);
  const slots = [];
  for (const z of [0.022, -0.02]) for (const x of [-0.048, 0, 0.048]) slots.push(new THREE.Vector3(x, H + 0.012, z));
  g.userData = { pieces, top: H + 0.012, slots, half: { x: W / 2 + 0.008, y: (H + 0.012) / 2, z: D / 2 + 0.007 }, flames };
  return g;
}

/**
 * A low-poly head shaped to Bruegel's drawing (The Painter and the Buyer, c. 1565): broad and
 * fleshy, a big bulbous nose, a heavy, frowning brow, deep-set eyes, and a full beard below that
 * runs the head down past the jaw. The face texture (bruegelFaceTexture) is projected flat from
 * the front, as Bosch's is (makeBoschHeadGeometry); the sides and back take the hair colour at
 * its edge. Centred on the middle of the head; the face looks along +z.
 */
export function makeBruegelHeadGeometry() {
  const geo = new THREE.SphereGeometry(1, 28, 22);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const R = { x: 0.135, y: 0.19, z: 0.135 };
  const HW = 0.145; // half-width the texture covers
  const TOP = 0.15; // y at the texture's top edge
  const SPAN = 0.4; // height it covers (down to the beard's end)
  // where the drawing's features land (texture u, v → head x, y)
  const fx = (u) => (u - 0.5) * 2 * HW;
  const fy = (v) => TOP - v * SPAN;
  const bump = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * R.x;
    let y = pos.getY(i) * R.y;
    let z = pos.getZ(i) * R.z;
    const front = Math.max(0, z / R.z);
    // the beard: the lower front of the head is drawn down and out into it, full and broad
    if (y < -0.06) {
      const k = Math.min(1, (-0.06 - y) / 0.13);
      y -= 0.07 * k * (0.4 + 0.6 * front);
      z += 0.025 * k * front;
      x *= 1 - 0.18 * k * k;
    }
    if (front > 0) {
      let d = 0;
      d += 0.04 * bump(x, y, fx(0.39), fy(0.45), 0.018, 0.035); // the big nose
      d += 0.022 * bump(x, y, fx(0.38), fy(0.53), 0.022, 0.016); // its bulbous end
      d += 0.012 * bump(x, y, fx(0.5), fy(0.17), 0.08, 0.014); // the frowning brow
      d -= 0.015 * bump(x, y, fx(0.3), fy(0.26), 0.022, 0.016); // deep-set eyes
      d -= 0.015 * bump(x, y, fx(0.71), fy(0.26), 0.022, 0.016);
      d += 0.01 * bump(x, y, fx(0.62), fy(0.45), 0.03, 0.03); // the fleshy cheek
      d += 0.006 * bump(x, y, fx(0.44), fy(0.64), 0.03, 0.01); // lips
      z += d * front;
    }
    pos.setXYZ(i, x, y, z);
    if (front > 0.15) {
      const u = 0.5 + x / (2 * HW);
      const v = (TOP - y) / SPAN;
      uv.setXY(i, Math.min(1, Math.max(0, u)), 1 - Math.min(1, Math.max(0, v)));
    } else {
      uv.setXY(i, 0.02, 0.5);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pieter Bruegel the Elder, as he drew himself (The Painter and the Buyer): a stranger who comes to
 * buy the player's bag (5.6f). Made as the Bosch stranger is (makeStranger): a long smock turned on
 * a lathe, buttoned, with a stand-up collar; the sculpted head with the drawing's face; wild,
 * wavy, greying hair flaring out from under a close cap with a rolled edge; a full beard. His
 * right hand holds a brush up; his left he holds out, palm up, for the bag. Origin at his feet,
 * facing +z. userData: body, head, arms { take, brush } each { shoulder, elbow, hand }, palm (on
 * the taking hand: where the bag goes), brush.
 */
export function makeBruegel() {
  const m = materials();
  const smock = ps1Lambert({ color: 0x8e7656 }); // (a plain painter's smock of undyed wool)
  const cuff = ps1Lambert({ color: 0x6e5a42, side: THREE.DoubleSide });
  const hairMat = ps1Lambert({ color: 0x7c6a56 });
  const capMat = ps1Lambert({ color: 0xd6ccb6 });
  const face = ps1Lambert({ map: bruegelFaceTexture(), flatShading: false });
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // the smock: full and loose, to the knee, over dark hose
  const profile = [
    [0.36, 0.55],
    [0.35, 0.7],
    [0.3, 0.95],
    [0.27, 1.1],
    [0.265, 1.22],
    [0.25, 1.31],
    [0.19, 1.39],
    [0.11, 1.43],
    [0.075, 1.45],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const coat = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), smock);
  coat.scale.set(1.05, 1, 0.8);
  body.add(coat);
  const hose = ps1Lambert({ color: 0x2c2420 });
  for (const sx of [-1, 1]) {
    body.add(limb(new THREE.Vector3(sx * 0.1, 0.58, 0), new THREE.Vector3(sx * 0.11, 0.05, 0.02), 0.07, 0.05, hose));
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), ps1Lambert({ color: 0x1c1410 }));
    shoe.position.set(sx * 0.11, 0.03, 0.05);
    body.add(shoe);
  }
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), smock);
    shoulder.position.set(sx * 0.235, 1.31, 0);
    shoulder.scale.set(1, 0.8, 0.95);
    body.add(shoulder);
  }
  // buttons down the front, and the seam
  for (let i = 0; i < 6; i++) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 4), m.button);
    button.position.set(0.012, 1.38 - i * 0.07, (0.25 - i * 0.002) * 0.8 + 0.012);
    body.add(button);
  }
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.6, 0.004), m.seam);
  seam.position.set(0.026, 1.1, 0.27 * 0.8 + 0.006);
  body.add(seam);
  // a stand-up collar, open a little at the throat
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.08, 9, 1, true, 0.4, Math.PI * 2 - 0.8), smock);
  collar.material = smock.clone();
  collar.material.side = THREE.DoubleSide;
  collar.position.y = 1.46;
  body.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6), m.hand);
  neck.position.y = 1.47;
  body.add(neck);
  // the head: turned a little to look at you, three-quarters, as he does in the drawing
  const head = new THREE.Group();
  head.position.y = 1.63;
  body.add(head);
  head.add(new THREE.Mesh(makeBruegelHeadGeometry(), face));
  // his wild hair: wavy locks flaring out at the sides from under the cap, and behind
  const r = rng(1565);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const lock = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), hairMat);
      const y = 0.07 - i * 0.03 + (r() - 0.5) * 0.02;
      const out = 0.12 + 0.035 * Math.sin((i / 6) * Math.PI) + r() * 0.02;
      lock.position.set(sx * out, y, -0.02 - r() * 0.05);
      lock.scale.set(0.05 + r() * 0.02, 0.03 + r() * 0.015, 0.045);
      lock.rotation.z = sx * (0.5 + r() * 0.6);
      head.add(lock);
    }
  }
  for (let i = 0; i < 6; i++) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), hairMat);
    lock.position.set((r() - 0.5) * 0.18, 0.02 - r() * 0.1, -0.1 - r() * 0.02);
    lock.scale.set(0.06, 0.05, 0.04);
    head.add(lock);
  }
  // curls on the brow, under the cap's edge
  for (let i = 0; i < 5; i++) {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.003, 3, 6), hairMat);
    curl.position.set(-0.06 + i * 0.03, 0.145 - (i % 2) * 0.006, 0.105 - Math.abs(i - 2) * 0.012);
    head.add(curl);
  }
  // locks of the beard under the chin, hanging
  for (let i = 0; i < 5; i++) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 5), hairMat);
    lock.position.set(-0.06 + i * 0.03, -0.24 + Math.abs(i - 2) * 0.015, 0.05 - Math.abs(i - 2) * 0.015);
    lock.rotation.x = Math.PI + 0.25;
    head.add(lock);
  }
  // the close cap, pale felt, with its rolled edge and a seam over the crown
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.scale.set(1, 0.72, 1);
  cap.position.y = 0.1;
  head.add(cap);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 4, 14), capMat);
  roll.rotation.x = Math.PI / 2;
  roll.position.y = 0.105;
  head.add(roll);
  const capSeam = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.003, 3, 10, Math.PI), m.seam);
  capSeam.position.y = 0.1;
  capSeam.scale.set(1.4, 1, 1);
  head.add(capSeam);
  head.rotation.y = 0.25;
  // arms, rigged at shoulder and elbow: his left held out for the bag, his right with the brush
  const arms = {};
  for (const [name, sx] of [
    ['take', 1],
    ['brush', -1],
  ]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.25, 1.3, 0);
    body.add(shoulder);
    shoulder.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.27, 0), 0.07, 0.064, smock));
    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);
    const ej = new THREE.Mesh(new THREE.SphereGeometry(0.064, 7, 5), smock);
    elbow.add(ej);
    elbow.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.24, 0), 0.064, 0.072, smock));
    elbow.add(limb(new THREE.Vector3(0, -0.22, 0), new THREE.Vector3(0, -0.28, 0), 0.08, 0.084, cuff, true));
    const hand = makeHand(sx);
    hand.scale.setScalar(1.25);
    hand.position.y = -0.27;
    hand.rotation.x = Math.PI / 2;
    elbow.add(hand);
    arms[name] = { shoulder, elbow, hand };
  }
  // the brush, in his right fist, pointing up
  const brush = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 5), ps1Lambert({ color: 0x6a4a2a }));
  brush.add(handle);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.009, 0.04, 5), ps1Phong({ color: 0x8a8070, specular: 0x888888, shininess: 30 }));
  ferrule.position.y = 0.17;
  brush.add(ferrule);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.04, 5), ps1Lambert({ color: 0x3a2a1a }));
  tip.position.y = 0.21;
  brush.add(tip);
  brush.position.set(-0.01, 0.025, 0.05); // (gripped in the fist, pointing on past the fingers)
  brush.rotation.x = Math.PI / 2 - 0.2;
  arms.brush.hand.add(brush);
  // where the bag's to go: just above the open palm
  const palm = new THREE.Object3D();
  palm.position.set(0, 0.05, 0.05);
  arms.take.hand.add(palm);
  g.userData = { body, head, arms, palm, brush };
  return g;
}

/**
 * A wide-brimmed work hat (5.6f: the skeletons, taught order, wear them at their work), like the
 * peasants' in Bruegel's harvesters: a low round crown and a broad floppy brim of plaited straw,
 * with a dark band. On a skeleton's (or a naked soul's) skull.
 */
export function addWorkHat(g, seed = 1) {
  const r = rng(seed);
  const p = g.userData;
  const straw = ps1Lambert({ color: new THREE.Color(0xc8a862).multiplyScalar(0.85 + r() * 0.3), side: THREE.DoubleSide });
  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.004, 12, 1, true), straw);
  hat.add(brim);
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.088, 12), straw);
  disc.rotation.x = -Math.PI / 2;
  hat.add(disc);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.035, 9), straw);
  crown.position.y = 0.018;
  hat.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0405, 0.0405, 0.008, 9, 1, true), ps1Lambert({ color: 0x2a1c14, side: THREE.DoubleSide }));
  band.position.y = 0.006;
  hat.add(band);
  hat.position.set(-0.003, 0.03, 0);
  hat.rotation.set((r() - 0.5) * 0.2, 0, 0.12 + (r() - 0.5) * 0.15); // (tipped back a little, askew)
  p.skull.add(hat);
  p.hat = hat;
  return hat;
}

/**
 * Bruegel's easel (5.6f): three plain wooden legs, two splayed in front and one behind, a ledge,
 * and a panel on it, primed pale, its back bare planks. The panel's front (userData.face, a plane
 * on the panel's +z side) takes the painting as its map; the easel faces +z. About 1.5 m tall.
 */
export function makeEasel() {
  const wood = ps1Lambert({ color: 0x6a4a2c });
  const g = new THREE.Group();
  const leg = (from, to, r = 0.018) => g.add(limb(from, to, r, r * 0.9, wood));
  leg(new THREE.Vector3(-0.22, 0, 0.08), new THREE.Vector3(-0.07, 1.5, 0));
  leg(new THREE.Vector3(0.22, 0, 0.08), new THREE.Vector3(0.07, 1.5, 0));
  leg(new THREE.Vector3(0, 0, -0.42), new THREE.Vector3(0, 1.4, -0.02));
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.07), wood);
  ledge.position.set(0, 0.84, 0.06);
  g.add(ledge);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.02), wood);
  bar.position.set(0, 1.42, 0.02);
  g.add(bar);
  const panel = new THREE.Group();
  panel.position.set(0, 1.13, 0.07);
  panel.rotation.x = -0.12;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.55, 0.02), ps1Lambert({ color: 0x8a6a44 }));
  panel.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.525), ps1Basic({ color: 0xe6dcc0 }));
  face.position.z = 0.011;
  panel.add(face);
  g.add(panel);
  g.userData = { panel, face };
  return g;
}

/**
 * The painting held up to be seen (5.6f): the panel in a dark carved frame with a gilt inner
 * edge. `map` is the painting. Faces +z, 1 wide.
 */
export function makeFramedPainting(map) {
  const g = new THREE.Group();
  const frame = ps1Lambert({ color: 0x2a1a10 });
  const gilt = ps1Phong({ color: 0xb08a3a, specular: 0x886633, shininess: 20 });
  const W = 1;
  const H = 1.25;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map, fog: false }));
  g.add(pic);
  const bar = (w, h, x, y, mat, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), mat);
    m.position.set(x, y, z);
    g.add(m);
  };
  const t = 0.12;
  bar(W + 2 * t, t, 0, H / 2 + t / 2, frame, 0);
  bar(W + 2 * t, t, 0, -H / 2 - t / 2, frame, 0);
  bar(t, H, -W / 2 - t / 2, 0, frame, 0);
  bar(t, H, W / 2 + t / 2, 0, frame, 0);
  const g2 = 0.025;
  bar(W + g2 * 2, g2, 0, H / 2 + g2 / 2, gilt, 0.02);
  bar(W + g2 * 2, g2, 0, -H / 2 - g2 / 2, gilt, 0.02);
  bar(g2, H, -W / 2 - g2 / 2, 0, gilt, 0.02);
  bar(g2, H, W / 2 + g2 / 2, 0, gilt, 0.02);
  g.userData = { pic };
  return g;
}

/**
 * A holy wafer: a thin round host, pale as bread, a cross pressed into it. About 4.4 cm across.
 */
export function makeWafer() {
  const g = new THREE.Group();
  const bread = ps1Lambert({ color: 0xf2e6c8 });
  const pressed = ps1Lambert({ color: 0xd8c8a0 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.003, 14), bread);
  g.add(disc);
  for (const r of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.0008, 0.005), pressed);
    bar.position.y = 0.0016;
    bar.rotation.y = r;
    g.add(bar);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0009, 3, 16), pressed);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.0015;
  g.add(rim);
  return g;
}

/**
 * A parcel of four holy wafers, stacked, tied about with a red ribbon in a cross and a bow on
 * top. userData: { wafers: [top … bottom] (to take one at a time), ribbon (to untie), spread()
 * (untied: the wafers slid apart into a stepped stack) }.
 */
export function makeWaferParcel() {
  const g = new THREE.Group();
  const wafers = [];
  for (let i = 0; i < 4; i++) {
    const w = makeWafer();
    w.position.y = 0.0015 + i * 0.0034;
    w.rotation.y = i * 0.7;
    g.add(w);
    wafers.unshift(w); // (the top one first)
  }
  const ribbon = new THREE.Group();
  const red = ps1Lambert({ color: 0xa8141c });
  const top = 0.0015 + 3 * 0.0034 + 0.0018;
  for (const r of [0, Math.PI / 2]) {
    // over the top, down the sides, under
    const over = new THREE.Mesh(new THREE.BoxGeometry(0.047, 0.0012, 0.006), red);
    over.position.y = top;
    over.rotation.y = r;
    ribbon.add(over);
    for (const sd of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.0012, top + 0.001, 0.006), red);
      side.position.set(Math.cos(r) * sd * 0.0235, top / 2, -Math.sin(r) * sd * 0.0235);
      side.rotation.y = r;
      ribbon.add(side);
    }
  }
  // the bow: two loops and two tails
  for (const sd of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0014, 3, 8), red);
    loop.position.set(sd * 0.0055, top + 0.004, 0);
    loop.rotation.y = Math.PI / 2;
    loop.scale.set(1, 1, 0.6);
    ribbon.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.001, 0.004), red);
    tail.position.set(sd * 0.006, top + 0.0012, 0.006);
    tail.rotation.y = sd * 0.5;
    ribbon.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 5, 4), red);
  knot.position.y = top + 0.0028;
  ribbon.add(knot);
  g.add(ribbon);
  // untied: slid apart into a stepped stack, each wafer's edge and face to be seen (the top one
  // furthest along), lifted a little apart
  const spread = () => {
    for (const [j, w] of wafers.entries()) {
      const i = 3 - j; // (0 the bottom)
      w.position.set(-0.012 + i * 0.008, 0.0015 + i * 0.0045, -0.006 + i * 0.004);
      w.rotation.set(0.06 * (i % 2 ? 1 : -1), i * 0.7, 0.05);
    }
  };
  g.userData = { wafers, ribbon, spread };
  return g;
}

/**
 * The black orb (after the dark globes of the middle panel of Bosch's Garden of Earthly
 * Delights, some spiked, one crowning a tower): a great sphere, black with a blue-black sheen, a
 * band round its middle and a seam or two across it. Radius 1 (scale it). userData: { spikes,
 * thorns } (long thorns all over, hidden: grown out when it's spiked; `thorns` lists them).
 */
export function makeBlackOrb() {
  const g = new THREE.Group();
  const black = ps1Phong({ color: 0x0a0a10, specular: 0x262c40, shininess: 30 });
  const dark = ps1Lambert({ color: 0x14141c });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), black));
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 4, 24), dark);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  for (const r of [0.6, -0.9]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.025, 3, 20, Math.PI * 0.7), dark);
    seam.rotation.set(r, r * 1.7, 0.4);
    g.add(seam);
  }
  const spikes = new THREE.Group();
  const thorn = ps1Phong({ color: 0x101018, specular: 0x404a6a, shininess: 30 });
  // thorns all over, pointing out (a golden-angle spiral, for an even spread)
  const n = 26;
  const thorns = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const dir = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.75, 5), thorn);
    cone.position.copy(dir).multiplyScalar(1.3);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    cone.userData.dir = dir;
    spikes.add(cone);
    thorns.push(cone);
  }
  spikes.visible = false;
  g.add(spikes);
  g.userData = { spikes, thorns };
  return g;
}

/**
 * The black tower the orb grows when it settles in water: a dark stem out of the water, swelling
 * and narrowing in stages, ringed, flaring into a cup at the top where the orb sits. Height 1
 * (scale y to grow it), its foot at the origin. userData: { top } (where the orb sits, at y 1).
 */
export function makeBlackTower() {
  const g = new THREE.Group();
  const stone = ps1Phong({ color: 0x0c0c14, specular: 0x161a26, shininess: 16 });
  const ring = ps1Lambert({ color: 0x1a1a26 });
  // (radius, at height): a profile swelling and narrowing as it goes up
  const pts = [
    [0.28, 0], [0.24, 0.06], [0.12, 0.16], [0.1, 0.3], [0.16, 0.38], [0.1, 0.46], [0.07, 0.62],
    [0.11, 0.7], [0.06, 0.8], [0.05, 0.88], [0.12, 0.96], [0.16, 1.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 10), stone));
  for (const y of [0.16, 0.46, 0.8]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(y === 0.16 ? 0.125 : y === 0.46 ? 0.105 : 0.062, 0.012, 3, 12), ring);
    r.rotation.x = Math.PI / 2;
    r.position.y = y;
    g.add(r);
  }
  const top = new THREE.Object3D();
  top.position.y = 1.0;
  g.add(top);
  g.userData = { top };
  return g;
}

/**
 * A royal sceptre (the merchant's third visit, 5.7c): a gold rod, ringed and knopped, with a red
 * jewel set in its grip, crowned by a gold orb with a little cross on it. Lying along +y, its
 * foot at y = 0, about 0.16 long. userData: { tip } (an Object3D at the orb's top: where its
 * light comes from when raised).
 */
export function makeScepter() {
  const g = new THREE.Group();
  const gold = ps1Phong({ color: 0xd4a43c, specular: 0xfff0b0, shininess: 70 });
  const darkGold = ps1Phong({ color: 0x9a7020, specular: 0xd0b070, shininess: 40 });
  const ruby = ps1Phong({ color: 0xb01020, specular: 0xffc0c0, shininess: 90, emissive: new THREE.Color(0x300004) });
  const pearl = ps1Lambert({ color: 0xf0ece0 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.13, 6), gold);
  rod.position.y = 0.065;
  g.add(rod);
  // knops and rings along it
  for (const [y, r] of [[0.004, 0.009], [0.045, 0.008], [0.09, 0.008], [0.125, 0.011]]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), y === 0.125 ? gold : darkGold);
    k.scale.y = 0.6;
    k.position.y = y;
    g.add(k);
  }
  // a red jewel set in the grip, and pearls round the top
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.006, 0), ruby);
  jewel.position.set(0, 0.068, 0.006);
  g.add(jewel);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 4, 3), pearl);
    p.position.set(Math.cos(a) * 0.011, 0.128, Math.sin(a) * 0.011);
    g.add(p);
  }
  // the orb, banded, and its cross
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 9, 7), gold);
  orb.position.y = 0.145;
  g.add(orb);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0142, 0.0018, 3, 14), darkGold);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.145;
  g.add(band);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.0142, 0.0016, 3, 14, Math.PI), darkGold);
  arch.position.y = 0.145;
  g.add(arch);
  const up = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.018, 0.003), gold);
  up.position.y = 0.166;
  g.add(up);
  const across = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.003, 0.003), gold);
  across.position.y = 0.169;
  g.add(across);
  const top = new THREE.Object3D();
  top.position.y = 0.17;
  g.add(top);
  g.userData = { tip: top, jewel };
  return g;
}

/**
 * A six-sided die of bone: a cube, 1 across (scale it), its pips dark, set as dice are
 * (opposite faces adding to seven). userData: { faces: [{ n, normal }] } (each face's number
 * and its outward normal, in the die's own frame: to read which is up).
 */
export function makeDie(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bone = ps1Lambert({ color: new THREE.Color(0xe8dcc0).lerp(new THREE.Color(0xd0c098), r() * 0.5) });
  const pipMat = ps1Basic({ color: 0x1a1008 });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bone);
  g.add(cube);
  const at = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
  // face numbers on +x, -x, +y, -y, +z, -z (opposites add to seven)
  const faces = [
    { n: 1, normal: new THREE.Vector3(0, 1, 0) },
    { n: 6, normal: new THREE.Vector3(0, -1, 0) },
    { n: 2, normal: new THREE.Vector3(1, 0, 0) },
    { n: 5, normal: new THREE.Vector3(-1, 0, 0) },
    { n: 3, normal: new THREE.Vector3(0, 0, 1) },
    { n: 4, normal: new THREE.Vector3(0, 0, -1) },
  ];
  const pipGeo = new THREE.CircleGeometry(0.09, 7);
  for (const f of faces) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.normal);
    // two axes across the face
    const u = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const v = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    for (const [a, b] of at[f.n]) {
      const pip = new THREE.Mesh(pipGeo, f.n === 1 ? ps1Basic({ color: 0x8a1010 }) : pipMat);
      pip.position.copy(f.normal).multiplyScalar(0.505).addScaledVector(u, a * 0.25).addScaledVector(v, b * 0.25);
      pip.quaternion.copy(q);
      if (f.n === 1) pip.scale.setScalar(1.5);
      g.add(pip);
    }
  }
  g.userData = { faces };
  return g;
}
