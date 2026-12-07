// Mushrooms: a poop left alone in the dark grows one. Harvested and fed to the beest, it
// makes its next evolution pale and spongy. See 5.5 (mushrooms) in docs/design.md.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { baggable } from './bag.js';
import * as sfx from '../audio/sfx.js';
import { makeMushroom } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

/** Every frame for each poop: left alone in the dark long enough, a mushroom comes up from it. */
export function tendPoop(s, poop, gameDt) {
  if (poop.gone || poop.planted) return;
  if (poop.sprout) return growSprout(s, poop, gameDt);
  const p = poop.body.translation();
  if (poop.held || !s.light.isDark(p)) {
    poop.darkSec = 0; // touched, or in the light: it starts over
    return;
  }
  poop.darkSec = (poop.darkSec ?? 0) + gameDt;
  if (poop.darkSec >= tuning.mushroom.growSec) startSprout(s, poop);
}

function startSprout(s, poop) {
  // the poop is stuck where it lies from now on, the mushroom rooted in it
  poop.held = null;
  s.holdables.delete(poop);
  s.nudgeables.delete(poop);
  poop.holdToPick = false;
  poop.onRollMove = undefined;
  poop.onDragStart = poop.onDragMove = poop.onDragEnd = undefined;
  poop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  const p = poop.body.translation();
  const mesh = makeMushroom(Math.floor(Math.random() * 1e6));
  mesh.position.set(p.x, p.y + 0.01, p.z);
  mesh.rotation.y = Math.random() * Math.PI * 2;
  mesh.scale.setScalar(0.01);
  s.scene.add(mesh);
  poop.sprout = { mesh, t: 0 };
  sfx.squelch(0.15);
}

function growSprout(s, poop, gameDt) {
  const sp = poop.sprout;
  if (sp.picked) return;
  sp.t += gameDt;
  const k = Math.min(1, sp.t / tuning.mushroom.sproutSec);
  sp.mesh.scale.setScalar(0.01 + 0.99 * k * k * (3 - 2 * k));
  if (k >= 1 && !sp.ripe) {
    sp.ripe = true;
    ripen(s, poop);
  }
}

/**
 * A ripe mushroom come up out of the ground at `at` by itself (round a giant one: see
 * src/world/fungus.js), rooted, to be plucked. Returns it.
 */
export function sproutMushroom(s, at) {
  const mesh = makeMushroom(Math.floor(Math.random() * 1e6));
  mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
  mesh.rotation.y = Math.random() * Math.PI * 2;
  s.scene.add(mesh);
  const holder = { sprout: { mesh, t: 0, ripe: true } };
  return ripen(s, holder);
}

/** Fully grown: pluck it (tap, or press and hold to pick it up) and it's a loose thing to feed. */
function ripen(s, poop) {
  const sp = poop.sprout;
  const mesh = sp.mesh;
  const p = mesh.position;
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(mesh.quaternion));
  s.world.createCollider(
    RAPIER.ColliderDesc.cylinder(0.045, 0.045).setTranslation(0, 0.045, 0).setDensity(200).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
    body,
  );
  const shroom = {
    name: 'mushroom',
    body,
    mesh,
    rooted: true,
    food: { kind: 'mushroom', amount: 1 },
    prevVel: new THREE.Vector3(),
    pickPriority: true,
    /** Pulled up out of the poop: a loose thing from then on. */
    pluck: () => {
      if (!shroom.rooted) return;
      shroom.rooted = false;
      sp.picked = true;
      body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      s.synced.push({ body, object: mesh });
      s.foods.add(shroom);
      sfx.pluck();
    },
    onTap: () => {
      if (shroom.rooted) {
        shroom.pluck();
        body.applyImpulse({ x: 0, y: 0.6 * body.mass(), z: 0 }, true);
      } else sfx.squelch(0.15);
    },
    onRollMove: (e) => !shroom.rooted && s.nudge(shroom, e, 0.9, 1.2),
    onPick: () => shroom.pluck(),
  };
  s.holdable(shroom, 0.12);
  baggable(shroom, 'mushroom');
  s.nudgeables.add(shroom);
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.y = 0.05;
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = shroom));
  s.pickables.push(mesh);
  sfx.glint();
  return shroom;
}
