// Holy wafers: one of the merchant's wares (5.7b, the wares). A parcel of four wafers, tied with
// a red ribbon. A tap unties it (in the bag or out in the world), and the four wafers slide apart
// into a stepped stack; then each drag takes off the top wafer (out of the bag, or off the stack
// where it lies, or straight to the beak up close), to feed to the beest. A wafer is good food, and holy: each one makes the beest more pious
// (5.7b, the book: inclined to holiness), and fed all four, it's crowned with a halo.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeWaferParcel, makeWafer } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

function looseBody(s, mesh, at, collider) {
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(0.4).setAngularDamping(0.8));
  s.world.createCollider(collider.setFriction(0.9).setRestitution(0.15).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  return body;
}

function target(s, mesh, ent, r) {
  const t = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.add(t);
  mesh.traverse((o) => (o.userData.entity = ent));
  s.pickables.push(mesh);
}

/** The parcel the player chose, tied with its ribbon. */
export function spawnWafers(s, at) {
  const cfg = tuning.wafer;
  const mesh = makeWaferParcel();
  mesh.scale.setScalar(cfg.size);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.cylinder(0.0075 * cfg.size, 0.023 * cfg.size).setDensity(300));
  const parcel = {
    name: 'holy wafers',
    kind: 'wafers',
    bagKind: 'wafers',
    body,
    mesh,
    opened: false,
    left: 4,
    onTap: () => {
      if (parcel.untie()) return; // (tied: a tap unties it)
      sfx.knock(0.2);
      body.applyImpulse({ x: 0, y: 0.4 * body.mass(), z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(parcel, e, 0.9, 1.2),
    onPick: () => sfx.rustle(0.3),
    /** The ribbon untied, the wafers slid apart into a stepped stack, all four to be seen. */
    untie: () => {
      if (parcel.opened) return false;
      parcel.opened = true;
      mesh.userData.ribbon.visible = false;
      mesh.userData.spread();
      sfx.rustle(0.5);
      s.afterDelay(0.15, () => sfx.tink(0.25));
      return true;
    },
    /** In the bag, tapped: the ribbon's untied (true: it's drawn anew). */
    onBagTap: () => parcel.untie(),
    /**
     * Opened, dragged out of the bag: one wafer, out in the world at `at` (the rest stay in the
     * bag). Returns the wafer, or null.
     */
    dealOne: (at) => {
      if (!parcel.opened || parcel.left <= 0) return null;
      parcel.left--;
      mesh.userData.wafers[3 - parcel.left].visible = false; // (the top one first)
      return spawnWafer(s, at);
    },
    update: () => {},
  };
  s.holdable(parcel, 0.12);
  // untied, lying in the world: a drag takes the top wafer off the stack, in the finger (the
  // last taken, the empty parcel's gone); tied, it's carried whole
  const carry = { start: parcel.onDragStart, move: parcel.onDragMove, end: parcel.onDragEnd };
  parcel.onDragStart = (e) => {
    if (parcel.opened && parcel.left > 0 && !parcel.gone) {
      const top = mesh.userData.wafers[4 - parcel.left].getWorldPosition(new THREE.Vector3());
      parcel.peeled = parcel.dealOne(top.add(new THREE.Vector3(0, 0.01, 0)));
      sfx.rustle(0.3);
      return parcel.peeled?.onDragStart?.(e);
    }
    return carry.start(e);
  };
  parcel.onDragMove = (e) => (parcel.peeled ? parcel.peeled.onDragMove?.(e) : carry.move(e));
  // (untied, a drag takes a wafer off at once, without the press-and-hold that picks a thing up)
  parcel.holdToPick = () => !(parcel.opened && parcel.left > 0);
  parcel.onDragEnd = (e) => {
    const one = parcel.peeled;
    if (!one) return carry.end(e);
    parcel.peeled = null;
    one.onDragEnd?.(e);
    if (parcel.left <= 0 && !parcel.gone) s.removeLoose(parcel);
  };
  s.nudgeables.add(parcel);
  target(s, mesh, parcel, 0.035 * cfg.size);
  return parcel;
}

/** One holy wafer: food, and holy. */
export function spawnWafer(s, at) {
  const cfg = tuning.wafer;
  const mesh = makeWafer();
  mesh.scale.setScalar(cfg.size);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.cylinder(0.0015 * cfg.size + 0.001, 0.022 * cfg.size).setDensity(200));
  const wafer = {
    name: 'holy wafer',
    kind: 'wafer',
    body,
    mesh,
    food: { kind: 'wafer', amount: 1 },
    onTap: () => {
      sfx.tink(0.2);
      body.applyImpulse({ x: 0, y: 0.3 * body.mass(), z: 0 }, true);
    },
    onPick: () => sfx.rustle(0.2),
    afterEaten: () => eatenWafer(s),
    update: () => {},
  };
  s.holdable(wafer, 0.12);
  s.foods.add(wafer);
  target(s, mesh, wafer, 0.03 * cfg.size);
  return wafer;
}

/** The beest's eaten a wafer: holier (piety), gold motes rising off it; the fourth, a halo. */
function eatenWafer(s) {
  const b = s.beest;
  if (!b) return;
  const cfg = tuning.wafer;
  const t = b.traits;
  t.piety = Math.min(1, (t.piety ?? 0) + cfg.pietyEach);
  b.wafers = (b.wafers ?? 0) + 1;
  s.fountain?.bless(tuning.fountain.holyFruit); // (holy: 5.6, the fountain)
  sfx.chime(0.5);
  const head = b.mouth?.() ?? b.pos.clone().setY(0.12);
  for (let i = 0; i < 10 + b.wafers * 4; i++) {
    s.afterDelay(i * 0.06, () =>
      s.flames.spawn({
        pos: head.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, Math.random() * 0.04, (Math.random() - 0.5) * 0.08)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.12 + Math.random() * 0.08, (Math.random() - 0.5) * 0.04),
        life: 1.2,
        size: 0.01,
        grow: -0.5,
        colors: [new THREE.Color(0xfff0b0), new THREE.Color(0xd8a030)],
      }),
    );
  }
  // all four: crowned with a halo, and a chord from on high
  if (b.wafers >= cfg.forHalo && !b.halo) {
    s.afterDelay(0.8, () => {
      b.giveHalo();
      sfx.chime(0.8);
    });
  }
}
