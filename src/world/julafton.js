// A Delightful Julafton (5.J in docs/design.md): the Christmas gift, a festive toy with no fail
// state. Bosch brings the box; in it, a bell, not an egg. Rung, it echoes, and the walls of the box
// fall away and crumble. Skeletons in Santa hats come (a tap only jostles them: they rattle), snow
// falls, fir trees grow out of it, the minstrel comes playing Staffan on his tuba, the skeletons
// dance and throw snowballs; then the fruit seller, crowned with candles as Lucia, wishes you a
// merry Christmas, stays, and cherubs and an angel come for the Lucia song. Then it all goes on.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeSkeleton, makeOwlMerchant, makeCherub, dressInSkin, makeHellhound, makeUnicorn, makeGiantCat, makeFrog, makeCow, makeRat } from './models.js';
import { SkeletonHorde } from './skeletons.js';
import { Particles } from './effects.js';
import { puffTexture } from '../render/textures.js';
import { spawnBell } from './wares.js';
import { TextBox } from '../ui/overlay.js';
import { LUCIA_LINES } from '../stages/text.js';

const rand = ([a, b]) => a + Math.random() * (b - a);
const ease = (k) => k * k * (3 - 2 * k);
const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

// ------------------------------------------------------------------ models

/** A Santa hat: a red cone flopped over, a white fur brim, a bobble. About 0.08 tall. */
function makeSantaHat() {
  const red = new THREE.MeshLambertMaterial({ color: 0xb01818, flatShading: true });
  const fur = new THREE.MeshLambertMaterial({ color: 0xf2eee6, flatShading: true });
  const g = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 5, 10), fur);
  brim.rotation.x = Math.PI / 2;
  g.add(brim);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.075, 8, 2), red);
  cone.position.y = 0.035;
  cone.rotation.z = -0.35; // (flopped)
  g.add(cone);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), fur);
  bob.position.set(0.03, 0.065, 0);
  g.add(bob);
  g.userData.bob = bob;
  return g;
}

/** A fir: three tiers of dark green, each with snow on its shoulders, on a stub of trunk. 1 tall. */
function makeFir(seed) {
  const green = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x1f4a2a).offsetHSL((seed % 7) * 0.006, 0, (seed % 5) * 0.01), flatShading: true });
  const snow = new THREE.MeshLambertMaterial({ color: 0xf4f6fa, flatShading: true });
  const bark = new THREE.MeshLambertMaterial({ color: 0x4a2e1a, flatShading: true });
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6), bark);
  trunk.position.y = 0.1;
  g.add(trunk);
  const tiers = [];
  for (let i = 0; i < 3; i++) {
    const r = 0.36 - i * 0.09;
    const h = 0.42 - i * 0.06;
    const y = 0.18 + i * 0.24;
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8, 1), green);
    tier.position.y = y + h / 2;
    tier.rotation.y = i * 0.4;
    g.add(tier);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.42, 8, 1), snow);
    cap.position.y = y + h - h * 0.2;
    cap.rotation.y = i * 0.4;
    g.add(cap);
    tiers.push(tier);
  }
  g.userData.tiers = tiers;
  return g;
}

/**
 * A Lucia crown, to sit on a head `r` across: a wreath of lingonberry leaves and seven white
 * candles, lit. userData.flames (to flicker).
 */
function makeLuciaCrown(r) {
  const leaf = new THREE.MeshLambertMaterial({ color: 0x2f6a2a, flatShading: true });
  const berry = new THREE.MeshLambertMaterial({ color: 0xc01828 });
  const wax = new THREE.MeshLambertMaterial({ color: 0xf6f2e4, emissive: new THREE.Color(0x2a2418) });
  const fire = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  const g = new THREE.Group();
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.16, 5, 14), leaf);
  wreath.rotation.x = Math.PI / 2;
  g.add(wreath);
  const flames = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 4, 3), berry);
    b.position.set(Math.cos(a) * r * 1.12, r * 0.05, Math.sin(a) * r * 1.12);
    g.add(b);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.09, r * 0.09, r * 0.9, 6), wax);
    c.position.set(Math.cos(a) * r, r * 0.45, Math.sin(a) * r);
    g.add(c);
    const f = new THREE.Mesh(new THREE.ConeGeometry(r * 0.08, r * 0.3, 5), fire);
    f.position.set(c.position.x, r * 1.05, c.position.z);
    g.add(f);
    flames.push(f);
  }
  const light = new THREE.PointLight(0xffc070, 1.2, r * 14, 1.5);
  light.position.y = r * 1.4;
  g.add(light);
  g.userData = { flames, light };
  return g;
}

/** Sit `thing` on top of `part` (a part of `root`, which stands at the origin, unscaled). */
function crownOf(root, part, thing, lift = 0) {
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(part);
  const top = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y + lift, (bb.min.z + bb.max.z) / 2);
  part.worldToLocal(top);
  thing.position.copy(top);
  part.add(thing);
  return bb;
}

/** A soft round snowdrift texture: white, its edge fading out. */
function driftTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.75, 'rgba(250,252,255,0.95)');
  r.addColorStop(1, 'rgba(240,245,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  // (a little unevenness: drifts)
  for (let i = 0; i < 200; i++) {
    g.fillStyle = `rgba(200,210,230,${Math.random() * 0.12})`;
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 6, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

/** A round soft flake. */
function flakeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 16, 16);
  return new THREE.CanvasTexture(c);
}

// ------------------------------------------------------------------ the julafton

// ------------------------------------------------------------------ the rest of the cast (5.J)

/** In the order they come, after the fruit seller's said his piece. */
const CAST = ['mouse', 'hellhound', 'unicorn', 'Adam', 'cat', 'Eve', 'frog', 'cow'];

/**
 * The beasts of the cast: how each is made and dressed, its size (as in the main game), how fast it
 * walks, how its hind legs rest, the height of its chest (for snowballs), its voice. All facing +x.
 */
const BEASTS = {
  hellhound: {
    make: () => makeHellhound('grey', 11),
    dress: (mesh, p) => {
      // calm yellow eyes, hackles down, and a Santa hat between its ears
      p.eyes.color?.set(0xd8c860);
      if (p.hackles) p.hackles.visible = false;
      const hat = makeSantaHat();
      hat.scale.setScalar(1.3);
      crownOf(mesh, p.head, hat, -0.015);
      hat.rotation.z = 0.3;
    },
    size: 1.3,
    speed: 0.22,
    backHip: -0.35,
    backKnee: 0.55,
    chest: 0.2,
    reach: 0.16,
    sound: (k = 1) => sfx.howl(0.35 * k),
  },
  unicorn: {
    make: () => makeUnicorn(),
    size: 1.25,
    speed: 0.2,
    backHip: -0.1,
    backKnee: 0.15,
    chest: 0.3,
    reach: 0.18,
    sound: (k = 1) => sfx.whinny(0.6 * k),
  },
  cat: {
    make: () => makeGiantCat(13),
    dress: (mesh, p) => (p.rat.visible = false),
    size: 1.4,
    speed: 0.18,
    backHip: 0,
    backKnee: 0,
    chest: 0.15,
    reach: 0.15,
    sound: (k = 1) => sfx.purr(0.8 * k),
  },
  frog: {
    make: () => makeFrog(9),
    size: 1.6,
    chest: 0.1,
    reach: 0.12,
    sound: () => sfx.croak(),
  },
  // the beest's pet mouse (the rat that was in the ball: toy.js), a Santa hat on it
  mouse: {
    make: () => makeRat(7),
    dress: (mesh, p) => {
      const hat = makeSantaHat();
      hat.scale.setScalar(0.55);
      crownOf(mesh, p.head, hat, -0.006);
      hat.rotation.z = 0.4;
    },
    size: 1.4,
    speed: 0.3,
    scurry: true, // (its legs are plain little sticks: legs[])
    chest: 0.04,
    reach: 0.07,
    sound: (k = 1) => sfx.chirp?.(0.6 * k),
  },
  cow: {
    make: () => makeCow(17),
    // (well fed for Christmas: no lean year this)
    dress: (mesh, p) => p.body.scale.set(p.body.scale.x, p.body.scale.y * 1.15, p.body.scale.z * 1.6),
    size: 1.0,
    speed: 0.12,
    backHip: 0,
    backKnee: 0,
    chest: 0.22,
    reach: 0.18,
    sound: (k = 1) => sfx.moo(0.7 * k),
  },
};

export class Julafton {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.phase = 'box'; // box | bell | echo | walls | crumble | revels
    this.t = 0; // game time in this phase
    this.clock = 0; // game time since the bell first rang
    this.skeletons = [];
    this.balls = [];
    this.firs = [];
    this.cherubs = [];
    this.beasts = []; // the hellhound, unicorn, garden cat, frog and cow (5.J)
    this.owl = null;
    this.angel = null;
    this.bell = null;
    this.snow = null;
    this.events = []; // { at (clock), fn, done }
    this.tuneIn = Infinity;
    this.nextTune = 'staffan';
    this.ballIn = rand(tuning.julafton.snowballEverySec);
    this.puffs = new Particles(session.scene, puffTexture(), { max: 140 });
    // (the skeletons' own posing, borrowed: skeletons.js)
    this.poser = { s: session, pose: SkeletonHorde.prototype.pose };
  }

  // ---------------------------------------------------------------- the box

  /** The gift: a bell lying in the straw where the egg would be (and no egg). */
  giftBell() {
    const s = this.s;
    if (this.bell) return;
    if (s.egg && !s.egg.gone) s.vanishLoose(s.egg);
    this.bell = true; // (on its way)
    // (a moment after a new world's made, once the play space's edges have moved out to their
    // places: put in at once, they'd sweep it away)
    s.afterDelay(0.15, () => {
      this.bell = spawnBell(s, new THREE.Vector3(0, 0.36, 0)); // (dropped into the straw from just under the lid)
      this.bell.pickPriority = true;
    });
  }

  /** The box is open (the julafton stage): the bell waits to be rung. */
  begin() {
    if (this.phase === 'box') this.setPhase('bell');
  }

  setPhase(p) {
    this.phase = p;
    this.t = 0;
  }

  /** The bell rang (a tap, or jiggled): the first time, its echo, and then the walls go. */
  rang(bell, strength) {
    if (this.phase !== 'bell') return;
    this.setPhase('echo');
    sfx.bellEcho(Math.max(0.6, strength));
  }

  /** Every wall still standing falls, one after another. */
  dropWalls() {
    const s = this.s;
    const order = ['front', 'left', 'right', 'back'].filter((k) => s.walls[k] && !s.walls[k].fallen && !s.walls[k].fall);
    order.forEach((k, i) => s.afterDelay(i * tuning.julafton.wallGapSec, () => !s.walls[k].fall && !s.walls[k].fallen && s.dropWall(s.walls[k], 0.08, 0.6)));
  }

  /** The fallen walls (and the lid) crumble away into the ground in a cloud of dust. */
  crumble() {
    const s = this.s;
    const cfg = tuning.julafton;
    sfx.crumble(1);
    const parts = Object.values(s.walls).map((w) => ({ mesh: w.mesh, body: w.body, kinematic: true }));
    if (s.lid) parts.push({ mesh: s.lid.mesh, body: s.lid.body, kinematic: false });
    for (const p of parts) {
      p.from = p.mesh.position.clone();
      p.scale = p.mesh.scale.clone();
      if (!p.kinematic) {
        // (the lid: out of the physics, it just sinks)
        p.body.setEnabled(false);
        s.synced = s.synced.filter((x) => x.body !== p.body);
      }
    }
    this.pickablesOff(parts.map((p) => p.mesh));
    let t = 0;
    s.animations.push((realDt) => {
      t += realDt;
      const k = Math.min(1, t / cfg.crumbleSec);
      for (const p of parts) {
        p.mesh.position.set(p.from.x + Math.sin(t * 60) * 0.004 * (1 - k), p.from.y - 0.12 * k * k, p.from.z);
        p.mesh.scale.set(p.scale.x * (1 - 0.6 * k), p.scale.y * (1 - k * 0.98), p.scale.z * (1 - 0.6 * k));
        if (Math.random() < realDt * 14 * (1 - k)) {
          const at = p.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.03, (Math.random() - 0.5) * 0.6));
          this.puff(at, [0x8a6a4a, 0x5a4230], 0.12);
        }
      }
      if (k < 1) return true;
      for (const p of parts) {
        p.mesh.visible = false;
        if (p.kinematic) p.body.setNextKinematicTranslation({ x: p.from.x, y: -20, z: p.from.z });
      }
      return false;
    });
  }

  /** These meshes no longer catch taps. */
  pickablesOff(meshes) {
    const s = this.s;
    s.pickables = s.pickables.filter((m) => !meshes.includes(m));
  }

  // ---------------------------------------------------------------- the revels

  /** A skeleton in a Santa hat walks in out of the dark to a spot round the box. */
  bringSkeleton(who = null) {
    const s = this.s;
    const cfg = tuning.julafton;
    const mesh = makeSkeleton();
    let hat;
    if (who) {
      // Adam, or Eve: the naked folk's skin, and hair (as in Eden: eden.js), no hat
      dressInSkin(mesh, who === 'Adam' ? 31 : 47);
      hat = new THREE.Group();
      const hairMat = new THREE.MeshLambertMaterial({ color: who === 'Adam' ? 0x3a2414 : 0x8a5a2a });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      cap.position.y = 0.012;
      mesh.userData.skull.add(cap);
      if (who === 'Eve') {
        const fall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.02), hairMat);
        fall.position.set(-0.02, -0.05, 0);
        mesh.userData.skull.add(fall);
      }
      const bob = new THREE.Object3D();
      hat.add(bob);
      hat.userData.bob = bob;
    } else {
      hat = makeSantaHat();
      crownOf(mesh, mesh.userData.skull, hat, -0.012);
      hat.rotation.z = (Math.random() - 0.5) * 0.4;
    }
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), invisible());
    target.scale.set(1, 1.9, 1);
    target.position.y = 0.21;
    mesh.add(target);
    s.scene.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 1.2;
    const sk = {
      id: this.skeletons.length + 1,
      name: who ?? 'skeleton',
      skinned: !!who,
      mesh,
      parts: { ...mesh.userData },
      hat,
      pos: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8),
      goal: this.spot(),
      heading: 0,
      phase: Math.random() * 10,
      t: 0,
      state: 'walk', // walk | stand | dance | throw
      dancing: 0,
      swing: 0,
      hop: 0,
      wanderIn: rand(cfg.wanderEverySec),
      pickPriority: true,
      onTap: () => this.jostle(sk),
    };
    mesh.traverse((o) => (o.userData.entity = sk));
    s.pickables.push(mesh);
    this.skeletons.push(sk);
    if (who) sfx.sigh();
    else if (this.skeletons.length === 1) sfx.jingle(1);
    else if (Math.random() < 0.4) sfx.jingle(0.5);
    return sk;
  }

  /** A free spot in the ring round the box, not in front of the view. */
  spot() {
    const cfg = tuning.julafton;
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = cfg.ringFrom + Math.random() * (cfg.ringTo - cfg.ringFrom);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.75);
      if (p.z > 0.5 && Math.abs(p.x) < 0.5) continue; // (not right between the view and the box)
      if (this.skeletons.some((o) => o.goal && o.goal.distanceTo(p) < 0.3)) continue;
      return p;
    }
    return new THREE.Vector3((Math.random() - 0.5) * 2.4, 0, -1.2);
  }

  /** A tap: it can't be broken, it just jostles and rattles (and now and then throws a snowball). */
  jostle(sk) {
    sk.jolt = 1;
    sk.hop = 1;
    if (sk.skinned) sfx.sigh();
    else sfx.rattle(0.9);
    if (Math.random() < tuning.julafton.tapThrowChance) this.s.afterDelay(0.4, () => this.throwFrom(sk));
  }

  /** A skeleton throws a snowball at another (or at the minstrel, or the fruit seller). */
  throwFrom(sk, at = null) {
    if (!sk || sk.state === 'walk' || sk.swing > 0) return;
    const marks = [...this.skeletons.filter((o) => o !== sk && o.state !== 'walk')];
    if (this.owl && Math.random() < 0.15) marks.push(this.owl);
    if (Math.random() < 0.2) marks.push(...this.beasts.filter((b) => b.state !== 'walk' && !b.hopT));
    const mark = at ?? marks[Math.floor(Math.random() * marks.length)];
    if (!mark) return;
    sk.state = 'throw';
    sk.swing = 1;
    sk.mark = mark;
    sk.heading = Math.atan2(-(mark.pos.z - sk.pos.z), mark.pos.x - sk.pos.x);
  }

  /** Let the snowball go, from its hand, toward what it threw at. */
  letFly(sk) {
    const s = this.s;
    const mark = sk.mark;
    sk.mark = null;
    if (!mark) return;
    const hand = sk.parts.elbows[1].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.04, 0));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshLambertMaterial({ color: 0xf4f6fa, emissive: new THREE.Color(0x303438) }));
    ball.position.copy(hand);
    s.scene.add(ball);
    const to = mark.pos.clone().setY((mark.chest ?? 0.24) + (mark.mesh?.position.y ?? 0) - mark.pos.y);
    this.balls.push({ mesh: ball, from: hand, to, t: 0, by: sk, mark });
    sfx.whoosh(0.8);
  }

  updateBalls(realDt) {
    const sec = tuning.julafton.snowballSec;
    this.balls = this.balls.filter((b) => {
      b.t += realDt;
      const k = Math.min(1, b.t / sec);
      b.mesh.position.lerpVectors(b.from, b.to, k);
      b.mesh.position.y += Math.sin(Math.PI * k) * 0.35;
      if (k < 1) return true;
      b.mesh.removeFromParent();
      this.puff(b.to, [0xffffff, 0xdfe8f4], 0.1, 6);
      sfx.splat(0.8);
      const m = b.mark;
      m.jolt = 1;
      if (m.hop !== undefined) m.hop = 0.6;
      if (m === this.owl) {
        this.owl.ruffle = 1;
        sfx.hoot(1, 0.5);
      }
      // (one hit may throw one back)
      if (this.skeletons.includes(m) && Math.random() < tuning.julafton.throwBackChance) this.s.afterDelay(0.6 + Math.random() * 0.6, () => this.throwFrom(m, b.by));
      return false;
    });
  }

  /** A little cloud: snow, or dust. */
  puff(at, colors, size = 0.08, n = 1) {
    for (let i = 0; i < n; i++) {
      this.puffs.spawn({
        pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.06)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.1 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3),
        life: 0.8 + Math.random() * 0.5,
        size,
        grow: 1.2,
        colors: colors.map((c) => new THREE.Color(c)),
        opacity: 0.8,
      });
    }
  }

  updateSkeletons(realDt, gameDt) {
    const cfg = tuning.julafton;
    const bandOn = (this.s.band?.playing ?? 0) > 0;
    for (const sk of this.skeletons) {
      sk.t += realDt;
      sk.phase += realDt;
      sk.hop = Math.max(0, sk.hop - realDt * 3);
      let speed = 0;
      let mood = 'pause';
      if (sk.state === 'walk') {
        const to = sk.goal.clone().sub(sk.pos).setY(0);
        const d = to.length();
        if (d > 0.03) {
          speed = cfg.walkSpeed;
          sk.heading = Math.atan2(-to.z, to.x);
          sk.pos.addScaledVector(to.normalize(), Math.min(d, speed * realDt));
          mood = 'creep';
        } else sk.state = 'stand';
      } else if (sk.state === 'throw') {
        mood = 'strike';
        const was = sk.swing;
        sk.swing = Math.max(0, sk.swing - realDt * 2.2);
        if (was > 0.45 && sk.swing <= 0.45) this.letFly(sk);
        if (sk.swing <= 0) sk.state = 'stand';
      } else {
        // standing about: turned to the middle of things; dancing while there's a tune
        if (bandOn && sk.dancing > 0) {
          sk.dancing -= realDt;
          mood = 'dance';
          sk.heading += realDt * 2.4 * (sk.id % 2 ? 1 : -1);
        } else {
          sk.dancing = 0;
          const look = (this.owl?.pos ?? new THREE.Vector3()).clone().sub(sk.pos);
          sk.heading = Math.atan2(-look.z, look.x);
          sk.wanderIn -= gameDt;
          if (sk.wanderIn <= 0 && !bandOn) {
            sk.wanderIn = rand(cfg.wanderEverySec);
            sk.goal = this.spot();
            sk.state = 'walk';
          }
        }
      }
      sk.pos.y = this.s.groundHeight(sk.pos.x, sk.pos.z);
      this.poser.pose(sk, realDt, speed, mood);
      sk.mesh.position.y += 0.05 * Math.sin(Math.PI * sk.hop);
      sk.hat.userData.bob.position.x = 0.03 + Math.sin(sk.phase * 5) * 0.004 * (mood === 'dance' ? 3 : 1);
    }
    this.updateBalls(realDt);
    // now and then, a snowball
    if (this.skeletons.filter((sk) => sk.state === 'stand').length >= 2) {
      this.ballIn -= gameDt;
      if (this.ballIn <= 0 && !(this.everyone > 0)) {
        this.ballIn = rand(cfg.snowballEverySec);
        const free = this.skeletons.filter((sk) => sk.state === 'stand' && !(sk.dancing > 0));
        if (free.length) this.throwFrom(free[Math.floor(Math.random() * free.length)]);
      }
    }
  }

  /** The tune's begun: some of the skeletons dance. */
  danceTo(dur, everyone = false) {
    this.everyone = everyone ? dur : 0;
    for (const sk of this.skeletons) {
      if (everyone) {
        // (to Midnatt råder, everyone: those walking stop where they are, those throwing finish first)
        if (sk.state === 'walk') sk.state = 'stand';
        if (sk.state === 'stand' || sk.state === 'throw') sk.dancing = dur;
      } else if (sk.state === 'stand' && Math.random() < tuning.julafton.danceChance) sk.dancing = dur;
    }
    if (everyone) for (const b of this.beasts) if (b.state === 'walk' && b.kind !== 'frog') b.state = 'stand';
  }

  // ---------------------------------------------------------------- snow

  startSnow() {
    const s = this.s;
    const cfg = tuning.julafton;
    const n = cfg.flakes;
    const pos = new Float32Array(n * 3);
    this.flakes = [];
    for (let i = 0; i < n; i++) {
      const f = { x: (Math.random() - 0.5) * 9, y: Math.random() * 4, z: (Math.random() - 0.5) * 7, ph: Math.random() * 10, v: 0.7 + Math.random() * 0.6 };
      this.flakes.push(f);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.035, map: flakeTexture(), transparent: true, opacity: 0, depthWrite: false, color: 0xffffff });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    s.scene.add(pts);
    this.snow = { pts, pos, t: 0 };
    // the ground whitening under it
    const drift = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 40),
      new THREE.MeshLambertMaterial({ map: driftTexture(), transparent: true, opacity: 0, depthWrite: false, color: 0xeef2fa }),
    );
    drift.rotation.x = -Math.PI / 2;
    drift.position.y = 0.004;
    drift.renderOrder = 1;
    s.scene.add(drift);
    this.drift = drift;
  }

  updateSnow(realDt, gameDt) {
    const sn = this.snow;
    if (!sn) return;
    const cfg = tuning.julafton;
    sn.t += gameDt;
    sn.pts.material.opacity = Math.min(0.95, sn.t / 3);
    this.drift.material.opacity = Math.min(0.92, sn.t / cfg.whitenSec);
    const p = sn.pos;
    const time = this.s.time;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y -= cfg.snowFallSpeed * f.v * realDt;
      if (f.y < 0) {
        f.y += 4;
        f.x = (Math.random() - 0.5) * 9;
        f.z = (Math.random() - 0.5) * 7;
      }
      p[i * 3] = f.x + Math.sin(time * 0.8 + f.ph) * 0.12;
      p[i * 3 + 1] = f.y;
      p[i * 3 + 2] = f.z + Math.cos(time * 0.6 + f.ph) * 0.08;
    }
    sn.pts.geometry.attributes.position.needsUpdate = true;
    // the box's straw (and the floor) whitening a little too
  }

  // ---------------------------------------------------------------- firs

  growFir() {
    const s = this.s;
    const cfg = tuning.julafton;
    let at = null;
    for (let tries = 0; tries < 40 && !at; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(cfg.firRing);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
      if (p.z > 0.6 && Math.abs(p.x) < 1.3) continue; // (not between the view and the box)
      if (this.firs.some((f) => f.pos.distanceTo(p) < 0.55)) continue;
      at = p;
    }
    if (!at) return;
    const mesh = makeFir(this.firs.length * 7 + 3);
    const size = 0.75 + Math.random() * 0.55;
    mesh.position.copy(at);
    mesh.scale.setScalar(0.001);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 1, 6), invisible());
    target.position.y = 0.5;
    mesh.add(target);
    const fir = {
      name: 'fir',
      mesh,
      pos: at,
      size,
      grow: 0,
      shake: 0,
      onTap: () => {
        fir.shake = 1;
        sfx.rustle(0.8);
        this.puff(at.clone().setY(size * 0.6), [0xffffff, 0xe8eef8], 0.12, 5);
      },
    };
    mesh.traverse((o) => (o.userData.entity = fir));
    s.pickables.push(mesh);
    this.firs.push(fir);
    this.puff(at.clone().setY(0.05), [0xffffff, 0xe0e8f4], 0.12, 4);
    sfx.rustle(0.5);
  }

  updateFirs(realDt) {
    const sec = tuning.julafton.firGrowSec;
    for (const f of this.firs) {
      if (f.grow < 1) {
        f.grow = Math.min(1, f.grow + realDt / sec);
        const k = f.grow;
        // up out of the snow, overshooting a little, settling
        const up = ease(k) + Math.sin(Math.PI * k) * 0.12;
        f.mesh.scale.set(f.size * Math.max(0.05, ease(Math.min(1, k * 1.3))), f.size * Math.max(0.001, up), f.size * Math.max(0.05, ease(Math.min(1, k * 1.3))));
      }
      f.shake = Math.max(0, f.shake - realDt * 2);
      f.mesh.rotation.z = Math.sin(this.s.time * 30) * 0.05 * f.shake + (this.everyone > 0 && f.grow >= 1 ? Math.sin(this.s.time * 3.9 + f.pos.x) * 0.06 : 0);
    }
  }

  // ---------------------------------------------------------------- the minstrel and the tunes

  bringMinstrel() {
    const s = this.s;
    s.minstrelStays = true;
    s.minstrel.join();
    // (in from just past the edge of the light, not from far out: he's slow on his feet)
    const m = s.minstrel.m;
    m.pos.copy(m.post).add(m.post.clone().setY(0).setLength(0.9));
    this.tuneIn = 0; // (he strikes up as soon as he's there)
  }

  updateTunes(gameDt) {
    const s = this.s;
    const m = s.minstrel?.m;
    if (!m || m.state === 'arrive') return;
    if ((s.band?.playing ?? 0) > 0) return;
    this.tuneIn -= gameDt;
    if (this.tuneIn > 0) return;
    const cfg = tuning.julafton;
    const angel = this.angel && this.angel.state !== 'descend' && this.angel.state !== 'arrive';
    const key = angel ? this.nextTune : 'staffan';
    const dur =
      key === 'lucia' ? s.band.perform('lucia', cfg.luciaTempo, 'harpist') : key === 'midnatt' ? s.band.perform('midnatt', cfg.midnattTempo, 'minstrel') : s.band.perform('staffan', cfg.staffanTempo, 'minstrel');
    // (once the angel's come: Sankta Lucia, then Midnatt råder, then Staffan, and round again)
    if (angel) this.nextTune = { lucia: 'midnatt', midnatt: 'staffan', staffan: 'lucia' }[key];
    this.firstTuneAt ??= this.clock;
    this.danceTo(dur, key === 'midnatt');
    this.singing = key === 'lucia' ? dur : 0;
    this.tuneIn = cfg.tuneGapSec;
  }

  // ---------------------------------------------------------------- Lucia

  /** The fruit seller comes, crowned with candles, and says his piece (up close). */
  luciaVisit() {
    const s = this.s;
    if (s.visit) return false;
    s.visit = new LuciaVisit(s, s.game.overlay, { onDone: () => this.owlStays() });
    return true;
  }

  /** After his piece: he's out in the world, crowned, and the cherubs and the angel come. */
  owlStays() {
    const s = this.s;
    const cfg = tuning.julafton;
    const mesh = makeOwlMerchant(7);
    const crown = makeLuciaCrown(0.11);
    crownOf(mesh, mesh.userData.head, crown, -0.02);
    mesh.scale.setScalar(cfg.owlSize);
    s.scene.add(mesh);
    const side = (s.minstrel?.m?.post.x ?? 1) > 0 ? -1 : 1;
    const post = new THREE.Vector3(side * 0.82, 0, 0.7);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 4), invisible());
    target.position.y = 0.5;
    mesh.add(target);
    const owl = {
      name: 'fruit seller',
      mesh,
      parts: mesh.userData,
      crown,
      pos: post.clone().add(new THREE.Vector3(side * 2.2, 0, -0.6)),
      post,
      chest: 0.3,
      walking: true,
      ruffle: 0,
      jolt: 0,
      blink: 0,
      blinkIn: 2,
      pickPriority: true,
      wanderIn: rand(cfg.owlWanderEverySec),
      onTap: () => {
        owl.ruffle = 1;
        sfx.hoot(2, 0.7);
      },
    };
    mesh.traverse((o) => (o.userData.entity = owl));
    s.pickables.push(mesh);
    this.owl = owl;
    sfx.hoot(2, 0.8);
    // then the cherubs, one by one, and the angel
    for (let i = 0; i < cfg.cherubs; i++) this.at(this.clock + 3 + i * cfg.cherubEverySec, () => this.bringCherub());
    // and then, slowly, the rest of the cast: all of them peaceable, wandering and dancing
    for (const [i, who] of CAST.entries()) this.at(this.clock + cfg.castAfterSec + i * cfg.castEverySec, () => (who === 'Adam' || who === 'Eve' ? this.bringSkeleton(who) : this.bringBeast(who)));
    this.at(this.clock + 3 + cfg.angelAfterSec, () => {
      this.angel = s.band.bring('harpist', { descend: true });
      this.nextTune = 'lucia';
      this.tuneIn = Math.min(this.tuneIn, (tuning.harpist.descendSec ?? 3) + 1);
    });
  }

  /** Somewhere else for the fruit seller to stroll to: in the light, a little way off, clear of the box. */
  owlSpot(from) {
    const cfg = tuning.julafton;
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = cfg.owlRing[0] + Math.random() * (cfg.owlRing[1] - cfg.owlRing[0]);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
      const d = p.distanceTo(from);
      if (d < 0.4 || d > 1.4) continue;
      if (Math.abs(p.x) < 0.85 && Math.abs(p.z) < 0.6) continue; // (not through the box)
      if (this.firs.some((f) => f.pos.distanceTo(p) < 0.45)) continue;
      return p;
    }
    return from.clone();
  }

  updateOwl(realDt, gameDt) {
    const o = this.owl;
    if (!o) return;
    const p = o.parts;
    const c = this.s.time;
    const turnTo = (goal, k) => {
      const d = Math.atan2(Math.sin(goal - o.mesh.rotation.y), Math.cos(goal - o.mesh.rotation.y));
      o.mesh.rotation.y += d * Math.min(1, realDt * k);
    };
    if (o.walking) {
      const to = o.post.clone().sub(o.pos).setY(0);
      const d = to.length();
      if (d > 0.02) {
        o.pos.addScaledVector(to.normalize(), Math.min(d, tuning.julafton.owlWalkSpeed * realDt));
        // (his face is his model's front, +z: turned the way he goes)
        turnTo(Math.atan2(to.x, to.z), 4);
      } else o.walking = false;
    } else {
      // stopped: turned to the view, with a slow look about; then off again, after a while
      turnTo(0, 3);
      o.wanderIn -= gameDt;
      if (o.wanderIn <= 0 && !(this.everyone > 0)) {
        o.wanderIn = rand(tuning.julafton.owlWanderEverySec);
        o.post = this.owlSpot(o.pos);
        o.walking = true;
        if (Math.random() < 0.4) sfx.hoot(1, 0.4);
      }
    }
    o.pos.y = this.s.groundHeight(o.pos.x, o.pos.z);
    o.mesh.position.copy(o.pos);
    if (this.everyone > 0 && !o.walking) o.mesh.position.y += 0.04 * Math.abs(Math.sin(c * 3.9));
    for (const leg of p.legs) {
      const ph = leg.userData.phase ?? 0;
      leg.rotation.x = o.walking ? Math.sin(c * 11 + ph) * 0.22 : Math.sin(c * 1.3 + ph) * 0.03;
    }
    o.ruffle = Math.max(0, o.ruffle - realDt * 1.2);
    o.jolt = Math.max(0, o.jolt - realDt * 3);
    const song = (this.s.band?.playing ?? 0) > 0;
    p.body.rotation.z = (o.walking ? Math.sin(c * 5.5) * 0.06 : 0) + Math.sin(c * 40) * 0.04 * o.ruffle + (song ? Math.sin(c * 3) * 0.08 : 0) + Math.sin(c * 50) * 0.05 * o.jolt;
    p.body.scale.setScalar(1 + 0.06 * o.ruffle);
    p.head.rotation.y = Math.sin(c * 0.5) * 0.5;
    o.blinkIn -= realDt;
    if (o.blinkIn <= 0) {
      o.blinkIn = 2 + Math.random() * 3;
      o.blink = 1;
    }
    o.blink = Math.max(0, o.blink - realDt * 3);
    for (const lid of p.lids) lid.rotation.x = 0.12 + Math.sin(Math.PI * o.blink) * (Math.PI / 2 - 0.12);
    for (const [i, a] of p.sideArms.entries()) a.rotation.z = (i ? 1 : -1) * (0.2 + (song ? 0.35 + Math.sin(c * 3 + i * Math.PI) * 0.3 : Math.sin(c * 0.8 + i) * 0.08));
    flicker(o.crown, c);
  }

  /** A cherub flutters in, to circle above, and sing along with the Lucia song. */
  bringCherub() {
    const s = this.s;
    const mesh = makeCherub();
    mesh.scale.setScalar(1.6);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), invisible());
    target.position.y = 0.05;
    mesh.add(target);
    const a = Math.random() * Math.PI * 2;
    const c = {
      name: 'cherub',
      mesh,
      a,
      r: 0.8 + Math.random() * 0.9,
      h: 0.7 + Math.random() * 0.6,
      v: (0.25 + Math.random() * 0.2) * (Math.random() < 0.5 ? -1 : 1),
      phase: Math.random() * 10,
      come: 0,
      loop: 0,
      pickPriority: true,
      onTap: () => {
        c.loop = 1;
        sfx.coo?.(false);
      },
    };
    mesh.traverse((o) => (o.userData.entity = c));
    s.pickables.push(mesh);
    this.cherubs.push(c);
    sfx.flutter();
  }

  updateCherubs(realDt) {
    const sing = (this.s.band?.playing ?? 0) > 0 && this.s.band.song === 'lucia';
    for (const c of this.cherubs) {
      c.phase += realDt;
      c.come = Math.min(1, c.come + realDt * 0.4);
      c.loop = Math.max(0, c.loop - realDt * 0.8);
      if (this.everyone > 0 && c.loop <= 0 && Math.random() < realDt * 0.25) c.loop = 1; // (to Midnatt råder, loops)
      c.a += c.v * realDt;
      const far = 1 + 2.5 * (1 - ease(c.come));
      const x = Math.cos(c.a) * c.r * far;
      const z = Math.sin(c.a) * c.r * 0.7 * far;
      const y = c.h + 1.5 * (1 - ease(c.come)) + Math.sin(c.phase * 1.7) * 0.05 + Math.sin(Math.PI * 2 * (1 - c.loop)) * 0.25 * (c.loop > 0 ? 1 : 0);
      c.mesh.position.set(x, y, z);
      c.mesh.rotation.y = -c.a + (c.v > 0 ? -Math.PI : 0);
      c.mesh.rotation.x = c.loop > 0 ? Math.PI * 2 * (1 - c.loop) : 0;
      const flap = Math.sin(c.phase * (sing ? 18 : 26));
      for (const w of c.mesh.userData.wings) w.rotation.y = w.userData.s * (0.3 + 0.7 * Math.abs(flap));
      c.mesh.userData.body.position.y = sing ? Math.abs(Math.sin(c.phase * 4)) * 0.01 : 0;
    }
  }

  // ---------------------------------------------------------------- the rest of the cast

  /** One of the beasts comes in out of the dark: peaceable, to wander about and dance. */
  bringBeast(kind) {
    const s = this.s;
    const def = BEASTS[kind];
    const mesh = def.make();
    const p = mesh.userData;
    def.dress?.(mesh, p);
    mesh.scale.setScalar(def.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(def.reach, 6, 4), invisible());
    target.position.set(0, def.chest / def.size, 0);
    mesh.add(target);
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 0.8;
    const b = {
      kind,
      name: kind,
      def,
      mesh,
      parts: p,
      pos: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8),
      goal: this.beastSpot(),
      heading: 0,
      chest: def.chest,
      state: 'walk', // walk | stand
      step: 0,
      t: Math.random() * 10,
      waitIn: 0,
      jolt: 0,
      cheer: 0,
      hopT: 0,
      hopFrom: null,
      hopTo: null,
      pickPriority: true,
      onTap: () => {
        b.cheer = 1;
        def.sound();
        if (kind === 'frog') this.hop(b, true);
      },
    };
    mesh.traverse((o) => (o.userData.entity = b));
    s.pickables.push(mesh);
    this.beasts.push(b);
    def.sound(0.6);
    return b;
  }

  /** Somewhere for a beast to go: in the ring round the box, clear of it and the firs. */
  beastSpot() {
    const cfg = tuning.julafton;
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = cfg.beastRing[0] + Math.random() * (cfg.beastRing[1] - cfg.beastRing[0]);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
      if (Math.abs(p.x) < 0.9 && Math.abs(p.z) < 0.65) continue; // (not through the box)
      if (this.firs.some((f) => f.pos.distanceTo(p) < 0.45)) continue;
      return p;
    }
    return new THREE.Vector3(1.2, 0, 0.9);
  }

  /** The frog's way of going: a hop (in place, `cheer`, or on toward its goal). */
  hop(b, cheer = false) {
    if (b.hopT > 0) return;
    const to = b.goal.clone().sub(b.pos).setY(0);
    const d = Math.min(to.length(), cheer || b.state !== 'walk' ? 0 : 0.18);
    b.hopFrom = b.pos.clone();
    b.hopTo = d > 0.01 ? b.pos.clone().addScaledVector(to.normalize(), d) : b.pos.clone();
    if (d > 0.01) b.heading = Math.atan2(-to.z, to.x);
    else if (cheer) b.heading += (Math.random() - 0.5) * 2;
    b.hopT = 0.0001;
  }

  updateBeasts(realDt, gameDt) {
    const cfg = tuning.julafton;
    const tune = (this.s.band?.playing ?? 0) > 0;
    for (const b of this.beasts) {
      const p = b.parts;
      const m = b.mesh;
      b.t += realDt;
      b.jolt = Math.max(0, b.jolt - realDt * 3);
      b.cheer = Math.max(0, b.cheer - realDt * 1.2);
      let speed = 0;
      if (b.kind === 'frog') {
        // hops along to its goal; sat, it croaks now and then; to a tune, it hops in place
        if (b.hopT > 0) {
          b.hopT += realDt / 0.45;
          const k = Math.min(1, b.hopT);
          b.pos.lerpVectors(b.hopFrom, b.hopTo, k);
          b.lift = Math.sin(Math.PI * k) * 0.08;
          if (k >= 1) {
            b.hopT = 0;
            b.lift = 0;
          }
        } else {
          b.waitIn -= gameDt;
          if (b.state === 'walk') {
            if (b.goal.distanceTo(b.pos) < 0.05) b.state = 'stand';
            else if (b.waitIn <= 0) {
              b.waitIn = 0.5 + Math.random() * 0.6;
              this.hop(b);
            }
          } else if (b.waitIn <= 0) {
            b.waitIn = tune ? 0.8 + Math.random() * 0.8 : rand(cfg.beastWaitSec) / 3;
            if (tune) this.hop(b, true);
            else if (Math.random() < 0.3) {
              b.goal = this.beastSpot();
              b.state = 'walk';
            } else {
              b.croak = 1;
              sfx.croak();
            }
          }
        }
        b.croak = Math.max(0, (b.croak ?? 0) - realDt * 1.5);
        const legs = b.hopT > 0 ? 1 : 0;
        for (const h of p.hind) {
          h.thigh.rotation.z = -0.35 - 0.9 * legs;
          h.shin.rotation.z = -1.1 * legs;
        }
        p.body.rotation.z = 0.25 * legs;
        const swell = 1 + 0.12 * Math.sin(b.t * 5) + 1.2 * Math.sin(Math.PI * Math.min(1, b.croak));
        p.throat.scale.set(0.022 * swell, 0.012 * swell, 0.026 * swell);
      } else {
        // the rest walk to a spot, stand a while, and go on; to a tune, most of them dance
        if (b.state === 'walk') {
          const to = b.goal.clone().sub(b.pos).setY(0);
          const d = to.length();
          if (d > 0.04) {
            speed = b.def.speed;
            b.heading = Math.atan2(-to.z, to.x);
            b.pos.addScaledVector(to.normalize(), Math.min(d, speed * realDt));
          } else {
            b.state = 'stand';
            b.waitIn = rand(cfg.beastWaitSec);
          }
        } else {
          b.waitIn -= gameDt;
          if (tune || this.everyone > 0) b.heading += realDt * (this.everyone > 0 ? 2.4 : 1.6) * (b.kind.length % 2 ? 1 : -1);
          else if (b.waitIn <= 0) {
            b.goal = this.beastSpot();
            b.state = 'walk';
          }
        }
        b.lift = tune && b.state === 'stand' ? 0.03 * b.def.size * Math.abs(Math.sin(b.t * 5.2)) : 0;
        b.step += realDt * speed * 38 / b.def.size;
        const moving = speed > 0.01;
        if (b.def.scurry) for (const [i, leg] of p.legs.entries()) leg.rotation.z = moving ? Math.sin(b.t * 30 + i * Math.PI) * 0.6 : tune ? Math.sin(b.t * 10 + i) * 0.3 : 0;
        else for (const [i, leg] of p.legs.entries()) {
          const ph = b.step + (i === 0 || i === 3 ? 0 : Math.PI);
          const swing = moving ? 0.35 * Math.sin(ph) : 0;
          const lift = moving ? 0.5 * Math.max(0, Math.cos(ph)) : 0;
          const dance = tune && !moving ? 0.25 * Math.sin(b.t * 5.2 + i) : 0;
          if (leg.front) {
            leg.hip.rotation.z = swing + dance;
            leg.knee.rotation.z = -lift;
          } else {
            leg.hip.rotation.z = swing + b.def.backHip + dance * 0.5;
            leg.knee.rotation.z = b.def.backKnee + lift * 0.8;
          }
        }
        // a happy tail, and a head that bobs to the tune
        const tail = Array.isArray(p.tail) ? p.tail : p.tail ? [p.tail] : [];
        for (const [i, seg] of tail.entries()) seg.rotation.y = Math.sin(b.t * (tune || b.cheer ? 9 : 2) - i * 0.6) * (0.12 + 0.3 * Math.max(b.cheer, tune ? 1 : 0)) * (i ? 0.6 : 1);
        if (p.neck) p.neck.rotation.z = tune ? Math.sin(b.t * 5.2) * 0.12 : b.cheer * 0.3 * Math.sin(b.t * 8);
      }
      // body and place
      let turn = b.heading - m.rotation.y;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      m.rotation.y += turn * Math.min(1, realDt * (b.kind === 'frog' ? 10 : 4));
      b.pos.y = this.s.groundHeight(b.pos.x, b.pos.z);
      m.position.copy(b.pos);
      m.position.y += (b.lift ?? 0) + 0.03 * Math.sin(Math.PI * b.cheer) * b.def.size;
      m.rotation.x = Math.sin(b.t * 50) * 0.05 * b.jolt;
    }
  }

  // ---------------------------------------------------------------- the clock

  /** Do `fn` once the clock (game time since the bell rang) reaches `at`. */
  at(at, fn) {
    this.events.push({ at, fn });
  }

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.julafton;
    this.t += gameDt;
    this.everyone = Math.max(0, (this.everyone ?? 0) - realDt);
    this.puffs.update(realDt);
    flicker(null, s.time);
    switch (this.phase) {
      case 'echo':
        if (this.t >= cfg.echoSec) {
          this.setPhase('walls');
          this.dropWalls();
          s.lightGoal = cfg.lightGoal;
          s.setCamera('yard', 3);
          s.yardView = true;
          s.canPan = true;
        }
        break;
      case 'walls':
        if (Object.values(s.walls).every((w) => w.fallen) && this.t >= cfg.crumbleAfterSec) {
          this.setPhase('crumble');
          this.crumble();
        }
        break;
      case 'crumble':
        if (this.t >= cfg.skeletonsAfterSec) {
          this.setPhase('revels');
          this.clock = 0;
          // the plan of the evening, from the first skeleton (clock: game time)
          for (let i = 0; i < cfg.skeletons; i++) this.at(i * cfg.skeletonEverySec, () => this.bringSkeleton());
          const snowAt = cfg.snowAfterSec;
          this.at(snowAt, () => this.startSnow());
          for (let i = 0; i < cfg.firs; i++) this.at(snowAt + cfg.firsAfterSec + i * cfg.firEverySec, () => this.growFir());
          this.at(snowAt + cfg.firsAfterSec + cfg.minstrelAfterSec, () => this.bringMinstrel());
        }
        break;
      case 'revels': {
        this.clock += gameDt;
        const due = this.events.filter((e) => e.at <= this.clock);
        this.events = this.events.filter((e) => e.at > this.clock);
        for (const e of due) e.fn();
        // the fruit seller, a while after the minstrel first played (and not mid-tune)
        if (!this.luciaAsked && this.firstTuneAt != null && this.clock - this.firstTuneAt >= cfg.luciaAfterSec && !((s.band?.playing ?? 0) > 0)) {
          if (this.luciaVisit()) this.luciaAsked = true;
        }
        break;
      }
    }
    this.updateSkeletons(realDt, gameDt);
    this.updateSnow(realDt, gameDt);
    this.updateFirs(realDt);
    this.updateTunes(gameDt);
    this.updateOwl(realDt, gameDt);
    this.updateCherubs(realDt);
    this.updateBeasts(realDt, gameDt);
  }

  meters() {
    return {
      julafton: this.phase,
      clock: `${Math.round(this.clock)}s`,
      skeletons: this.skeletons.length,
      firs: this.firs.length,
      tune: (this.s.band?.playing ?? 0) > 0 ? this.s.band.song : `next in ${Math.max(0, Math.round(this.tuneIn))}s`,
      lucia: this.owl ? 'stays' : this.luciaAsked ? 'visiting' : this.firstTuneAt != null ? `in ${Math.max(0, Math.round(tuning.julafton.luciaAfterSec - (this.clock - this.firstTuneAt)))}s` : '-',
      cherubs: this.cherubs.length,
      cast: this.beasts.map((b) => b.kind).join(' ') || '-',
      angel: this.angel ? this.angel.state : '-',
    };
  }

  /** (debug: skip ahead) */
  skipTo(what) {
    const s = this.s;
    if (this.phase === 'bell') this.rang(this.bell, 1);
    if (what === 'lucia') {
      this.firstTuneAt ??= this.clock;
      this.firstTuneAt -= tuning.julafton.luciaAfterSec;
    }
    for (const e of this.events) e.at = Math.min(e.at, this.clock);
    s.band.playing = Math.min(s.band.playing, 0.01);
  }
}

/** Candle flames flickering (a crown's). */
function flicker(crown, time) {
  if (!crown) return;
  for (const [i, f] of crown.userData.flames.entries()) {
    const k = 0.85 + 0.2 * Math.sin(time * (13 + i) + i * 2.1) + 0.08 * Math.sin(time * 31 + i);
    f.scale.set(1, k, 1);
  }
  crown.userData.light.intensity = 1.1 + 0.15 * Math.sin(time * 17) + 0.1 * Math.sin(time * 29);
}

// ------------------------------------------------------------------ the fruit seller up close

/**
 * The fruit seller up close, crowned with candles for Lucia (as the fruit merchant's visit,
 * fruiterer.js, but with nothing to sell): he shuffles in, says his piece, and shuffles off.
 */
class LuciaVisit {
  constructor(session, overlay, { onDone }) {
    this.s = session;
    this.overlay = overlay;
    this.onDone = onDone;
    this.blocking = true;
    this.pickables = [];
    this.phase = 'enter';
    this.t = 0;
    this.clock = 0;
    this.blink = 0;
    this.blinkIn = 2;
    this.talk = 0;
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: 0x060508, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.backdrop.position.z = -1.3;
    this.backdrop.renderOrder = -1;
    this.rig.add(this.backdrop);
    const lamp = new THREE.PointLight(0xf0d8a0, 1.6, 3.2, 1);
    lamp.position.set(0.2, 0.35, -0.7);
    this.rig.add(lamp);
    this.lamp = lamp;
    const m = makeOwlMerchant(7);
    this.crown = makeLuciaCrown(0.11);
    crownOf(m, m.userData.head, this.crown, -0.02);
    m.scale.setScalar(tuning.fruiterer.size);
    m.position.set(0.6, tuning.fruiterer.at[1], tuning.fruiterer.at[2]);
    this.rig.add(m);
    this.m = m;
    this.parts = m.userData;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), invisible());
    this.parts.head.add(face);
    face.userData.entity = { name: 'fruit seller', onTap: () => this.box?.next() };
    this.pickables.push(face);
    sfx.hoot(1, 0.7);
    sfx.jingle(0.6);
  }

  update(realDt, dt) {
    const cfg = tuning.fruiterer;
    this.t += realDt;
    this.clock += realDt;
    this.box?.update(dt);
    if (this.box && this.box.index !== this.lastLine) {
      this.lastLine = this.box.index;
      sfx.hoot(1, 0.5);
      this.talk = 0.8;
    }
    const bd = this.backdrop.material;
    const t = this.t;
    if (this.phase === 'enter') {
      bd.opacity = Math.min(1, t / 0.6);
      const k = Math.min(1, t / cfg.walkInSec);
      this.m.position.x = 0.6 * (1 - k * (2 - k));
      this.walking = k < 1;
      if (k >= 1 && t > cfg.walkInSec + 0.3) {
        this.phase = 'speak';
        this.t = 0;
        this.box = new TextBox(this.overlay, LUCIA_LINES, {
          hold: tuning.cutscene.lineHoldSec,
          onDone: () => {
            this.box = null;
            this.phase = 'bye';
            this.t = 0;
          },
        });
        this.lastLine = -1;
      }
    } else if (this.phase === 'bye') {
      if (!this.said) {
        this.said = true;
        this.overlay.clear();
        sfx.hoot(2, 0.8);
      }
      if (t > 0.8) {
        const k = Math.min(1, (t - 0.8) / cfg.walkInSec);
        this.m.position.x = -0.7 * k * k;
        this.walking = true;
        bd.opacity = Math.max(0, 1 - (t - 0.8 - cfg.walkInSec * 0.6) / 0.6);
      }
      if (t > 0.8 + cfg.walkInSec * 0.8 && this.blocking) {
        this.blocking = false;
        this.onDone?.();
      }
      if (t > 1 + cfg.walkInSec) this.dispose();
    }
    this.animate(realDt);
  }

  animate(dt) {
    const p = this.parts;
    const c = this.clock;
    for (const leg of p.legs) {
      const ph = leg.userData.phase ?? 0;
      leg.rotation.x = this.walking ? Math.sin(c * 11 + ph) * 0.22 : Math.sin(c * 1.3 + ph) * 0.03;
    }
    p.body.position.y = 0.44 + (this.walking ? Math.abs(Math.sin(c * 11)) * 0.02 : Math.sin(c * 1.6) * 0.006);
    p.body.rotation.z = this.walking ? Math.sin(c * 5.5) * 0.06 : 0;
    this.talk = Math.max(0, this.talk - dt);
    p.head.rotation.y = this.phase === 'bye' && this.t > 0.5 ? Math.max(-1.2, p.head.rotation.y - dt * 2) : 0;
    p.head.rotation.x = this.talk > 0 ? Math.sin(c * 9) * 0.05 : 0;
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkIn = 2 + Math.random() * 3;
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 3);
    for (const lid of p.lids) lid.rotation.x = 0.12 + Math.sin(Math.PI * this.blink) * (Math.PI / 2 - 0.12);
    for (const [i, a] of p.sideArms.entries()) a.rotation.z = (i ? 1 : -1) * (0.2 + (this.phase === 'speak' ? Math.sin(c * 3 + i * 1.5) * 0.35 : Math.sin(c * 0.8 + i) * 0.08));
    for (const arm of p.offer) arm.rotation.x = -0.5;
    flicker(this.crown, c);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.blocking = false;
    this.box = null;
    this.overlay.clear();
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
