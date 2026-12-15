// The merchant's third visit's wares (5.7c, the merchant a third time): the royal sceptre and a
// pair of dice. (The kettle, his third ware, is in wares.js.)
//
// The sceptre: carried to the beest and let go of by it (or fed to it up close, out of the bag),
// it takes it in its hand (or its wing) and keeps it. It's its authority: the dead fear it more
// (fealty.js). And now and then, with a crowd of the dead about it, it raises it: on the garden
// side (the world leaning to flesh) it blesses one of them, a bare skeleton clothed in flesh, a
// naked soul; on the bone side it smites one of the naked folk, burnt to bones where it stands.
//
// The dice: two bone dice, a toy, as the ball is. Lying near, a beest that isn't hungry goes and
// tosses them with its beak, for the fun of it, and watches them tumble.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeScepter, makeDie, dressInSkin } from './models.js';
import { baggable } from './bag.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

/** A loose dynamic body for a ware, synced to its mesh. */
function looseBody(s, mesh, at, collider, damping = 1) {
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(damping).setAngularDamping(damping));
  s.world.createCollider(collider.setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)), body);
  s.synced.push({ body, object: mesh });
  return body;
}

// ------------------------------------------------------------------ the sceptre

/** The sceptre, dropped into the box: a loose thing. Returns it (a ware). */
export function spawnScepter(s, at) {
  const cfg = tuning.scepter;
  const inner = makeScepter();
  // (lying on its side: its rod along x, its foot at the middle's -0.08)
  inner.rotation.z = -Math.PI / 2;
  inner.position.x = -0.08;
  const mesh = new THREE.Group();
  mesh.add(inner);
  mesh.scale.setScalar(cfg.size);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.capsule(0.07 * cfg.size, 0.012 * cfg.size).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setDensity(400).setFriction(0.9));
  const ent = {
    name: 'sceptre',
    kind: 'scepter',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    onTap: () => {
      sfx.tink(0.4);
      const m = body.mass();
      body.applyImpulse({ x: 0, y: 0.5 * m, z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(ent, e, 0.8, 1),
    update: () => s.impactSound(ent, (v) => sfx.tink(0.2 * v)),
  };
  s.holdable(ent, 0.12);
  // let go of by the beest: it takes it
  const end = ent.onDragEnd;
  ent.onDragEnd = (e) => {
    end(e);
    const b = s.beest;
    if (!b || ent.gone) return;
    const p = body.translation();
    if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) <= cfg.grabReach) s.regalia.grasp(ent);
  };
  baggable(ent, 'scepter');
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), invisible());
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = ent));
  s.pickables.push(mesh);
  s.nudgeables.add(ent);
  return ent;
}

// ------------------------------------------------------------------ the dice

/** The pair of dice, dropped into the box: two loose dice. Returns the first (the second's a ware too). */
export function spawnDice(s, at) {
  const a = spawnDie(s, at.clone().add(new THREE.Vector3(-0.03, 0, 0)), 1);
  const b = spawnDie(s, at.clone().add(new THREE.Vector3(0.03, 0.02, 0.01)), 2);
  s.wares.push(b);
  return a;
}

function spawnDie(s, at, seed) {
  const cfg = tuning.dice;
  const mesh = makeDie(seed * 977);
  const e = cfg.edge;
  mesh.scale.setScalar(e);
  mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  const body = looseBody(s, mesh, at, RAPIER.ColliderDesc.cuboid(e / 2, e / 2, e / 2).setDensity(600).setFriction(0.6).setRestitution(0.35), 0.3);
  body.setRotation(mesh.quaternion, true);
  const die = {
    name: 'die',
    kind: 'die',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    face: null, // the number up, once it's lain still
    onTap: () => tossDie(die, new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)),
    onRollMove: (ev) => s.nudge(die, ev, 1, 1.6),
    update: () => {
      s.impactSound(die, (v) => sfx.knock(0.15 * v));
      const v = body.linvel();
      const w = body.angvel();
      if (Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) < 0.05) die.face ??= faceUp(die);
      else die.face = null;
    },
  };
  s.holdable(die, 0.12);
  baggable(die, 'die');
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.035 / e, 6, 4), invisible());
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = die));
  s.pickables.push(mesh);
  s.nudgeables.add(die);
  return die;
}

/** The number on the die's top face. */
function faceUp(die) {
  const q = die.body.rotation();
  const quat = new THREE.Quaternion(q.x, q.y, q.z, q.w);
  let best = null;
  let most = -2;
  for (const f of die.mesh.userData.faces) {
    const up = f.normal.clone().applyQuaternion(quat).y;
    if (up > most) {
      most = up;
      best = f.n;
    }
  }
  return best;
}

/** Tossed: up it goes, spinning, and tumbles down (`along`: a push along the ground too). */
function tossDie(die, along) {
  const cfg = tuning.dice;
  const m = die.body.mass();
  die.body.applyImpulse({ x: along.x * m, y: cfg.toss * m, z: along.z * m }, true);
  const spin = () => (Math.random() - 0.5) * cfg.spin * m * cfg.edge * cfg.edge;
  die.body.applyTorqueImpulse({ x: spin(), y: spin(), z: spin() }, true);
  die.face = null;
  sfx.knock(0.35);
}

/**
 * When it thinks what to do next: the dice lying near, it goes and tosses them with its beak and
 * watches them tumble (a toy, as the ball is). Returns true if so.
 */
export function diceHop(s, b) {
  const cfg = tuning.dice;
  if (b.tended || b.belly.hungry || b.scepterRaise > 0) return false;
  const dice = (s.wares ?? []).filter((w) => w.kind === 'die' && !w.gone && !w.held && !w.stowed);
  if (!dice.length) return false;
  const at = (d) => {
    const p = d.body.translation();
    return new THREE.Vector3(p.x, 0, p.z);
  };
  const die = dice.reduce((a, c) => (at(a).distanceTo(b.pos) < at(c).distanceTo(b.pos) ? a : c));
  const to = at(die);
  const dir = to.clone().sub(b.pos).setY(0);
  const d = dir.length();
  if (d > cfg.playReach || Math.hypot(to.x, to.z) > s.lightRadius || Math.random() > cfg.playChance) return false;
  if (d > 0.09) {
    b.startHop(b.pos.clone().add(dir.clone().setLength(Math.min(0.18, d - 0.06))));
    return true;
  }
  // a toss with its beak: both dice, if they lie together, and it watches them fall
  b.heading = Math.atan2(-dir.z, dir.x);
  b.peck = 1;
  b.squash = Math.max(b.squash, 0.6);
  const ahead = dir.normalize().multiplyScalar(cfg.push);
  for (const x of dice) if (at(x).distanceTo(to) < 0.12) tossDie(x, ahead);
  b.temper = Math.max(-1, b.temper - cfg.soothes);
  b.lookAt = 0;
  if (Math.random() < 0.6) sfx.chirp(0.6);
  b.hopIn = cfg.watchSec;
  s.diceTossed = (s.diceTossed ?? 0) + 1;
  return true;
}

// ------------------------------------------------------------------ the sceptre, held

export class Regalia {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.held = null; // { mesh (on the beest), holder, raise, raiseIn, done }
  }

  /** The beest has it: carried to it and let go, or fed it up close. `ent` the loose sceptre (or null). */
  grasp(ent) {
    const s = this.s;
    const b = s.beest;
    if (!b || this.held || ['dead', 'taken'].includes(b.state)) return false;
    if (ent && !ent.gone) {
      s.removeLoose(ent);
      s.wares = (s.wares ?? []).filter((w) => w !== ent);
    }
    const mesh = makeScepter();
    this.held = { mesh, holder: null, raise: 0, raiseIn: tuning.scepter.everySec[0], blessed: 0, smitten: 0 };
    this.attach();
    b.squash = 1;
    sfx.tink(0.9);
    sfx.chime(0.7);
    s.afterDelay(0.2, () => sfx.chirp(0.8));
    return true;
  }

  /** Into its hand: an arm if it has one (the mirror's, its human forearms), else its wing, held upright. */
  attach() {
    const b = this.s.beest;
    const H = this.held;
    if (!b || !H) return;
    const P = b.mesh.userData;
    let arm = null;
    P.torso?.traverse((o) => {
      if (!arm && o.userData.mirrorArm && o.visible) arm = o;
    });
    if (!arm) for (const w of P.wings ?? []) w.traverse((o) => !arm && o.userData.humanArm && w.visible && (arm = o));
    const wing = (P.wings ?? []).find((w) => w.visible && w.position.z > 0) ?? (P.wings ?? []).find((w) => w.visible);
    const holder = arm ?? P.torso ?? b.mesh;
    holder.add(H.mesh);
    H.holder = holder;
    // (upright in its grip, the orb above; sized to the beest, whatever it's grown to)
    const k = tuning.scepter.heldSize;
    H.mesh.scale.setScalar(k);
    H.mesh.rotation.set(0, 0, 0);
    if (arm) {
      H.mesh.position.set(0.006, -0.06, 0);
      // (the arm's tilt undone, near enough: held straight up)
      H.mesh.rotation.set(-arm.rotation.x, 0, -arm.rotation.z);
    } else {
      H.mesh.position.set(0.012, -0.03, (wing ? Math.sign(wing.position.z || 1) : 1) * 0.06);
    }
  }

  /** The beest's sceptre lends it this much more fear (its authority: fealty.js). */
  authority() {
    return this.held ? tuning.scepter.authority : 0;
  }

  /** Which way the world leans: 'flesh' (the garden side) or 'bone'. */
  leaning() {
    const side = this.s.peach?.worldSide?.() ?? (this.s.skinsAsked && !this.s.skinsAllowed ? 'farm' : 'garden');
    return side === 'farm' ? 'bone' : 'flesh';
  }

  /** The dead it could bless or smite now: about it, in the light, not in someone's hand. */
  mob() {
    const s = this.s;
    const b = s.beest;
    const cfg = tuning.scepter;
    return (s.horde?.list ?? []).filter(
      (k) => !['held', 'thrown', 'rising', 'dying'].includes(k.state) && k.pos.distanceTo(b.pos) < cfg.mobReach && Math.hypot(k.pos.x, k.pos.z) < s.lightRadius,
    );
  }

  update(dt, gameDt) {
    const s = this.s;
    const b = s.beest;
    const H = this.held;
    if (!H || !b) return;
    if (['dead', 'taken'].includes(b.state)) return;
    // (still in its grip, whatever it's grown into)
    let inBeest = false;
    for (let o = H.mesh.parent; o; o = o.parent) if (o === b.mesh) inBeest = true;
    if (!inBeest || !H.holder?.visible) this.attach();
    const cfg = tuning.scepter;
    // raised, then lowered again
    H.raise = Math.max(0, H.raise - dt / cfg.raiseSec);
    const up = Math.sin(Math.min(1, H.raise) * Math.PI);
    H.mesh.position.y = (H.holder?.userData.mirrorArm || H.holder?.userData.humanArm ? -0.06 : -0.03) + 0.05 * up;
    b.scepterRaise = H.raise;
    if (H.raise > 0 && Math.random() < dt * 30 * up) {
      const tip = H.mesh.userData.tip.getWorldPosition(new THREE.Vector3());
      s.flames.spawn({ pos: tip, vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3), life: 0.5, size: 0.015, grow: -0.8, colors: [new THREE.Color(0xfff0c0), new THREE.Color(0xd0a030)] });
    }
    // now and then, a crowd of the dead about it: it raises it over one of them
    H.raiseIn -= gameDt;
    if (H.raiseIn > 0 || ['fallen', 'weak', 'evolving'].includes(b.state)) return;
    const crowd = this.mob();
    const flesh = this.leaning() === 'flesh';
    const subject = crowd.filter((k) => (flesh ? !k.skinned && k.kind === 'common' : k.skinned));
    if (crowd.length < cfg.mobFrom || !subject.length) {
      H.raiseIn = 2;
      return;
    }
    H.raiseIn = cfg.everySec[0] + Math.random() * (cfg.everySec[1] - cfg.everySec[0]);
    const k = subject.reduce((a, c) => (a.pos.distanceTo(b.pos) < c.pos.distanceTo(b.pos) ? a : c));
    H.raise = 1;
    const dir = k.pos.clone().sub(b.pos).setY(0);
    b.heading = Math.atan2(-dir.z, dir.x);
    b.squash = 1;
    sfx.bellow?.();
    s.afterDelay(cfg.raiseSec * 0.45, () => (flesh ? this.bless(k) : this.smite(k)));
  }

  /** On the garden side: a bare skeleton clothed in flesh, in a shaft of gold light. */
  bless(k) {
    const s = this.s;
    if (!s.horde?.list.includes(k) || k.skinned || k.state === 'dying') return;
    // (only its bones go under the skin: not its target, nor anything it carries)
    const keep = [];
    k.mesh.traverse((o) => o.isMesh && (o.material?.visible === false || !o.visible) && keep.push(o));
    for (const held of [k.sword, k.guard ? k.parts.sword : null, k.torch, k.carrying?.mesh].filter(Boolean)) held.traverse((o) => o.isMesh && o.visible && keep.push(o));
    const was = keep.map((o) => o.visible);
    dressInSkin(k.mesh, k.id * 13 + 5);
    keep.forEach((o, i) => (o.visible = was[i]));
    k.skinned = true;
    k.name = 'naked soul';
    k.parts = { ...k.parts, ...k.mesh.userData };
    this.held.blessed++;
    sfx.choir?.(1.5);
    sfx.shimmer(1);
    for (let i = 0; i < 24; i++) {
      s.flames.spawn({ pos: k.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, Math.random() * 0.3, (Math.random() - 0.5) * 0.12)), vel: new THREE.Vector3(0, 0.3 + Math.random() * 0.3, 0), life: 0.9, size: 0.02, grow: -0.6, colors: [new THREE.Color(0xfff4d0), new THREE.Color(0xe0b040)] });
    }
  }

  /** On the bone side: one of the naked folk burnt to bones where it stands. */
  smite(k) {
    const s = this.s;
    if (!s.horde?.list.includes(k) || !k.skinned || k.state === 'dying') return;
    this.held.smitten++;
    sfx.fireStart(1);
    sfx.crack(0.8);
    for (let i = 0; i < 40; i++) {
      s.flames.spawn({ pos: k.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, Math.random() * 0.3, (Math.random() - 0.5) * 0.1)), vel: new THREE.Vector3(0, 0.5 + Math.random() * 0.4, 0), life: 0.6, size: 0.05, grow: -0.4, colors: [new THREE.Color(0xffd060), new THREE.Color(0xff3010)] });
    }
    s.afterDelay(0.35, () => s.horde.list.includes(k) && s.horde.breakApart(k, true));
  }

  meters() {
    const H = this.held;
    if (!H) return {};
    return { sceptre: `held (${this.leaning()}): ${H.blessed} blessed, ${H.smitten} smitten; raised again in ${Math.max(0, H.raiseIn).toFixed(0)}s, crowd ${this.mob().length}` };
  }
}
