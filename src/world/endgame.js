// The end of the world, part one (5.9): the merchant's fourth and last choice of wares, and what
// each sets going for `endgame.workSec` (game time):
//
// - The ark: the dead (skeletons and the naked folk alike) leave all else and build an ark
//   beside the box, plank by plank. As it rises the beasts come out of the dark two by two (the
//   giraffe, the elephant, the camel, the goat, the lion: Bosch's Garden), and keep to gentle
//   ways: drinking at a pond, eating fruit that lies about, grazing the green. Built, they go up
//   its ramp two by two, and then the beest climbs in after them.
// - The trowel: the dead leave all else and build a Tower of Babel (Bruegel's), tier on tier.
//   The creatures of the realm drift away into the dark (cherubs, the unicorn, the hounds, the
//   cats, the hare, the frog, the band...) till there's only the dead, their tower and the beest.
//   Built, the beest flies to its top.
// - The drum: tapped, it beats, slow and mournful, and the dead form a procession (Bruegel's
//   Procession to Calvary): along the front off to the right into the dark, back higher up, and
//   winding away to the left, more coming all the while, now and then a rider on a gaunt horse.
//   The creatures drift away. Every `endgame.wheelEverySec` a breaking wheel is raised on a pole
//   by the way. Its time done, the procession halts and a holy light shines down on the beest.
//
// What comes after (the flood, the quake, the fire) is the next part.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX } from './models.js';
import { makeArk, makeBabel, makeDrum, makeBeast, makeHorse, makeBreakingWheel, makeHolyShaft } from './endmodels.js';
import { makeSkeleton, dressInSkin } from './models.js';
import { groupOf } from '../sim/diet.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const BEASTS = ['giraffe', 'elephant', 'camel', 'goat', 'lion'];
const smooth = (k) => k * k * (3 - 2 * k);

export class Endgame {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.way = null; // 'ark' | 'babel' | 'procession'
    this.t = 0; // game time since it began (the drum: since it was first struck)
    this.done = false;
    this.beasts = [];
    this.marchers = []; // horses and riders (the walkers are the dead themselves)
    this.wheels = [];
    this.drifting = [];
    this.site = null;
  }

  get active() {
    return !!this.way;
  }

  /** The merchant's last ware chosen: 'ark', 'trowel' or 'drum'. */
  begin(kind) {
    const s = this.s;
    if (this.way) return null;
    this.way = { ark: 'ark', trowel: 'babel', drum: 'procession' }[kind];
    this.t = 0;
    s.endgameWay = this.way;
    if (this.way === 'ark') {
      const mesh = makeArk();
      // (behind the box to the left, or the nearest clear ground to it: 5.0, room for the big things)
      this.site = s.sites.find(new THREE.Vector3(-0.55, 0, -1.15), 0.6, 0.5, { within: s.lightRadius * 1.2 });
      mesh.position.copy(this.site);
      mesh.rotation.y = 0.12;
      s.scene.add(mesh);
      this.build = { mesh, stages: mesh.userData.stages, shown: 0 };
      sfx.creak(0.6);
    } else if (this.way === 'babel') {
      const mesh = makeBabel();
      this.site = s.sites.find(new THREE.Vector3(0.75, 0, -1.35), 0.45 * tuning.endgame.babelSize, 1.6, { within: s.lightRadius * 1.2 });
      mesh.position.copy(this.site);
      mesh.scale.setScalar(tuning.endgame.babelSize);
      s.scene.add(mesh);
      this.build = { mesh, stages: mesh.userData.stages, shown: 0 };
      sfx.knock(0.6);
    } else {
      this.started = false; // (till the drum's struck)
      this.path = this.procPath();
    }
    return this.way === 'procession' ? this.spawnDrum() : null;
  }

  // ---------------------------------------------------------------- the drum

  spawnDrum() {
    const s = this.s;
    const mesh = makeDrum();
    mesh.scale.setScalar(tuning.endgame.drumSize);
    const at = new THREE.Vector3(0.22, 0.45, -0.05);
    s.scene.add(mesh);
    const k = tuning.endgame.drumSize;
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1).setAngularDamping(2));
    s.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.035 * k, 0.05 * k).setTranslation(0, 0.035 * k, 0).setDensity(300).setFriction(0.9).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)),
      body,
    );
    s.synced.push({ body, object: mesh });
    const drum = {
      name: 'drum',
      kind: 'drum',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      onTap: () => this.strike(drum),
      onRollMove: (e) => s.nudge(drum, e, 0.8, 1),
      update: () => {},
    };
    s.holdable(drum, 0.12);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.035;
    mesh.add(target);
    mesh.traverse((o) => (o.userData.entity = drum));
    s.pickables.push(mesh);
    s.nudgeables.add(drum);
    this.drum = drum;
    return drum;
  }

  /** Struck: a beat (and the first time, the procession begins; after that, the beat goes on by itself). */
  strike(drum) {
    sfx.drumBeat(1);
    drum.mesh.userData.head.scale.y = 3;
    if (this.way === 'procession' && !this.started) {
      this.started = true;
      this.t = 0;
      this.beatIn = tuning.endgame.beatSec;
      this.s.afterDelay(0.8, () => sfx.sigh?.());
    }
  }

  // ---------------------------------------------------------------- the dead at work

  /**
   * The dead, leaving all else (skeletons.js asks this first): to the work, the march, or (the
   * work done) standing still. Returns { speed, mood } or null.
   */
  drive(sk, dt) {
    if (this.over) return null;
    if (!this.way || sk.kind === 'banner' && this.way !== 'procession') return this.way ? { speed: 0, mood: 'pause' } : null;
    if (this.way === 'procession') return this.started ? this.march(sk, dt) : null;
    if (this.done) {
      // the work done, they stand and look up at it
      const to = this.site.clone().sub(sk.pos);
      sk.heading = Math.atan2(-to.z, to.x);
      return { speed: 0, mood: 'pause' };
    }
    let job = sk.endJob;
    if (!job) {
      const n = (this.jobs = (this.jobs ?? 0) + 1);
      const a = n * 2.4;
      const ring = this.way === 'ark' ? new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.3) : new THREE.Vector3(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
      if (this.way === 'ark') ring.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.build.mesh.rotation.y);
      job = sk.endJob = { at: this.site.clone().add(ring), t: Math.random() * 3 };
    }
    const to = job.at.clone().sub(sk.pos).setY(0);
    const d = to.length();
    const speed = tuning.skeleton.walkSpeed * 1.4;
    if (d > 0.04) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      return { speed, mood: Math.random() < 0.5 && this.way === 'babel' ? 'carry' : 'creep' };
    }
    // at the work: hammering and hauling, facing it
    const site = this.site.clone().sub(sk.pos);
    sk.heading = Math.atan2(-site.z, site.x);
    job.t += dt;
    if (job.t > 1.1) {
      job.t = Math.random() * 0.4;
      if (Math.random() < 0.35) (this.way === 'babel' ? sfx.tick : sfx.knock)(0.18 + Math.random() * 0.1);
    }
    return { speed: 0, mood: 'till' };
  }

  /** Enough hands to the work: the dead come out of the dark to it (more for the procession). */
  muster(want) {
    const s = this.s;
    const h = s.horde;
    if (!h) return;
    const flesh = this.leaning() === 'flesh';
    const have = h.list.filter((k) => !['dying', 'held', 'thrown'].includes(k.state)).length;
    if (have >= want) return;
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 0.4;
    const at = this.way === 'procession' ? this.path[0].clone() : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
    h.spawn('walk', at, 'common', { skinned: flesh });
  }

  leaning() {
    const side = this.s.peach?.worldSide?.() ?? 'garden';
    return side === 'farm' ? 'bone' : 'flesh';
  }

  // ---------------------------------------------------------------- the procession

  /** The way it goes: along the front to the right, off into the dark, back higher up, winding off to the left. */
  procPath() {
    const R = this.s.lightRadius;
    return [
      new THREE.Vector3(-R - 0.5, 0, 0.75),
      new THREE.Vector3(-0.6, 0, 0.72),
      new THREE.Vector3(0.6, 0, 0.78),
      new THREE.Vector3(R + 0.6, 0, 0.7),
      new THREE.Vector3(R + 0.9, 0, -0.3),
      new THREE.Vector3(R + 0.4, 0, -1.05),
      new THREE.Vector3(0.8, 0, -0.85),
      new THREE.Vector3(0.1, 0, -1.3),
      new THREE.Vector3(-0.7, 0, -0.95),
      new THREE.Vector3(-R + 0.1, 0, -1.4),
      new THREE.Vector3(-R - 0.8, 0, -1.2),
    ];
  }

  pathLength() {
    let l = 0;
    for (let i = 0; i < this.path.length - 1; i++) l += this.path[i].distanceTo(this.path[i + 1]);
    return l;
  }

  /** Where along the path, `d` metres in (and which way it's going). */
  along(d) {
    const p = this.path;
    for (let i = 0; i < p.length - 1; i++) {
      const seg = p[i + 1].clone().sub(p[i]);
      const l = seg.length();
      if (d <= l) return { at: p[i].clone().addScaledVector(seg, d / l), dir: seg.normalize(), end: false };
      d -= l;
    }
    return { at: p[p.length - 1].clone(), dir: p[p.length - 1].clone().sub(p[p.length - 2]).normalize(), end: true };
  }

  march(sk, dt) {
    if (sk.endMarch == null) {
      // into the line: where it's nearest the way, walking to it (those new come in at its head)
      if (!sk.endJoin) {
        let best = 0;
        let bestD = Infinity;
        for (let d = 0; d < this.pathLength(); d += 0.1) {
          const q = this.along(d).at.distanceTo(sk.pos);
          if (q < bestD) {
            bestD = q;
            best = d;
          }
        }
        sk.endJoin = { d: best, at: this.along(best).at };
      }
      const to = sk.endJoin.at.clone().sub(sk.pos).setY(0);
      const dist = to.length();
      if (dist > 0.04) {
        const speed = tuning.skeleton.walkSpeed * 1.2;
        sk.heading = Math.atan2(-to.z, to.x);
        sk.pos.addScaledVector(to.normalize(), Math.min(dist, speed * dt));
        return { speed, mood: 'creep' };
      }
      sk.endMarch = sk.endJoin.d;
    }
    if (this.done) return { speed: 0, mood: 'pause' };
    const speed = tuning.endgame.marchSpeed;
    sk.endMarch += speed * dt;
    const d = Math.max(0, sk.endMarch);
    const w = this.along(d);
    if (w.end) {
      this.s.horde.remove(sk);
      return { speed: 0, mood: 'pause' };
    }
    sk.pos.copy(w.at);
    sk.heading = Math.atan2(-w.dir.z, w.dir.x);
    return { speed: sk.endMarch > 0 ? speed : 0, mood: sk.endMarch > 0 ? 'patrol' : 'pause' };
  }

  /** Now and then a rider on a gaunt horse, with the rest (not one of the dead that serve: one of the procession only). */
  spawnRider() {
    const s = this.s;
    const horse = makeHorse(Math.floor(Math.random() * 1000));
    const rider = makeSkeleton();
    if (this.leaning() === 'flesh') dressInSkin(rider, Math.floor(Math.random() * 1000));
    rider.scale.setScalar(0.9);
    // (sat astride: on the saddle, legs either side)
    rider.position.y = -0.1;
    horse.userData.saddle.add(rider);
    horse.scale.setScalar(1.3);
    s.scene.add(horse);
    this.marchers.push({ mesh: horse, d: -0.3, step: Math.random() * 6 });
    sfx.whinny?.();
  }

  /** A breaking wheel raised on its pole by the way. */
  raiseWheel() {
    const s = this.s;
    const n = this.wheels.length;
    const w = this.along(1.2 + ((n * 2.7) % 7));
    const side = new THREE.Vector3(-w.dir.z, 0, w.dir.x).multiplyScalar(n % 2 ? 0.22 : -0.22);
    const mesh = makeBreakingWheel();
    mesh.position.copy(w.at).add(side);
    mesh.rotation.z = Math.PI / 2;
    mesh.rotation.y = Math.random() * 6;
    s.scene.add(mesh);
    this.wheels.push({ mesh, t: 0 });
    sfx.creak(0.8);
    s.afterDelay(1.6, () => sfx.thud(0.6));
  }

  // ---------------------------------------------------------------- the creatures go

  /**
   * The creatures of the realm drift away (Babel, the procession): each, wherever it is, rises
   * a little and fades into the dark, and is gone. Those that come later go the same way.
   */
  sweepCreatures() {
    const s = this.s;
    const take = (mesh) => {
      if (!mesh || mesh.userData.drifting) return;
      mesh.userData.drifting = true;
      s.pickables = s.pickables.filter((x) => x !== mesh);
      mesh.traverse((o) => {
        if (o.material && !Array.isArray(o.material)) {
          const m = o.material.clone();
          m.onBeforeCompile = o.material.onBeforeCompile;
          m.transparent = true;
          o.material = m;
        }
      });
      const out = mesh.position.clone().setY(0);
      if (out.lengthSq() < 0.01) out.set(1, 0, 0);
      this.drifting.push({ mesh, t: 0, dir: out.normalize(), from: mesh.position.clone() });
      s.scene.attach(mesh);
    };
    const lists = [
      [s.cherubs, 'list'],
      [s.hounds, 'list'],
      [s.cats, 'list'],
      [s.fishFolk, 'list'],
      [s.band, 'players'],
    ];
    for (const [sys, key] of lists) {
      if (!sys?.[key]?.length) continue;
      for (const c of sys[key]) take(c.mesh);
      sys[key] = [];
    }
    for (const [sys, key] of [[s.unicorns, 'u'], [s.hares, 'h'], [s.frogs, 'frog'], [s.orb, 'o']]) {
      const one = sys?.[key];
      if (!one) continue;
      take(one.mesh);
      sys[key] = null;
    }
  }

  // ---------------------------------------------------------------- two by two

  spawnPair() {
    const s = this.s;
    const kind = BEASTS[this.beasts.length / 2];
    if (!kind) return;
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 0.15;
    for (let i = 0; i < 2; i++) {
      const mesh = makeBeast(kind, this.beasts.length * 31 + 7);
      mesh.scale.setScalar(tuning.endgame.beastSize * (i ? 0.92 : 1));
      const pos = new THREE.Vector3(Math.cos(a + i * 0.15) * r, 0, Math.sin(a + i * 0.15) * r * 0.8);
      mesh.position.copy(pos);
      s.scene.add(mesh);
      this.beasts.push({ kind, mesh, pos, heading: a + Math.PI, state: 'come', goal: this.wanderSpot(), t: 0, step: 0, low: 0 });
    }
    sfx[kind === 'lion' ? 'growl' : kind === 'goat' ? 'tup' : 'moo']?.(0.5);
  }

  /** Somewhere to wander to: in the light, clear of the box. */
  wanderSpot() {
    const R = this.s.lightRadius * 0.75;
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Vector3((Math.random() - 0.5) * 2 * R, 0, (Math.random() - 0.5) * 1.6 * R);
      if (Math.abs(p.x) > BOX.w / 2 + 0.25 || Math.abs(p.z) > BOX.d / 2 + 0.25) return p;
    }
    return new THREE.Vector3(R, 0, 0);
  }

  /** What a beast does next: drink, eat fruit lying about, graze the green, or wander. */
  choose(bst) {
    const s = this.s;
    const ponds = (s.waters?.sites ?? []).filter((w) => w.water);
    const fruit = [...(s.foods ?? [])].filter((f) => !f.gone && !f.held && groupOf(f.food?.kind) === 'treat');
    const roll = Math.random();
    if (ponds.length && roll < 0.35) {
      const p = ponds[Math.floor(Math.random() * ponds.length)];
      const side = bst.pos.clone().sub(p.pos).setY(0).normalize().multiplyScalar((p.radius ?? 0.2) + 0.12);
      return { state: 'drink', goal: p.pos.clone().setY(0).add(side) };
    }
    if (fruit.length && roll < 0.6) {
      const f = fruit[Math.floor(Math.random() * fruit.length)];
      const q = f.body.translation();
      return { state: 'eat', goal: new THREE.Vector3(q.x, 0, q.z), food: f };
    }
    if (roll < 0.75 && (s.unicorns?.gardenArea?.() ?? 0) > 0) return { state: 'graze', goal: bst.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)) };
    return { state: 'wander', goal: this.wanderSpot() };
  }

  updateBeast(bst, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.endgame;
    const ud = bst.mesh.userData;
    let moving = false;
    const to = bst.goal ? bst.goal.clone().sub(bst.pos).setY(0) : new THREE.Vector3();
    const d = to.length();
    const speed = cfg.beastSpeed * (bst.kind === 'elephant' ? 0.7 : bst.kind === 'goat' ? 1.2 : 1) * (bst.state === 'board' ? 2.5 : 1);
    const going = ['come', 'drink', 'eat', 'graze', 'wander', 'board'].includes(bst.state) && d > 0.06 && !bst.at;
    // (stuck, short of it, as near as it'll get: it's there)
    if (going && bst.lastD != null && bst.lastD - d < speed * dt * 0.2) bst.stuck = (bst.stuck ?? 0) + dt;
    else bst.stuck = 0;
    bst.lastD = d;
    if (going && bst.stuck > 2) bst.at = true;
    else if (going) {
      moving = true;
      const want = Math.atan2(-to.z, to.x);
      let dh = want - bst.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      bst.heading += dh * Math.min(1, dt * 3);
      bst.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      // (clear of the box)
      const lim = { x: BOX.w / 2 + 0.12, z: BOX.d / 2 + 0.12 };
      if (Math.abs(bst.pos.x) < lim.x && Math.abs(bst.pos.z) < lim.z && bst.state !== 'board') {
        if (lim.x - Math.abs(bst.pos.x) < lim.z - Math.abs(bst.pos.z)) bst.pos.x = Math.sign(bst.pos.x || 1) * lim.x;
        else bst.pos.z = Math.sign(bst.pos.z || 1) * lim.z;
      }
    } else if (bst.goal && !bst.at) bst.at = true;
    bst.t += gameDt;
    if (bst.state === 'board') {
      // up the ramp and in at the door
      if (bst.at) {
        bst.board = (bst.board ?? 0) + dt / 2.2;
        const ark = this.build.mesh;
        const door = ark.userData.door.getWorldPosition(new THREE.Vector3());
        bst.pos.lerpVectors(bst.boardFrom ??= bst.pos.clone(), door.setY(0), Math.min(1, bst.board));
        bst.mesh.position.y = ark.userData.deckY * Math.min(1, bst.board) * ark.scale.y;
        moving = true;
        if (bst.board >= 1) {
          bst.mesh.removeFromParent();
          bst.state = 'aboard';
        }
      }
    } else if (bst.at && bst.state !== 'aboard') {
      // there: drink, eat or graze a while (head down), or look about, then choose again
      bst.busy = (bst.busy ?? 0) + gameDt;
      if (bst.state === 'eat' && bst.food && !bst.food.gone && bst.busy > 1.5) {
        s.removeLoose(bst.food);
        bst.food = null;
        sfx.crunch(0.4);
      }
      if (bst.state === 'drink' && Math.random() < dt * 1.5) sfx.slurp?.();
      if (bst.busy > (bst.state === 'wander' || bst.state === 'come' ? 2 + Math.random() * 3 : 6)) {
        Object.assign(bst, this.choose(bst));
        bst.at = false;
        bst.busy = 0;
      }
    }
    // the look of it: legs swinging as it walks, head lowered to drink, eat or graze
    const down = bst.at && ['drink', 'eat', 'graze'].includes(bst.state) ? 1 : 0;
    bst.low += (down - bst.low) * Math.min(1, dt * 2);
    if (moving) bst.step += dt * speed * 60;
    ud.legs.forEach((leg, i) => (leg.rotation.z = moving ? 0.4 * Math.sin(bst.step + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) : 0));
    ud.neck.rotation.z = ud.rest - bst.low * (ud.rest + 0.9) * (bst.kind === 'giraffe' ? 0.9 : 1);
    ud.tail.rotation.x = 0.3 * Math.sin(bst.t * 2 + bst.step * 0.1);
    bst.mesh.position.x = bst.pos.x;
    bst.mesh.position.z = bst.pos.z;
    if (bst.state !== 'board') bst.mesh.position.y = s.groundHeight(bst.pos.x, bst.pos.z);
    bst.mesh.rotation.y = bst.heading;
  }

  // ---------------------------------------------------------------- the beest, at the end of the work

  /**
   * The work done, the beest is led (its own wits set aside: state 'scripted'): up into the ark,
   * up to the tower's top, or held still under the holy light. Called by the beest's update.
   */
  lead(b, dt) {
    const L = this.leading;
    if (!L) return;
    L.t += dt;
    const pos = b.pos;
    if (L.kind === 'climb') {
      // hop by hop to the ramp's foot, then up it and in at the door
      const ark = this.build.mesh;
      const foot = ark.userData.foot.getWorldPosition(new THREE.Vector3()).setY(0);
      const door = ark.userData.door.getWorldPosition(new THREE.Vector3());
      if (!L.leg) L.leg = { from: pos.clone(), to: foot, k: 0, dur: Math.max(1.5, pos.distanceTo(foot) / 0.35) };
      const leg = L.leg;
      leg.k = Math.min(1, leg.k + dt / leg.dur);
      const hop = Math.abs(Math.sin(leg.k * Math.PI * Math.max(2, Math.round(leg.dur * 2))));
      pos.lerpVectors(leg.from, leg.to, leg.k);
      pos.y = leg.from.y + (leg.to.y - leg.from.y) * leg.k + 0.05 * hop;
      b.heading = Math.atan2(-(leg.to.z - leg.from.z), leg.to.x - leg.from.x);
      if (leg.k >= 1) {
        if (!L.up) {
          L.up = true;
          L.leg = { from: pos.clone(), to: door.clone(), k: 0, dur: 2.5 };
          sfx.chirp(0.6);
        } else if (!L.in) {
          L.in = true;
          b.mesh.visible = false;
          sfx.creak(0.7);
          this.aboard = true;
        }
      }
    } else if (L.kind === 'fly') {
      // up in a long arc to the tower's top, wings beating
      const top = this.build.mesh.userData.top.getWorldPosition(new THREE.Vector3());
      L.from ??= pos.clone();
      const k = Math.min(1, L.t / tuning.endgame.flySec);
      const e = smooth(k);
      pos.lerpVectors(L.from, top, e);
      pos.y += Math.sin(k * Math.PI) * 0.4;
      b.heading = Math.atan2(-(top.z - L.from.z), top.x - L.from.x);
      b.flap = 1;
      if (Math.random() < dt * 4) sfx.flutter?.(0.5);
      if (k >= 1 && !L.perched) {
        L.perched = true;
        this.atTop = true;
        sfx.chirp(1);
      }
    }
    b.mesh.position.copy(pos);
    b.mesh.rotation.y = b.heading;
  }

  // ---------------------------------------------------------------- every frame

  update(realDt, gameDt) {
    const s = this.s;
    if (!this.way || this.over) return;
    const cfg = tuning.endgame;
    // the world's last days: it hungers no more (no starving in the middle of the end)
    const belly = s.beest?.belly;
    if (belly && s.beest.state !== 'dead') {
      belly.hunger = Math.min(belly.hunger, cfg.hungerHold);
      belly.hungrySec = 0;
    }
    // the drifting creatures
    for (const d of [...this.drifting]) {
      d.t += realDt / cfg.driftSec;
      d.mesh.position.copy(d.from).addScaledVector(d.dir, d.t * 1.2).add(new THREE.Vector3(0, d.t * 0.5, 0));
      d.mesh.traverse((o) => o.material && !Array.isArray(o.material) && (o.material.opacity = Math.max(0, 1 - d.t)));
      if (d.t >= 1) {
        d.mesh.removeFromParent();
        this.drifting = this.drifting.filter((x) => x !== d);
      }
    }
    if (this.way === 'procession') this.updateProcession(realDt, gameDt);
    else this.updateWork(realDt, gameDt);
    // the beest led, once the work's done
    const b = s.beest;
    if (this.done && b && !this.leading && !['dead', 'taken', 'evolving'].includes(b.state) && !b.tended && !s.visit) {
      if (this.way === 'ark' && this.beasts.every((x) => x.state === 'aboard')) this.leading = { kind: 'climb', t: 0 };
      if (this.way === 'babel') this.leading = { kind: 'fly', t: 0 };
      if (this.leading) {
        b.hop = null;
        b.held = null;
        b.state = 'scripted';
      }
    }
  }

  updateWork(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.endgame;
    if (!this.done) {
      this.t += gameDt;
      this.muster(cfg.builders);
      const k = Math.min(1, this.t / cfg.workSec);
      const B = this.build;
      const want = Math.min(B.stages.length, Math.floor(k * (B.stages.length + 0.999)));
      while (B.shown < want) {
        const st = B.stages[B.shown++];
        st.visible = true;
        st.scale.y = 0.01;
        st.userData.grow = 0;
        sfx.creak(0.5);
        const p = st.getWorldPosition(new THREE.Vector3());
        s.dustPuff?.(this.site.clone().setY(0.05), true, 2);
        void p;
      }
      if (this.way === 'babel') {
        const tops = B.mesh.userData.tops;
        const tier = Math.max(0, B.shown - 2);
        B.mesh.userData.scaffold.position.y = tops[Math.min(tops.length - 1, tier)] ?? 0;
        B.mesh.userData.top.position.y = (tops[Math.max(0, B.shown - 2)] ?? 0) + 0.02;
      }
      if (this.way === 'ark') {
        const pairs = Math.floor(k * 5.5);
        while (this.beasts.length / 2 < Math.min(5, pairs)) this.spawnPair();
      }
      if (this.way === 'babel') {
        this.sweepIn = (this.sweepIn ?? 0) - gameDt;
        if (this.sweepIn <= 0) {
          this.sweepIn = 1;
          this.sweepCreatures();
        }
      }
      if (k >= 1) {
        this.done = true;
        B.mesh.userData.scaffold.visible = false;
        sfx.chime(0.8);
        if (this.way === 'ark') {
          // two by two, up the ramp
          this.beasts.forEach((bst, i) => {
            s.afterDelay(1 + Math.floor(i / 2) * 2.5, () => {
              bst.state = 'board';
              bst.at = false;
              bst.goal = this.build.mesh.userData.foot.getWorldPosition(new THREE.Vector3()).setY(0);
            });
          });
        }
      }
    }
    // stages growing up into place
    for (const st of this.build.stages) {
      if (st.userData.grow == null || st.userData.grow >= 1) continue;
      st.userData.grow = Math.min(1, st.userData.grow + realDt / 1.2);
      st.scale.y = Math.max(0.01, smooth(st.userData.grow));
    }
    for (const bst of this.beasts) if (bst.state !== 'aboard') this.updateBeast(bst, realDt, gameDt);
    if (this.way === 'babel' && this.done) this.sweepCreatures();
  }

  updateProcession(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.endgame;
    if (this.drum) this.drum.mesh.userData.head.scale.y += (1 - this.drum.mesh.userData.head.scale.y) * Math.min(1, realDt * 10);
    if (!this.started) {
      // never struck: a while, and it sounds of itself, softly at first (no end left waiting on it)
      this.unstruck = (this.unstruck ?? 0) + gameDt;
      if (this.drum && this.unstruck >= tuning.endgame.drumWaitSec) this.strike(this.drum);
      else if (this.drum && this.unstruck >= tuning.endgame.drumWaitSec * 0.5 && (this.hintIn = (this.hintIn ?? 0) - gameDt) <= 0) {
        this.hintIn = tuning.endgame.beatSec * 3;
        sfx.drumBeat(0.25); // (a faint beat, as if it wanted striking)
        this.drum.mesh.userData.head.scale.y = 1.6;
      }
      return;
    }
    // the beat goes on, slow
    this.beatIn -= gameDt;
    if (this.beatIn <= 0 && !this.done) {
      this.beatIn = cfg.beatSec;
      sfx.drumBeat(0.8);
      if (this.drum) this.drum.mesh.userData.head.scale.y = 2.5;
    }
    if (!this.done) {
      this.t += gameDt;
      this.lastIn = Math.max(0, (this.lastIn ?? 0) - cfg.marchSpeed * gameDt);
      this.spawnIn = (this.spawnIn ?? 0) - gameDt;
      const alive = s.horde?.list.length ?? 0;
      if (this.spawnIn <= 0 && alive < cfg.marchers) {
        this.spawnIn = cfg.spacing / cfg.marchSpeed;
        if (Math.random() < cfg.riderChance) this.spawnRider();
        else this.muster(alive + 1);
      }
      this.wheelIn = (this.wheelIn ?? cfg.wheelEverySec * 0.5) - gameDt;
      if (this.wheelIn <= 0 && this.wheels.length < cfg.maxWheels) {
        this.wheelIn = cfg.wheelEverySec;
        this.raiseWheel();
      }
      this.sweepIn = (this.sweepIn ?? 0) - gameDt;
      if (this.sweepIn <= 0) {
        this.sweepIn = 1;
        this.sweepCreatures();
      }
      if (this.t >= cfg.workSec) {
        // it halts; a holy light shines down on the beest
        this.done = true;
        const shaft = makeHolyShaft(0.22, 3);
        s.scene.add(shaft);
        this.shaft = { mesh: shaft, k: 0 };
        sfx.choir?.(4);
        sfx.shimmer(1.2);
      }
    }
    // riders along the way
    for (const m of [...this.marchers]) {
      if (!this.done) m.d += cfg.marchSpeed * gameDt;
      const w = this.along(Math.max(0, m.d));
      m.mesh.position.copy(w.at);
      m.mesh.rotation.y = Math.atan2(-w.dir.z, w.dir.x);
      if (!this.done) {
        m.step += realDt * 9;
        m.mesh.userData.legs.forEach((leg, i) => (leg.rotation.z = 0.35 * Math.sin(m.step + (i % 2 ? Math.PI : 0) + (i > 1 ? 1 : 0))));
      }
      if (w.end) {
        m.mesh.removeFromParent();
        this.marchers = this.marchers.filter((x) => x !== m);
      }
    }
    // the wheels going up
    for (const w of this.wheels) {
      if (w.t >= 1) continue;
      w.t = Math.min(1, w.t + realDt / 2);
      w.mesh.rotation.z = (Math.PI / 2) * (1 - smooth(w.t));
    }
    // the holy light on the beest
    if (this.shaft) {
      const b = s.beest;
      this.shaft.k = Math.min(1, this.shaft.k + realDt / 4);
      if (b) this.shaft.mesh.position.set(b.pos.x, 0, b.pos.z);
      const [cone, pool] = this.shaft.mesh.userData.mats;
      cone.opacity = 0.16 * this.shaft.k * (0.9 + 0.1 * Math.sin(s.time * 2));
      pool.opacity = 0.4 * this.shaft.k;
      if (b && Math.random() < realDt * 12 * this.shaft.k) {
        s.flames.spawn({ pos: b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3)), vel: new THREE.Vector3(0, -0.12, 0), life: 2, size: 0.012, grow: -0.3, colors: [new THREE.Color(0xfffae8), new THREE.Color(0xe8c060)] });
      }
    }
  }

  meters() {
    if (!this.way) return {};
    const cfg = tuning.endgame;
    const k = Math.min(1, this.t / cfg.workSec);
    const extra = this.way === 'ark' ? `, ${this.beasts.filter((x) => x.state === 'aboard').length}/${this.beasts.length} beasts aboard` : this.way === 'procession' ? `${this.started ? '' : ' (the drum not yet struck)'}, ${this.wheels.length} wheels` : '';
    return { 'the end': `${this.way}: ${Math.round(k * 100)}%${this.done ? ' done' : ''}${extra}${this.aboard ? ', beest aboard' : ''}${this.atTop ? ', beest at the top' : ''}` };
  }
}
