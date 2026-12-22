// Low-poly models for the end of the world (5.9): the merchant's last wares (an ark, a mason's
// trowel, a drum), the ark and the Tower of Babel as they're built, the beasts that come two by
// two (after the giraffe, the elephant and the rest of the left panel of Bosch's Garden of
// Earthly Delights), a horse for the procession and the breaking wheel on its pole (after
// Bruegel's Procession to Calvary). All original work after those paintings.

import * as THREE from 'three';
import { ps1Lambert, ps1Basic, ps1Phong } from '../render/ps1.js';
import { rng } from '../render/textures.js';

const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const at = (m, x, y, z) => (m.position.set(x, y, z), m);

// ------------------------------------------------------------------ the last wares

/**
 * A little ark, the merchant's ware: a boxy hull of dark planks, a house on its deck with a
 * pitched roof and a door, about 0.12 long along x.
 */
export function makeArkToy() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x6a4424 });
  const dark = ps1Lambert({ color: 0x3a2412 });
  const roof = ps1Lambert({ color: 0x8a5a2a });
  const hull = box(0.12, 0.03, 0.045, wood);
  hull.position.y = 0.015;
  g.add(hull);
  for (const sd of [-1, 1]) {
    const bow = box(0.03, 0.03, 0.032, wood);
    bow.position.set(sd * 0.068, 0.022, 0);
    bow.rotation.z = sd * 0.6;
    g.add(bow);
  }
  for (const y of [0.008, 0.02]) g.add(at(box(0.122, 0.002, 0.047, dark), 0, y, 0));
  const house = at(box(0.07, 0.03, 0.036, wood), 0, 0.045, 0);
  g.add(house);
  for (const sd of [-1, 1]) {
    const slope = at(box(0.078, 0.003, 0.026, roof), 0, 0.068, sd * 0.01);
    slope.rotation.x = sd * 0.75;
    g.add(slope);
  }
  g.add(at(box(0.012, 0.018, 0.002, dark), 0, 0.04, 0.019));
  return g;
}

/** A mason's trowel (the "spade"): a flat, pointed iron blade on a crank, a turned wooden grip. About 0.12 long. */
export function makeTrowel() {
  const g = new THREE.Group();
  const iron = ps1Phong({ color: 0x7a7a80, specular: 0xc0c0c8, shininess: 40 });
  const wood = ps1Lambert({ color: 0x7a4a22 });
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.03);
  shape.lineTo(0.075, 0);
  shape.lineTo(0, 0.03);
  shape.lineTo(-0.005, 0);
  shape.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.002, bevelEnabled: false }), iron);
  blade.rotation.x = -Math.PI / 2;
  g.add(blade);
  const crank = at(box(0.004, 0.022, 0.004, iron), -0.004, 0.011, 0);
  crank.rotation.z = 0.3;
  g.add(crank);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.05, 7), wood);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(-0.03, 0.024, 0);
  g.add(grip);
  return g;
}

/**
 * A drum: a deep wooden shell, its two heads of pale hide laced to red hoops with a zigzag of
 * cord, a stick laid across it. About 0.1 across. userData: { head } (the top head: it shivers when struck).
 */
export function makeDrum() {
  const g = new THREE.Group();
  const shell = ps1Lambert({ color: 0x6a3a1a });
  const hide = ps1Lambert({ color: 0xe8dcc0 });
  const hoop = ps1Lambert({ color: 0x9a2a1a });
  const cord = ps1Lambert({ color: 0xd8c8a0 });
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 12, 1, true), shell), 0, 0.035, 0));
  const head = at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.003, 12), hide), 0, 0.07, 0);
  g.add(head);
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.003, 12), hide), 0, 0, 0));
  for (const y of [0.004, 0.068]) {
    const h = at(new THREE.Mesh(new THREE.TorusGeometry(0.051, 0.004, 4, 14), hoop), 0, y, 0);
    h.rotation.x = Math.PI / 2;
    g.add(h);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const c = at(box(0.002, 0.07, 0.002, cord), Math.cos(a) * 0.052, 0.035, Math.sin(a) * 0.052);
    c.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
    g.add(c);
  }
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.11, 5), shell);
  stick.rotation.set(0, 0.5, Math.PI / 2);
  stick.position.y = 0.075;
  g.add(stick);
  g.userData = { head };
  return g;
}

// ------------------------------------------------------------------ the ark, built

/**
 * The ark, as it's built (after Bosch's boxy, house-topped ark): a long hull on a keel, ribs,
 * planked in two strakes, decked, a long house on the deck with a pitched roof, a door with a
 * ramp. About 1.0 long (x), 0.5 tall. userData: { stages: [Object3D] } shown one by one as it's
 * built, { scaffold }, { door } (where things go aboard), { deckY }.
 */
export function makeArk() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x7a5030 });
  const dark = ps1Lambert({ color: 0x3e2814 });
  const pale = ps1Lambert({ color: 0xa07a4a });
  const roofMat = ps1Lambert({ color: 0x5a3a20 });
  const stages = [];
  const stage = () => {
    const s = new THREE.Group();
    g.add(s);
    stages.push(s);
    return s;
  };
  const L = 1.0;
  const W = 0.34;
  // the keel and its blocks
  const keel = stage();
  keel.add(at(box(L * 1.05, 0.03, 0.04, dark), 0, 0.03, 0));
  for (let i = -2; i <= 2; i++) keel.add(at(box(0.05, 0.03, 0.12, pale), i * 0.2, 0.0, 0));
  // the ribs, front half then back
  for (const half of [1, -1]) {
    const ribs = stage();
    for (let i = 0; i < 5; i++) {
      const x = half * (0.05 + i * 0.1);
      const narrow = 1 - Math.pow(Math.abs(x) / (L / 2), 3) * 0.5;
      for (const sd of [-1, 1]) {
        const rib = at(box(0.025, 0.24, 0.02, wood), x, 0.15, sd * (W / 2) * narrow);
        rib.rotation.x = sd * 0.25;
        ribs.add(rib);
      }
    }
  }
  // two strakes of planking, then the deck
  for (const [y, h] of [[0.09, 0.1], [0.19, 0.1]]) {
    const strake = stage();
    for (const sd of [-1, 1]) {
      const plank = at(box(L, h, 0.02, wood), 0, y, sd * (W / 2 - 0.01 + (y - 0.09) * 0.25));
      plank.rotation.x = sd * 0.22;
      strake.add(plank);
      strake.add(at(box(L * 1.01, 0.008, 0.022, dark), 0, y + h / 2, plank.position.z));
    }
    for (const sd of [-1, 1]) {
      const end = at(box(0.02, h, W - 0.02 + (y - 0.09) * 0.5, wood), sd * (L / 2), y, 0);
      end.rotation.z = sd * 0.35;
      strake.add(end);
    }
  }
  const deck = stage();
  deck.add(at(box(L * 0.98, 0.02, W + 0.04, pale), 0, 0.25, 0));
  // the house: walls, then roof, then door and ramp
  const house = stage();
  house.add(at(box(0.6, 0.14, 0.24, wood), -0.04, 0.33, 0));
  for (let i = 0; i < 4; i++) house.add(at(box(0.04, 0.04, 0.005, dark), -0.25 + i * 0.13, 0.36, 0.121));
  const roof = stage();
  for (const sd of [-1, 1]) {
    const slope = at(box(0.66, 0.012, 0.17, roofMat), -0.04, 0.44, sd * 0.065);
    slope.rotation.x = sd * 0.62;
    roof.add(slope);
  }
  roof.add(at(box(0.68, 0.02, 0.02, dark), -0.04, 0.49, 0));
  const doorStage = stage();
  const door = at(box(0.08, 0.1, 0.01, dark), 0.12, 0.31, 0.125);
  doorStage.add(door);
  const ramp = at(box(0.08, 0.012, 0.42, pale), 0.12, 0.13, 0.33);
  ramp.rotation.x = 0.62;
  doorStage.add(ramp);
  for (const s of stages) s.visible = false;
  // scaffolding poles round it while it's building
  const scaffold = new THREE.Group();
  for (let i = -2; i <= 2; i++) {
    for (const sd of [-1, 1]) scaffold.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), pale), i * 0.24, 0.25, sd * 0.26));
  }
  scaffold.add(at(box(1.1, 0.01, 0.01, pale), 0, 0.42, 0.26));
  scaffold.add(at(box(1.1, 0.01, 0.01, pale), 0, 0.42, -0.26));
  g.add(scaffold);
  const foot = new THREE.Object3D();
  foot.position.set(0.12, 0, 0.55); // the foot of the ramp
  g.add(foot);
  g.userData = { stages, scaffold, door, foot, deckY: 0.27 };
  return g;
}

// ------------------------------------------------------------------ the Tower of Babel

/**
 * The Tower of Babel as it's built, after Bruegel: a great round tower of stacked, narrowing
 * tiers, each ringed with a row of dark arches and a ramp winding up round it, the rock it's
 * built on showing at its foot, the newest stone pale and reddish at the unfinished top.
 * Tiers along y; about 1.3 tall, 0.55 across at the foot. userData: { stages } (tiers, shown one
 * by one), { scaffold } (round the newest tier), { top } (the summit: where it flies to), { tops } (each tier's top y).
 */
export function makeBabel() {
  const g = new THREE.Group();
  const stone = ps1Lambert({ color: 0xb89a74 });
  const old = ps1Lambert({ color: 0x9a8264 });
  const fresh = ps1Lambert({ color: 0xc88a6a });
  const arch = ps1Basic({ color: 0x241810 });
  const rock = ps1Lambert({ color: 0x6a5a44 });
  const pale = ps1Lambert({ color: 0xa07a4a });
  const stages = [];
  const tops = [];
  // the rock at its foot (part of the first stage)
  const base = new THREE.Group();
  g.add(base);
  stages.push(base);
  const crag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), rock);
  crag.scale.set(1.5, 0.5, 1.2);
  crag.position.set(0.18, 0.05, 0.12);
  base.add(crag);
  const n = 8;
  let y = 0;
  for (let i = 0; i < n; i++) {
    const r0 = 0.3 - i * 0.028;
    const r1 = r0 - 0.012;
    const h = 0.15 - i * 0.004;
    const tier = new THREE.Group();
    g.add(tier);
    stages.push(tier);
    const mat = i >= n - 2 ? fresh : i < 2 ? old : stone;
    tier.add(at(new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 18), mat), 0, y + h / 2, 0));
    // a row of arches round it
    const arches = 14 - Math.floor(i * 0.8);
    for (let k = 0; k < arches; k++) {
      const a = (k / arches) * Math.PI * 2 + i * 0.2;
      const ar = at(box(0.026, h * 0.5, 0.004, arch), Math.cos(a) * (r0 - 0.004), y + h * 0.45, Math.sin(a) * (r0 - 0.004));
      ar.rotation.y = -a + Math.PI / 2;
      tier.add(ar);
    }
    // the ramp winding up its side
    const ramp = new THREE.Mesh(new THREE.TorusGeometry(r0 + 0.008, 0.012, 3, 18, Math.PI * 1.5), old);
    ramp.rotation.set(Math.PI / 2 - 0.06, 0, i * 1.3);
    ramp.position.y = y + h - 0.01;
    tier.add(ramp);
    y += h;
    tops.push(y);
  }
  for (const s of stages) s.visible = false;
  const scaffold = new THREE.Group();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    scaffold.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 4), pale), Math.cos(a) * 0.22, 0.11, Math.sin(a) * 0.22));
  }
  g.add(scaffold);
  const top = new THREE.Object3D();
  g.add(top);
  g.userData = { stages, scaffold, top, tops };
  return g;
}

// ------------------------------------------------------------------ two by two

/**
 * A beast of the garden (after those of the left panel of Bosch's Garden of Earthly Delights):
 * one rig for all of them, shaped by kind: 'giraffe', 'elephant', 'camel', 'goat', 'lion'.
 * Facing +x, standing on y = 0. userData: { legs: [Group] (each swings at its top), neck (Group:
 * lowered to drink and graze), head, tail, height }.
 */
export function makeBeast(kind, seed = 1) {
  const r = rng(seed);
  const spec = {
    giraffe: { body: [0.13, 0.06, 0.05], leg: 0.2, legR: 0.008, neck: 0.24, neckTilt: 0.35, head: [0.05, 0.022, 0.022], color: 0xe8d4c0, spot: 0x9a6a44 },
    elephant: { body: [0.2, 0.11, 0.1], leg: 0.11, legR: 0.026, neck: 0.03, neckTilt: 1.2, head: [0.07, 0.07, 0.06], color: 0xc8b0b0 },
    camel: { body: [0.15, 0.06, 0.05], leg: 0.16, legR: 0.01, neck: 0.12, neckTilt: 0.8, head: [0.045, 0.022, 0.02], color: 0xc89a5a },
    goat: { body: [0.1, 0.045, 0.038], leg: 0.07, legR: 0.007, neck: 0.05, neckTilt: 0.6, head: [0.04, 0.022, 0.02], color: 0xe0dccc },
    lion: { body: [0.15, 0.055, 0.05], leg: 0.08, legR: 0.012, neck: 0.03, neckTilt: 0.9, head: [0.05, 0.04, 0.04], color: 0xd8a85a },
  }[kind];
  const hide = ps1Lambert({ color: new THREE.Color(spec.color).offsetHSL(0, 0, (r() - 0.5) * 0.06) });
  const dark = ps1Lambert({ color: 0x3a2a20 });
  const eye = ps1Basic({ color: 0x140c08 });
  const g = new THREE.Group();
  const [bl, bh, bw] = spec.body;
  const body = new THREE.Group();
  body.position.y = spec.leg + bh * 0.4;
  g.add(body);
  const barrel = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), hide);
  barrel.scale.set(bl / 2, bh / 2, bw / 2);
  body.add(barrel);
  if (kind === 'giraffe') {
    // high at the shoulder, sloping back
    barrel.rotation.z = 0.25;
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 3), ps1Lambert({ color: spec.spot }));
      sp.scale.set(1, 0.8, 0.3);
      const a = r() * Math.PI * 2;
      sp.position.set((r() - 0.5) * bl * 0.8, Math.sin(a) * bh * 0.35, (r() < 0.5 ? -1 : 1) * bw * 0.45);
      body.add(sp);
    }
  }
  if (kind === 'camel') {
    for (const x of [-0.035, 0.03]) {
      const hump = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 5), hide);
      hump.scale.set(1, 1.2, 0.9);
      hump.position.set(x, bh * 0.45, 0);
      body.add(hump);
    }
  }
  if (kind === 'lion') {
    const tuft = ps1Lambert({ color: 0x8a4a1a });
    const mane = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), tuft);
    mane.position.set(bl * 0.42, bh * 0.2, 0);
    mane.scale.set(0.9, 1.1, 1.1);
    body.add(mane);
  }
  // legs, each a group pivoting at the hip/shoulder
  const legs = [];
  for (const [x, z] of [[bl * 0.35, bw * 0.3], [bl * 0.35, -bw * 0.3], [-bl * 0.35, bw * 0.3], [-bl * 0.35, -bw * 0.3]]) {
    const leg = new THREE.Group();
    leg.position.set(x, spec.leg + (kind === 'giraffe' && x > 0 ? 0.02 : 0), z);
    g.add(leg);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(spec.legR, spec.legR * 0.8, spec.leg, 6), hide);
    shank.position.y = -spec.leg / 2;
    leg.add(shank);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(spec.legR * 1.05, spec.legR * 1.1, 0.008, 6), kind === 'lion' || kind === 'elephant' ? hide : dark);
    hoof.position.y = -spec.leg + 0.004;
    leg.add(hoof);
    legs.push(leg);
  }
  // the neck (and the head at its end)
  const neck = new THREE.Group();
  neck.position.set(bl * 0.42, bh * 0.15, 0);
  neck.rotation.z = spec.neckTilt;
  body.add(neck);
  const nm = new THREE.Mesh(new THREE.CylinderGeometry(spec.legR * (kind === 'elephant' ? 2.5 : 1.3), spec.legR * (kind === 'elephant' ? 3 : 1.8), spec.neck, 6), hide);
  nm.position.y = spec.neck / 2;
  neck.add(nm);
  const head = new THREE.Group();
  head.position.y = spec.neck;
  head.rotation.z = -spec.neckTilt - 0.3; // (held level)
  neck.add(head);
  const [hl, hh, hw] = spec.head;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), hide);
  skull.scale.set(hl / 2, hh / 2, hw / 2);
  skull.position.x = hl * 0.3;
  head.add(skull);
  for (const sd of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.003, hh * 0.1), 4, 3), eye);
    e.position.set(hl * 0.35, hh * 0.18, sd * hw * 0.42);
    head.add(e);
  }
  if (kind === 'giraffe') {
    for (const sd of [-1, 1]) {
      const ossi = at(new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.018, 4), hide), hl * 0.05, hh * 0.6, sd * 0.006);
      head.add(ossi);
      head.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.004, 4, 3), dark), hl * 0.05, hh * 0.6 + 0.01, sd * 0.006));
    }
  }
  if (kind === 'elephant') {
    // great ears, a trunk hanging, two tusks
    for (const sd of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CircleGeometry(0.045, 8), hide);
      ear.material = hide;
      ear.position.set(-0.005, 0.005, sd * hw * 0.5);
      ear.rotation.y = sd * 0.3;
      ear.scale.set(0.9, 1.1, 1);
      ear.material.side = THREE.DoubleSide;
      head.add(ear);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.045, 5), ps1Lambert({ color: 0xf0e8d0 }));
      tusk.position.set(hl * 0.55, -hh * 0.3, sd * 0.016);
      tusk.rotation.z = -1.9;
      head.add(tusk);
    }
    let seg = head;
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Group();
      t.position.set(i ? 0 : hl * 0.65, i ? -0.022 : -hh * 0.1, 0);
      t.rotation.z = i ? -0.12 : -1.35;
      seg.add(t);
      t.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.008 - i * 0.0012, 0.01 - i * 0.0012, 0.024, 5), hide), 0, -0.012, 0));
      seg = t;
    }
  }
  if (kind === 'goat') {
    for (const sd of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 3, 8, Math.PI * 1.1), ps1Lambert({ color: 0x8a7a5a }));
      horn.position.set(0, hh * 0.5, sd * 0.007);
      horn.rotation.set(0, 0, 0.3);
      head.add(horn);
    }
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.02, 4), hide);
    beard.position.set(hl * 0.45, -hh * 0.65, 0);
    beard.rotation.z = Math.PI;
    head.add(beard);
  }
  if (kind === 'camel' || kind === 'giraffe' || kind === 'goat') {
    for (const sd of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.014, 4), hide);
      ear.position.set(-hl * 0.15, hh * 0.45, sd * hw * 0.45);
      ear.rotation.x = sd * 0.8;
      head.add(ear);
    }
  }
  if (kind === 'lion') {
    const tuft = ps1Lambert({ color: 0x8a4a1a });
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), tuft);
    ruff.position.set(-hl * 0.15, 0, 0);
    ruff.scale.set(0.6, 1.1, 1.2);
    head.add(ruff);
    head.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.006, 4, 3), dark), hl * 0.62, -hh * 0.05, 0));
  }
  // a tail
  const tail = new THREE.Group();
  tail.position.set(-bl / 2, bh * 0.2, 0);
  tail.rotation.z = kind === 'lion' ? 2.0 : 2.5;
  body.add(tail);
  tail.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, kind === 'elephant' ? 0.05 : 0.07, 4), hide), 0, 0.035, 0));
  if (kind === 'lion') tail.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.007, 4, 3), ps1Lambert({ color: 0x8a4a1a })), 0, 0.072, 0));
  const height = body.position.y + Math.cos(spec.neckTilt) * spec.neck + hh;
  g.userData = { legs, neck, head, tail, body, height, rest: spec.neckTilt, length: bl };
  return g;
}

/**
 * A gaunt horse for the procession (after the bony nags of Bruegel's Triumph of Death and the
 * horsemen of his Procession to Calvary): dun, ribs showing. Facing +x. userData: { legs, neck, saddle (where a rider sits) }.
 */
export function makeHorse(seed = 1) {
  const r = rng(seed);
  const hide = ps1Lambert({ color: new THREE.Color(0x8a6a48).offsetHSL(0, 0, (r() - 0.5) * 0.1) });
  const bone = ps1Lambert({ color: 0xd8ccb0 });
  const dark = ps1Lambert({ color: 0x2a1e14 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.15;
  g.add(body);
  const barrel = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 6), hide);
  barrel.scale.set(0.1, 0.038, 0.032);
  body.add(barrel);
  for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) body.add(at(box(0.003, 0.04, 0.003, bone), 0.035 - i * 0.016, -0.004, sd * 0.031));
  const legs = [];
  for (const [x, z] of [[0.07, 0.018], [0.07, -0.018], [-0.07, 0.018], [-0.07, -0.018]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.14, z);
    g.add(leg);
    leg.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.14, 5), hide), 0, -0.07, 0));
    leg.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.008, 5), dark), 0, -0.136, 0));
    legs.push(leg);
  }
  const neck = new THREE.Group();
  neck.position.set(0.085, 0.01, 0);
  neck.rotation.z = -0.7;
  body.add(neck);
  const nm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.09, 6), hide);
  nm.position.set(0, 0.045, 0);
  nm.rotation.z = 0;
  neck.add(nm);
  neck.rotation.z = -0.75 + Math.PI / 2 - 0.9;
  const head = at(box(0.065, 0.022, 0.022, hide), 0.02, 0.09, 0);
  head.rotation.z = -1.0;
  neck.add(head);
  neck.add(at(box(0.012, 0.035, 0.004, dark), -0.004, 0.05, 0)); // mane
  const saddle = new THREE.Object3D();
  saddle.position.set(0, 0.04, 0);
  body.add(saddle);
  body.add(at(box(0.05, 0.008, 0.07, ps1Lambert({ color: 0x5a1a14 })), 0, 0.036, 0));
  const tail = at(box(0.006, 0.07, 0.006, dark), -0.1, -0.02, 0);
  tail.rotation.z = 0.3;
  body.add(tail);
  g.userData = { legs, neck, saddle, body };
  return g;
}

/**
 * A breaking wheel on its pole (Bruegel's Procession to Calvary, Triumph of Death): a tall bare
 * pole and a cartwheel laid flat on its top. About 0.6 tall. Origin at the pole's foot.
 * userData: { wheel }.
 */
export function makeBreakingWheel() {
  const g = new THREE.Group();
  const wood = ps1Lambert({ color: 0x5a4028 });
  const dark = ps1Lambert({ color: 0x2e2014 });
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.6, 5), wood), 0, 0.3, 0));
  const wheel = new THREE.Group();
  wheel.position.y = 0.6;
  wheel.rotation.x = Math.PI / 2 - 0.15;
  g.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 4, 14), dark));
  for (let i = 0; i < 6; i++) {
    const sp = box(0.14, 0.006, 0.006, wood);
    sp.rotation.z = (i / 6) * Math.PI;
    wheel.add(sp);
  }
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6).rotateX(Math.PI / 2), dark));
  g.userData = { wheel };
  return g;
}

/** A shaft of holy light from above: a tall soft cone, gold-white, its foot `r` across. Origin at its foot. */
export function makeHolyShaft(r = 0.25, h = 3) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r, h, 16, 1, true), mat);
  cone.position.y = h / 2;
  g.add(cone);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(r * 1.1, 20), mat.clone());
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.005;
  g.add(pool);
  g.userData = { mats: [mat, pool.material] };
  return g;
}

// ---------------------------------------------------------------- Eden (5.9, the rebirth)

let edenMats = null;
function edenMaterials() {
  edenMats ??= {
    blade: ps1Lambert({ color: 0x5a8a2a }),
    dark: ps1Lambert({ color: 0x3a6a1e }),
    bark: ps1Lambert({ color: 0x5a3a1e }),
    petals: [0xf0e8d0, 0xe08a9a, 0xe8c040, 0xa0a0e8, 0xd04030].map((c) => ps1Lambert({ color: c })),
  };
  return edenMats;
}

/** A tuft of Eden's grass with a flower or two in it, as Bosch paints the garden's floor. */
export function makeEdenTuft(seed) {
  const M = edenMaterials();
  const r = rng(seed);
  const g = new THREE.Group();
  const blade = new THREE.ConeGeometry(0.006, 0.05, 3);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(blade, r() < 0.5 ? M.blade : M.dark);
    m.position.set((r() - 0.5) * 0.04, 0.022, (r() - 0.5) * 0.04);
    m.rotation.set((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
    g.add(m);
  }
  const head = new THREE.IcosahedronGeometry(0.009, 0);
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.06, 3), M.blade);
    const x = (r() - 0.5) * 0.03;
    const z = (r() - 0.5) * 0.03;
    stem.position.set(x, 0.03, z);
    g.add(stem);
    const f = new THREE.Mesh(head, M.petals[Math.floor(r() * M.petals.length)]);
    f.position.set(x, 0.062, z);
    g.add(f);
  }
  return g;
}

/** A young tree of the garden: a crooked trunk, a round crown, now and then fruit. */
export function makeEdenTree(seed) {
  const M = edenMaterials();
  const r = rng(seed);
  const g = new THREE.Group();
  const h = 0.22 + r() * 0.12;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, h, 5), M.bark);
  trunk.position.y = h / 2;
  trunk.rotation.z = (r() - 0.5) * 0.2;
  g.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07 + r() * 0.03, 0), r() < 0.5 ? M.blade : M.dark);
  crown.position.y = h + 0.03;
  crown.scale.y = 0.8;
  g.add(crown);
  if (r() < 0.6) {
    const fruit = ps1Lambert({ color: r() < 0.5 ? 0xd03020 : 0xe8b030 });
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2;
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.011, 0), fruit);
      f.position.set(Math.cos(a) * 0.065, h + 0.01 + r() * 0.04, Math.sin(a) * 0.065);
      g.add(f);
    }
  }
  return g;
}
