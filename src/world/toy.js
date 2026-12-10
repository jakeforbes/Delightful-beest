// The merchant's ball (one of his first visit's wares), and the rat inside it. See 5.7b (the ball)
// in docs/design.md.
//
// A leather ball, a toy: lying near, the beest goes and knocks it about with its beak, which makes
// it happy. Burn it (in a blaze in the straw, or held in the candle's flame) and it splits open:
// inside is a rat, which comes out and follows the beest about as its pet. While it has it, the
// beest is content (a kind one more so). Poke the rat too often and it dies; a savage beest may
// turn on it and kill it. Dead, it's food (mammal traits), and the beest is melancholy a while.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBall, makeRat } from './models.js';
import { baggable } from './bag.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

// ------------------------------------------------------------------ the ball

/** The ball, dropped into the box. Returns it (a ware). */
export function spawnBall(s, at) {
  const mesh = makeBall();
  const size = tuning.ball.size;
  mesh.scale.setScalar(size);
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(0.4).setAngularDamping(0.6));
  s.world.createCollider(RAPIER.ColliderDesc.ball(0.03 * size).setDensity(200 / (size * size)).setFriction(0.8).setRestitution(0.55).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  const ball = {
    name: 'ball',
    kind: 'ball',
    body,
    mesh,
    burning: 0, // game time in flame
    prevVel: new THREE.Vector3(),
    onTap: () => {
      sfx.knock(0.3);
      const m = body.mass();
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.4 * m, y: 0.9 * m, z: (Math.random() - 0.5) * 0.4 * m }, true);
    },
    onRollMove: (e) => s.nudge(ball, e, 1, 1.8),
    update: (dt, gameDt) => {
      s.impactSound(ball, (v) => sfx.knock(0.25 * v));
      // in flame: it scorches, smokes, and bursts open
      const p = body.translation();
      const at = new THREE.Vector3(p.x, p.y, p.z);
      if (ball.burnNow || (!ball.held && inFlame(s, at))) {
        ball.burning += gameDt;
        mesh.userData.ball.material.color.setRGB(1 - 0.6 * Math.min(1, ball.burning / tuning.ball.burnSec), 1 - 0.7 * Math.min(1, ball.burning / tuning.ball.burnSec), 1 - 0.7 * Math.min(1, ball.burning / tuning.ball.burnSec));
        if (Math.random() < dt * 6) s.smoke?.spawn({ pos: at.clone().add(new THREE.Vector3(0, 0.03, 0)), vel: new THREE.Vector3(0, 0.15, 0), life: 1, size: 0.03, grow: 1, colors: [new THREE.Color(0x3a3430), new THREE.Color(0x1a1816)], opacity: 0.6 });
        if (ball.burning >= tuning.ball.burnSec) burstBall(s, ball);
      }
    },
  };
  s.holdable(ball, 0.12);
  baggable(ball, 'ball');
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = ball));
  s.pickables.push(mesh);
  s.nudgeables.add(ball);
  return ball;
}

/** Is this point in flame: a blaze in the straw, or a lit candle's flame? */
export function inFlame(s, at) {
  for (const b of s.fire?.blazes ?? []) if (Math.hypot(at.x - b.pos.x, at.z - b.pos.z) < (b.radius ?? 0.1) + 0.03) return true;
  for (const w of s.wares ?? []) if (w.kind === 'candle' && !w.gone && !w.stowed && w.flameAt().distanceTo(at) < 0.06) return true;
  return false;
}

/** Burnt open: a crack, smoke, and the rat inside comes out. */
function burstBall(s, ball) {
  const p = ball.body.translation();
  const at = new THREE.Vector3(p.x, 0, p.z);
  s.removeLoose(ball);
  s.wares = s.wares.filter((w) => w !== ball);
  sfx.crack(1);
  sfx.squeak();
  s.dustPuff(at.clone().setY(s.groundHeight(at.x, at.z) + 0.02), false, 8);
  s.pet = new Pet(s, at);
}

/**
 * When it thinks what to do next: the ball lying near, it goes and knocks it about. Returns true
 * if so. A knock makes it a little happier.
 */
export function ballHop(s, b) {
  const cfg = tuning.ball;
  if (b.tended || b.belly.hungry) return false;
  const ball = (s.wares ?? []).find((w) => w.kind === 'ball' && !w.gone && !w.held && !w.stowed);
  if (!ball) return false;
  const p = ball.body.translation();
  const to = new THREE.Vector3(p.x, 0, p.z);
  const dir = to.clone().sub(b.pos).setY(0);
  const d = dir.length();
  if (d > cfg.playReach || Math.hypot(p.x, p.z) > s.lightRadius || Math.random() > cfg.playChance) return false;
  if (d > 0.08) {
    b.startHop(b.pos.clone().add(dir.clone().setLength(Math.min(0.18, d - 0.05))));
    return true;
  }
  // a knock with its beak: off it rolls, and it bounces after it, chirping
  b.heading = Math.atan2(-dir.z, dir.x);
  b.peck = 1;
  b.squash = Math.max(b.squash, 0.6);
  const m = ball.body.mass();
  const push = dir.normalize().multiplyScalar(cfg.push * m);
  ball.body.applyImpulse({ x: push.x, y: 0.25 * m, z: push.z }, true);
  b.temper = Math.max(-1, b.temper - cfg.soothes);
  sfx.knock(0.4);
  if (Math.random() < 0.6) sfx.chirp(0.6);
  b.hopIn = 0.3;
  return true;
}

// ------------------------------------------------------------------ the rat

/** A dead rat lying on its back at `at`: a loose thing to eat (mammal traits). Returns it. */
export function spawnDeadRat(s, at) {
  const mesh = makeRat(7);
  mesh.scale.setScalar(1.4);
  const inner = mesh;
  const holder = new THREE.Group();
  inner.rotation.x = Math.PI; // (on its back)
  inner.position.y = 0.04;
  holder.add(inner);
  holder.position.copy(at);
  s.scene.add(holder);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1).setAngularDamping(2));
  s.world.createCollider(RAPIER.ColliderDesc.cuboid(0.035, 0.015, 0.02).setTranslation(0, 0.015, 0).setDensity(500).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  holder.add(target);
  const dead = {
    name: 'dead rat',
    body,
    mesh: holder,
    prevVel: new THREE.Vector3(),
    food: { kind: 'rat', amount: 1 },
    onTap: () => sfx.squelch(0.2),
    onRollMove: (e) => s.nudge(dead, e, 0.9, 1),
    afterEaten: () => s.beest?.becomeMammal(),
  };
  s.holdable(dead, 0.12);
  holder.traverse((o) => (o.userData.entity = dead));
  s.pickables.push(holder);
  s.synced.push({ body, object: holder });
  s.nudgeables.add(dead);
  s.foods.add(dead);
  return dead;
}


export class Pet {
  /** @param {import('./session.js').Session} s */
  constructor(s, at) {
    this.s = s;
    this.mesh = makeRat(Math.floor(Math.random() * 1e6));
    this.mesh.scale.setScalar(1.4);
    this.pos = at.clone();
    this.pos.y = s.groundHeight(at.x, at.z);
    this.heading = Math.random() * Math.PI * 2;
    this.mesh.position.copy(this.pos);
    s.scene.add(this.mesh);
    this.t = 0;
    this.pokes = 0;
    this.lastPoke = -99;
    this.alive = true;
    this.hop = 0;
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.03;
    this.mesh.add(target);
    this.entity = { name: 'rat (its pet)', pickPriority: true, onTap: () => this.poked() };
    this.mesh.traverse((o) => (o.userData.entity = this.entity));
    s.pickables.push(this.mesh);
  }

  /** Tapped: it squeaks and jumps; too many, too quick, and it dies. */
  poked() {
    if (!this.alive) return;
    const cfg = tuning.pet;
    if (this.s.time - this.lastPoke > cfg.quickSec) this.pokes = 0;
    this.lastPoke = this.s.time;
    this.pokes++;
    this.hop = 1;
    sfx.squeak();
    if (this.pokes >= cfg.pokesToKill) this.die('poked');
  }

  /** Dead: it lies on its back, food; the beest is melancholy. */
  die(how) {
    if (!this.alive) return;
    const s = this.s;
    this.alive = false;
    this.how = how;
    sfx.squeak();
    s.afterDelay(0.2, () => sfx.squeak());
    s.pickables = s.pickables.filter((x) => x !== this.mesh);
    this.mesh.removeFromParent();
    spawnDeadRat(s, this.pos.clone().setY(this.pos.y + 0.05)); // its body, a loose thing to eat
    // the beest grieves
    const b = s.beest;
    if (b && b.state !== 'dead') {
      b.melancholy = tuning.pet.griefSec;
      s.afterDelay(1, () => b.state !== 'dead' && sfx.longSigh(0.8));
    }
  }

  update(realDt, gameDt) {
    if (!this.alive) return;
    const s = this.s;
    const cfg = tuning.pet;
    const b = s.beest;
    this.t += realDt;
    this.hop = Math.max(0, this.hop - realDt * 3);
    let moving = false;
    if (b && !['dead', 'taken'].includes(b.state) && !this.transfixed) {
      // it keeps near the beest: scurrying up when it falls behind, sniffing about when it's there
      const to = b.pos.clone().sub(this.pos).setY(0);
      const d = to.length();
      if (d > cfg.keep[1]) {
        moving = true;
        this.heading = Math.atan2(-to.z, to.x);
        this.pos.addScaledVector(to.normalize(), Math.min(d - cfg.keep[0], cfg.speed * realDt));
      } else if (Math.random() < realDt * 0.5) this.heading += (Math.random() - 0.5) * 2;
      // a content beest, with its pet by it
      const kind = b.temper < 0;
      b.temper = Math.max(-1, b.temper - cfg.soothesPerSec * (kind ? cfg.kindTimes : 1) * gameDt);
      // a savage one may turn on it
      const tc = tuning.temper;
      const fierce = b.temper > tc.fierceAbove || ((b.evolved?.bestial || ['burn', 'peck', 'tongue', 'grab'].includes(b.evolved2?.fights)) && b.temper > tc.docileBelow);
      if (fierce && d < 0.2 && !b.tended && Math.random() < cfg.savageKillPerSec * gameDt) {
        b.heading = Math.atan2(-(this.pos.z - b.pos.z), this.pos.x - b.pos.x);
        b.peck = 1;
        b.snapJaw = 1;
        sfx.snap();
        this.die('killed by the beest');
        return;
      }
    }
    // (over the box's standing walls, as the skeletons go: up and over)
    const ground = s.horde?.footHeight(this.pos.x, this.pos.z) ?? s.groundHeight(this.pos.x, this.pos.z);
    this.pos.y += (ground - this.pos.y) * Math.min(1, realDt * 8);
    const m = this.mesh;
    m.position.copy(this.pos);
    m.position.y += 0.03 * Math.sin(Math.PI * this.hop) + (moving ? Math.abs(Math.sin(this.t * 22)) * 0.004 : 0);
    let turn = this.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, realDt * 8);
    const p = m.userData;
    p.head.rotation.z = moving ? 0 : 0.15 * Math.sin(this.t * 7) * Math.max(0, Math.sin(this.t * 1.3)); // (sniffing)
    for (const [i, seg] of p.tail.entries()) seg.rotation.y = Math.sin(this.t * (moving ? 10 : 3) - i) * 0.35;
    for (const [i, leg] of p.legs.entries()) leg.rotation.z = moving ? Math.sin(this.t * 30 + i * Math.PI) * 0.6 : 0;
    if (Math.random() < realDt * 0.15) sfx.squeak();
  }

  meters() {
    return { pet: this.alive ? `a rat${this.pokes ? `, poked ${this.pokes}/${tuning.pet.pokesToKill}` : ''}` : `dead (${this.how})` };
  }
}
