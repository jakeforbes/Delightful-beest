// Red fruit: the beest's treats. See 5.5 (food groups and a picky beest: treats) in docs/design.md.
//
// Apples, the Garden's giant strawberries and pairs of cherries. Any beest takes one gladly, held
// out to it or up close: picky, devoted or full, it doesn't matter (only a poisoned one turns it
// down, wanting medicine). Treats don't count toward what it's grown picky about, nor toward the
// diet it evolves by. An apple is eaten in bites and leaves a core, which grows a tree
// (src/world/wares2.js); a strawberry or cherries go down whole.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeStrawberry, makeCherries } from './models.js';
import { spawnApple } from './wares2.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

/** The red fruits, every one a treat. */
export const FRUITS = ['apple', 'strawberry', 'cherries'];

function loose(s, mesh, at, collider) {
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1).setAngularDamping(1.5));
  s.world.createCollider(collider.setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  return body;
}

function small(s, kind, at) {
  const cfg = tuning.fruit;
  const seed = Math.floor(Math.random() * 1e6);
  const mesh = kind === 'strawberry' ? makeStrawberry(seed) : makeCherries(seed);
  const size = kind === 'strawberry' ? cfg.strawberrySize : cfg.cherriesSize;
  mesh.scale.setScalar(size);
  const collider = kind === 'strawberry' ? RAPIER.ColliderDesc.ball(0.026 * size).setDensity(400) : RAPIER.ColliderDesc.cuboid(0.03 * size, 0.016 * size, 0.016 * size).setTranslation(0, 0.002, 0).setDensity(400);
  const body = loose(s, mesh, at, collider);
  const fruit = {
    name: kind,
    kind,
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    food: { kind, amount: 1 },
    pickPriority: true,
    onTap: () => {
      sfx.knock(0.2);
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.2 * body.mass(), y: 0.4 * body.mass(), z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(fruit, e, 0.9, 1.4),
    onPick: () => sfx.knock(0.15),
    afterEaten: () => s.fountain?.bless(tuning.fountain.holyFruit), // fruit: holy (5.6, the fountain)
    update: () => {},
  };
  s.holdable(fruit, 0.1);
  s.nudgeables.add(fruit);
  s.foods.add(fruit);
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.045 * size, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = fruit));
  s.pickables.push(mesh);
  return fruit;
}

/** A red fruit of this kind (apple, strawberry, cherries), loose at `at`. */
export function spawnFruit(s, kind, at) {
  if (kind === 'apple') return spawnApple(s, at);
  return small(s, kind, at);
}

/** Is this food a treat? */
export const isTreat = (kind) => FRUITS.includes(kind);
