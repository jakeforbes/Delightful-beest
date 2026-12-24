// The merchant's wares, once bought: the bell, the thimble and the candle, and the
// moth a lit candle draws. Also the thimbled finger splintering the box.
// See 5.7b in docs/design.md.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { baggable } from './bag.js';
import * as sfx from '../audio/sfx.js';
import { makeBell, makeThimble, makeCandle, makeMoth, makeSplinter } from './models.js';
import { spawnApple, spawnKettle, spawnShovel } from './wares2.js';
import { spawnBook } from './book.js';
import { spawnWafers } from './wafers.js';
import { spawnBall } from './toy.js';
import { spawnScepter, spawnDice } from './regalia.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

/** A loose dynamic body for a ware, dropped into the box from above. */
function looseBody(s, mesh, at, collider, { upright = false } = {}) {
  s.scene.add(mesh);
  const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1).setAngularDamping(1.5);
  if (upright) desc.lockRotations();
  const body = s.world.createRigidBody(desc);
  s.world.createCollider(collider.setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  return body;
}

/** A bigger, invisible target, so a fingertip finds a small thing. */
function addTarget(s, mesh, entity, r, y = 0) {
  const target = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), invisible());
  target.position.y = y;
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = entity));
  s.pickables.push(mesh);
  return target;
}

/** The ware the player chose, dropped into the box in front of the beest. */
export function spawnWare(s, kind) {
  s.wares ??= [];
  const at = new THREE.Vector3(0.22, 0.45, -0.05);
  // the last wares (5.9): the ark and the trowel set the dead to work; the drum's a thing to strike
  if (['ark', 'trowel', 'drum'].includes(kind)) {
    const drum = s.endgame.begin(kind);
    if (drum) s.wares.push(drum);
    sfx.thud(0.3);
    return drum;
  }
  const ware = { bell: spawnBell, thimble: spawnThimble, candle: spawnCandle, book: spawnBook, ball: spawnBall, wafers: spawnWafers, apple: spawnApple, kettle: spawnKettle, shovel: spawnShovel, scepter: spawnScepter, dice: spawnDice }[kind](s, at);
  ware.pickPriority = true; // small things by a wall: the finger means them, not the wall
  if (kind === 'apple') ware.fromMerchant = true; // (down a hole, it brings the giant peach: peach.js)
  s.wares.push(ware);
  sfx.thud(0.3);
  return ware;
}

// ------------------------------------------------------------------ bell

export function spawnBell(s, at) {
  const mesh = makeBell();
  const k = tuning.bell.size;
  mesh.scale.setScalar(k);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.cylinder(0.04 * k, 0.0424 * k).setDensity(300));
  const clapper = mesh.userData.clapper;
  const bell = {
    name: 'bell',
    kind: 'bell',
    body,
    mesh,
    swing: 0,
    lastRing: -Infinity,
    prevVel: new THREE.Vector3(),
    /** played: struck on purpose (a tap, a jiggle), not just knocked about or picked up. */
    ring: (strength, played = true) => {
      if (s.time - bell.lastRing < 0.15) return;
      bell.lastRing = s.time;
      bell.swing = Math.min(1, bell.swing + strength);
      sfx.bell(strength);
      if (played) s.fountain?.bless(tuning.fountain.holyChime); // a chime: holy (5.6, the fountain)
      const p = body.translation();
      s.callBeest(new THREE.Vector3(p.x, 0, p.z));
      s.song?.onRing(played);
      if (played) s.julafton?.rang(bell, strength); // (the Christmas gift: julafton.js)
    },
    onTap: () => {
      const m = body.mass();
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.3 * m, y: 0.9 * m, z: (Math.random() - 0.5) * 0.3 * m }, true);
      body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.002, y: 0, z: (Math.random() - 0.5) * 0.002 }, true);
      bell.ring(0.8);
    },
    onRollMove: (e) => s.nudge(bell, e, 0.9, 1.2),
    onPick: () => bell.ring(0.25, false),
    // held up and jiggled, it rings
    onCarry: (e) => {
      const speed = Math.hypot(e.dx, e.dy) / e.cssHeight / (e.dtMs / 1000);
      if (speed > tuning.bell.jiggleRing) bell.ring(Math.min(1, speed / (tuning.bell.jiggleRing * 3)));
    },
    update: (dt) => {
      s.impactSound(bell, (v) => v > 0.35 && bell.ring(v * 0.5, false));
      bell.swing = Math.max(0, bell.swing - dt * 1.5);
      clapper.position.x = Math.sin(s.time * 28) * 0.012 * bell.swing;
    },
  };
  s.holdable(bell, 0.2);
  baggable(bell, 'bell');
  addTarget(s, mesh, bell, 0.045);
  s.nudgeables.add(bell);
  return bell;
}

// ------------------------------------------------------------------ thimble

function spawnThimble(s, at) {
  const mesh = makeThimble();
  const k = tuning.thimble.size;
  mesh.scale.setScalar(k);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.ball(0.0192 * k).setDensity(300));
  const thimble = {
    name: 'thimble',
    kind: 'thimble',
    body,
    mesh,
    // a tap, or a press and hold, puts it on
    onTap: () => wearThimble(s, thimble),
    holdToPick: true,
    onDragStart: () => wearThimble(s, thimble),
    update: () => {},
  };
  addTarget(s, mesh, thimble, 0.026);
  return thimble;
}

function wearThimble(s, thimble) {
  if (thimble.gone) return;
  s.removeLoose(thimble);
  s.wares = s.wares.filter((w) => w !== thimble);
  s.thimble = true;
  sfx.clink();
  sfx.buzz(20);
  s.bleedUntil = Math.min(s.bleedUntil, s.time); // the brass stops the bleeding
  s.showHud('thimble');
}

/**
 * A thimbled tap on a board of the box (a wall or the lid). Enough of them break it
 * into splinters, and that side is open. Returns true if it took the tap.
 */
export function chipBoard(s, board, e) {
  if (!s.thimble || board.broken) return false;
  board.chips = (board.chips ?? 0) + 1;
  board.shake = 1;
  sfx.clink();
  sfx.knock(0.6 + 0.1 * board.chips);
  sfx.buzz(15);
  if (e?.point) s.dustPuff(e.point, false, 3);
  if (board.chips >= tuning.thimble.tapsToSplinter) splinterBoard(s, board);
  return true;
}

function splinterBoard(s, board) {
  board.broken = true;
  sfx.splinter();
  sfx.crack(1);
  const box = new THREE.Box3().setFromObject(board.mesh);
  const size = box.getSize(new THREE.Vector3());
  const lid = s.lid;
  if (board === lid) {
    if (!lid.loose) s.world.removeImpulseJoint(lid.joint, true);
    lid.loose = true;
  } else {
    if (board.side === 'back' && !lid.loose) {
      // the lid's hinge goes with the back wall: it drops onto the floor
      s.world.removeImpulseJoint(lid.joint, true);
      lid.loose = true;
      lid.body.wakeUp();
    }
    board.fall = null;
    board.pull = null;
    board.fallen = true;
    s.events.dispatchEvent({ type: 'wallFalling', wall: board.side });
  }
  s.world.removeRigidBody(board.body);
  s.synced = s.synced.filter((x) => x.body !== board.body);
  board.mesh.removeFromParent();
  s.pickables = s.pickables.filter((x) => x !== board.mesh);
  s.splinters ??= [];
  const n = board === lid ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector3(box.min.x + Math.random() * size.x, box.min.y + Math.random() * size.y, box.min.z + Math.random() * size.z);
    spawnSplinter(s, p);
  }
  s.dustPuff(box.getCenter(new THREE.Vector3()), false, 10);
}

function spawnSplinter(s, at) {
  const seed = Math.floor(Math.random() * 1e6);
  const mesh = makeSplinter(seed);
  const geo = mesh.geometry.parameters;
  s.scene.add(mesh);
  const body = s.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y, at.z)
      .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)))
      .setLinearDamping(1)
      .setAngularDamping(1),
  );
  s.world.createCollider(
    RAPIER.ColliderDesc.cuboid(geo.width / 2, geo.height / 2, geo.depth / 2)
      .setDensity(300)
      .setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)),
    body,
  );
  body.applyImpulse({ x: (Math.random() - 0.5) * 0.004, y: 0.004 * Math.random(), z: (Math.random() - 0.5) * 0.004 }, true);
  s.synced.push({ body, object: mesh });
  const splinter = {
    name: 'splinter',
    body,
    mesh,
    onTap: () => {
      sfx.knock(0.3);
      body.applyImpulse({ x: 0, y: 0.002, z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(splinter, e, 0.9, 1.4),
    onPick: () => sfx.knock(0.2),
  };
  s.holdable(splinter, 0.12);
  s.nudgeables.add(splinter);
  mesh.userData.entity = splinter;
  s.pickables.push(mesh);
  s.splinters.push(splinter);
  // keep the pile of debris small
  if (s.splinters.length > 40) {
    const old = s.splinters.shift();
    if (!old.gone) s.removeLoose(old);
  }
}

// ------------------------------------------------------------------ candle

function spawnCandle(s, at) {
  const mesh = makeCandle();
  mesh.scale.setScalar(1.9);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.cylinder(0.075, 0.05).setTranslation(0, 0.075, 0).setDensity(300), { upright: true });
  const flame = mesh.userData.flame;
  const light = new THREE.PointLight(0xffa850, tuning.candle.lightIntensity, tuning.candle.radius * 3.2, 1.5);
  light.position.copy(flame.position).add(new THREE.Vector3(0, 0.01, 0));
  mesh.add(light);
  const candle = {
    name: 'candle',
    kind: 'candle',
    body,
    mesh,
    light,
    gutter: 0,
    moth: null,
    mothIn: tuning.candle.mothAfterSec, // game time
    prevVel: new THREE.Vector3(),
    onTap: () => {
      candle.gutter = 1;
      sfx.tink(0.3);
      const m = body.mass();
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.3 * m, y: 0.4 * m, z: (Math.random() - 0.5) * 0.3 * m }, true);
    },
    onRollMove: (e) => s.nudge(candle, e, 0.9, 1.2),
    onPick: () => (candle.gutter = 0.6),
    onCarry: () => (candle.gutter = Math.max(candle.gutter, 0.3)),
    /** The flame, in world space. */
    flameAt: () => flame.getWorldPosition(new THREE.Vector3()),
    update: (dt, gameDt) => {
      s.impactSound(candle, (v) => {
        sfx.knock(v * 0.4);
        candle.gutter = 1;
      });
      candle.gutter = Math.max(0, candle.gutter - dt * 1.5);
      const flick = 0.85 + 0.15 * Math.sin(s.time * 13) * Math.sin(s.time * 7.3) - 0.4 * candle.gutter * Math.abs(Math.sin(s.time * 30));
      light.intensity = tuning.candle.lightIntensity * flick;
      // the flame dances: stretching and shrinking, leaning, guttering when knocked
      const { outer, inner, halo } = flame.userData;
      const lick = Math.sin(s.time * 17) * Math.sin(s.time * 5.3);
      flame.scale.set(1 + 0.3 * candle.gutter, flick * (1 + 0.15 * lick), 1);
      outer.position.x = Math.sin(s.time * 9) * 0.003 + candle.gutter * Math.sin(s.time * 25) * 0.006;
      inner.position.x = outer.position.x * 0.5;
      outer.material.opacity = 0.85 + 0.15 * lick;
      halo.material.opacity = 0.3 + 0.15 * flick;
      // and now and then a spark goes up
      if (Math.random() < dt * (0.8 + 4 * candle.gutter)) {
        const at = candle.flameAt().add(new THREE.Vector3(0, 0.05, 0));
        s.flames.spawn({
          pos: at,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.08),
          life: 0.5 + Math.random() * 0.4,
          size: 0.008,
          grow: -0.8,
          colors: [new THREE.Color(0xffe0a0), new THREE.Color(0xff5010)],
        });
      }
      // standing on or by straw, it may drop a spark into it
      if (!candle.held && s.fire && Math.random() < gameDt * tuning.candle.sparkChancePerSec) {
        const p = body.translation();
        const a = Math.random() * Math.PI * 2;
        const at = new THREE.Vector3(p.x + Math.cos(a) * 0.05, 0, p.z + Math.sin(a) * 0.05);
        if (s.fire.nearStraw(at, tuning.candle.strawReach)) s.fire.spark(at);
      }
      // a moth comes to the light
      if (!candle.moth) {
        candle.mothIn -= gameDt;
        if (candle.mothIn <= 0) candle.moth = spawnMoth(s, candle);
      } else if (candle.moth.state === 'gone') {
        candle.moth = null;
        candle.mothIn = tuning.candle.mothEverySec;
      } else {
        candle.moth.update(dt);
      }
    },
  };
  s.holdable(candle, 0.15);
  addTarget(s, mesh, candle, 0.035, 0.045);
  s.nudgeables.add(candle);
  return candle;
}

/** Is this point inside a lit candle's circle of light? */
export function litByCandle(s, pos) {
  return s.light ? s.light.candleLit(pos) : false; // candles, and cherubs' gardens
}

/** The living moths, as prey for a hunting beest: { pos, state, kill() }. */
export function moths(s) {
  return (s.wares ?? []).map((w) => w.moth).filter((m) => m && m.state === 'flying');
}

// ------------------------------------------------------------------ moth

function spawnMoth(s, candle) {
  const mesh = makeMoth();
  mesh.scale.setScalar(1.3);
  const start = candle.flameAt().add(new THREE.Vector3(Math.random() < 0.5 ? -1.4 : 1.4, 0.5, -0.6));
  mesh.position.copy(start);
  s.scene.add(mesh);
  const moth = {
    name: 'moth',
    mesh,
    pos: mesh.position,
    vel: new THREE.Vector3(),
    state: 'flying',
    phase: Math.random() * 10,
    flutterIn: 0.5,
    pickPriority: true,
    onTap: () => moth.kill(),
    /** Swatted or snapped up: it drops, a dead moth to eat. */
    kill: () => {
      if (moth.state !== 'flying') return null;
      moth.state = 'gone';
      sfx.swat();
      sfx.buzz(10);
      s.pickables = s.pickables.filter((x) => x !== mesh);
      const p = mesh.position;
      const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setLinearDamping(2));
      s.world.createCollider(RAPIER.ColliderDesc.ball(0.012).setDensity(200).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND)), body);
      mesh.userData.wings.forEach(({ wing, s: side }) => (wing.rotation.x = side * 1.45));
      mesh.rotation.set(Math.PI, 0, 0.3);
      const dead = {
        name: 'dead moth',
        body,
        mesh,
        food: { kind: 'moth', amount: 1 },
        onTap: () => sfx.swat(),
        onPick: () => {},
      };
      s.holdable(dead, 0.12);
      mesh.traverse((o) => (o.userData.entity = dead));
      s.pickables.push(mesh);
      s.synced.push({ body, object: mesh });
      s.foods.add(dead);
      return dead;
    },
    update: (dt) => {
      if (moth.state !== 'flying') return;
      moth.phase += dt;
      const t = moth.phase;
      // spiralling round the flame, never quite settling
      const centre = candle.flameAt();
      const r = 0.07 + 0.04 * Math.sin(t * 0.7);
      const goal = centre.add(new THREE.Vector3(Math.cos(t * 2.4) * r, 0.05 + Math.sin(t * 3.1) * 0.03, Math.sin(t * 2.4) * r * 0.8));
      moth.vel.addScaledVector(goal.sub(moth.pos), dt * 18).multiplyScalar(Math.exp(-dt * 3));
      moth.vel.add(new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08));
      if (moth.vel.length() > 0.9) moth.vel.setLength(0.9);
      moth.pos.addScaledVector(moth.vel, dt);
      mesh.rotation.y = Math.atan2(-moth.vel.z, moth.vel.x);
      for (const { wing, s: side } of mesh.userData.wings) wing.rotation.x = side * (0.3 + 0.9 * Math.abs(Math.sin(t * 22)));
      moth.flutterIn -= dt;
      if (moth.flutterIn <= 0) {
        moth.flutterIn = 0.8 + Math.random() * 1.5;
        sfx.flutter();
      }
    },
  };
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), invisible());
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = moth));
  s.pickables.push(mesh);
  return moth;
}

/** Every frame: the wares that are lying about. */
export function updateWares(s, dt, gameDt) {
  for (const w of s.wares ?? []) if (!w.gone) w.update(dt, gameDt);
}
