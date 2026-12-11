// The giant peach. See 5.7d (the giant peach) in docs/design.md.
//
// The merchant's apple dropped down a hole, and a while after, a giant peach rolls in out of the
// dark to the edge of the light. Swipe across it to roll it about; tap it (in the light) and it
// bruises, splits, and bursts. Two climb out: gardeners (naked souls) on the garden side, farmers
// (skeletons) on the bone side. And out of it grows an apple tree (garden), or the Tree-Man of the
// Hell panel (bone): a white seedling at first, that grows only as it's fed poop and corpses, till
// its back cracks open on a tavern and a ladder comes down, and folk climb down out of it to farm.
// The gardeners spread garden round about; the farmers break plots of wheat round the Tree-Man,
// sow and cut them, and carry the sheaves to the windmill, or up into the tavern for bread.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeGiantPeach, makeTreeMan, makeSheaf, BOX } from './models.js';
import { plantTree, nearHole } from './wares2.js';
import { G_WORLD, G_LOOSE, G_THROWN, groups } from './groups.js';

const rand = ([a, b]) => a + Math.random() * (b - a);
/** What counts as a corpse, fed to the Tree-Man (a loose thing's food kind, or its own kind). */
const CORPSES = new Set(['bone', 'skull', 'cherub', 'lizard', 'fish', 'rat', 'flesh', 'frog']);

export class Peach {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.came = false; // (once a run)
    this.dueIn = null; // game time till it rolls in
    this.p = null; // the peach: { mesh, body, ent, pos, vel, taps, wobble, burst }
    this.side = null; // 'garden' | 'farm', once it's burst
    this.forcedSide = null;
    this.events = []; // game-timed: { t, fn }
    this.tree = null; // the apple tree (garden)
    this.tm = null; // the Tree-Man (farm): { mesh, at, yaw, growth, shown, opened, folkIn, overfed, lookIn, look }
    this.climbers = []; // { sk, t }
    this.plots = []; // the farmers' wheat
    this.patches = 0; // gardens the gardeners have made
    this.baking = []; // sheaves in the tavern: { t }
    this.wither = null; // the peach shrivelling (garden): { t }
    this.fed = 0;
  }

  /** The merchant's apple has gone down a hole. */
  appleDown() {
    if (this.came) return;
    this.came = true;
    this.dueIn = tuning.peach.arriveAfterSec;
  }

  // ------------------------------------------------------------------ rolling in, and rolling

  /** In out of the dark, to rest just past the light's edge, where it can best be seen. */
  arrive() {
    const s = this.s;
    const cfg = tuning.peach;
    if (this.p) return;
    this.came = true;
    const R = cfg.radius;
    const r = s.lightRadius + cfg.arriveOut;
    // where it can best be seen: on the screen, not behind the box's back wall; in front of the
    // box first, then round the sides (nearer in, if that far out is off the screen)
    const cam = s.camera;
    cam.updateMatrixWorld();
    const seen = (p) => {
      const q = p.clone().setY(R).project(cam);
      if (q.z > 1 || Math.abs(q.x) > 0.8 || Math.abs(q.y) > 0.8) return false;
      return s.openSides.back || p.z > -BOX.d / 2 - R; // (the back wall hides what's behind it)
    };
    let at = null;
    for (const a of [Math.PI / 2, Math.PI / 2 - 0.6, Math.PI / 2 + 0.6, Math.PI / 2 - 1.1, Math.PI / 2 + 1.1, 0, Math.PI, -Math.PI / 2]) {
      for (let rr = r; rr > 0.75 && !at; rr -= 0.05) {
        const p = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        const inBox = Math.abs(p.x) < BOX.w / 2 + R + 0.05 && Math.abs(p.z) < BOX.d / 2 + R + 0.05;
        if (!inBox && seen(p) && !nearHole(s, p, R + 0.05)) at = p;
      }
      if (at) break;
    }
    at ??= new THREE.Vector3(0, 0, BOX.d / 2 + R + 0.3);
    const mesh = makeGiantPeach();
    mesh.scale.setScalar(R);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, R, at.z));
    s.world.createCollider(RAPIER.ColliderDesc.ball(R).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)), body);
    const ent = {
      name: 'giant peach',
      onTap: () => this.tap(),
      onRollMove: (e) => this.swipe(e),
    };
    mesh.traverse((o) => (o.userData.entity = ent));
    s.pickables.push(mesh);
    // it rolls in from further out, slowing to a stop where it's to lie
    const out = at.clone().normalize();
    const from = at.clone().addScaledVector(out, 0.9);
    const vel = out.clone().multiplyScalar(-0.9 * cfg.friction);
    this.p = { mesh, body, ent, pos: from, vel, taps: 0, wobble: 0, burst: false, rest: at, arriving: true, maxR: at.length() + 0.95 };
    sfx.quake?.(0.6);
    sfx.thud(0.5);
    s.afterDelay(0.8, () => sfx.chime(0.5));
  }

  /** A swipe across it: it rolls the way you swiped. */
  swipe(e) {
    const s = this.s;
    const P = this.p;
    const cfg = tuning.peach;
    if (!P || P.burst || !e.prevNdc) return;
    const y = cfg.radius;
    const a = s.groundPoint(e.prevNdc, y);
    const b = s.groundPoint(e.ndc, y);
    if (!a || !b) return;
    const v = b.sub(a).multiplyScalar((cfg.follow * 1000) / e.dtMs).setY(0);
    if (v.length() > cfg.maxSpeed) v.setLength(cfg.maxSpeed);
    P.vel.lerp(v, 0.6);
    if (Math.random() < 0.3) sfx.rustle(0.25);
  }

  /** In the light: a tap bruises it, and enough of them burst it. Out there, it only rocks. */
  tap() {
    const s = this.s;
    const P = this.p;
    const cfg = tuning.peach;
    if (!P) return;
    if (P.burst) return void sfx.squelch(0.2);
    P.wobble = 1;
    const inLight = Math.hypot(P.pos.x, P.pos.z) < s.lightRadius - cfg.lightIn;
    if (!inLight) {
      sfx.thud(0.25);
      return;
    }
    P.taps++;
    sfx.thud(0.5);
    sfx.squelch(0.25 + 0.4 * (P.taps / cfg.tapsToOpen));
    // bruised, darker with each tap; split down its cleft halfway
    const k = P.taps / cfg.tapsToOpen;
    P.mesh.userData.skin.color.setRGB(1 - 0.35 * k, 1 - 0.45 * k, 1 - 0.45 * k);
    if (P.taps >= cfg.tapsToOpen / 2) P.mesh.userData.split.visible = true;
    if (P.taps >= cfg.tapsToOpen) this.burst();
  }

  /** Which side the world has taken: the skin, or else the green against the bone. */
  worldSide() {
    const s = this.s;
    if (this.forcedSide) return this.forcedSide;
    if (s.skinsAsked) return s.skinsAllowed ? 'garden' : 'farm';
    const w = s.worldSummary?.() ?? {};
    const green = 0.2 * (w.gardens ?? 0) + 0.2 * (w.trees ?? 0) + 0.2 * (w.fountainStage ?? 0) + 0.01 * (w.patches ?? 0);
    const bone = 0.2 * (w.altarTier ?? 0) + (w.windmill ? 0.5 : 0) + 0.02 * (w.plots ?? 0);
    return bone > green ? 'farm' : 'garden';
  }

  /** It bursts: a ragged hole in its front, a spray of juice, and two climb out. */
  burst() {
    const s = this.s;
    const P = this.p;
    const cfg = tuning.peach;
    if (!P || P.burst) return;
    P.burst = true;
    P.vel.set(0, 0, 0);
    // (it settles upright, its hole to you)
    const cam = s.camera.position;
    P.yaw = Math.atan2(cam.x - P.pos.x, cam.z - P.pos.z);
    P.mesh.position.set(P.pos.x, cfg.radius, P.pos.z);
    P.mesh.lookAt(cam); // (its front, and the hole, turned right to you)
    P.mesh.userData.hole.visible = true;
    P.mesh.userData.split.visible = true;
    sfx.squelch(1);
    sfx.splurt?.(1);
    s.afterDelay(0.15, () => sfx.tear?.(0.6));
    const front = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    const at = P.pos.clone().addScaledVector(front, cfg.radius).setY(cfg.radius * 0.9);
    for (let i = 0; i < 26; i++) {
      s.smoke.spawn({
        pos: at.clone(),
        vel: front.clone().multiplyScalar(0.4 + Math.random() * 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.6, (Math.random() - 0.5) * 0.6)),
        life: 0.9,
        size: 0.012,
        grow: 0,
        colors: [new THREE.Color(0xf0a030), new THREE.Color(0xc86020)],
        opacity: 1,
        gravity: 1.5,
        floor: s.groundHeight(at.x, at.z) + 0.003,
      });
    }
    this.side = this.worldSide();
    P.front = front;
    this.later(0.6, () => this.emerge(0));
    this.later(0.6 + cfg.emergeSec, () => this.emerge(1));
    this.later(0.6 + cfg.emergeSec + cfg.growAfterSec, () => this.grow());
  }

  /** A game-timed event. */
  later(t, fn) {
    this.events.push({ t, fn });
  }

  /** One of the pair climbs out of the hole. */
  emerge(i) {
    const s = this.s;
    const P = this.p;
    const cfg = tuning.peach;
    const at = P.pos.clone().addScaledVector(P.front, cfg.radius + 0.06).add(new THREE.Vector3(P.front.z, 0, -P.front.x).multiplyScalar((i ? 1 : -1) * 0.06)).setY(0);
    const sk = s.horde?.spawn('walk', at, 'common', { skinned: this.side === 'garden' });
    if (!sk) return;
    this.enlist(sk, this.side);
    sk.heading = Math.atan2(-P.front.z, P.front.x);
    sfx.squelch(0.5);
    s.afterDelay(0.3, () => sfx.chatter());
    s.dustPuff(at.clone().setY(0.02), false, 3);
  }

  /** It's one of the peach's: a gardener or a farmer. */
  enlist(sk, job) {
    sk.peachJob = job;
    sk.name = job === 'garden' ? 'gardener' : sk.skinned ? 'naked farmer' : 'skeleton farmer';
  }

  /** And out of it grows an apple tree, or the Tree-Man. */
  grow() {
    const s = this.s;
    const P = this.p;
    const at = P.pos.clone().setY(0);
    if (this.side === 'garden') {
      this.tree = plantTree(s, at);
      this.wither = { t: 0 };
      return;
    }
    // the Tree-Man: the peach splits in two, a white seedling between the halves
    const cfg = tuning.peach;
    const mesh = makeTreeMan(cfg.radius * 0.7 / cfg.treeManSize);
    const cam = s.camera.position;
    const yaw = Math.atan2(cam.x - at.x, cam.z - at.z);
    mesh.rotation.y = yaw;
    mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
    mesh.scale.setScalar(cfg.treeManSize);
    s.scene.add(mesh);
    const entity = { name: 'the Tree-Man', onTap: () => sfx.creak?.(0.4) };
    mesh.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(mesh);
    this.tm = { mesh, at, yaw, growth: 0, shown: 0, opened: false, folkIn: 0, overfed: 0, lookIn: rand(cfg.lookEverySec), look: 0, lookK: 0, ladderK: 0 };
    this.applyGrowth(0);
    // the whole peach goes, split into the halves at its foot
    this.removePeach();
    sfx.splurt?.(0.6);
    sfx.chime(0.3);
  }

  removePeach() {
    const s = this.s;
    const P = this.p;
    if (!P) return;
    P.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== P.mesh);
    s.world.removeRigidBody(P.body);
    P.gone = true;
  }

  // ------------------------------------------------------------------ the Tree-Man

  /** Fed: drawn down into the earth at its foot. */
  feed(ent, amount) {
    const s = this.s;
    const T = this.tm;
    const mesh = ent.mesh;
    const from = mesh.getWorldPosition(new THREE.Vector3());
    s.flies?.forEach((f) => f.home === ent && (f.home = null));
    s.removeLoose(ent);
    if (s.shrine?.skulls) s.shrine.skulls = s.shrine.skulls.filter((x) => x !== ent);
    s.scene.add(mesh);
    const to = T.at.clone().setY(s.groundHeight(T.at.x, T.at.z) - 0.05);
    const s0 = mesh.scale.clone();
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.8);
      mesh.position.lerpVectors(from, to, t * t);
      mesh.scale.copy(s0).multiplyScalar(1 - 0.8 * t);
      if (t < 1) return true;
      mesh.removeFromParent();
      return false;
    });
    if (T.growth >= 1) T.overfed++;
    T.growth = Math.min(1, T.growth + amount);
    this.fed++;
    sfx.squelch(0.6);
    sfx.glug?.(0.5);
    s.dustPuff(to.clone().setY(to.y + 0.06), false, 2);
  }

  /** Poops and corpses set down near its foot. */
  feeding() {
    const s = this.s;
    const T = this.tm;
    const cfg = tuning.peach;
    const near = (ent) => {
      if (!ent || ent.gone || ent.held || !ent.body) return false;
      const p = ent.body.translation();
      return Math.hypot(p.x - T.at.x, p.z - T.at.z) < cfg.feedReach && p.y < 0.25;
    };
    for (const poop of s.poops ?? []) {
      if (poop.runny || poop.squished || poop.planted || poop.gone || !near(poop)) continue;
      this.feed(poop, cfg.perPoop);
      return;
    }
    for (const ent of [...(s.foods ?? []), ...(s.shrine?.skulls ?? [])]) {
      const kind = ent.food?.kind ?? ent.kind;
      if (!CORPSES.has(kind) || !near(ent)) continue;
      this.feed(ent, cfg.perCorpse);
      return;
    }
  }

  /** Its parts, shown and grown as far as it has (0 … 1). */
  applyGrowth(g) {
    const ud = this.tm.mesh.userData;
    const k = (a, b) => Math.max(0, Math.min(1, (g - a) / (b - a)));
    const ease = (x) => x * x * (3 - 2 * x);
    const seed = 1 - k(0.12, 0.2);
    ud.seedling.visible = seed > 0.01;
    ud.seedling.scale.setScalar((0.8 + 3 * g) * Math.max(0.01, seed));
    const legK = ease(k(0.08, 0.55));
    for (const leg of ud.legs) {
      leg.visible = legK > 0.01;
      leg.scale.set(1, Math.max(0.01, legK), 1);
    }
    const bodyK = ease(k(0.3, 0.7));
    ud.body.visible = bodyK > 0.01;
    ud.body.scale.setScalar(Math.max(0.01, bodyK));
    ud.body.position.y = 0.03 + (ud.bodyY + 0.03) * legK;
    const headK = ease(k(0.55, 0.85));
    ud.head.visible = headK > 0.01;
    ud.head.scale.setScalar(Math.max(0.01, headK));
    ud.head.position.y = ud.body.position.y + 0.11;
    ud.hat.visible = g > 0.7;
  }

  updateTreeMan(dt, gameDt) {
    const s = this.s;
    const T = this.tm;
    const cfg = tuning.peach;
    const ud = T.mesh.userData;
    this.feeding();
    // grows toward what it's been fed (smoothly, over a few seconds)
    if (T.shown < T.growth) {
      T.shown = Math.min(T.growth, T.shown + dt * 0.12);
      this.applyGrowth(T.shown);
      if (Math.random() < dt * 4) s.dustPuff(T.at.clone().setY(0.02), false, 1);
      if (Math.random() < dt * 1.5) sfx.creak?.(0.25);
    }
    // its back cracks open, and the ladder comes down
    if (!T.opened && T.shown >= cfg.openAt) {
      T.opened = true;
      ud.back.visible = true;
      ud.ladder.visible = true;
      T.folkIn = cfg.folkEverySec * 0.3;
      sfx.crack(0.8);
      sfx.creak?.(0.7);
      const hole = ud.back.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 10; i++) {
        s.smoke.spawn({
          pos: hole.clone(),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
          life: 1,
          size: 0.008,
          colors: [new THREE.Color(0xf4f0e4), new THREE.Color(0xc8c0b0)],
          gravity: 1.5,
        });
      }
    }
    if (T.opened) {
      // the ladder swinging down into place
      T.ladderK = Math.min(1, T.ladderK + dt * 1.5);
      ud.ladder.scale.y = Math.max(0.01, T.ladderK);
      // one comes out, and climbs down
      const own = (s.horde?.list ?? []).filter((sk) => sk.fromTreeMan).length;
      const sooner = 1 / (1 - Math.min(0.7, cfg.folkSooner * T.overfed));
      T.folkIn -= gameDt * sooner;
      if (T.folkIn <= 0 && own < cfg.maxFolk) {
        T.folkIn = cfg.folkEverySec;
        this.climbDown();
      }
      // a sheaf in the tavern comes out a loaf
      for (const b of this.baking) {
        b.t -= gameDt;
        if (b.t <= 0) {
          const hole = ud.back.getWorldPosition(new THREE.Vector3());
          s.boneAge?.spawnLoaf(hole, T.at);
          sfx.chime(0.3);
        }
      }
      this.baking = this.baking.filter((b) => b.t > 0);
    }
    // now and then the face turns to look out at you
    if (T.shown > 0.85) {
      if (T.look > 0) T.look -= gameDt;
      else {
        T.lookIn -= gameDt;
        if (T.lookIn <= 0) {
          T.lookIn = rand(cfg.lookEverySec);
          T.look = cfg.lookSec;
          sfx.sigh?.();
        }
      }
      T.lookK += ((T.look > 0 ? 1 : 0) - T.lookK) * Math.min(1, dt * 1.2);
      ud.head.rotation.y = -1.3 * (1 - T.lookK);
    }
    // the climbers, down the ladder
    for (const c of this.climbers) {
      const sk = c.sk;
      if (!s.horde.list.includes(sk) || sk.state !== 'held' || !sk.held?.ladder) {
        c.done = true;
        continue;
      }
      c.t += dt / 2.5;
      const top = ud.ladder.localToWorld(ud.ladderTop.clone());
      const foot = ud.ladder.getWorldPosition(new THREE.Vector3());
      sk.held.target.lerpVectors(top, foot, Math.min(1, c.t));
      if (c.t >= 1) {
        sk.state = 'walk';
        sk.held = null;
        c.done = true;
        sfx.chatter();
      }
    }
    this.climbers = this.climbers.filter((c) => !c.done);
  }

  /** Out of the tavern, and down the ladder: a skeleton, or one of the naked folk. */
  climbDown() {
    const s = this.s;
    const ud = this.tm.mesh.userData;
    const top = ud.ladder.localToWorld(ud.ladderTop.clone());
    const sk = s.horde?.spawn('walk', top.clone().setY(0), 'common', { skinned: !!s.skinsAllowed });
    if (!sk) return;
    sk.pos.copy(top);
    sk.state = 'held';
    sk.held = { target: top.clone(), ladder: true };
    sk.fromTreeMan = true;
    this.enlist(sk, 'farm');
    this.climbers.push({ sk, t: 0 });
    sfx.creak?.(0.4);
  }

  // ------------------------------------------------------------------ their work

  /** Bare earth in the light for a plot or a patch: off the box, clear of holes and the rest. */
  clear(p, room = 0.1) {
    const s = this.s;
    if (Math.hypot(p.x, p.z) > s.lightRadius - 0.12) return false;
    if (Math.abs(p.x) < BOX.w / 2 + 0.08 && Math.abs(p.z) < BOX.d / 2 + 0.08) return false;
    if (s.groundHeight(p.x, p.z) > 0.002) return false;
    if (nearHole(s, p, 0.1)) return false;
    if (s.waters?.siteAt?.(p, -0.06)) return false;
    if (s.shrine?.altar && p.distanceTo(s.shrine.altar.pos.clone().setY(0)) < 0.2) return false;
    if (s.boneAge?.mill && p.distanceTo(s.boneAge.mill.pos.clone().setY(0)) < 0.2) return false;
    for (const q of [...this.plots, ...(s.boneAge?.plots ?? [])]) if (q.pos.distanceTo(p) < room) return false;
    for (const t of s.wares2?.trees ?? []) if (t.at.distanceTo(p) < 0.15) return false;
    const centre = this.centre();
    if (centre && p.distanceTo(centre) < 0.22) return false;
    return true;
  }

  centre() {
    return this.tm?.at ?? this.tree?.at ?? this.p?.pos?.clone().setY(0) ?? null;
  }

  walk(sk, goal, dt, stop = 0.04) {
    const to = goal.clone().sub(sk.pos).setY(0);
    const d = to.length();
    const speed = tuning.skeleton.walkSpeed * 1.3;
    if (d > stop) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d - stop * 0.5, speed * dt));
      return { d, duty: { speed, mood: sk.carrying ? 'carry' : 'creep' } };
    }
    return { d, duty: null };
  }

  /** A gardener's or farmer's part (from its walk), or null for any other. */
  drive(sk, dt) {
    if (!sk.peachJob || sk.kind === 'banner') return null;
    const rate = this.rate ?? 1;
    return sk.peachJob === 'garden' ? this.gardenDrive(sk, dt, rate) : this.farmDrive(sk, dt, rate);
  }

  /** Out from the tree to a bare spot, kneeling there, and garden comes up. */
  gardenDrive(sk, dt, rate) {
    const s = this.s;
    const cfg = tuning.peach;
    const c = this.centre();
    if (!c) return { speed: 0, mood: 'pause' };
    let job = sk.pjob;
    if (!job) {
      const reach = Math.min(cfg.spreadMax, cfg.spreadStart + cfg.spreadPer * this.patches);
      for (let i = 0; i < 16 && !job; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.18 + Math.random() * Math.max(0.05, reach - 0.18);
        const p = c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        if (this.clear(p, 0.02)) job = sk.pjob = { at: p, t: 0 };
      }
      if (!job) return { speed: 0, mood: 'pause' };
    }
    const w = this.walk(sk, job.at, dt);
    if (w.duty) return w.duty;
    job.t += dt * rate;
    if (Math.random() < dt * 2) s.stain?.paint(job.at.x + (Math.random() - 0.5) * 0.1, job.at.z + (Math.random() - 0.5) * 0.1, 1, 0.06, 0.1);
    if (job.t >= cfg.gardenSec) {
      s.unicorns?.sprout(job.at);
      s.stain?.paint(job.at.x, job.at.z, 1, 0.14, 0.6);
      this.patches++;
      sk.pjob = null;
      sfx.chime(0.2);
    }
    return { speed: 0, mood: 'till' };
  }

  /** Where a farmer takes a sheaf: the windmill, the Tree-Man's ladder, or its feet. */
  sheafGoal() {
    const s = this.s;
    const mill = s.boneAge?.mill;
    if (mill && mill.rise >= 1) return { kind: 'mill', at: s.boneAge.millDoor().setY(0) };
    const T = this.tm;
    if (T?.opened) return { kind: 'tavern', at: T.mesh.userData.ladder.getWorldPosition(new THREE.Vector3()).setY(0) };
    const c = this.centre();
    return c ? { kind: 'feet', at: c.clone().add(new THREE.Vector3(0.12, 0, 0.12)) } : null;
  }

  /** Till, sow, cut and carry: the wheat round the Tree-Man. */
  farmDrive(sk, dt, rate) {
    const s = this.s;
    const cfg = tuning.peach;
    const bone = tuning.bone;
    const ba = s.boneAge;
    // carrying a sheaf: to the windmill, up into the tavern, or to its feet
    if (sk.carrying?.kind === 'sheaf') {
      const goal = this.sheafGoal();
      if (!goal) return { speed: 0, mood: 'pause' };
      const w = this.walk(sk, goal.at, dt, 0.06);
      if (w.duty) return w.duty;
      const from = sk.carrying.mesh.getWorldPosition(new THREE.Vector3());
      sk.carrying.mesh.removeFromParent();
      sk.carrying = null;
      if (goal.kind === 'tavern') {
        // taken up the ladder, into the tavern
        const mesh = makeSheaf(Math.floor(Math.random() * 1e6));
        s.scene.add(mesh);
        const to = this.tm.mesh.userData.back.getWorldPosition(new THREE.Vector3());
        let t = 0;
        s.animations.push((dt2) => {
          t = Math.min(1, t + dt2 / 1.2);
          mesh.position.lerpVectors(from, to, t);
          mesh.scale.setScalar(1 - 0.7 * t);
          if (t < 1) return true;
          mesh.removeFromParent();
          return false;
        });
        this.baking.push({ t: cfg.bakeSec });
        sfx.rustle(0.4);
      } else ba?.spawnSheaf(goal.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.06)), false);
      return { speed: 0, mood: 'pause' };
    }
    if (sk.carrying) return null;
    if (!ba) return { speed: 0, mood: 'pause' };
    let job = sk.pjob;
    if (job && (!this.plots.includes(job.plot) || (job.kind === 'cut' && job.plot.state !== 'ripe') || (job.kind === 'till' && job.plot.state !== 'bare'))) job = sk.pjob = null;
    if (!job) {
      const list = s.horde?.list ?? [];
      const free = (p) => !p.by || p.by === sk || !list.includes(p.by) || p.by.pjob?.plot !== p;
      const byNear = (a, b) => a.pos.distanceTo(sk.pos) - b.pos.distanceTo(sk.pos);
      const ripe = this.plots.filter((p) => p.state === 'ripe' && free(p)).sort(byNear);
      const bare = this.plots.filter((p) => p.state === 'bare' && free(p)).sort(byNear);
      if (ripe.length) job = { kind: 'cut', plot: ripe[0], t: 0 };
      else if (bare.length) job = { kind: 'till', plot: bare[0], t: 0 };
      else if (this.plots.length < cfg.maxPlots) {
        const plot = this.breakPlot();
        if (plot) job = { kind: 'till', plot, t: 0 };
      }
      if (!job) {
        // nothing to do: stand about near it
        const c = this.centre();
        if (c) {
          sk.idleAt ??= [0, 1, 2, 3, 4, 5].map((i) => c.clone().add(new THREE.Vector3(Math.cos(sk.id + i) * 0.3, 0, Math.sin(sk.id + i) * 0.3))).find((p) => this.clear(p, 0.02)) ?? c.clone();
          const w = this.walk(sk, sk.idleAt, dt, 0.08);
          if (w.duty) return w.duty;
        }
        return { speed: 0, mood: 'pause' };
      }
      job.plot.by = sk;
      sk.pjob = job;
    }
    const w = this.walk(sk, job.plot.pos, dt, 0.05);
    if (w.duty) return w.duty;
    job.t += dt * rate;
    if (Math.random() < dt * 3) s.dustPuff(job.plot.pos.clone().setY(s.groundHeight(job.plot.pos.x, job.plot.pos.z) + 0.01), false, 1);
    if (job.kind === 'till' && job.t >= bone.tillSec) {
      ba.sow(job.plot);
      job.plot.by = null;
      sk.pjob = null;
      if (Math.random() < 0.4) sfx.chatter();
    } else if (job.kind === 'cut' && job.t >= cfg.cutSec) {
      ba.clear(job.plot);
      job.plot.by = null;
      sk.pjob = null;
      s.shrine.carry(sk, makeSheaf(Math.floor(Math.random() * 1e6)), 'sheaf');
      sfx.rustle(0.6);
    }
    return { speed: 0, mood: 'till' };
  }

  /** A new plot, on the nearest ring round the Tree-Man with room. */
  breakPlot() {
    const c = this.centre();
    if (!c) return null;
    const sp = tuning.bone.plotSpacing;
    for (let ring = 0; ring < 6; ring++) {
      const r = 0.3 + ring * sp * 1.1;
      const n = Math.max(6, Math.floor((Math.PI * 2 * r) / (sp * 1.1)));
      const off = ring * 0.37;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2;
        const p = c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        if (!this.clear(p, sp * 0.95)) continue;
        const plot = { id: 900 + this.plots.length, pos: p, state: 'bare', t: 0, mesh: null, by: null };
        this.plots.push(plot);
        this.s.dustPuff(p.clone().setY(this.s.groundHeight(p.x, p.z) + 0.01), false, 2);
        return plot;
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ every frame

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.peach;
    this.rate = dt > 0 ? gameDt / dt : 1;
    if (this.dueIn != null) {
      this.dueIn -= gameDt;
      if (this.dueIn <= 0) {
        this.dueIn = null;
        this.arrive();
      }
    }
    for (const e of this.events) {
      e.t -= gameDt;
      if (e.t <= 0) e.fn();
    }
    this.events = this.events.filter((e) => e.t > 0);
    const P = this.p;
    if (P && !P.gone) this.updatePeach(P, dt, gameDt);
    if (this.tm) this.updateTreeMan(dt, gameDt);
    // the farmers' wheat grows and ripens as the bone field's does
    const bone = tuning.bone;
    for (const p of this.plots) {
      if (p.state === 'growing') {
        p.t += gameDt;
        const k = Math.min(1, p.t / bone.growSec);
        s.boneAge?.colour(p, k);
        if (k >= 1) p.state = 'ripe';
      } else if (p.state === 'stubble') {
        p.t += gameDt;
        if (p.t >= bone.stubbleSec) {
          p.state = 'bare';
          if (p.mesh) p.mesh.userData.stalks.visible = false;
        }
      }
      if (p.state === 'ripe' && p.mesh) p.mesh.userData.stalks.rotation.z = Math.sin(s.time * 1.4 + p.id) * 0.06;
    }
  }

  updatePeach(P, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.peach;
    const R = cfg.radius;
    if (!P.burst) {
      // rolling, and slowing
      P.pos.addScaledVector(P.vel, dt);
      P.vel.multiplyScalar(Math.max(0, 1 - cfg.friction * dt));
      // not up onto the box, nor off into the dark further than it came in
      const hx = BOX.w / 2 + R;
      const hz = BOX.d / 2 + R;
      if (Math.abs(P.pos.x) < hx && Math.abs(P.pos.z) < hz) {
        const ox = hx - Math.abs(P.pos.x);
        const oz = hz - Math.abs(P.pos.z);
        if (ox < oz) {
          P.pos.x = Math.sign(P.pos.x || 1) * hx;
          P.vel.x = 0;
        } else {
          P.pos.z = Math.sign(P.pos.z || 1) * hz;
          P.vel.z = 0;
        }
      }
      const r = Math.hypot(P.pos.x, P.pos.z);
      if (r > P.maxR) {
        P.pos.x *= P.maxR / r;
        P.pos.z *= P.maxR / r;
        const out = new THREE.Vector3(P.pos.x, 0, P.pos.z).normalize();
        const vo = P.vel.dot(out);
        if (vo > 0) P.vel.addScaledVector(out, -vo);
      }
      // turning over as it goes
      const sp = P.vel.length();
      if (P.arriving && sp < 0.02) {
        // come to rest: from now on, no further out than this
        P.arriving = false;
        P.maxR = Math.max(s.lightRadius + cfg.arriveOut, P.rest.length()) + 0.1;
      }
      if (sp > 1e-4) {
        const axis = new THREE.Vector3(P.vel.z, 0, -P.vel.x).normalize();
        P.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (sp * dt) / R));
        if (Math.random() < dt * sp * 6) sfx.rustle(0.15);
      }
    }
    // a wobble when it's tapped
    P.wobble = Math.max(0, P.wobble - dt * 3);
    const w = P.wobble * Math.sin(P.wobble * 20) * 0.08;
    // (shrivelling, on the garden side, round the tree's foot)
    let shrink = 1;
    let sink = 0;
    if (this.wither) {
      this.wither.t += gameDt;
      const k = Math.min(1, this.wither.t / cfg.witherSec);
      shrink = 1 - 0.5 * k;
      sink = R * 0.9 * k;
      P.mesh.userData.skin.color.setRGB(0.65 - 0.35 * k, 0.55 - 0.35 * k, 0.55 - 0.35 * k);
      if (k >= 1) {
        this.removePeach();
        this.wither = null;
        return;
      }
    }
    P.mesh.scale.set(R * shrink * (1 + w), R * shrink * (1 - w), R * shrink * (1 + w));
    const y = s.groundHeight(P.pos.x, P.pos.z) + R * 0.94 * shrink - sink;
    P.mesh.position.set(P.pos.x, y, P.pos.z);
    P.body.setNextKinematicTranslation({ x: P.pos.x, y, z: P.pos.z });
  }

  meters() {
    const out = {};
    if (this.dueIn != null) out.peach = `coming in ${this.dueIn.toFixed(0)}s`;
    const P = this.p;
    if (P && !P.gone) out.peach = P.burst ? `burst (${this.side})` : `${P.taps} of ${tuning.peach.tapsToOpen} taps, ${Math.hypot(P.pos.x, P.pos.z) < this.s.lightRadius - tuning.peach.lightIn ? 'in the light' : 'out in the margins'}`;
    if (this.tm) out['Tree-Man'] = `grown ${this.tm.growth.toFixed(2)}${this.tm.opened ? ', open' : ''}, fed ${this.fed}${this.baking.length ? `, ${this.baking.length} baking` : ''}`;
    const folk = (this.s.horde?.list ?? []).filter((sk) => sk.peachJob);
    if (folk.length || this.plots.length || this.patches) out['peach folk'] = `${folk.map((k) => (k.peachJob === 'garden' && k.pjob ? 'garden' : k.pjob?.kind) ?? (k.carrying ? 'carry' : k.state === 'held' ? 'climbing' : k.state === 'walk' ? 'idle' : k.state)).join(', ') || 'none'}; ${this.plots.length} plots, ${this.patches} gardens`;
    return out;
  }

  /** Debug: the peach at once (its side chosen, or its world's). */
  debugArrive(side = null) {
    this.forcedSide = side;
    if (!this.p || this.p.gone) {
      this.p = null;
      this.arrive();
    }
  }

  /** Debug: burst where it lies. */
  debugBurst() {
    if (this.p && !this.p.burst && !this.p.gone) this.burst();
  }

  /** Debug: the Tree-Man grows a quarter. */
  debugFeed() {
    if (this.tm) {
      if (this.tm.growth >= 1) this.tm.overfed++;
      this.tm.growth = Math.min(1, this.tm.growth + 0.25);
    }
  }
}
