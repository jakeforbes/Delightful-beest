// Low-poly meshes for the box, lock, egg, straw and the stranger.
// Sizes are in metres-ish world units. The box sits on the ground at the origin.

import * as THREE from 'three';
import { ps1Lambert, ps1Basic } from '../render/ps1.js';
import {
  woodTexture,
  innerWoodTexture,
  rustTexture,
  eggTexture,
  strawTexture,
  robeTexture,
  faceTexture,
  rng,
} from '../render/textures.js';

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
  mat.rust = ps1Lambert({ map: rustTexture() });
  mat.egg = ps1Lambert({ map: eggTexture(), flatShading: false, emissive: new THREE.Color(0x000000) });
  mat.straw = ps1Lambert({ map: strawTexture(), side: THREE.DoubleSide });
  mat.strand = ps1Lambert({ color: 0xffffff });
  mat.robe = ps1Lambert({ map: robeTexture() });
  mat.face = ps1Lambert({ map: faceTexture(), flatShading: false });
  mat.hat = ps1Lambert({ color: 0x3a1410 });
  mat.shadow = ps1Basic({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false });
  return mat;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

/** The box without its lid: bottom, four walls, iron corner bands and the hasp staple. */
export function makeBoxBody() {
  const m = materials();
  const { w, d, h, wall } = BOX;
  const g = new THREE.Group();
  g.add(box(w, wall, d, m.wood, 0, wall / 2, 0)); // bottom
  g.add(box(w, h, wall, m.wood, 0, h / 2, d / 2 - wall / 2)); // front
  g.add(box(w, h, wall, m.wood, 0, h / 2, -d / 2 + wall / 2)); // back
  g.add(box(wall, h, d - 2 * wall, m.wood, w / 2 - wall / 2, h / 2, 0)); // right
  g.add(box(wall, h, d - 2 * wall, m.wood, -w / 2 + wall / 2, h / 2, 0)); // left
  // darker inner floor
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * wall, d - 2 * wall), m.inner);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = wall + 0.002;
  g.add(inner);
  // iron bands at the corners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.07, h + 0.01, 0.07, m.rust, sx * (w / 2 - 0.025), h / 2, sz * (d / 2 - 0.025)));
    }
  }
  // staple the lock hangs from
  g.add(box(0.05, 0.05, 0.03, m.rust, 0, h - 0.04, d / 2 + 0.012));
  // blob shadow
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 10), m.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1, 0.72, 1);
  shadow.position.y = 0.004;
  g.add(shadow);
  return g;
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
    const r = R * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.13 * u);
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
    p.setY(i, 0.09 + 0.09 * edge * edge);
  }
  bed.computeVertexNormals();
  g.add(new THREE.Mesh(bed, m.straw));

  // loose strands as thin instanced sticks
  const count = 220;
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
    dummy.position.set(x, 0.1 + 0.09 * edge * edge + r() * 0.04, z);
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
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.45, 7, 1, true), m.robe);
  robe.position.y = 0.72;
  g.add(robe);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 4), m.robe);
  shoulders.scale.set(1.3, 0.7, 0.9);
  shoulders.position.y = 1.42;
  g.add(shoulders);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), m.face);
  head.position.y = 1.63;
  head.rotation.y = -Math.PI / 2; // put the painted face toward the viewer
  g.add(head);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.3, 7), m.hat);
  hat.position.y = 1.86;
  hat.rotation.z = 0.12;
  g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 7), m.hat);
  brim.position.y = 1.72;
  g.add(brim);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 5), m.robe);
    arm.position.set(sx * 0.22, 1.18, 0.16);
    arm.rotation.x = -0.9;
    arm.rotation.z = sx * 0.2;
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), m.face);
    hand.position.set(sx * 0.16, 1.0, 0.38);
    g.add(hand);
  }
  return g;
}

export function eggMaterial() {
  return materials().egg;
}
