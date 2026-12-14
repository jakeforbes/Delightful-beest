// The merchant's second wares: the apple (and the tree from its core), the kettle (stew, and a
// hat), the shovel (a hole into the abyss, and the lizards that crawl out of it).
// See 5.7c in docs/design.md.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { baggable } from './bag.js';
import * as sfx from '../audio/sfx.js';
import { BOX, makeApple, makeAppleCore, makeSapling, makeAppleTree, makeKettle, makeShovel, makeHole, makeLizard, makeBrokenShovel } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

function loose(s, mesh, at, collider, { upright = false } = {}) {
  s.scene.add(mesh);
  const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1).setAngularDamping(1.5);
  if (upright) desc.lockRotations();
  const body = s.world.createRigidBody(desc);
  s.world.createCollider(collider.setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  return body;
}

function target(s, mesh, ent, r, y = 0) {
  const t = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), invisible());
  t.position.y = y;
  mesh.add(t);
  mesh.traverse((o) => (o.userData.entity = ent));
  s.pickables.push(mesh);
}

/** Is this bare ground (not the box, not a fallen wall)? */
function bareGround(s, x, z) {
  return s.groundHeight(x, z) < 0.002;
}

/** Over the box's floor (its walls up or down)? */
const inTheBox = (p) => Math.abs(p.x) < BOX.w / 2 + 0.02 && Math.abs(p.z) < BOX.d / 2 + 0.02;

/** A tree (or the orchard's) already growing within `r` of here? */
function treeNear(s, p, r) {
  const trees = [...(s.wares2?.trees ?? []), ...(s.garden?.spots ?? []).filter((x) => x.tree).map((x) => x.tree)];
  return trees.some((t) => Math.hypot(t.at.x - p.x, t.at.z - p.z) < r);
}

// ------------------------------------------------------------------ the apple, and its tree

export function spawnApple(s, at) {
  const cfg = tuning.apple;
  const mesh = makeApple();
  mesh.scale.setScalar(cfg.size);
  const body = loose(s, mesh, at, RAPIER.ColliderDesc.ball(0.029 * cfg.size).setDensity(400));
  const apple = {
    name: 'apple',
    kind: 'apple',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    food: { kind: 'apple', amount: 1 / cfg.bites }, // a bite's worth
    bitesLeft: cfg.bites,
    onTap: () => {
      sfx.knock(0.3);
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.3 * body.mass(), y: 0.5 * body.mass(), z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(apple, e, 0.9, 1.4),
    onPick: () => sfx.knock(0.2),
    /**
     * The beest takes a bite: a pale scoop out of its side. true while there's apple left (it
     * stays); false for the last bite, when it's eaten (all but the core).
     */
    bite: () => {
      apple.bitesLeft--;
      if (apple.bitesLeft <= 0) {
        const p = body.translation();
        apple.lastAt = new THREE.Vector3(p.x, p.y, p.z);
        return false;
      }
      const marks = mesh.userData.bites;
      marks[cfg.bites - 1 - apple.bitesLeft - 0]?.traverse((o) => (o.visible = true));
      // the bitten side turned toward the beest
      const b = s.beest;
      const q = body.translation();
      const yaw = Math.atan2(-(b.pos.z - q.z), b.pos.x - q.x) - [0.3, -1.9, 2.4][cfg.bites - 1 - apple.bitesLeft];
      body.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      return true;
    },
    // the last bite: the core is left lying where the apple was
    afterEaten: () => {
      s.fountain?.bless(tuning.fountain.holyFruit); // fruit: holy (5.6, the fountain)
      s.afterDelay(0.4, () => spawnCore(s, apple.lastAt ?? s.beest.mouth()));
    },
    update: () => {},
  };
  s.holdable(apple, 0.12);
  s.nudgeables.add(apple);
  s.foods.add(apple);
  target(s, mesh, apple, 0.04 * cfg.size);
  return apple;
}

/**
 * The core left of an apple. Lying with a poop (dropped on it, or beside it), it takes root at
 * once and a sapling comes up out of it; lying long enough in a cherub's garden (or the green
 * over a rotted board), it takes root too.
 */
export function spawnCore(s, at) {
  const cfg = tuning.apple;
  const mesh = makeAppleCore();
  mesh.scale.setScalar(cfg.size * 0.75);
  const body = loose(s, mesh, at.clone().setY(Math.max(at.y, 0.06)), RAPIER.ColliderDesc.capsule(0.022 * cfg.size * 0.75, 0.012 * cfg.size * 0.75).setDensity(300));
  const core = {
    name: 'apple core',
    kind: 'core',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    inGarden: 0,
    pickPriority: true,
    onTap: () => sfx.knock(0.2),
    onRollMove: (e) => s.nudge(core, e, 0.9, 1.4),
    onPick: () => sfx.knock(0.15),
    update: (dt, gameDt) => {
      if (core.held) return;
      const p = body.translation();
      // with a poop: it takes root in it, there and then
      const poop = [...(s.poops ?? [])].find((q) => {
        if (q.gone || q.held || q.planted) return false;
        const t = q.body.translation();
        return Math.hypot(t.x - p.x, t.z - p.z) < cfg.poopReach;
      });
      if (poop) {
        const t = poop.body.translation();
        const at2 = new THREE.Vector3((p.x + t.x) / 2, 0, (p.z + t.z) / 2);
        s.flies?.forEach((f) => f.home === poop && (f.home = null));
        s.removeLoose(poop);
        s.removeLoose(core);
        s.wares2.pips.delete(core);
        sfx.squelch(0.5);
        plantTree(s, at2);
        return;
      }
      // a cherub's garden, or the green over a rotted board
      const garden =
        (s.cherubs?.gardens ?? []).find((g) => Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < tuning.cherub.gardenRadius) ??
        (s.decay?.mounds ?? []).find((m) => Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < m.r);
      // bare earth, out of the box, clear of other trees: it takes root too, more slowly
      if (!garden) {
        core.inGarden = 0;
        const still = Math.hypot(body.linvel().x, body.linvel().z) < 0.05;
        if (still && bareGround(s, p.x, p.z) && !inTheBox(p) && !treeNear(s, p, cfg.bareApart)) core.onEarth = (core.onEarth ?? 0) + gameDt;
        else core.onEarth = 0;
        if (core.onEarth >= cfg.bareRootSec) {
          s.removeLoose(core);
          s.wares2.pips.delete(core);
          sfx.squelch(0.3);
          plantTree(s, new THREE.Vector3(p.x, 0, p.z));
        }
        return;
      }
      core.inGarden += gameDt;
      if (core.inGarden >= cfg.rootSec) {
        s.removeLoose(core);
        s.wares2.pips.delete(core);
        plantTree(s, new THREE.Vector3(p.x, 0, p.z));
      }
    },
  };
  s.holdable(core, 0.1);
  s.nudgeables.add(core);
  target(s, mesh, core, 0.04);
  s.wares2.pips.add(core);
  sfx.knock(0.2);
  return core;
}

/** Something takes root: a sapling comes up, and in time grows into an apple tree. */
export function plantTree(s, at) {
  const y = s.groundHeight(at.x, at.z);
  const mesh = makeAppleTree(Math.floor(Math.random() * 1e6));
  mesh.position.set(at.x, y, at.z);
  mesh.scale.setScalar(0.001);
  mesh.visible = false;
  s.scene.add(mesh);
  const sapling = makeSapling();
  sapling.position.set(at.x, y, at.z);
  sapling.scale.setScalar(0.5);
  s.scene.add(sapling);
  const tree = { mesh, sapling, at, t: 0, appleIn: tuning.apple.fruitEverySec };
  s.wares2.trees.push(tree);
  s.fountain?.bless(tuning.fountain.holyTree);
  s.dustPuff(new THREE.Vector3(at.x, y + 0.02, at.z), false, 5);
  sfx.chime(0.4);
  return tree;
}

function updateTrees(s, dt, gameDt) {
  for (const tree of s.wares2.trees) {
    tree.t += gameDt;
    const k = Math.min(1, tree.t / tuning.apple.growSec);
    // a sapling first, springing up; then the tree grows up out of it
    const sh = tuning.apple.saplingShare;
    if (tree.sapling) {
      const a = Math.min(1, k / sh);
      tree.sapling.scale.setScalar(0.5 + 1.3 * a * (2 - a)); // up to 1.8: a sturdy sapling
      tree.sapling.rotation.z = Math.sin(s.time * 1.3) * 0.05;
      if (k >= sh) {
        tree.sapling.removeFromParent();
        tree.sapling = null;
        tree.mesh.visible = true;
      }
      continue;
    }
    const kt = (k - sh) / (1 - sh);
    tree.mesh.scale.setScalar(0.25 + 0.75 * kt * kt * (3 - 2 * kt));
    tree.mesh.userData.crown.rotation.y = Math.sin(s.time * 0.5) * 0.04;
    if (k < 1) continue;
    // grown: now and then an apple falls from it
    tree.appleIn -= gameDt;
    if (tree.appleIn <= 0) {
      tree.appleIn = tuning.apple.fruitEverySec;
      const a = Math.random() * Math.PI * 2;
      spawnApple(s, new THREE.Vector3(tree.at.x + Math.cos(a) * 0.06, 0.3, tree.at.z + Math.sin(a) * 0.06));
      sfx.rustle(0.6);
      s.fountain?.bless(tuning.fountain.holyFruit);
    }
  }
}

// ------------------------------------------------------------------ the kettle

export function spawnKettle(s, at) {
  const mesh = makeKettle();
  mesh.scale.setScalar(1.4);
  const body = loose(s, mesh, at, RAPIER.ColliderDesc.cylinder(0.06, 0.085).setTranslation(0, 0.065, 0).setDensity(900), { upright: true });
  const { contents, bubbles } = mesh.userData;
  const kettle = {
    name: 'kettle',
    kind: 'kettle',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    raw: [], // what has been put in, not yet cooked
    stew: 0, // portions of stew in it
    heat: 0, // game time it has been heated, toward cooking
    pulling: null, // a portion being pulled out, while the finger holds it
    holdToPick: true,
    onTap: () => {
      sfx.knock(0.5);
      sfx.tink(0.3);
      if (kettle.raw.length || kettle.stew) sfx.squelch(0.2); // a stir
    },
    onRollMove: (e) => s.nudge(kettle, e, 0.6, 0.8),
    /** The mouth of it, in the world. */
    mouth: () => {
      const p = body.translation();
      return new THREE.Vector3(p.x, p.y + 0.12, p.z);
    },
    update: (dt, gameDt) => {
      s.impactSound(kettle, (v) => sfx.knock(0.4 * v));
      // over a fire, or by a candle's flame, it heats; away from one it cools
      const heated = kettleHeated(s, kettle);
      kettle.heat = heated ? kettle.heat + gameDt : Math.max(0, kettle.heat - gameDt * 0.5);
      const hot = Math.min(1, kettle.heat / tuning.kettle.cookSec);
      if (kettle.raw.length && kettle.heat >= tuning.kettle.cookSec) {
        // it's cooked: whatever went in is stew now
        kettle.stew += kettle.raw.length;
        kettle.raw = [];
        sfx.squelch(0.6);
        sfx.chime(0.3);
      }
      const full = kettle.raw.length + kettle.stew;
      contents.visible = full > 0;
      contents.material.color.setHex(kettle.stew ? 0x7a4a1e : 0x6a5a48);
      contents.position.y = 0.05 + Math.min(1, full / 4) * 0.025;
      bubbles.visible = full > 0 && hot > 0.4;
      if (bubbles.visible) {
        bubbles.position.y = contents.position.y - 0.07;
        for (const [i, b] of bubbles.children.entries()) b.scale.setScalar(0.5 + 0.5 * Math.abs(Math.sin(s.time * (5 + i) + i)));
        if (Math.random() < dt * 2) sfx.squelch(0.08);
      }
      if (hot > 0.3 && full && Math.random() < dt * 6 * hot) {
        s.smoke.spawn({
          pos: kettle.mouth(),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.22, (Math.random() - 0.5) * 0.04),
          life: 1.4,
          size: 0.04,
          grow: 1.6,
          colors: [new THREE.Color(0xe8e4dc), new THREE.Color(0x8a8680)],
          opacity: 0.45,
        });
      }
    },
  };
  // press and hold: if there's stew in it, a portion is pulled out on the finger; otherwise the
  // kettle itself is picked up
  s.holdable(kettle, 0.12);
  const pick = kettle.onDragStart;
  const move = kettle.onDragMove;
  const end = kettle.onDragEnd;
  kettle.onDragStart = (e) => {
    if (kettle.stew > 0) {
      kettle.stew--;
      const portion = spawnStew(s, kettle.mouth());
      kettle.pulling = portion;
      portion.onDragStart(e);
      sfx.squelch(0.5);
      return;
    }
    pick(e);
  };
  kettle.onDragMove = (e) => (kettle.pulling ? kettle.pulling.onDragMove(e) : move(e));
  kettle.onDragEnd = (e) => {
    if (kettle.pulling) {
      kettle.pulling.onDragEnd(e);
      kettle.pulling = null;
      return;
    }
    end(e);
  };
  s.nudgeables.add(kettle);
  target(s, mesh, kettle, 0.08, 0.06);
  return kettle;
}

/** Over a fire in the straw, or with a candle's flame (or a fiery beest) right by it. */
function kettleHeated(s, kettle) {
  const p = kettle.body.translation();
  const reach = tuning.kettle.heatReach;
  for (const w of s.wares ?? []) {
    if (w.kind !== 'candle' || w.gone) continue;
    const q = w.body.translation();
    if (Math.hypot(p.x - q.x, p.z - q.z) < reach) return true;
  }
  for (const b of s.fire?.blazes ?? []) if (b.strength > 0.2 && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < b.radius) return true;
  for (const sp of s.fire?.spots ?? []) if (Math.hypot(p.x - sp.pos.x, p.z - sp.pos.z) < reach) return true;
  const b = s.beest;
  if (b && (b.ember || b.evolved2?.path === 'fire') && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < reach + 0.05) return true;
  return false;
}

function spawnStew(s, at) {
  const mesh = new THREE.Group();
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 7, 5), new THREE.MeshLambertMaterial({ color: 0x7a4a1e }));
  blob.scale.set(1.2, 0.8, 1.1);
  mesh.add(blob);
  for (let i = 0; i < 4; i++) {
    const lump = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), new THREE.MeshLambertMaterial({ color: [0xa07040, 0x5a3a1a, 0xc0a060, 0x8a5a2a][i] }));
    lump.position.set((Math.random() - 0.5) * 0.03, 0.012, (Math.random() - 0.5) * 0.03);
    mesh.add(lump);
  }
  const body = loose(s, mesh, at, RAPIER.ColliderDesc.ball(0.025).setDensity(400));
  const stew = {
    name: 'stew',
    kind: 'stew',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    food: { kind: 'stew', amount: 1 },
    onTap: () => sfx.squelch(0.3),
    onPick: () => sfx.squelch(0.3),
    afterEaten: () => s.beest?.growOnStew(),
  };
  s.holdable(stew, 0.12);
  s.foods.add(stew);
  target(s, mesh, stew, 0.035);
  return stew;
}

/** Something dropped: into the kettle's mouth, or down a hole. */
export function dropped(s, ent) {
  if (!ent?.body || ent.gone) return false;
  const p = ent.body.translation();
  for (const k of s.wares ?? []) {
    if (k.kind !== 'kettle' || k.gone || k === ent || ent.kind === 'kettle' || ent.kind === 'stew') continue;
    const m = k.mouth();
    if (Math.hypot(p.x - m.x, p.z - m.z) < tuning.kettle.mouthReach && p.y > m.y - 0.08) {
      s.removeLoose(ent);
      s.wares = (s.wares ?? []).filter((w) => w !== ent);
      k.raw.push(ent.food?.kind ?? ent.name);
      k.heat = Math.min(k.heat, tuning.kettle.cookSec * 0.6); // a cold thing in sets it back a little
      sfx.splurt(0.4);
      return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------ the shovel, the hole, the lizards

export function spawnShovel(s, at) {
  const mesh = makeShovel();
  mesh.scale.setScalar(1.8);
  const body = loose(s, mesh, at, RAPIER.ColliderDesc.cuboid(0.21, 0.012, 0.045).setTranslation(0.03, 0, 0).setDensity(400));
  const shovel = {
    name: 'shovel',
    kind: 'shovel',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    planted: null, // { at, t } while it stands in the ground
    /** Where its blade is, on the ground. */
    blade: () => mesh.localToWorld(new THREE.Vector3(0.16, 0, 0)).setY(0),
    // carried and let go over bare ground, it's driven in, blade down: the first spadeful.
    // Standing in the ground, each tap digs. Lying flat on bare ground, a tap plants it too.
    onTap: () => {
      if (shovel.planted) return dig(s, shovel);
      const p = shovel.blade();
      if (bareGround(s, p.x, p.z)) plant(s, shovel, p);
      else {
        sfx.knock(0.5);
        body.applyImpulse({ x: 0, y: 0.4 * body.mass(), z: 0 }, true);
      }
    },
    onRollMove: (e) => !shovel.planted && s.nudge(shovel, e, 0.9, 1.2),
    onPick: () => {
      sfx.knock(0.3);
      if (shovel.planted) unplant(s, shovel); // pulled up out of the ground
    },
    onDrop: () => {
      const p = body.translation();
      if (bareGround(s, p.x, p.z)) plant(s, shovel, new THREE.Vector3(p.x, 0, p.z));
    },
    update: (dt) => {
      if (shovel.planted) {
        // the thrust of a dig: up a little, and back down into the earth
        const pl = shovel.planted;
        pl.thrust = Math.max(0, (pl.thrust ?? 0) - dt * 4);
        const lift = 0.06 * Math.sin(Math.PI * pl.thrust);
        body.setNextKinematicTranslation({ x: pl.at.x, y: pl.y + lift, z: pl.at.z });
      } else s.impactSound(shovel, (v) => sfx.knock(0.3 * v));
    },
  };
  s.holdable(shovel, 0.12);
  baggable(shovel, 'shovel');
  s.nudgeables.add(shovel);
  target(s, mesh, shovel, 0.07, 0);
  // more targets along it, so a finger finds it whichever way it lies (or stands)
  for (const x of [-0.12, 0.15]) {
    const t2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), invisible());
    t2.position.x = x;
    mesh.add(t2);
    t2.userData.entity = shovel;
  }
  return shovel;
}

/** Driven into the ground at `at`, upright, blade down: and that's the first spadeful. */
function plant(s, shovel, at) {
  const body = shovel.body;
  body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  const y = 0.3; // blade tip just in the earth (it's 1.8 times its model's size)
  body.setTranslation({ x: at.x, y, z: at.z }, true);
  body.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * Math.PI, -Math.PI / 2)), true);
  shovel.planted = { at: at.clone(), y, thrust: 0 };
  sfx.thud(0.5);
  dig(s, shovel);
}

/** Pulled up (or done): a loose thing again. */
function unplant(s, shovel) {
  shovel.planted = null;
  shovel.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
}

function dig(s, shovel) {
  const at = shovel.planted.at;
  shovel.planted.thrust = 1;
  const w2 = s.wares2;
  let pit = w2.holes.find((h) => Math.hypot(h.at.x - at.x, h.at.z - at.z) < tuning.shovel.holeRadius * 1.5);
  if (!pit) {
    if (w2.holes.filter((h) => !h.trapdoor).length >= tuning.shovel.maxHoles) {
      sfx.knock(0.4);
      return;
    }
    const mesh = makeHole(tuning.shovel.holeRadius);
    mesh.position.set(at.x, 0, at.z);
    mesh.scale.setScalar(0.35);
    s.scene.add(mesh);
    pit = { at: at.clone(), mesh, digs: 0, open: false, lizardIn: tuning.lizard.firstAfterSec };
    w2.holes.push(pit);
  }
  if (pit.open) return;
  pit.digs++;
  sfx.rustle(1);
  sfx.thud(0.5);
  sfx.buzz(20);
  for (let i = 0; i < 10; i++) {
    s.smoke.spawn({
      pos: pit.at.clone().add(new THREE.Vector3(0, 0.03, 0)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5),
      life: 0.8,
      size: 0.025,
      grow: 0.5,
      colors: [new THREE.Color(0x7a5432), new THREE.Color(0x3a2a1a)],
      opacity: 0.95,
      gravity: 1.4,
    });
  }
  const k = Math.min(1, pit.digs / tuning.shovel.digsToOpen);
  pit.mesh.scale.setScalar(0.35 + 0.65 * k);
  if (k >= 1) {
    // through: a hole into the abyss. The shovel, worn through, snaps.
    openHole(s, pit);
    sfx.darkStir(1);
    sfx.abyss();
    breakShovel(s, shovel);
  }
}

/** Through into the abyss: the red glow below, and a hole to look down (press and hold on it). */
export function openHole(s, pit) {
  pit.open = true;
  pit.mesh.scale.setScalar(1);
  pit.mesh.userData.glow.material.opacity = 0.9;
  const light = new THREE.PointLight(0xff3010, 0.8, 0.7, 1.5);
  light.position.y = -0.05;
  pit.mesh.add(light);
  const t = new THREE.Mesh(new THREE.CircleGeometry(tuning.shovel.holeRadius * 1.2, 10), invisible());
  t.rotation.x = -Math.PI / 2;
  t.position.y = 0.01;
  pit.mesh.add(t);
  pit.target = t;
  // press and hold on it, or double-tap it: look down it (5.7d)
  const hole = {
    name: 'hole',
    hole: pit,
    lastTap: -9,
    onHold: () => s.belfry?.peer(pit),
    onTap: () => {
      if (s.time - hole.lastTap < tuning.closeup.doubleTapSec) {
        hole.lastTap = -9;
        return s.belfry?.peer(pit);
      }
      hole.lastTap = s.time;
    },
  };
  t.userData.entity = hole;
  s.pickables.push(t);
}

/** The hole's gone (a church bell has come up out of it): and whatever lived down it. */
export function closeHole(s, pit) {
  pit.open = false;
  pit.mesh.removeFromParent();
  s.pickables = s.pickables.filter((x) => x !== pit.target);
  s.wares2.holes = s.wares2.holes.filter((h) => h !== pit);
  for (const liz of s.wares2.lizards.filter((l) => l.pit === pit)) {
    liz.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== liz.mesh);
    s.wares2.lizards = s.wares2.lizards.filter((l) => l !== liz);
  }
}

/** Done digging: the shovel's handle snaps. Its two pieces fall by the hole, lie a while, and sink away. */
function breakShovel(s, shovel) {
  const at = shovel.planted?.at ?? shovel.body.translation();
  unplant(s, shovel);
  s.removeLoose(shovel);
  s.wares = (s.wares ?? []).filter((w) => w !== shovel);
  sfx.splinter();
  sfx.crack?.(0.8);
  const { handle, blade } = makeBrokenShovel();
  for (const [i, piece] of [handle, blade].entries()) {
    piece.scale.setScalar(1.8);
    const a = Math.random() * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).setLength(tuning.shovel.holeRadius * (1.6 + i * 0.6));
    piece.position.set(at.x, 0.3, at.z);
    s.scene.add(piece);
    const vel = new THREE.Vector3(out.x * 2.6, 1.1, out.z * 2.6); // (clear of the hole, before it lands)
    const spin = (Math.random() - 0.5) * 12;
    let lie = tuning.shovel.brokenLingerSec;
    let sink = 0;
    s.animations.push((dt, gameDt = dt) => {
      if (piece.position.y > 0.012 || vel.y > 0) {
        vel.y -= 9.8 * dt;
        piece.position.addScaledVector(vel, dt);
        piece.rotation.z += spin * dt;
        piece.rotation.y += spin * 0.3 * dt;
        if (piece.position.y <= 0.012) {
          piece.position.y = 0.012;
          vel.set(0, 0, 0);
          piece.rotation.set(0, piece.rotation.y, 0); // (lying flat)
          sfx.knock(0.25);
        }
        return true;
      }
      lie -= gameDt;
      if (lie > 0) return true;
      sink += dt;
      piece.position.y = 0.012 - sink * 0.03;
      if (sink < 1) return true;
      piece.removeFromParent();
      return false;
    });
  }
  for (let i = 0; i < 12; i++) {
    s.smoke.spawn({
      pos: new THREE.Vector3(at.x, 0.25, at.z),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
      life: 0.6,
      size: 0.012,
      colors: [new THREE.Color(0xc8a870), new THREE.Color(0x8a6a40)],
      opacity: 0.9,
      gravity: 2,
    });
  }
}

/** For the debug panel: an open hole at once, on bare ground near `at`. */
export function debugHole(s, at) {
  const mesh = makeHole(tuning.shovel.holeRadius);
  mesh.position.set(at.x, 0, at.z);
  s.scene.add(mesh);
  const pit = { at: new THREE.Vector3(at.x, 0, at.z), mesh, digs: tuning.shovel.digsToOpen, open: false, lizardIn: tuning.lizard.firstAfterSec };
  s.wares2.holes.push(pit);
  openHole(s, pit);
  sfx.abyss();
  return pit;
}

export function spawnLizard(s, pit) {
  const mesh = makeLizard(Math.floor(Math.random() * 1e6));
  mesh.scale.setScalar(1.4);
  mesh.position.copy(pit.at);
  s.scene.add(mesh);
  const liz = {
    name: 'lizard',
    mesh,
    pos: mesh.position,
    state: 'out', // out | home | dead
    pit,
    heading: Math.random() * Math.PI * 2,
    runT: 0,
    t: 0,
    pickPriority: true,
    onTap: () => killLizard(s, liz),
    /** Caught by the beest: the dead lizard (eaten at once if the beest has room). */
    kill: () => killLizard(s, liz, true),
  };
  target(s, mesh, liz, 0.05, 0.01);
  s.wares2.lizards.push(liz);
  sfx.rustle(0.4);
  return liz;
}

/** Killed (by a tap, or the beest): a dead lizard, belly up, to be eaten. Returns it. */
function killLizard(s, liz, byBeest = false) {
  if (liz.state === 'dead') return null;
  liz.state = 'dead';
  s.wares2.lizards = s.wares2.lizards.filter((l) => l !== liz);
  s.pickables = s.pickables.filter((x) => x !== liz.mesh);
  sfx.squeak();
  if (!byBeest) sfx.swat();
  const p = liz.pos.clone();
  liz.mesh.rotation.set(Math.PI, liz.mesh.rotation.y, 0);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.02, p.z).setLinearDamping(2));
  s.world.createCollider(RAPIER.ColliderDesc.ball(0.015).setDensity(400).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)), body);
  s.synced.push({ body, object: liz.mesh });
  const dead = {
    name: 'dead lizard',
    body,
    mesh: liz.mesh,
    food: { kind: 'lizard', amount: 1 },
    onTap: () => sfx.swat(),
    onPick: () => {},
    afterEaten: () => s.beest?.becomeReptile(),
  };
  s.holdable(dead, 0.1);
  liz.mesh.traverse((o) => (o.userData.entity = dead));
  s.pickables.push(liz.mesh);
  s.foods.add(dead);
  return dead;
}

function updateLizards(s, dt, gameDt) {
  const cfg = tuning.lizard;
  for (const pit of s.wares2.holes) {
    if (!pit.open) continue;
    pit.lizardIn -= gameDt;
    if (pit.lizardIn <= 0) {
      pit.lizardIn = cfg.everySec;
      // (each hole keeps its own few out: more holes, more lizards)
      const out = s.wares2.lizards.filter((l) => l.pit === pit).length;
      if (out < cfg.maxOut && Math.random() < cfg.chance) spawnLizard(s, pit);
    }
  }
  for (const liz of [...s.wares2.lizards]) {
    liz.t += gameDt;
    // scuttling: a dart, a stop, a dart, keeping near its hole; then back down it
    liz.runT -= dt;
    let moving = false;
    if (liz.state === 'home' || liz.t > cfg.outSec) {
      liz.state = 'home';
      const to = liz.pit.at.clone().sub(liz.pos).setY(0);
      if (to.length() < 0.03) {
        liz.mesh.removeFromParent();
        s.pickables = s.pickables.filter((x) => x !== liz.mesh);
        s.wares2.lizards = s.wares2.lizards.filter((l) => l !== liz);
        continue;
      }
      liz.heading = Math.atan2(-to.z, to.x);
      liz.pos.addScaledVector(to.normalize(), Math.min(to.length(), cfg.speed * dt));
      moving = true;
    } else if (liz.runT > 0) {
      const dir = new THREE.Vector3(Math.cos(liz.heading), 0, -Math.sin(liz.heading));
      liz.pos.addScaledVector(dir, cfg.speed * dt);
      moving = true;
      if (liz.pos.distanceTo(liz.pit.at) > cfg.range) liz.heading += Math.PI * 0.8; // turn back
    } else if (liz.runT < -(0.4 + Math.random() * 1.2)) {
      liz.runT = 0.25 + Math.random() * 0.4;
      liz.heading += (Math.random() - 0.5) * 2.5;
    }
    liz.pos.y = s.groundHeight(liz.pos.x, liz.pos.z);
    liz.mesh.rotation.y += (liz.heading - liz.mesh.rotation.y) * Math.min(1, dt * 15);
    const { legs, tail } = liz.mesh.userData;
    for (const [i, l] of legs.entries()) l.rotation.y = moving ? Math.sin(liz.t * 40 + i * Math.PI) * 0.7 : 0;
    tail.rotation.y = Math.sin(liz.t * (moving ? 25 : 3)) * 0.4;
  }
}

/** Loose things lying over an open hole fall in, gone for good; so does a beest, or a skeleton. */
function updateHoles(s, dt) {
  for (const h of s.wares2.holes) {
    if (!h.open || Math.random() > dt * 2) continue;
    // a dark red breath from the abyss
    s.smoke.spawn({
      pos: h.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.01, (Math.random() - 0.5) * 0.08)),
      vel: new THREE.Vector3(0, 0.12, 0),
      life: 1.8,
      size: 0.05,
      grow: 1.5,
      colors: [new THREE.Color(0x5a1408), new THREE.Color(0x1a0804)],
      opacity: 0.5,
    });
  }
  const r = tuning.shovel.holeRadius * 0.85;
  const over = (p) => s.wares2.holes.find((h) => h.open && Math.hypot(p.x - h.at.x, p.z - h.at.z) < r);
  const loose = new Set([...s.holdables, ...s.foods, ...s.nudgeables]);
  for (const ent of loose) {
    if (ent.gone || ent.held || !ent.body) continue;
    if (ent.body.bodyType?.() === RAPIER.RigidBodyType.Fixed) continue;
    const p = ent.body.translation();
    const h = over(p);
    if (!h || p.y > 0.12) continue;
    fallIn(s, ent.mesh, h);
    if (ent.fromMerchant) s.peach?.appleDown(); // (the merchant's apple: the giant peach, peach.js)
    if (ent.kind === 'coin') s.coinsDown = (s.coinsDown ?? 0) + 1; // (gold down the holes: for what lives down there)
    if (ent.kind === 'wafers' && ent.left === 4) s.orb?.summon(h.at); // (the whole parcel: the black orb, orb.js)
    const mesh = ent.mesh;
    s.removeLoose(ent);
    s.scene.add(mesh); // removeLoose took it out of the scene; put it back to watch it fall
    s.wares = (s.wares ?? []).filter((w) => w !== ent);
  }
  const b = s.beest;
  if (b && !b.hop && !b.abyss && !['dead', 'taken'].includes(b.state)) {
    const h = over(b.pos);
    // (not the one its throne stands over, while it's on it or climbing up: throne.js)
    if (h && !(h === s.throne?.t?.pit && s.throne.busy)) b.fallIntoAbyss(h.at);
  }
  for (const sk of [...(s.horde?.list ?? [])]) {
    if (['held', 'grab'].includes(sk.state)) continue;
    const h = over(sk.pos);
    if (!h) continue;
    fallIn(s, sk.mesh, h);
    s.horde.remove(sk);
    s.scene.add(sk.mesh);
  }
}

/** A thing tumbling down into the dark, shrinking away, and a long way down, a faint thud. */
function fallIn(s, mesh, hole) {
  sfx.abyssFall?.();
  let t = 0;
  const from = mesh.position.clone();
  s.animations.push((dt) => {
    t += dt;
    const k = Math.min(1, t / 1.2);
    mesh.position.set(hole.at.x + (from.x - hole.at.x) * (1 - k), from.y - 0.6 * k * k, hole.at.z + (from.z - hole.at.z) * (1 - k));
    mesh.rotation.x += dt * 4;
    mesh.scale.multiplyScalar(1 - dt * 1.2);
    if (k < 1) return true;
    mesh.removeFromParent();
    return false;
  });
}

/** Every frame. */
/** still: up close to the beest, the lizards hold still (5.5, up close). */
export function updateWares2(s, dt, gameDt, still = false) {
  if (!s.wares2) return;
  for (const pip of s.wares2.pips) if (!pip.gone) pip.update(dt, gameDt);
  updateTrees(s, dt, gameDt);
  if (!still) updateLizards(s, dt, gameDt);
  updateHoles(s, dt);
}

/** Can a clever beest see it would fall in, going to `to`? */
export function nearHole(s, to, margin = 0.05) {
  return (s.wares2?.holes ?? []).some((h) => h.open && Math.hypot(to.x - h.at.x, to.z - h.at.z) < tuning.shovel.holeRadius + margin);
}

/** The lizards out of their holes, as prey: { pos, state, kill() }. */
export function lizards(s) {
  return (s.wares2?.lizards ?? []).filter((l) => l.state === 'out' || l.state === 'home');
}

export function setupWares2(s) {
  s.wares2 = { pips: new Set(), trees: [], holes: [], lizards: [] };
}

