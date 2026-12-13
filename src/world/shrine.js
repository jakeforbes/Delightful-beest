// Skulls, the mausoleum altar and the sewage shrine. See 5.6 (skulls and the shrine) in
// docs/design.md.
//
// A smashed skeleton leaves its skull. Skulls are loose things: food for the beest, or, dropped
// one on another, they stack. A stack of three grinds up out of the ground as a mausoleum
// altar, and from then on the skeletons kneel round it instead of going for the beest. Fed two
// poops, the altar becomes a sewage shrine, and the skeletons go to work: they fetch every
// poop lying about and tip it in. The banner torn from a bannerman, planted on it, keeps a
// crew of three on sanitation duty.
//
// What it's for (its focus) the player chooses by what they put on it: poop (sanitation: its muck
// brings up mushrooms round it and breeds flies, and the flies bring the frog), straw (agriculture:
// the field, the reaper, the cow and the windmill, bone.js) or eggshell (it lays eggs that hatch
// little birds, birds.js). Whichever's been given most lately is its focus, worn on its top.

import * as THREE from 'three';
import { spawnApple } from './wares2.js';
import { BOX } from './models.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeLooseSkull, makeLooseBanner, makeMausoleum, addSewage, plantBanner, addAltarCrowns } from './models.js';
import { sproutMushroom } from './mushrooms.js';
import { G_WORLD, G_LOOSE, G_GROUND, G_THROWN, groups } from './groups.js';

const SKULL_R = 0.032;
const SKULL_H = 0.058; // each skull up a stack

export class Shrine {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.skulls = [];
    this.stacks = []; // { pos, skulls[] }
    this.altar = null; // { pos, mesh, body, entity, rise }
    this.poopsIn = 0;
    this.sewage = false;
    this.flag = null; // the loose banner
    this.flagged = false; // planted on the altar
    this.flagBanner = null;
    this.recruitIn = 2;
    this.gurgleIn = 3;
    this.offered = { poop: 0, straw: 0, shell: 0 }; // given it, waning (its focus)
    this.muck = 0; // poops taken in, not yet spent on mushrooms and flies
    this.mushIn = 0;
    this.flyIn = 0;
    this.eggIn = 0;
    this.mushrooms = []; // the mushrooms it's brought up
    this.flyHome = null; // (its sludge, for flies to buzz round)
    this.crowns = null;
  }

  /**
   * What the altar's for: 'poop', 'straw' or 'shell', whichever's been given it most lately (at
   * shrine.focusFrom or more), or, before anything's been given, poop if it's a sewage shrine.
   */
  get focus() {
    const o = this.offered;
    let best = null;
    let most = tuning.shrine.focusFrom;
    for (const k of ['poop', 'straw', 'shell']) {
      if (o[k] >= most) {
        most = o[k];
        best = k;
      }
    }
    return best ?? (this.sewage ? 'poop' : null);
  }

  // ------------------------------------------------------------- skulls

  /** A smashed skeleton's skull pops off and lands near where it fell. */
  dropSkull(at) {
    const s = this.s;
    const mesh = makeLooseSkull();
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    s.scene.add(mesh);
    const start = at.clone().add(new THREE.Vector3(0, 0.22, 0));
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(start.x, start.y, start.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)))
        .setLinearDamping(0.8)
        .setAngularDamping(1.2),
    );
    s.world.createCollider(
      RAPIER.ColliderDesc.ball(SKULL_R).setDensity(350).setFriction(0.9).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const m = body.mass();
    body.applyImpulse({ x: (Math.random() - 0.5) * 0.4 * m, y: 0.6 * m, z: (Math.random() - 0.5) * 0.4 * m }, true);
    const skull = {
      name: 'skull',
      kind: 'skull',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'skull', amount: 1 },
      stack: null,
      onTap: () => {
        sfx.clatter(0.5);
        if (skull.stack) return;
        const mm = body.mass();
        body.applyImpulse({ x: 0, y: 0.5 * mm, z: 0 }, true);
        body.applyTorqueImpulse({ x: 0, y: 0.00002, z: 0 }, true);
      },
      onRollMove: (e) => !skull.stack && s.nudge(skull, e, 0.9, 1.3),
      onPick: () => {
        if (skull.stack) this.unstack(skull.stack);
        sfx.clatter(0.3);
      },
      onDrop: () => this.placed(skull),
    };
    s.holdable(skull, 0.12);
    mesh.traverse((o) => (o.userData.entity = skull));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(skull);
    s.foods.add(skull);
    this.skulls.push(skull);
    sfx.clatter(0.8);
    return skull;
  }

  /** Let go of: dropped on (or beside) another skull, it goes on top. */
  placed(skull) {
    if (skull.gone) return;
    const cfg = tuning.shrine;
    const p = skull.body.translation();
    const near = (q) => Math.hypot(q.x - p.x, q.z - p.z) < cfg.stackReach;
    // onto a stack, or onto a lone skull lying still
    let stack = this.stacks.find((st) => near(st.pos) && st.skulls.length < cfg.skullsForAltar);
    if (!stack) {
      const other = this.skulls.find((o) => o !== skull && !o.gone && !o.held && !o.stack && near(o.body.translation()));
      if (!other) return;
      const q = other.body.translation();
      stack = { pos: new THREE.Vector3(q.x, this.s.groundHeight(q.x, q.z), q.z), skulls: [] };
      this.stacks.push(stack);
      this.addToStack(stack, other);
    }
    this.addToStack(stack, skull);
    sfx.clatter(0.9);
    sfx.knock(0.3);
    if (stack.skulls.length >= cfg.skullsForAltar && !this.altar) this.raiseAltar(stack);
  }

  /**
   * Three skulls lying still together (loose, or a stack and a loose one beside it) come
   * together: they hop into a stack, and the altar rises.
   */
  gatherSkulls() {
    const cfg = tuning.shrine;
    const still = (sk) => !sk.gone && !sk.held && !sk.stack && sk.body.linvel && Math.hypot(...Object.values(sk.body.linvel())) < 0.05;
    const loose = this.skulls.filter(still);
    // each place a group could gather round: a stack, or a loose skull
    const centres = [
      ...this.stacks.map((st) => ({ pos: st.pos, stack: st })),
      ...loose.map((sk) => {
        const p = sk.body.translation();
        return { pos: new THREE.Vector3(p.x, 0, p.z), skull: sk };
      }),
    ];
    for (const c of centres) {
      if (c.stack?.gathering) continue;
      const near = loose.filter((sk) => {
        if (sk === c.skull) return false;
        const p = sk.body.translation();
        return Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < cfg.clusterReach;
      });
      const count = (c.stack ? c.stack.skulls.length : 1) + near.length;
      if (count < cfg.skullsForAltar) continue;
      let stack = c.stack;
      if (!stack) {
        const q = c.skull.body.translation();
        stack = { pos: new THREE.Vector3(q.x, this.s.groundHeight(q.x, q.z), q.z), skulls: [] };
        this.stacks.push(stack);
        this.addToStack(stack, c.skull);
      }
      for (const sk of near) if (stack.skulls.length < cfg.skullsForAltar) this.addToStack(stack, sk);
      stack.gathering = true;
      sfx.clatter(1);
      // a beat, stacked, then the ground gives
      this.s.afterDelay(0.6, () => {
        if (!this.altar && this.stacks.includes(stack) && stack.skulls.length >= cfg.skullsForAltar) this.raiseAltar(stack);
      });
      return;
    }
  }

  addToStack(stack, skull) {
    const s = this.s;
    skull.stack = stack;
    s.foods.delete(skull); // not food while it's part of something
    s.nudgeables.delete(skull);
    const body = skull.body;
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const i = stack.skulls.length;
    stack.skulls.push(skull);
    // each one grinning out toward the viewer, a little askew
    const at = { x: stack.pos.x, y: stack.pos.y + SKULL_R + i * SKULL_H, z: stack.pos.z };
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2 + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.15));
    body.setTranslation(at, true);
    body.setRotation(rot, true);
    body.setNextKinematicTranslation(at);
    body.setNextKinematicRotation(rot);
  }

  /** One taken off the stack: the stack comes apart, the rest tumble loose. */
  unstack(stack) {
    const s = this.s;
    this.stacks = this.stacks.filter((x) => x !== stack);
    for (const sk of stack.skulls) {
      sk.stack = null;
      if (sk.gone) continue;
      sk.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      s.foods.add(sk);
      s.nudgeables.add(sk);
    }
  }

  // ------------------------------------------------------------- the altar

  /** Three skulls stacked: a mausoleum grinds up out of the ground where they stood. */
  raiseAltar(stack) {
    const s = this.s;
    this.stacks = this.stacks.filter((x) => x !== stack);
    for (const sk of stack.skulls) {
      s.dustPuff(sk.body.translation(), false, 4);
      s.removeLoose(sk);
    }
    this.skulls = this.skulls.filter((x) => !x.gone);
    const pos = stack.pos.clone();
    const mesh = makeMausoleum();
    mesh.position.set(pos.x, pos.y - 0.32, pos.z);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z));
    s.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.11, 0.1, 0.09).setTranslation(0, 0.1, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
      body,
    );
    const entity = { name: 'mausoleum altar', onTap: () => sfx.knock(0.4) };
    mesh.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(mesh);
    this.altar = { pos, mesh, body, entity, rise: 0, skulls: 3, size: 0, scale: 1, collider: body.collider(0) };
    sfx.grind(1);
    sfx.darkStir(0.8);
    s.dustPuff(pos.clone().add(new THREE.Vector3(0, 0.05, 0)), false, 12);
    // whoever was clinging to the beest lets go: they have something better to attend to
    for (const sk of s.horde?.list ?? []) {
      if (!sk.grabbing) continue;
      s.horde.release(sk);
      sk.state = 'walk';
    }
  }

  /** A distance scaled to the altar's size. */
  reach(x) {
    return x * (this.altar?.scale ?? 1);
  }

  /**
   * A skull lying near the altar rolls to it and is set in a ring round its foot: each one
   * turned on from the last by the golden angle, out along a sunflower's spiral. And when the
   * skulls in it come to the next number of the Fibonacci sequence, it grows a size.
   */
  joinAltar(skull) {
    const s = this.s;
    const altar = this.altar;
    const cfg = tuning.shrine;
    const p = skull.body.translation();
    const from = new THREE.Vector3(p.x, p.y, p.z);
    const m = skull.mesh;
    s.removeLoose(skull);
    this.skulls = this.skulls.filter((x) => x !== skull);
    // its place in the spiral (in the altar's own frame, so it grows with it)
    const n = altar.skulls - 3;
    const a = n * 2.39996;
    const r = 0.16 + 0.026 * Math.sqrt(n);
    const slot = new THREE.Vector3(Math.cos(a) * r, 0.012, Math.sin(a) * r * 0.9);
    const ornament = makeLooseSkull();
    ornament.position.copy(slot);
    ornament.rotation.set(0, -a, -0.25); // grinning outward, sunk a little, tipped back
    ornament.visible = false;
    altar.mesh.add(ornament);
    s.scene.add(m);
    m.position.copy(from);
    let k = 0;
    s.animations.push((dt) => {
      k = Math.min(1, k + dt / 0.5);
      const to = altar.mesh.localToWorld(slot.clone());
      m.position.lerpVectors(from, to, k);
      m.position.y += Math.sin(Math.PI * k) * 0.06;
      if (k < 1) return true;
      m.removeFromParent();
      ornament.visible = true;
      sfx.clatter(0.5);
      return false;
    });
    altar.skulls++;
    const size = cfg.growAt.filter((x) => altar.skulls >= x).length - 1;
    if (size > altar.size) {
      altar.size = size;
      s.afterDelay(0.6, () => {
        sfx.grind(0.8);
        s.dustPuff(altar.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), false, 10);
        // a bigger stone body to match
        s.world.removeCollider(altar.collider, false);
        const k2 = 1 + cfg.growPerSize * altar.size;
        altar.collider = s.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.11 * k2, 0.1 * k2, 0.09 * k2).setTranslation(0, 0.1 * k2, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
          altar.body,
        );
      });
    }
  }

  /** Where offerings go in, in the world. */
  topOfAltar() {
    return this.altar.mesh.localToWorld(this.altar.mesh.userData.top.clone());
  }

  /** A poop slides into the altar (it's taken in: gone, and no flies). */
  takePoop(mesh, from) {
    const s = this.s;
    s.scene.add(mesh);
    mesh.position.copy(from);
    const to = this.topOfAltar();
    const s0 = mesh.scale.clone();
    let k = 0;
    s.animations.push((dt) => {
      k = Math.min(1, k + dt / 0.6);
      mesh.position.lerpVectors(from, to, k);
      mesh.position.y += Math.sin(Math.PI * k) * 0.08;
      mesh.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - k * k));
      if (k < 1) return true;
      mesh.removeFromParent();
      return false;
    });
    s.afterDelay(0.55, () => sfx.glug(this.sewage ? 0.8 : 0.6));
    this.poopsIn++;
    this.muck++;
    this.offered.poop += 1;
    if (!this.sewage && this.poopsIn >= tuning.shrine.poopsForShrine) s.afterDelay(0.7, () => this.becomeShrine());
  }

  becomeShrine() {
    if (this.sewage || !this.altar) return;
    this.sewage = true;
    addSewage(this.altar.mesh);
    this.altar.entity.name = 'sewage shrine';
    sfx.glug(1.3);
    sfx.gurgle(1);
    sfx.chatter();
  }

  /** A tuft of straw or a piece of eggshell, lying or let go near the altar: an offering. */
  offer(ent, kind) {
    const s = this.s;
    const p = ent.body.translation();
    const from = new THREE.Vector3(p.x, p.y, p.z);
    s.removeLoose(ent);
    const mesh = ent.mesh;
    s.scene.add(mesh);
    const to = this.topOfAltar();
    const s0 = mesh.scale.clone();
    let k = 0;
    s.animations.push((dt) => {
      k = Math.min(1, k + dt / 0.6);
      mesh.position.lerpVectors(from, to, k);
      mesh.position.y += Math.sin(Math.PI * k) * 0.08;
      mesh.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - k * k));
      if (k < 1) return true;
      mesh.removeFromParent();
      return false;
    });
    this.offered[kind] += kind === 'shell' ? Math.max(0.4, ent.scale ?? 1) : 1;
    sfx.rustle(0.5);
    s.afterDelay(0.5, () => (kind === 'shell' ? sfx.tink(0.4) : sfx.rustle(0.3)));
  }

  /** A loose poop, lying or let go near the altar. */
  absorb(poop) {
    const p = poop.body.translation();
    const from = new THREE.Vector3(p.x, p.y, p.z);
    this.s.flies?.forEach((f) => f.home === poop && (f.home = null));
    this.s.removeLoose(poop);
    this.takePoop(poop.mesh, from);
  }

  // ------------------------------------------------------------- the skeletons' part

  /**
   * What a walking skeleton does once there's an altar (null: carry on as before, after the
   * beest). Returns { speed, mood } for its pose. Called from SkeletonHorde.updateOne.
   */
  drive(sk, dt) {
    if (!this.altar) return null;
    // (with an altar they leave the beest alone: fealty is never hostile)
    const cfg = tuning.shrine;
    const walk = tuning.skeleton.walkSpeed;
    const work = walk * cfg.workSpeed;
    const home = this.altar.pos;
    // set down (or thrown) by the altar: it kneels and prays a while
    if (sk.letGoAt != null) {
      const near = Math.hypot(sk.pos.x - home.x, sk.pos.z - home.z) < this.reach(cfg.gatherRadius) + cfg.placeReach;
      if (this.s.time - sk.letGoAt < 6 && near && sk.kind !== 'banner') {
        sk.prayFor = cfg.praySec[0] + Math.random() * (cfg.praySec[1] - cfg.praySec[0]);
        this.endMischief(sk);
        sfx.chatter();
      }
      sk.letGoAt = null;
    }
    if (sk.prayFor > 0) {
      const kneel = this.kneel(sk, dt);
      if (kneel.mood !== 'worship') return kneel;
      const g = dt * (this.s.horde?.gameRate ?? 1); // (game time)
      sk.prayFor -= g;
      this.points = (this.points ?? 0) + g;
      if (sk.prayFor <= 0) {
        // done: up, and off it wanders
        sk.prayFor = 0;
        const a = Math.random() * Math.PI * 2;
        sk.mischief = { kind: 'wander', to: new THREE.Vector3(home.x + Math.cos(a) * 1.0, 0, home.z + Math.sin(a) * 0.8), pause: 1 };
      }
      return kneel;
    }
    // making off with what it's stolen, or at mischief already
    if (sk.loot || ['bicker', 'fight', 'steal'].includes(sk.mischief?.kind)) return this.unruly(sk, dt);
    // before the altar's earned its points, no work: only mischief (and prayer, set down by it)
    const working = this.s.taught || this.s.skinsAsked || (this.points ?? 0) >= cfg.pointsForJobs; // (the skin's choice made, either way: they're at work)
    if (!working && !sk.skinned && sk.kind !== 'banner' && !sk.guard) return this.unruly(sk, dt);
    // a skull to bring in (to the altar, or the windmill's pile), or one lying about to fetch
    const skullWork = this.skullDrive(sk, dt);
    if (skullWork) return skullWork;
    // what they've made (bread, eggs, mushrooms) they take to the beest's offering altar (and
    // build it first): offering.js
    const offering = this.s.offering?.drive(sk, dt, (goal, speed, stop) => this.walk(sk, goal, speed, dt, stop));
    if (offering) return offering;
    const focus = this.focus;
    // eggshell: they bring in loose pieces lying in the light
    if (sk.carrying?.kind === 'shell') {
      const d = this.walk(sk, home, work, dt, this.reach(cfg.deliverReach));
      if (d > this.reach(cfg.deliverReach)) return { speed: work, mood: 'carry' };
      const { mesh } = sk.carrying;
      const from = mesh.getWorldPosition(new THREE.Vector3());
      mesh.removeFromParent();
      sk.carrying = null;
      this.offered.shell += 0.6;
      this.slideIn(mesh, from);
      sfx.tink(0.4);
      return { speed: 0, mood: 'worship' };
    }
    if (focus === 'shell' && sk.kind !== 'banner' && !sk.guard) {
      let job = sk.job;
      if (!job || job.gone || job.held || job.claimedBy !== sk) {
        job = sk.job = this.findShell(sk);
        if (job) job.claimedBy = sk;
      }
      if (job) {
        const p = job.body.translation();
        const d = this.walk(sk, new THREE.Vector3(p.x, 0, p.z), work, dt, cfg.pickReach);
        if (d > cfg.pickReach) return { speed: work, mood: 'creep' };
        this.s.removeLoose(job);
        job.mesh.scale.setScalar(job.scale ?? 1);
        this.carry(sk, job.mesh, 'shell');
        sk.job = null;
        sfx.tink(0.3);
        return { speed: 0, mood: 'pause' };
      }
    }
    if (this.sewage && focus === 'poop' && sk.kind !== 'banner' && !sk.guard) {
      if (sk.carrying?.kind === 'poop') {
        const d = this.walk(sk, home, work, dt, this.reach(cfg.deliverReach));
        if (d > this.reach(cfg.deliverReach)) return { speed: work, mood: 'carry' };
        this.deliver(sk);
        return { speed: 0, mood: 'worship' };
      }
      let job = sk.job;
      if (!job || job.gone || job.held || job.claimedBy !== sk) {
        job = sk.job = this.findPoop(sk);
        if (job) job.claimedBy = sk;
      }
      if (job) {
        const p = job.body.translation();
        const d = this.walk(sk, new THREE.Vector3(p.x, 0, p.z), work, dt, cfg.pickReach);
        if (d > cfg.pickReach) return { speed: work, mood: 'creep' };
        this.pickPoop(sk, job);
        return { speed: 0, mood: 'pause' };
      }
    }
    // in the age of bone, idle hands farm
    const farm = this.s.boneAge?.farmDrive(sk, dt);
    if (farm) return farm;
    // nothing to do: untaught, they make mischief; taught (or the naked folk, or the bannerman),
    // they kneel round the altar, bowing to it (praying: it counts)
    if (!this.s.taught && !sk.skinned && sk.kind !== 'banner' && !sk.guard) return this.unruly(sk, dt);
    const kneel = this.kneel(sk, dt);
    if (kneel.mood === 'worship') this.points = (this.points ?? 0) + dt * (this.s.horde?.gameRate ?? 1);
    return kneel;
  }

  /** To its place in the ring round the altar, and kneel there facing it (the bannerman stands). */
  kneel(sk, dt) {
    const cfg = tuning.shrine;
    const walk = tuning.skeleton.walkSpeed;
    const home = this.altar.pos;
    const a = sk.id * 2.39996;
    const gr = this.reach(cfg.gatherRadius) + (this.altar.skulls > 3 ? 0.03 * Math.sqrt(this.altar.skulls - 3) * this.altar.scale : 0);
    const slot = new THREE.Vector3(home.x + Math.cos(a) * gr, 0, home.z + Math.sin(a) * gr * 0.8);
    const d = this.walk(sk, slot, walk * 1.4, dt, 0.03);
    if (d > 0.03) return { speed: walk * 1.4, mood: 'creep' };
    sk.heading = Math.atan2(-(home.z - sk.pos.z), home.x - sk.pos.x);
    return { speed: 0, mood: sk.kind === 'banner' ? 'rally' : 'worship' };
  }

  // ------------------------------------------------------------- mischief (untaught, idle)

  /** Its mischief's over (and the other's, if they were at it together). */
  endMischief(sk) {
    const m = sk.mischief;
    sk.mischief = null;
    if (m?.with && m.with.mischief?.with === sk) m.with.mischief = null;
  }

  /** Untaught and idle, with an altar to keep them off the beest: they wander, bicker, fight and steal. */
  unruly(sk, dt) {
    const s = this.s;
    const cfg = tuning.shrine.unruly;
    const walk = tuning.skeleton.walkSpeed;
    if (sk.loot) return this.makeOff(sk, dt);
    let m = sk.mischief;
    if (!m) m = sk.mischief = this.pickMischief(sk);
    const other = m.with;
    if (other && (!s.horde.list.includes(other) || other.state !== 'walk' || other.mischief?.with !== sk)) {
      sk.mischief = null;
      return { speed: 0, mood: 'pause' };
    }
    if (m.kind === 'wander') {
      const d = this.walk(sk, m.to, walk, dt, 0.04);
      if (d > 0.04) return { speed: walk, mood: 'creep' };
      m.pause -= dt;
      if (m.pause <= 0) sk.mischief = null;
      return { speed: 0, mood: 'pause' };
    }
    if (m.kind === 'bicker' || m.kind === 'fight') {
      const to = other.pos.clone().sub(sk.pos).setY(0);
      const d = to.length();
      sk.heading = Math.atan2(-to.z, to.x);
      const near = m.kind === 'fight' ? 0.15 : 0.22;
      if (d > near + 0.03) {
        sk.pos.addScaledVector(to.normalize(), Math.min(d - near, walk * 1.3 * dt));
        return { speed: walk * 1.3, mood: 'creep' };
      }
      m.t += dt;
      const lead = sk.id < other.id; // (one of the two decides how it ends)
      if (m.kind === 'bicker') {
        if (Math.random() < dt * 1.5) sfx.chatter();
        if (lead && m.t >= m.len) {
          if (Math.random() < cfg.fightChance) {
            const len = cfg.fightSec[0] + Math.random() * (cfg.fightSec[1] - cfg.fightSec[0]);
            sk.mischief = { kind: 'fight', with: other, t: 0, len, blowIn: 0.3 };
            other.mischief = { kind: 'fight', with: sk, t: 0, len, blowIn: 0.6 };
            sfx.clatter(0.6);
          } else this.endMischief(sk);
        }
        return { speed: 0, mood: 'rally' };
      }
      // fighting: blows by turns, a clatter, the other jolted
      m.blowIn -= dt;
      if (m.blowIn <= 0) {
        m.blowIn = cfg.blowEverySec * (0.7 + Math.random() * 0.6);
        sk.swing = 1;
        other.jolt = 1;
        other.yank = 1;
        sfx.knock(0.5);
        if (Math.random() < 0.4) s.dustPuff?.(other.pos.clone().setY(0.15), false, 1);
      }
      sk.swing = Math.max(0, (sk.swing ?? 0) - dt * 3);
      if (lead && m.t >= m.len) {
        const loser = Math.random() < cfg.killChance ? (Math.random() < 0.5 ? sk : other) : null;
        this.endMischief(sk);
        if (loser) s.horde.breakApart(loser); // (its skull, for the altar)
      }
      return { speed: 0, mood: 'strike' };
    }
    if (m.kind === 'steal') {
      const it = m.item;
      if (!this.stealable(it)) {
        sk.mischief = null;
        return { speed: 0, mood: 'pause' };
      }
      const p = it.body.translation();
      const d = this.walk(sk, new THREE.Vector3(p.x, 0, p.z), walk * 1.2, dt, tuning.shrine.pickReach);
      if (d > tuning.shrine.pickReach) return { speed: walk * 1.2, mood: 'creep' };
      this.takeLoot(sk, it);
      return { speed: 0, mood: 'pause' };
    }
    sk.mischief = null;
    return { speed: 0, mood: 'pause' };
  }

  /** What next: a theft (now and then), a quarrel with another idle one near, or a wander. */
  pickMischief(sk) {
    const s = this.s;
    const cfg = tuning.shrine.unruly;
    if ((this.stealIn ?? 0) <= 0 && Math.random() < cfg.stealChance) {
      let best = null;
      let bestD = Infinity;
      for (const e of s.holdables) {
        if (!this.stealable(e)) continue;
        const p = e.body.translation();
        const d = Math.hypot(p.x - sk.pos.x, p.z - sk.pos.z);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (best) {
        this.stealIn = cfg.stealEverySec;
        best.eyedBy = sk;
        return { kind: 'steal', item: best };
      }
    }
    if (Math.random() < cfg.bickerChance) {
      const other = s.horde.list.find(
        (o) => o !== sk && o.state === 'walk' && !o.skinned && !o.guard && o.kind !== 'banner' && !o.loot && !(o.prayFor > 0) && (!o.mischief || o.mischief.kind === 'wander') && o.pos.distanceTo(sk.pos) < cfg.bickerRange,
      );
      if (other) {
        const len = cfg.bickerSec[0] + Math.random() * (cfg.bickerSec[1] - cfg.bickerSec[0]);
        other.mischief = { kind: 'bicker', with: sk, t: 0, len };
        return { kind: 'bicker', with: other, t: 0, len };
      }
    }
    const a = Math.random() * Math.PI * 2;
    const r = 0.3 + Math.random() * Math.max(0.3, s.lightRadius - 0.5);
    return { kind: 'wander', to: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8), pause: cfg.wanderSec[0] + Math.random() * (cfg.wanderSec[1] - cfg.wanderSec[0]) };
  }

  /** A loose thing lying about in the light (not in the box, not a skull, not held, not already taken). */
  stealable(e) {
    if (!e || e.gone || e.held || e.stowed || e.stolenBy || e.eaten || !e.body || e.kind === 'skull' || e === this.s.beest) return false;
    const p = e.body.translation();
    if (Math.abs(p.x) < BOX.w / 2 && Math.abs(p.z) < BOX.d / 2) return false; // (the beest's box: not there)
    return Math.hypot(p.x, p.z) < this.s.lightRadius;
  }

  /** It snatches it up, and holds it out before it (the thing kept as it is, its body carried). */
  takeLoot(sk, e) {
    e.stolenBy = sk; // (not 'held': that's the player's finger)
    e.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    sk.loot = e;
    sk.mischief = null;
    sfx.rustle(0.4);
    this.s.afterDelay(0.2, () => sfx.chatter());
  }

  /** Off into the dark with it, looking back over its shoulder; out of the light, it's gone, and so is the thing. */
  makeOff(sk, dt) {
    const s = this.s;
    const e = sk.loot;
    // snatched back (the player's taken it), eaten, or gone: empty-handed, it carries on
    if (e.gone || e.held || e.stolenBy !== sk) {
      sk.loot = null;
      if (e.stolenBy === sk) e.stolenBy = null;
      return { speed: 0, mood: 'pause' };
    }
    const out = sk.pos.clone().setY(0);
    if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
    out.setLength(s.lightRadius + 0.8);
    const walk = tuning.skeleton.walkSpeed * 1.4;
    this.walk(sk, out, walk, dt, 0.01);
    const f = new THREE.Vector3(Math.cos(sk.heading), 0, -Math.sin(sk.heading));
    const hand = sk.pos.clone().addScaledVector(f, 0.09);
    e.body.setNextKinematicTranslation({ x: hand.x, y: s.groundHeight(hand.x, hand.z) + 0.16, z: hand.z });
    if (Math.hypot(sk.pos.x, sk.pos.z) > s.lightRadius + 0.5) {
      // gone, and what it took with it
      sk.loot = null;
      e.stolenBy = null;
      s.removeLoose(e);
      s.horde.remove(sk);
      this.stolen = (this.stolen ?? 0) + 1;
    }
    return { speed: walk, mood: 'carry' };
  }

  /** Made to drop it (grabbed, knocked about, broken): it falls where the thief stood. */
  dropLoot(sk) {
    const e = sk.loot;
    if (!e) return;
    sk.loot = null;
    e.stolenBy = null;
    if (e.gone || !e.body) return;
    e.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    e.body.setLinvel({ x: 0, y: 0.5, z: 0 }, true);
    e.body.wakeUp();
  }

  /** Step toward goal (on the ground), stopping `stop` short. Returns the distance before the step. */
  walk(sk, goal, speed, dt, stop) {
    const to = goal.clone().sub(sk.pos).setY(0);
    const d = to.length();
    if (d > stop) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d - stop * 0.5, speed * dt));
    }
    return d;
  }

  /** A piece of eggshell (in the light) slides into the altar. */
  slideIn(mesh, from) {
    const s = this.s;
    s.scene.add(mesh);
    const to = this.topOfAltar();
    const s0 = mesh.scale.clone();
    let k = 0;
    s.animations.push((dt) => {
      k = Math.min(1, k + dt / 0.6);
      mesh.position.lerpVectors(from, to, k);
      mesh.position.y += Math.sin(Math.PI * k) * 0.08;
      mesh.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - k * k));
      if (k < 1) return true;
      mesh.removeFromParent();
      return false;
    });
  }

  /** The nearest loose piece of eggshell in the light nobody else is fetching. */
  findShell(sk) {
    const s = this.s;
    const list = s.horde?.list ?? [];
    let best = null;
    let bestD = Infinity;
    for (const f of s.foods ?? []) {
      if (f.food?.kind !== 'shell' || f.gone || f.held || !f.body) continue;
      const c = f.claimedBy;
      if (c && c !== sk && list.includes(c) && c.job === f) continue;
      const p = f.body.translation();
      if (Math.hypot(p.x, p.z) > s.lightRadius) continue;
      const d = Math.hypot(p.x - sk.pos.x, p.z - sk.pos.z);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /** The nearest poop nobody else is fetching (and not one an apple pip is growing in). */
  findPoop(sk) {
    const list = this.s.horde?.list ?? [];
    let best = null;
    let bestD = Infinity;
    for (const poop of this.s.poops ?? []) {
      if (poop.gone || poop.held || poop.planted || poop.sprout) continue; // (not one the hidden seed is planted in, nor one growing a mushroom)
      const c = poop.claimedBy;
      if (c && c !== sk && list.includes(c) && c.job === poop) continue;
      const p = poop.body.translation();
      const d = Math.hypot(p.x - sk.pos.x, p.z - sk.pos.z);
      if (d < bestD) {
        bestD = d;
        best = poop;
      }
    }
    return best;
  }

  /** Scooped up in its bony hands, held out in front, at arm's length. */
  pickPoop(sk, poop) {
    const s = this.s;
    s.flies?.forEach((f) => f.home === poop && (f.home = null));
    const quality = poop.quality;
    s.removeLoose(poop);
    const mesh = poop.mesh;
    this.carry(sk, mesh, 'poop', { quality });
    sk.job = null;
    sfx.squelch(0.3);
    if (Math.random() < 0.5) sfx.chatter();
  }

  deliver(sk) {
    const { mesh } = sk.carrying;
    const from = mesh.getWorldPosition(new THREE.Vector3());
    mesh.removeFromParent();
    sk.carrying = null;
    this.takePoop(mesh, from);
  }

  /** Knocked about while carrying something: it drops it where it stands. */
  dropCarried(sk) {
    const c = sk.carrying;
    if (!c) return;
    c.mesh.removeFromParent();
    sk.carrying = null;
    if (c.kind === 'skull') this.dropSkull(sk.pos.clone().setY(0));
    else if (c.kind === 'sheaf') this.s.boneAge?.spawnSheaf(sk.pos.clone().setY(0), false);
    else if (c.kind === 'apple') spawnApple(this.s, sk.pos.clone().setY(0.06));
    else if (c.kind === 'gem') this.s.gems?.spawn(sk.pos.clone(), c.colour);
    else if (c.kind === 'shell') this.s.spawnShards(sk.pos.clone().setY(0.04), 1, null, 0.2);
    else if (c.kind === 'good') this.s.offering?.dropGood(sk, c);
    else this.s.spawnPoop(sk.pos.clone(), c.quality);
  }

  /** Something held out in front, at arm's length, as it walks. */
  carry(sk, mesh, kind, extra = {}) {
    sk.parts.body.add(mesh);
    mesh.position.set(0.085, 0.1, 0);
    mesh.rotation.set(0, kind === 'skull' ? -Math.PI / 2 : 0, 0);
    sk.carrying = { mesh, kind, ...extra };
  }

  /** It comes in out of the dark with a skull it's dug up, for the altar. */
  bear(sk) {
    this.carry(sk, makeLooseSkull(), 'skull');
    sk.name = 'skeleton with a skull';
  }

  /** Where a skull goes: the windmill's pile, while one's being raised, otherwise the altar. */
  skullHome() {
    return this.s.boneAge?.pile?.pos ?? this.altar.pos;
  }

  /**
   * Skulls: one it's carrying, it takes home (and tosses on); otherwise, now and then, it fetches
   * one lying loose in the light that nobody else is after (not one in a stack, or by its home).
   */
  skullDrive(sk, dt) {
    if (sk.kind === 'banner' || sk.guard) return null;
    const cfg = tuning.shrine;
    const walk = tuning.skeleton.walkSpeed * cfg.workSpeed;
    if (sk.carrying?.kind === 'skull') {
      const home = this.skullHome();
      const d = this.walk(sk, home.clone().setY(0), walk, dt, cfg.skullDropReach);
      if (d > cfg.skullDropReach) return { speed: walk, mood: 'carry' };
      // tossed onto the heap: it rolls in
      const { mesh } = sk.carrying;
      mesh.removeFromParent();
      sk.carrying = null;
      sk.name = 'skeleton';
      const at = sk.pos.clone().lerp(home, 0.6).setY(0);
      this.dropSkull(at);
      if (Math.random() < 0.5) sfx.chatter();
      return { speed: 0, mood: 'worship' };
    }
    if (sk.carrying) return null;
    let job = sk.skullJob;
    if (!job || job.gone || job.held || job.stack || job.claimedBy !== sk) {
      if (job?.claimedBy === sk) job.claimedBy = null;
      job = sk.skullJob = this.findSkull(sk);
      if (job) job.claimedBy = sk;
    }
    if (!job) return null;
    const p = job.body.translation();
    const d = this.walk(sk, new THREE.Vector3(p.x, 0, p.z), walk, dt, cfg.pickReach);
    if (d > cfg.pickReach) return { speed: walk, mood: 'creep' };
    // scooped up
    this.s.removeLoose(job);
    this.skulls = this.skulls.filter((x) => x !== job);
    sk.skullJob = null;
    this.carry(sk, makeLooseSkull(), 'skull');
    sfx.clatter(0.4);
    return { speed: 0, mood: 'pause' };
  }

  /** A loose skull, still, in the light, not already at its home and not claimed by another. */
  findSkull(sk) {
    const list = this.s.horde?.list ?? [];
    const home = this.skullHome();
    const reach = this.s.boneAge?.pile ? tuning.bone.pileReach : this.reach(tuning.shrine.skullReach);
    let best = null;
    let bestD = Infinity;
    for (const sku of this.skulls) {
      if (sku.gone || sku.held || sku.stack) continue;
      const c = sku.claimedBy;
      if (c && c !== sk && list.includes(c) && c.skullJob === sku) continue;
      const p = sku.body.translation();
      if (Math.hypot(p.x, p.z) > this.s.lightRadius) continue;
      if (Math.hypot(p.x - home.x, p.z - home.z) < reach * 1.2) continue; // (it'll roll in by itself)
      const d = Math.hypot(p.x - sk.pos.x, p.z - sk.pos.z);
      if (d < bestD) {
        bestD = d;
        best = sku;
      }
    }
    return best;
  }

  // ------------------------------------------------------------- the banner

  /** The banner, torn from a bannerman, falls loose. */
  spawnFlag(at) {
    const s = this.s;
    const mesh = makeLooseBanner();
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.2, 0);
    mesh.add(target);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, Math.max(at.y, 0.15), at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, Math.random() * 6, Math.PI / 2)))
        .setLinearDamping(1)
        .setAngularDamping(2),
    );
    s.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.26, 0.015).setDensity(150).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const flag = {
      name: 'banner',
      kind: 'banner',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      onTap: () => {
        sfx.flutter();
        const m = body.mass();
        body.applyImpulse({ x: 0, y: 0.3 * m, z: 0 }, true);
      },
      onPick: () => {
        flag.handled = true; // (only the player plants it: it doesn't plant itself, falling by the altar)
        sfx.flutter();
      },
      onDrop: () => this.tryPlant(),
    };
    s.holdable(flag, 0.15);
    mesh.traverse((o) => (o.userData.entity = flag));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    this.flag = flag;
    return flag;
  }

  /** Dropped by the altar (or the shrine), the banner is planted on its roof. */
  tryPlant() {
    const f = this.flag;
    if (!f || f.gone || f.held || !this.altar || this.flagged) return;
    const p = f.body.translation();
    if (Math.hypot(p.x - this.altar.pos.x, p.z - this.altar.pos.z) > this.reach(tuning.shrine.flagReach)) return;
    this.s.removeLoose(f);
    this.flag = null;
    this.flagged = true;
    this.flagBanner = plantBanner(this.altar.mesh);
    this.recruitIn = 2;
    sfx.flutter();
    sfx.knock(0.6);
    sfx.chatter();
  }

  // ------------------------------------------------------------- every frame

  /** realDt for movement, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.shrine;
    this.skulls = this.skulls.filter((x) => !x.gone);
    for (const sk of this.skulls) if (!sk.stack) s.impactSound(sk, (v) => sfx.clatter(0.3 * v));
    if (this.flag && !this.flag.gone) {
      s.impactSound(this.flag, (v) => sfx.knock(0.2 * v));
      if (!this.flag.held && this.flag.handled) this.tryPlant(); // thrown onto it
    }
    if (!this.altar) this.gatherSkulls();
    const altar = this.altar;
    if (!altar) return;
    this.altarSec = (this.altarSec ?? 0) + gameDt; // (for the skin, at the latest: stages/hatchling.js)
    this.stealIn = Math.max(0, (this.stealIn ?? 0) - gameDt);
    // grinding up out of the ground, shuddering
    if (altar.rise < 1) {
      altar.rise = Math.min(1, altar.rise + dt / 1.5);
      const k = 1 - Math.pow(1 - altar.rise, 3);
      altar.mesh.position.y = altar.pos.y - 0.32 * (1 - k);
      altar.mesh.position.x = altar.pos.x + (altar.rise < 1 ? (Math.random() - 0.5) * 0.006 : 0);
      if (Math.random() < dt * 12 && altar.rise < 1) s.dustPuff(altar.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.24, 0.02, (Math.random() - 0.5) * 0.2)), false, 1);
    }
    // it grows to its size (after a skull that makes the next Fibonacci number)
    const goalScale = 1 + cfg.growPerSize * altar.size;
    if (Math.abs(goalScale - altar.scale) > 1e-3) {
      altar.scale += (goalScale - altar.scale) * Math.min(1, dt * 1.5);
      altar.mesh.scale.setScalar(altar.scale);
    }
    // skulls lying by it join it
    if (altar.rise >= 1) {
      for (const sk of [...this.skulls]) {
        if (sk.gone || sk.held) continue;
        const q = sk.body.translation();
        const v = sk.stack ? 0 : Math.hypot(...Object.values(sk.body.linvel()));
        const pile = s.boneAge?.pile; // (not one lying at the windmill's heap)
        if (pile && Math.hypot(q.x - pile.pos.x, q.z - pile.pos.z) < tuning.bone.pileReach * 1.5) continue;
        if (v < 0.3 && Math.hypot(q.x - altar.pos.x, q.z - altar.pos.z) < this.reach(cfg.skullReach)) {
          if (sk.stack) this.unstack(sk.stack);
          this.joinAltar(sk);
        }
      }
    }
    // straw and eggshell lying (or dropped) by it go in: offerings (its focus)
    if (altar.rise >= 1) {
      for (const t of s.tufts ?? []) {
        if (t.gone || t.held || !t.body || (t.burned ?? 0) > 0.3) continue;
        const p = t.body.translation();
        if (Math.hypot(p.x - altar.pos.x, p.z - altar.pos.z) < this.reach(cfg.absorbReach)) this.offer(t, 'straw');
      }
      for (const f of [...(s.foods ?? [])]) {
        if (f.food?.kind !== 'shell' || f.gone || f.held || !f.body) continue;
        const p = f.body.translation();
        if (Math.hypot(p.x - altar.pos.x, p.z - altar.pos.z) < this.reach(cfg.absorbReach)) this.offer(f, 'shell');
      }
      this.updateFocus(dt, gameDt);
    }
    // poops lying (or dropped) by it slide in
    for (const poop of s.poops ?? []) {
      if (poop.gone || poop.held || poop.planted) continue; // (not one the hidden seed is planted in)
      const p = poop.body.translation();
      if (Math.hypot(p.x - altar.pos.x, p.z - altar.pos.z) < this.reach(cfg.absorbReach)) this.absorb(poop);
    }
    if (this.flagBanner) this.flagBanner.rotation.y = Math.sin(s.time * 1.7) * 0.35;
    if (this.sewage) {
      // it bubbles and gurgles to itself
      for (const [i, b] of altar.mesh.userData.bubbles.entries()) {
        const ph = (s.time * 0.6 + i * 0.27) % 1;
        b.visible = ph < 0.5;
        const a = i * 1.9;
        b.position.set(Math.cos(a) * 0.1, 0.034 + ph * 0.01, 0.06 + Math.sin(a) * 0.07);
        b.scale.setScalar(0.4 + ph * 1.6);
      }
      this.gurgleIn -= gameDt;
      if (this.gurgleIn <= 0) {
        this.gurgleIn = 4 + Math.random() * 5;
        sfx.gurgle(0.5);
      }
    }
    // the banner planted: a crew of skeletons always keeps the shrine
    const horde = s.horde;
    if (this.flagged && this.sewage && horde) {
      const crew = horde.list.filter((sk) => sk.kind !== 'banner').length;
      if (crew < cfg.crew) {
        this.recruitIn -= gameDt;
        if (this.recruitIn <= 0) {
          this.recruitIn = cfg.recruitSec;
          const a = Math.random() * Math.PI * 2;
          horde.spawn('rise', altar.pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.3)));
        }
      } else this.recruitIn = Math.min(this.recruitIn, cfg.recruitSec);
    }
  }

  /**
   * What's given it wanes; its focus shows on its top, and does its work: poop (muck: mushrooms
   * round it, flies), straw (the farm: bone.js, via boneAge.farming), eggshell (eggs: birds.js).
   */
  updateFocus(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.shrine;
    const altar = this.altar;
    const fade = Math.exp(-gameDt / cfg.focusMemorySec);
    for (const k of Object.keys(this.offered)) this.offered[k] *= fade;
    const focus = this.focus;
    if (!this.crowns) this.crowns = addAltarCrowns(altar.mesh, new THREE.Vector3(0.045, 0.27, -0.02));
    this.crowns.straw.visible = focus === 'straw';
    this.crowns.shell.visible = focus === 'shell';
    if (this.crowns.straw.visible) this.crowns.straw.rotation.y += dt * 0.2;
    this.mushrooms = this.mushrooms.filter((m) => !m.gone && !m.stowed && !m.held);
    if (focus === 'poop' && this.muck > 0) {
      // its muck brings up mushrooms round its foot
      this.mushIn -= gameDt;
      if (this.mushIn <= 0) {
        this.mushIn = cfg.mushroomEverySec * (0.7 + Math.random() * 0.6);
        if (this.mushrooms.length < cfg.maxMushrooms) {
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = this.reach(cfg.mushroomRing) * (0.8 + Math.random() * 0.5);
            const at = new THREE.Vector3(altar.pos.x + Math.cos(a) * r, 0, altar.pos.z + Math.sin(a) * r);
            const inBox = Math.abs(at.x) < 0.62 && Math.abs(at.z) < 0.42;
            if (inBox || s.groundHeight(at.x, at.z) > 0.002 || Math.hypot(at.x, at.z) > s.lightRadius + 0.2) continue;
            const m = sproutMushroom(s, at);
            this.mushrooms.push(m);
            if (m.food.kind !== 'toadstool') s.offering?.produced(m, 'mushroom'); // (they know a toadstool)
            this.muck = Math.max(0, this.muck - 0.5);
            sfx.squelch(0.25);
            break;
          }
        }
      }
      // and its sludge breeds flies (which bring the frog)
      this.flyIn -= gameDt;
      if (this.flyIn <= 0) {
        this.flyIn = cfg.flyEverySec * (0.7 + Math.random() * 0.6);
        this.flyHome ??= { name: 'sewage shrine', body: altar.body, mesh: altar.mesh, flies: 0, gone: false };
        if (this.flyHome.flies < cfg.maxFlies) {
          s.spawnFly(this.flyHome);
          this.muck = Math.max(0, this.muck - 0.25);
        }
      }
    }
    if (focus === 'shell' && s.birds) {
      // it lays an egg, which rolls off its ledge
      this.eggIn -= gameDt;
      if (this.eggIn <= 0) {
        this.eggIn = cfg.eggEverySec * (0.7 + Math.random() * 0.6);
        if (s.birds.eggs.filter((e) => !e.gone).length < cfg.maxEggs) {
          const at = this.topOfAltar();
          const a = Math.random() * Math.PI * 2;
          s.offering?.produced(s.birds.layEgg(at, new THREE.Vector3(Math.cos(a) * 0.25, 0, Math.abs(Math.sin(a)) * 0.25 + 0.1)), 'egg');
          sfx.knock(0.2);
        }
      }
    }
  }

  /** Debug: something given to the altar at once (its focus). */
  debugOffer(kind) {
    if (!this.altar) this.debugAltar();
    this.offered[kind] += 3;
    if (kind === 'poop') {
      this.muck += 3;
      if (!this.sewage) this.becomeShrine();
    }
    this.mushIn = this.flyIn = this.eggIn = 0;
  }

  /** Debug: three skulls in a row in front of the box, to stack. */
  debugSkulls() {
    for (const x of [-0.18, 0, 0.18]) this.dropSkull(new THREE.Vector3(x, 0, 0.62));
  }

  /** Debug: an altar, raised at once from three skulls, out in front of the box. */
  debugAltar() {
    if (this.altar) return;
    const pos = new THREE.Vector3(0, 0, 0.62);
    pos.y = this.s.groundHeight(pos.x, pos.z);
    const stack = { pos, skulls: [] };
    this.stacks.push(stack);
    for (let i = 0; i < 3; i++) {
      const before = this.skulls.length;
      this.dropSkull(pos.clone());
      const skull = this.skulls[before] ?? this.skulls.at(-1);
      if (skull) this.addToStack(stack, skull);
    }
    this.raiseAltar(stack);
  }

  meters() {
    const out = {};
    const loose = this.skulls.filter((x) => !x.stack).length;
    if (loose) out.skulls = loose;
    if (this.stacks.length) out['skull stacks'] = this.stacks.map((st) => st.skulls.length).join(', ');
    if (this.altar) {
      const next = tuning.shrine.growAt.find((x) => x > this.altar.skulls);
      const c = tuning.shrine;
      const p = this.points ?? 0;
      const next2 = !this.s.taught && p < c.pointsForJobs ? `jobs at ${c.pointsForJobs}` : !this.s.skinsAsked ? `skin at ${c.pointsForSkin} or ${Math.max(0, c.skinFallbackSec - (this.altarSec ?? 0)).toFixed(0)}s` : !this.s.bruegelAsked && !this.s.skinsAllowed ? `Bruegel at ${c.pointsForBruegel}, tier ${c.bruegelTier}` : 'done';
      out.shrine = `${this.sewage ? 'sewage shrine' : 'mausoleum altar'}, tier ${this.altar.size + 1}, ${this.altar.skulls} skulls (grows at ${next ?? '—'}), ${this.poopsIn} poop${this.poopsIn === 1 ? '' : 's'} in${this.flagged ? ', bannered' : ''}; points ${p.toFixed(0)} (${next2}); ${this.stolen ?? 0} things stolen`;
      const o = this.offered;
      out['altar focus'] = `${this.focus ?? 'none'} (poop ${o.poop.toFixed(1)}, straw ${o.straw.toFixed(1)}, shell ${o.shell.toFixed(1)}; muck ${this.muck.toFixed(1)})`;
      const workers = (this.s.horde?.list ?? []).filter((sk) => sk.carrying || sk.job).length;
      if (this.sewage) out['on duty'] = workers;
    }
    if (this.flag && !this.flag.gone) out.banner = 'loose';
    return out;
  }
}
