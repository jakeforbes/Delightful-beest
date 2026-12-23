// The offering altar (5.6, the offering altar, in docs/design.md). What the altar's skeletons
// make (the mushrooms its muck brings up, the eggs it lays, the windmill's bread) is for the
// beest. Once they've been taught order (Bruegel's bargain: 5.6f, bruegel.js), they build it a
// little altar of their own in its box, and carry the goods to it, and lay them on it, and bow.
// One altar takes them all (and the naked folk's apples too, garden.js). The beest eats from it
// whenever it's hungry, and the player can take from it to feed it by hand. Taught, they wear
// wide straw hats at their work.
//
// Untaught, they leave what's made lying about, and only pray at the altar.
//
// They build it as soon as they're taught and there's anything made to bring (with the farm,
// that's once the windmill's up and baking: so the windmill's built first).

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeOfferingAltar, addWorkHat, BOX } from './models.js';
import { sproutMushroom } from './mushrooms.js';
import { spawnApple } from './wares2.js';
import { spawnFruit, FRUITS } from './fruit.js';
import { G_WORLD, G_LOOSE, G_THROWN, groups } from './groups.js';

export class Offering {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.produce = []; // things made for the beest, lying about, to bring
    this.goods = []; // things laid on the altar
    this.site = null; // the altar being built: { pos, rot, mesh, work, shown }
    this.table = null; // the altar built: { pos, rot, mesh, body }
    this.brought = 0;
    this.rate = 1; // game time per real second (the debug speed)
  }

  /** Something the altar's work made (`kind`: 'bread', 'egg' or 'mushroom'): for the beest. */
  produced(ent, kind) {
    if (!ent) return;
    ent.produce = kind;
    this.produce.push(ent);
  }

  /** Goods lying about, made for the beest and not yet brought. */
  waiting() {
    return this.produce.filter((e) => !e.gone).length;
  }

  /** The nearest thing on it a hungry beest will eat (it goes to it when hungry, not only starving). */
  forBeest(b) {
    let best = null;
    let bestD = Infinity;
    for (const g of this.onIt()) {
      if (!b.takes(g)) continue;
      const p = g.body.translation();
      const d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z);
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    return best;
  }

  /** Where it goes: in the box, against the long wall on the altar's side, off to one end. */
  spot() {
    const s = this.s;
    const a = s.shrine?.altar?.pos ?? new THREE.Vector3(0, 0, 1);
    const side = a.z >= 0 ? 1 : -1;
    const end = a.x > 0.05 ? -1 : 1; // (the end away from the altar, if it's off to one side)
    const z = side * (BOX.d / 2 - BOX.wall - 0.06 * tuning.offering.size);
    const x = end * 0.3;
    return { pos: new THREE.Vector3(x, s.groundHeight(x, z), z), rot: side > 0 ? Math.PI : 0 };
  }

  /** To the world from the altar's own frame. */
  world(local, where = this.table ?? this.site) {
    return local.clone().multiplyScalar(tuning.offering.size).applyAxisAngle(new THREE.Vector3(0, 1, 0), where.rot).add(where.pos);
  }

  /** The skeletons mark out the place and start building it. */
  startSite() {
    const s = this.s;
    const { pos, rot } = this.spot();
    const mesh = makeOfferingAltar(Math.floor(Math.random() * 1e6));
    mesh.position.copy(pos);
    mesh.rotation.y = rot;
    mesh.scale.setScalar(tuning.offering.size);
    for (const p of mesh.userData.pieces) p.visible = false;
    s.scene.add(mesh);
    this.site = { pos, rot, mesh, work: 0, shown: 0 };
    sfx.chatter();
  }

  /** Built: it takes things set on it, and lights its candles. */
  finish() {
    const s = this.s;
    const site = this.site;
    const ud = site.mesh.userData;
    for (const p of ud.pieces) p.visible = true;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), site.rot);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(site.pos.x, site.pos.y, site.pos.z).setRotation(q));
    const k = tuning.offering.size;
    s.world.createCollider(
      RAPIER.ColliderDesc.cuboid(ud.half.x * k, ud.half.y * k, ud.half.z * k).setTranslation(0, ud.half.y * k, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
      body,
    );
    const entity = { name: 'the offering altar', onTap: () => sfx.knock(0.3) };
    site.mesh.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(site.mesh);
    this.table = { pos: site.pos, rot: site.rot, mesh: site.mesh, body };
    this.site = null;
    sfx.chime?.(0.4);
    s.afterDelay(0.6, () => sfx.chatter());
  }

  /** Things on it now. */
  onIt() {
    return this.goods.filter((g) => !g.gone && !g.held);
  }

  /** Room on it, less what's on its way. */
  room() {
    const list = this.s.horde?.list ?? [];
    const coming = list.filter((sk) => sk.carrying?.kind === 'good').length;
    return tuning.offering.maxGoods - this.onIt().length - coming;
  }

  /** An empty spot on its top, in the world. */
  freeSlot() {
    const ud = this.table.mesh.userData;
    const on = this.onIt().map((g) => g.body.translation());
    for (const l of ud.slots) {
      const w = this.world(l);
      if (!on.some((p) => Math.hypot(p.x - w.x, p.z - w.z) < 0.035 * tuning.offering.size)) return w;
    }
    return this.world(ud.slots[Math.floor(Math.random() * ud.slots.length)]);
  }

  /** Where a skeleton stands to lay something on it: before its front. */
  front(dist = 0.1) {
    return this.world(new THREE.Vector3(0, 0, dist)).setY(0);
  }

  /** A good, set down at `at` (on the altar, or dropped): a loose thing again. */
  place(kind, foodKind, at) {
    const s = this.s;
    if (kind === 'bread') return s.boneAge.spawnLoaf(at, at, true);
    if (kind === 'egg') return s.birds.layEgg(at);
    if (kind === 'apple') return spawnApple(s, at);
    if (FRUITS.includes(kind)) return spawnFruit(s, kind, at);
    const m = sproutMushroom(s, at, foodKind ?? 'mushroom');
    m.mesh.position.copy(at);
    m.body.setTranslation({ x: at.x, y: at.y, z: at.z }, true);
    m.pluck();
    return m;
  }

  /** Knocked about carrying one: it falls where it stands, to be fetched again. */
  dropGood(sk, c) {
    const at = sk.pos.clone().setY(this.s.groundHeight(sk.pos.x, sk.pos.z) + 0.03);
    this.produced(this.place(c.good, c.food, at), c.good);
  }

  /**
   * A skeleton's work for the beest's altar (from the shrine's drive): bowing to it after laying
   * something on it; carrying a good to it; building it; or fetching a good lying about to bring.
   * `walk(goal, speed, stop)` steps it toward `goal`, returning how far it is.
   */
  drive(sk, dt, walk) {
    if (!this.s.taught || sk.kind === 'banner' || sk.guard) return null;
    const cfg = tuning.offering;
    const work = tuning.skeleton.walkSpeed * tuning.shrine.workSpeed;
    const T = this.table;
    if (sk.offerBow > 0 && T) {
      sk.offerBow -= dt;
      const to = T.pos.clone().sub(sk.pos);
      sk.heading = Math.atan2(-to.z, to.x);
      return { speed: 0, mood: 'worship' };
    }
    if (sk.carrying?.kind === 'good') {
      if (!T) return null;
      const d = walk(this.front(), work, cfg.layReach);
      if (d > cfg.layReach) return { speed: work, mood: 'carry' };
      const c = sk.carrying;
      c.mesh.removeFromParent();
      sk.carrying = null;
      const g = this.place(c.good, c.food, this.freeSlot().add(new THREE.Vector3(0, 0.02, 0)));
      g.offered = true;
      this.goods.push(g);
      this.brought++;
      sk.offerBow = cfg.bowSec;
      sfx.thud(0.2);
      if (Math.random() < 0.5) this.s.afterDelay(0.4, () => sfx.chatter());
      return { speed: 0, mood: 'worship' };
    }
    if (sk.carrying) return null;
    const site = this.site;
    if (site) {
      // building: a few of them at it, kneeling at its ends
      const list = this.s.horde?.list ?? [];
      const crew = list.filter((o) => o.building === site);
      if (sk.building !== site && crew.length >= cfg.builders) return null;
      sk.building = site;
      const i = crew.indexOf(sk);
      const at = this.world(new THREE.Vector3((i === 1 ? -1 : 1) * 0.12, 0, 0.03), site).setY(0);
      const d = walk(at, work, 0.03);
      if (d > 0.03) return { speed: work, mood: 'creep' };
      const to = site.pos.clone().sub(sk.pos);
      sk.heading = Math.atan2(-to.z, to.x);
      site.work += dt * this.rate;
      if (Math.random() < dt * 2) this.s.dustPuff(site.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.02, (Math.random() - 0.5) * 0.06)), false, 1);
      if (Math.random() < dt * 1.5) sfx.knock(0.12);
      return { speed: 0, mood: 'till' };
    }
    sk.building = null;
    if (!T || this.room() <= 0) return null;
    let job = sk.goodJob;
    if (!job || job.gone || job.held || job.stowed || job.claimedBy !== sk) {
      job = sk.goodJob = this.findGood(sk);
      if (job) job.claimedBy = sk;
    }
    if (!job) return null;
    const p = job.body.translation();
    const d = walk(new THREE.Vector3(p.x, 0, p.z), work, tuning.shrine.pickReach);
    if (d > tuning.shrine.pickReach) return { speed: work, mood: 'creep' };
    const kind = job.produce;
    const food = job.food?.kind;
    this.s.removeLoose(job);
    this.produce = this.produce.filter((e) => e !== job);
    sk.goodJob = null;
    job.mesh.position.set(0, 0, 0);
    job.mesh.rotation.set(0, 0, 0);
    this.s.shrine.carry(sk, job.mesh, 'good', { good: kind, food });
    sfx.rustle(0.3);
    return { speed: 0, mood: 'pause' };
  }

  /** The nearest good lying about (in the light, or in the box) nobody else is fetching. */
  findGood(sk) {
    const s = this.s;
    const list = s.horde?.list ?? [];
    let best = null;
    let bestD = Infinity;
    for (const e of this.produce) {
      if (e.gone || e.held || e.stowed || e.offered || !e.body) continue;
      const c = e.claimedBy;
      if (c && c !== sk && list.includes(c) && c.goodJob === e) continue;
      const p = e.body.translation();
      if (Math.hypot(p.x, p.z) > s.lightRadius + 0.1) continue;
      const d = Math.hypot(p.x - sk.pos.x, p.z - sk.pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  update(dt, gameDt) {
    const s = this.s;
    this.rate = dt > 0 ? gameDt / dt : 1;
    this.produce = this.produce.filter((e) => !e.gone || e.stowed);
    this.goods = this.goods.filter((g) => !g.gone && !g.stowed);
    // laid on it, then taken off it (by hand, or knocked): no longer its
    for (const g of this.goods) {
      if (!g.held) continue;
      g.offered = false;
    }
    this.goods = this.goods.filter((g) => g.offered);
    const theirs = s.taught && (s.shrine?.altar || s.gardenAge?.active) && !s.fealty?.hostile;
    const g = s.gardenAge;
    const wanted = this.waiting() > 0 || (g?.active && g.spots && g.grown().length > 0); // (goods made, or the orchard bearing)
    if (!this.table && !this.site && theirs && wanted) this.startSite();
    const site = this.site;
    if (site) {
      // its pieces go up one by one as they work
      const ud = site.mesh.userData;
      const n = ud.pieces.length;
      const want = Math.min(n, Math.floor((site.work / tuning.offering.buildSec) * (n + 1)));
      while (site.shown < want) {
        const p = ud.pieces[site.shown++];
        p.visible = true;
        const y = p.position.y;
        let t = 0;
        s.animations.push((rdt) => {
          t = Math.min(1, t + rdt / 0.3);
          p.position.y = y + 0.03 * (1 - t) * (1 - t);
          return t < 1;
        });
        s.dustPuff(site.pos.clone().add(new THREE.Vector3(0, 0.02, 0)), false, 2);
        sfx.knock(0.25);
      }
      if (site.work >= tuning.offering.buildSec) this.finish();
    }
    if (this.table) {
      for (const f of this.table.mesh.userData.flames) f.scale.y = 0.8 + Math.random() * 0.4;
    }
    // taught, they wear wide hats at their work (not the guards, the bannermen, nor those armed)
    if (s.taught) {
      for (const sk of s.horde?.list ?? []) {
        if (sk.hatted || sk.guard || sk.kind !== 'common' || sk.sword || sk.torch) continue;
        sk.hatted = true;
        const hat = addWorkHat(sk.mesh, sk.id * 7 + 3);
        hat.traverse((o) => (o.userData.entity = sk)); // (a finger on the hat means the skeleton)
        sk.parts.hat = hat;
      }
    }
  }

  /** Debug: built at once (raising the skeletons' altar first, if need be), with one of each good by the altar. */
  debugBuild() {
    const s = this.s;
    if (!s.taught) s.teachOrder();
    if (!s.shrine.altar) s.shrine.debugAltar();
    if (!this.table && !this.site) this.startSite();
    if (this.site) this.site.work = tuning.offering.buildSec;
    const a = s.shrine.altar.pos;
    const by = (dx, dz) => new THREE.Vector3(a.x + dx, s.groundHeight(a.x + dx, a.z + dz) + 0.04, a.z + dz);
    this.produced(this.place('bread', null, by(0.2, 0.05)), 'bread');
    this.produced(this.place('egg', null, by(-0.2, 0.05)), 'egg');
    this.produced(this.place('mushroom', 'mushroom', by(0.1, 0.18)), 'mushroom');
  }

  meters() {
    const out = {};
    if (this.site) out['offering altar'] = `building, ${Math.round((this.site.work / tuning.offering.buildSec) * 100)}%`;
    else if (this.table) out['offering altar'] = `${this.onIt().length} on it, ${this.brought} brought`;
    const waiting = this.produce.filter((e) => !e.gone).length;
    if (waiting) out['for the beest'] = `${waiting} lying about`;
    return out;
  }
}
