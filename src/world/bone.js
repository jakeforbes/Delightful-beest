// The age of bone. See 5.6 (the skin: the age of bone) in docs/design.md.
//
// When the player has refused the skeleton its skin, the skeletons organize. Those with nothing
// better to do (no poop to fetch) till and sow a field of wheat beside their altar. When enough
// of it is ripe, the reaper rises: a giant skeleton in a hooded robe, with a scythe. It cuts the
// ripe wheat into sheaves, and anything living in the sweep of its scythe too; the player can
// drive it off or bring it down. Sheaves can be eaten by the beest, or burnt. Enough sheaves cut
// and an emaciated cow wanders in to graze the wheat; a hungry beest can drink its thin milk.
// And some skeletons now come armed, in helmets with swords: guards, who patrol round the beest
// and cut down cherubs. The field grows as it's harvested; and the skeletons heap up skulls by it
// till there are twelve, and a windmill grinds up out of the earth: they carry sheaves to it, and
// it grinds them into loaves of coarse bread.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeWheatPlot, makeSheaf, makeReaper, makeCow, armGuard, makeLooseSkull, makeWindmill, makeLoaf, BOX } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, G_THROWN, groups } from './groups.js';

const GREEN = new THREE.Color(0x6a9a3a);
const GREEN_EAR = new THREE.Color(0x8aaa4a);
const GOLD = new THREE.Color(0xd8b050);
const GOLD_EAR = new THREE.Color(0xc89838);
const STUBBLE = new THREE.Color(0xa8904a);

export class BoneAge {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.plots = null; // the field, laid out the first time it's needed
    this.sheaves = [];
    this.reaper = null;
    this.reaperIn = 0;
    this.cow = null;
    this.cut = 0; // sheaves cut, all told
    this.rate = 1; // game time per real second (the debug speed)
  }

  /** The skin was refused, and there's an altar: the skeletons organize. */
  get active() {
    const s = this.s;
    return !!(s.skinsAsked && !s.skinsAllowed && s.shrine?.altar);
  }

  /**
   * The farm's going (the field, the reaper, the cow, the skull pile and the windmill): in the age
   * of bone, or whenever the altar's been given straw (its focus: shrine.js). Guards only come in
   * the age of bone.
   */
  get farming() {
    return this.active || (!!this.s.shrine?.altar && this.s.shrine.focus === 'straw');
  }

  // ------------------------------------------------------------- the field

  /**
   * Lay out the field: two rows of plots beside the altar: to one side of it or out beyond it,
   * wherever there's room in the light, off the box's floor and clear of the altar. It's laid
   * out in columns from its middle, so it can grow at either end (growField).
   */
  layField() {
    const s = this.s;
    const cfg = tuning.bone;
    const a = s.shrine.altar.pos.clone().setY(0);
    const out = a.lengthSq() < 0.01 ? new THREE.Vector3(0, 0, 1) : a.clone().normalize();
    const across = new THREE.Vector3(-out.z, 0, out.x);
    const cols = Math.ceil(cfg.plots / 2);
    const offs = Array.from({ length: cols }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2)); // 0, 1, -1, 2, -2…
    const w = (cols * cfg.plotSpacing) / 2 + 0.14;
    let best = null;
    for (const centre of [
      a.clone().addScaledVector(across, w),
      a.clone().addScaledVector(across, -w),
      a.clone().addScaledVector(out, cfg.fieldOut),
      a.clone().addScaledVector(out, -cfg.fieldOut),
    ]) {
      const frame = { centre, across, out };
      const bad = offs.reduce((n, c) => n + this.badPlot(this.plotAt(frame, c, 0)) + this.badPlot(this.plotAt(frame, c, 1)), 0);
      if (!best || bad < best.bad) best = { frame, bad };
    }
    this.frame = best.frame;
    this.cols = offs;
    this.plots = [];
    for (const c of offs) for (const row of [0, 1]) this.addPlot(c, row);
    this.growAt = cfg.growEverySheaves;
  }

  /** Where a plot goes: column c out from the field's middle, row 0 or 1. */
  plotAt(frame, c, row) {
    const sp = tuning.bone.plotSpacing;
    return frame.centre.clone().addScaledVector(frame.across, c * sp).addScaledVector(frame.out, (row - 0.5) * sp);
  }

  /** How badly a plot would sit there: in the dark, on the box's floor, by the altar or the mill. */
  badPlot(p) {
    const s = this.s;
    let n = 0;
    if (p.length() > s.lightRadius - 0.12) n++;
    if (Math.abs(p.x) < BOX.w / 2 + 0.04 && Math.abs(p.z) < BOX.d / 2 + 0.04) n++;
    if (s.shrine.altar && p.distanceTo(s.shrine.altar.pos.clone().setY(0)) < 0.14) n += 2;
    const site = this.mill?.pos ?? this.pile?.pos;
    if (site && p.distanceTo(site.clone().setY(0)) < 0.2) n += 2;
    return n;
  }

  addPlot(c, row) {
    const pos = this.plotAt(this.frame, c, row);
    this.plots.push({ id: this.plots.length, col: c, pos, state: 'bare', t: 0, mesh: null, by: null });
  }

  /**
   * The field grows: with every so many sheaves cut, a new column of plots is broken at one end
   * of it (whichever has room in the light), up to bone.maxPlots.
   */
  growField() {
    const cfg = tuning.bone;
    if (this.plots.length + 2 > cfg.maxPlots) return;
    const hi = Math.max(...this.cols) + 1;
    const lo = Math.min(...this.cols) - 1;
    const fits = (c) => !this.badPlot(this.plotAt(this.frame, c, 0)) && !this.badPlot(this.plotAt(this.frame, c, 1));
    const ends = [hi, lo].filter(fits);
    if (!ends.length) return;
    const c = ends.length > 1 && Math.random() < 0.5 ? ends[1] : ends[0];
    this.cols.push(c);
    this.addPlot(c, 0);
    this.addPlot(c, 1);
    for (const p of this.plots.slice(-2)) this.s.dustPuff(p.pos.clone().setY(this.s.groundHeight(p.pos.x, p.pos.z) + 0.01), false, 3);
    sfx.rustle(0.5);
  }

  /** A plot comes to be tilled: its earth turned, its seed sown. */
  sow(plot) {
    const s = this.s;
    if (!plot.mesh) {
      plot.mesh = makeWheatPlot(plot.id * 31 + 7);
      plot.mesh.position.set(plot.pos.x, s.groundHeight(plot.pos.x, plot.pos.z), plot.pos.z);
      plot.mesh.rotation.y = Math.random() * 0.3;
      s.scene.add(plot.mesh);
    }
    plot.state = 'growing';
    plot.t = 0;
    plot.mesh.userData.stalks.visible = true;
    this.colour(plot, 0);
  }

  colour(plot, k) {
    const ud = plot.mesh.userData;
    if (plot.state === 'stubble') {
      ud.stalks.scale.y = 0.15;
      ud.stalkMat.color.copy(STUBBLE);
      ud.earMat.color.copy(STUBBLE);
      return;
    }
    ud.stalks.scale.y = 0.12 + 0.88 * Math.min(1, k * 1.4);
    const ripen = Math.max(0, (k - 0.55) / 0.45);
    ud.stalkMat.color.copy(GREEN).lerp(GOLD, ripen);
    ud.earMat.color.copy(GREEN_EAR).lerp(GOLD_EAR, ripen);
  }

  /** Cut (by the reaper's scythe) or grazed (by the cow): stubble, then bare again. */
  clear(plot) {
    plot.state = 'stubble';
    plot.t = 0;
    this.colour(plot, 0);
  }

  ripe() {
    return (this.plots ?? []).filter((p) => p.state === 'ripe');
  }

  // ------------------------------------------------------------- the skeletons' part

  /** Farm work, for a skeleton with nothing better to do (from Shrine.drive). */
  farmDrive(sk, dt) {
    if (!this.farming || sk.kind === 'banner' || sk.guard) return null;
    if (!this.plots) this.layField();
    const cfg = tuning.bone;
    const walk = tuning.skeleton.walkSpeed * 1.3;
    const milling = this.millDrive(sk, dt);
    if (milling) return milling;
    if (sk.carrying) return null;
    let plot = sk.plot;
    if (!plot || plot.state !== 'bare' || plot.by !== sk) {
      if (plot?.by === sk) plot.by = null;
      const list = this.s.horde?.list ?? [];
      plot = null;
      let best = Infinity;
      for (const p of this.plots) {
        if (p.state !== 'bare' || (p.by && p.by !== sk && list.includes(p.by) && p.by.plot === p)) continue;
        const d = p.pos.distanceTo(sk.pos.clone().setY(0));
        if (d < best) {
          best = d;
          plot = p;
        }
      }
      sk.plot = plot;
      if (plot) {
        plot.by = sk;
        sk.tilling = 0;
      }
    }
    if (!plot) return null;
    const to = plot.pos.clone().sub(sk.pos).setY(0);
    const d = to.length();
    if (d > 0.05) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d - 0.03, walk * dt));
      return { speed: walk, mood: 'creep' };
    }
    // kneeling, scratching at the earth, sowing
    sk.tilling = (sk.tilling ?? 0) + dt * this.rate; // (game time)
    if (Math.random() < dt * 3) this.s.dustPuff(plot.pos.clone().setY(this.s.groundHeight(plot.pos.x, plot.pos.z) + 0.01), false, 1);
    if (sk.tilling >= cfg.tillSec) {
      this.sow(plot);
      plot.by = null;
      sk.plot = null;
      if (Math.random() < 0.4) sfx.chatter();
    }
    return { speed: 0, mood: 'till' };
  }

  /** With the windmill up: carry sheaves lying about to it, to be ground. */
  millDrive(sk, dt) {
    const mill = this.mill;
    const cfg = tuning.bone;
    const walk = tuning.skeleton.walkSpeed * tuning.shrine.workSpeed;
    if (sk.carrying?.kind === 'sheaf') {
      if (!mill || mill.rise < 1) return null; // (dropped, by dropCarried, if it's knocked about)
      const door = this.millDoor();
      const to = door.clone().sub(sk.pos).setY(0);
      const d = to.length();
      if (d > cfg.millReach * 0.7) {
        sk.heading = Math.atan2(-to.z, to.x);
        sk.pos.addScaledVector(to.normalize(), Math.min(d, walk * dt));
        return { speed: walk, mood: 'carry' };
      }
      const from = sk.carrying.mesh.getWorldPosition(new THREE.Vector3());
      sk.carrying.mesh.removeFromParent();
      sk.carrying = null;
      this.feedMill(from);
      return { speed: 0, mood: 'worship' };
    }
    if (!mill || mill.rise < 1 || sk.carrying) return null;
    let job = sk.sheafJob;
    if (!job || job.gone || job.held || job.burning || job.claimedBy !== sk) {
      if (job?.claimedBy === sk) job.claimedBy = null;
      const list = this.s.horde?.list ?? [];
      job = null;
      let best = Infinity;
      for (const sh of this.sheaves) {
        if (sh.gone || sh.held || sh.burning) continue;
        const c = sh.claimedBy;
        if (c && c !== sk && list.includes(c) && c.sheafJob === sh) continue;
        const q = sh.body.translation();
        if (Math.hypot(q.x, q.z) > this.s.lightRadius) continue;
        const d = Math.hypot(q.x - sk.pos.x, q.z - sk.pos.z);
        if (d < best) {
          best = d;
          job = sh;
        }
      }
      sk.sheafJob = job;
      if (job) job.claimedBy = sk;
    }
    if (!job) return null;
    const q = job.body.translation();
    const to = new THREE.Vector3(q.x, 0, q.z).sub(sk.pos).setY(0);
    const d = to.length();
    if (d > tuning.shrine.pickReach) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d, walk * dt));
      return { speed: walk, mood: 'creep' };
    }
    this.s.removeLoose(job);
    sk.sheafJob = null;
    const mesh = makeSheaf(Math.floor(Math.random() * 1e6));
    this.s.shrine.carry(sk, mesh, 'sheaf');
    mesh.rotation.y = Math.PI / 2;
    sfx.rustle(0.5);
    return { speed: 0, mood: 'pause' };
  }

  // ------------------------------------------------------------- the skull pile, and the windmill

  /**
   * Where the windmill's to go: somewhere in the light, off the box's floor, clear of the field and
   * away from the altar, as near one end of the field as it can be.
   */
  millSite() {
    const s = this.s;
    const cfg = tuning.bone;
    const f = this.frame;
    const sp = cfg.plotSpacing;
    const a = s.shrine.altar.pos.clone().setY(0);
    const ends = [f.centre.clone().addScaledVector(f.across, (Math.max(...this.cols) + 1.5) * sp), f.centre.clone().addScaledVector(f.across, (Math.min(...this.cols) - 1.5) * sp)];
    const lim = s.lightRadius - 0.12;
    let best = null;
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      for (let r = 0.4; r <= lim; r += 0.04) {
        const p = new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        if (Math.abs(p.x) < BOX.w / 2 + 0.1 && Math.abs(p.z) < BOX.d / 2 + 0.1) continue;
        let bad = 0;
        const fromAltar = p.distanceTo(a);
        if (fromAltar < cfg.millFromAltar) bad += 1 + (cfg.millFromAltar - fromAltar) * 10;
        for (const q of this.plots) if (q.pos.distanceTo(p) < 0.15) bad += 3;
        const score = bad * 10 + Math.min(...ends.map((e) => e.distanceTo(p)));
        if (!best || score < best.score) best = { p, score };
      }
    }
    return best?.p ?? ends[0];
  }

  /** The farm's begun: the skeletons start a new heap of skulls by the field, for a windmill. */
  startPile() {
    const s = this.s;
    const pos = this.millSite();
    pos.y = s.groundHeight(pos.x, pos.z);
    const mesh = new THREE.Group();
    mesh.position.copy(pos);
    // a ring of flat stones marks the place
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.022), new THREE.MeshLambertMaterial({ color: 0x6a645a }));
      st.position.set(Math.cos(a) * 0.08, 0.004, Math.sin(a) * 0.07);
      st.rotation.y = -a;
      mesh.add(st);
    }
    s.scene.add(mesh);
    this.pile = { pos, mesh, skulls: 0 };
    s.dustPuff(pos.clone().add(new THREE.Vector3(0, 0.02, 0)), false, 6);
  }

  /** A skull rolls into the heap: set in a little pyramid, grinning out. */
  addToPile(skull) {
    const s = this.s;
    const pile = this.pile;
    const p = skull.body.translation();
    s.removeLoose(skull);
    s.shrine.skulls = s.shrine.skulls.filter((x) => x !== skull);
    const i = pile.skulls++;
    // six round the bottom, four on them, two on top
    const layer = i < 6 ? 0 : i < 10 ? 1 : 2;
    const k = layer === 0 ? i : layer === 1 ? i - 6 : i - 10;
    const n = [6, 4, 2][layer];
    const a = (k / n) * Math.PI * 2 + layer * 0.5;
    const rad = [0.045, 0.028, 0.012][layer];
    const m = makeLooseSkull();
    m.position.set(Math.cos(a) * rad, 0.022 + layer * 0.034, Math.sin(a) * rad);
    m.rotation.set(0, -a, (Math.random() - 0.5) * 0.3);
    const from = new THREE.Vector3(p.x, p.y, p.z).sub(pile.pos);
    const to = m.position.clone();
    m.position.copy(from);
    pile.mesh.add(m);
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.4);
      m.position.lerpVectors(from, to, t);
      m.position.y += Math.sin(Math.PI * t) * 0.04;
      return t < 1;
    });
    sfx.clatter(0.5);
    if (pile.skulls >= tuning.bone.pileSkulls) s.afterDelay(0.8, () => this.raiseMill());
  }

  /** Twelve skulls: the heap sinks, and the windmill grinds up out of the earth in its place. */
  raiseMill() {
    const s = this.s;
    const pile = this.pile;
    if (!pile || this.mill) return;
    this.mill = this.makeMill(pile.pos);
    // the heap goes down into the earth as it comes up
    const heap = pile.mesh;
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 1.2);
      heap.position.y = pile.pos.y - 0.12 * t;
      if (t < 1) return true;
      heap.removeFromParent();
      return false;
    });
    this.pile = null;
    sfx.grind(1.2);
    sfx.darkStir(0.7);
    s.afterDelay(1, () => sfx.chatter());
  }

  /**
   * A windmill at `pos`, set to grind up out of the earth (updateMill, or the peach's: peach.js).
   * Returns { pos, mesh, rise, queue, grind, loaves, spin }.
   */
  makeMill(pos) {
    const s = this.s;
    const cfg = tuning.bone;
    const mesh = makeWindmill(Math.floor(Math.random() * 1000));
    mesh.scale.setScalar(cfg.millSize);
    mesh.position.copy(pos).add(new THREE.Vector3(0, -0.45 * cfg.millSize, 0));
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z));
    s.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.15 * cfg.millSize, 0.09 * cfg.millSize).setTranslation(0, 0.15 * cfg.millSize, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
      body,
    );
    const entity = { name: 'the windmill', onTap: () => sfx.creak?.(0.5) };
    mesh.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(mesh);
    return { pos: pos.clone(), mesh, rise: 0, queue: 0, grind: 0, loaves: 0, spin: 0 };
  }

  /** Its door, in the world: where sheaves go in and loaves come out. */
  millDoor() {
    return this.mill.mesh.localToWorld(this.mill.mesh.userData.door.clone());
  }

  /** A sheaf goes in at the door, to be ground. */
  feedMill(from) {
    const s = this.s;
    const mill = this.mill;
    const m = makeSheaf(Math.floor(Math.random() * 1e6));
    s.scene.add(m);
    m.position.copy(from);
    const to = this.millDoor();
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.5);
      m.position.lerpVectors(from, to, t);
      m.scale.setScalar(Math.max(0.05, 1 - t * 0.9));
      if (t < 1) return true;
      m.removeFromParent();
      return false;
    });
    mill.queue++;
    sfx.rustle(0.5);
  }

  /**
   * Out of the door, a loaf of coarse dark bread, in a puff of flour. `still`: just set down at
   * `at` (laid on the offering altar: offering.js). Returns it.
   */
  spawnLoaf(at = this.millDoor(), centre = this.mill.pos, still = false) {
    const s = this.s;
    const mesh = makeLoaf(Math.floor(Math.random() * 1e6));
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y + 0.03, at.z)
        .setLinearDamping(1.5)
        .setAngularDamping(2),
    );
    s.world.createCollider(RAPIER.ColliderDesc.ball(0.025).setDensity(200).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)), body);
    const mass = body.mass();
    const outward = at.clone().sub(centre).setY(0).normalize();
    if (!still) body.applyImpulse({ x: outward.x * 0.25 * mass, y: 0.3 * mass, z: outward.z * 0.25 * mass }, true);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const loaf = {
      name: 'loaf of bread',
      kind: 'loaf',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'bread', amount: 1 },
      onTap: () => sfx.thud?.(0.2),
      onRollMove: (e) => s.nudge(loaf, e, 0.9, 1.2),
    };
    s.holdable(loaf, 0.12);
    mesh.traverse((o) => (o.userData.entity = loaf));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(loaf);
    s.foods.add(loaf);
    if (still) return loaf;
    if (this.mill && centre === this.mill.pos) this.mill.loaves++;
    for (let i = 0; i < 8; i++) {
      s.smoke.spawn({
        pos: at.clone().add(new THREE.Vector3(0, 0.02, 0)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.06 + Math.random() * 0.08, (Math.random() - 0.5) * 0.15),
        life: 1,
        size: 0.015,
        grow: 1.5,
        colors: [new THREE.Color(0xf4efe4), new THREE.Color(0xc8c0b0)],
        opacity: 0.6,
      });
    }
    sfx.thud?.(0.3);
    return loaf;
  }

  updatePile() {
    const s = this.s;
    const pile = this.pile;
    if (!pile) return;
    for (const sk of [...(s.shrine.skulls ?? [])]) {
      if (sk.gone || sk.held || sk.stack) continue;
      const q = sk.body.translation();
      if (Math.hypot(q.x - pile.pos.x, q.z - pile.pos.z) > tuning.bone.pileReach) continue;
      if (Math.hypot(...Object.values(sk.body.linvel())) > 0.3) continue;
      this.addToPile(sk);
      if (this.mill) break;
    }
  }

  updateMill(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.bone;
    const mill = this.mill;
    const ud = mill.mesh.userData;
    if (mill.rise < 1) {
      mill.rise = Math.min(1, mill.rise + dt / cfg.millRiseSec);
      const k = 1 - Math.pow(1 - mill.rise, 3);
      mill.mesh.position.set(mill.pos.x + (mill.rise < 1 ? (Math.random() - 0.5) * 0.006 : 0), mill.pos.y - 0.45 * cfg.millSize * (1 - k), mill.pos.z);
      if (Math.random() < dt * 14 && mill.rise < 1) s.dustPuff(mill.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.02, (Math.random() - 0.5) * 0.2)), false, 1);
      return;
    }
    // sheaves lying (or dropped) by its door go in
    for (const sh of this.sheaves) {
      if (sh.gone || sh.held || sh.burning) continue;
      const q = sh.body.translation();
      if (Math.hypot(q.x - mill.pos.x, q.z - mill.pos.z) > cfg.millReach) continue;
      const from = new THREE.Vector3(q.x, q.y, q.z);
      s.removeLoose(sh);
      this.feedMill(from);
    }
    // grinding: the sails turn hard, the stones rumble, and a loaf comes out
    const grinding = mill.queue > 0;
    if (grinding) {
      mill.grind += gameDt;
      if (Math.random() < dt * 0.8) sfx.grind(0.15);
      if (mill.grind >= cfg.grindSec) {
        mill.grind = 0;
        mill.queue--;
        s.offering?.produced(this.spawnLoaf(), 'bread'); // (the skeletons take it to the offering altar)
      }
    }
    const goal = grinding ? cfg.grindSailSpeed : cfg.sailSpeed;
    mill.spin += (goal - mill.spin) * Math.min(1, dt * 1.5);
    ud.sails.rotation.z -= mill.spin * dt;
  }

  /**
   * A guard's duty: patrol round the beest, and go for any cherub that comes near it (and cut it
   * down: the first stroke startles it, the second kills it).
   */
  guardDrive(sk, dt) {
    if (!sk.guard) return null;
    const s = this.s;
    const b = s.beest;
    if (!b || ['dead', 'taken'].includes(b.state)) return null;
    const cfg = tuning.bone;
    const speed = tuning.skeleton.walkSpeed * cfg.guardSpeed;
    sk.swing = Math.max(0, (sk.swing ?? 0) - dt / cfg.swingSec);
    // a cherub near the beest?
    let foe = sk.foe;
    if (foe && !s.cherubs?.preys.includes(foe)) foe = sk.foe = null;
    if (!foe) {
      let best = cfg.guardRange;
      for (const c of s.cherubs?.preys ?? []) {
        const d = Math.hypot(c.pos.x - b.pos.x, c.pos.z - b.pos.z);
        if (d < best && c.pos.y < 0.5) {
          best = d;
          foe = c;
        }
      }
      sk.foe = foe;
    }
    if (foe) {
      const to = foe.pos.clone().sub(sk.pos).setY(0);
      const d = to.length();
      sk.heading = Math.atan2(-to.z, to.x);
      if (d > 0.11) {
        sk.pos.addScaledVector(to.normalize(), Math.min(d - 0.09, speed * dt));
        return { speed, mood: 'patrol' };
      }
      if (sk.swing <= 0) {
        sk.swing = 1;
        sfx.swish();
        s.afterDelay(cfg.swingSec * 0.5, () => {
          if (!s.cherubs?.preys.includes(foe)) return;
          foe.slashed = (foe.slashed ?? 0) + 1;
          sfx.clink();
          foe.byWild = true; // (the guards' kills summon no hounds)
          if (foe.slashed >= 2) s.cherubs.burst(foe);
          else s.cherubs.startle(foe);
        });
      }
      return { speed: 0, mood: 'strike' };
    }
    // walking the rounds, in a ring round the beest
    const a = s.time * 0.25 + sk.id * 2.1;
    const post = b.pos.clone().setY(0).add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a) * 0.85).multiplyScalar(cfg.guardPatrol));
    const to = post.sub(sk.pos).setY(0);
    const d = to.length();
    if (d > 0.03) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d, speed * 0.7 * dt));
      return { speed: speed * 0.7, mood: 'patrol' };
    }
    return { speed: 0, mood: 'patrol' };
  }

  /** Arm a newly risen skeleton as a guard (from SkeletonHorde.spawn). */
  arm(sk) {
    armGuard(sk.mesh);
    sk.mesh.traverse((o) => (o.userData.entity = sk)); // (the helmet and sword answer a finger too)
    sk.parts.sword = sk.mesh.userData.sword;
    sk.guard = true;
    sk.name = 'skeleton guard';
  }

  // ------------------------------------------------------------- sheaves

  spawnSheaf(at, counts = true) {
    const s = this.s;
    const mesh = makeSheaf(Math.floor(Math.random() * 1e6));
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, s.groundHeight(at.x, at.z) + 0.05, at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)))
        .setLinearDamping(1.5)
        .setAngularDamping(2),
    );
    s.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.05, 0.02).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))).setDensity(120).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const sheaf = {
      name: 'sheaf of wheat',
      kind: 'sheaf',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'wheat', amount: 1 },
      burning: 0,
      onTap: () => sfx.rustle(0.5),
      onRollMove: (e) => s.nudge(sheaf, e, 0.9, 1.2),
      onPick: () => sfx.rustle(0.4),
    };
    s.holdable(sheaf, 0.12);
    mesh.traverse((o) => (o.userData.entity = sheaf));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(sheaf);
    s.foods.add(sheaf);
    this.sheaves.push(sheaf);
    if (counts) {
      this.cut++;
      if (this.plots && this.cut >= this.growAt) {
        this.growAt += tuning.bone.growEverySheaves;
        this.growField();
      }
    }
    sfx.rustle(0.6);
    return sheaf;
  }

  /** Is there fire near this point: a blaze, a candle's flame, a burning torch? */
  fireNear(p, reach) {
    const s = this.s;
    for (const b of s.fire?.blazes ?? []) if (b.pos.distanceTo(p) < reach + b.radius) return true;
    for (const c of s.light?.candles() ?? []) {
      const q = c.body.translation();
      if (Math.hypot(q.x - p.x, q.z - p.z) < reach && Math.abs(q.y + 0.06 - p.y) < 0.15) return true;
    }
    for (const t of s.torches?.burning() ?? []) if (s.torches.headAt(t).distanceTo(p) < reach) return true;
    return false;
  }

  /** A sheaf catches: it flares up and burns away to ash (and may set straw alight). */
  updateSheaves(dt) {
    const s = this.s;
    const cfg = tuning.bone;
    this.sheaves = this.sheaves.filter((x) => !x.gone);
    for (const sh of this.sheaves) {
      s.impactSound(sh, (v) => sfx.rustle(0.2 * v));
      const q = sh.body.translation();
      const p = new THREE.Vector3(q.x, q.y, q.z);
      if (!sh.burning && this.fireNear(p, cfg.sheafFireReach)) {
        sh.burning = cfg.sheafBurnSec;
        s.foods.delete(sh);
        sfx.fireStart(0.7);
      }
      if (!sh.burning) continue;
      sh.burning -= dt;
      for (let i = 0; i < 2; i++) {
        s.flames.spawn({
          pos: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.01, (Math.random() - 0.5) * 0.08)),
          vel: new THREE.Vector3(0, 0.25 + Math.random() * 0.2, 0),
          life: 0.5,
          size: 0.03,
          grow: 0.5,
          colors: [new THREE.Color(0xffd070), new THREE.Color(0xff4010)],
        });
      }
      sh.mesh.scale.multiplyScalar(1 - dt * 0.25);
      if (Math.random() < dt * 0.5 && s.fire?.nearStraw(p, 0.1)) s.fire.spark(p);
      if (sh.burning <= 0) {
        s.dustPuff(p, true, 6);
        s.removeLoose(sh);
      }
    }
  }

  // ------------------------------------------------------------- the reaper

  summonReaper() {
    const s = this.s;
    const cfg = tuning.bone;
    const mesh = makeReaper();
    mesh.scale.setScalar(cfg.reaperSize);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.22;
    mesh.add(target);
    // it rises out of the earth at the field's inner edge (the side toward the box, where it's seen)
    const mid = this.plots.reduce((a, p) => a.add(p.pos), new THREE.Vector3()).multiplyScalar(1 / this.plots.length);
    const pos = mid.clone().add(mid.clone().setY(0).normalize().multiplyScalar(-tuning.bone.reaperRiseIn));
    const r = {
      name: 'the reaper',
      mesh,
      parts: { ...mesh.userData },
      pos,
      heading: Math.atan2(pos.z, -pos.x),
      state: 'rise', // rise | walk | swing | leave | fall
      t: 0,
      hp: cfg.reaperHp,
      taps: [],
      jolt: 0,
      step: 0,
      pickPriority: true,
      onTap: () => this.tapReaper(),
    };
    mesh.traverse((o) => (o.userData.entity = r));
    r.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.reaper = r;
    sfx.grind(1);
    sfx.darkStir(1);
    s.afterDelay(0.8, () => sfx.chatter());
  }

  tapReaper() {
    const r = this.reaper;
    if (!r || ['fall', 'leave'].includes(r.state)) return;
    const s = this.s;
    const cfg = tuning.bone;
    r.jolt = 1;
    r.hp -= s.thimble ? 2 : 1;
    sfx.clatter(0.8);
    sfx.buzz(16);
    if (r.hp <= 0) {
      // it comes down: a great clatter, a cloud of grave-dust, and its skull rolls free
      r.state = 'fall';
      r.t = 0;
      s.pickables = s.pickables.filter((x) => x !== r.mesh);
      sfx.crunch(1);
      sfx.clatter(1);
      s.dustPuff(r.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), false, 16);
      s.shrine?.dropSkull(r.pos.clone());
      return;
    }
    r.taps = r.taps.filter((t) => s.time - t < cfg.tapWindowSec);
    r.taps.push(s.time);
    if (r.taps.length >= cfg.reaperTapsToDriveOff) {
      r.state = 'leave';
      sfx.chatter();
    }
  }

  /** The sweep of its scythe: everything living in reach is cut. */
  reap(r) {
    const s = this.s;
    const cfg = tuning.bone;
    const reach = cfg.reaperReach;
    sfx.swish(1.4);
    const ahead = r.pos.clone().add(new THREE.Vector3(Math.cos(r.heading), 0, -Math.sin(r.heading)).multiplyScalar(reach * 0.5));
    // the wheat
    for (const p of this.plots) {
      if (p.state !== 'ripe' || p.pos.distanceTo(ahead.clone().setY(0)) > reach) continue;
      this.clear(p);
      this.spawnSheaf(p.pos);
    }
    // cherubs
    for (const c of [...(s.cherubs?.preys ?? [])]) {
      if (Math.hypot(c.pos.x - ahead.x, c.pos.z - ahead.z) > reach || c.pos.y > 0.5) continue;
      c.byWild = true;
      s.cherubs.burst(c);
    }
    // the beest, if it's wandered into the field
    const b = s.beest;
    if (b && !['dead', 'taken', 'evolving'].includes(b.state) && Math.hypot(b.pos.x - ahead.x, b.pos.z - ahead.z) < reach) {
      b.yanked();
      b.injury = Math.min(1, b.injury + cfg.reaperHurt);
      sfx.squawk(1);
      if (b.injury >= 1) b.die('cut down by the reaper');
    }
  }

  updateReaper(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.bone;
    const r = this.reaper;
    r.t += dt;
    r.jolt = Math.max(0, r.jolt - dt * 2);
    let speed = 0;
    let swing = 0;
    const groundY = s.groundHeight(r.pos.x, r.pos.z);
    if (r.state === 'rise') {
      const k = Math.min(1, r.t / 2);
      r.pos.y = groundY - 1.0 * (1 - k * (2 - k));
      if (Math.random() < dt * 20) s.dustPuff(r.pos.clone().setY(groundY + 0.02), false, 1);
      if (k >= 1) r.state = 'walk';
    } else if (r.state === 'walk') {
      r.pos.y = groundY;
      const ripe = this.ripe();
      if (!ripe.length) r.state = 'leave';
      else {
        let near = ripe[0];
        for (const p of ripe) if (p.pos.distanceTo(r.pos) < near.pos.distanceTo(r.pos)) near = p;
        const to = near.pos.clone().sub(r.pos).setY(0);
        const d = to.length();
        r.heading = Math.atan2(-to.z, to.x);
        if (d > cfg.reaperReach * 0.6) {
          speed = cfg.reaperSpeed;
          r.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
        } else {
          r.state = 'swing';
          r.t = 0;
        }
      }
    } else if (r.state === 'swing') {
      r.pos.y = groundY;
      swing = Math.min(1, r.t / cfg.reaperSwingSec);
      if (!r.swung && swing > 0.55) {
        r.swung = true;
        this.reap(r);
      }
      if (swing >= 1) {
        r.swung = false;
        r.state = 'walk';
      }
    } else if (r.state === 'leave') {
      // back down into the earth at the field's far edge
      const out = r.pos.clone().setY(0).setLength(s.lightRadius + 0.4);
      const to = out.sub(r.pos).setY(0);
      speed = cfg.reaperSpeed * 1.2;
      if (to.length() > 0.05) {
        r.heading = Math.atan2(-to.z, to.x);
        r.pos.addScaledVector(to.normalize(), speed * dt);
        r.pos.y = groundY;
      } else {
        r.pos.y -= dt * 0.4;
        speed = 0;
        if (r.pos.y < groundY - 1) {
          r.mesh.removeFromParent();
          s.pickables = s.pickables.filter((x) => x !== r.mesh);
          this.reaper = null;
          this.reaperIn = cfg.reaperEverySec;
          return;
        }
      }
    } else if (r.state === 'fall') {
      // in pieces, sinking into its own dust
      r.mesh.rotation.z = Math.min(Math.PI / 2, r.t * 2);
      r.pos.y = groundY - r.t * 0.2;
      if (r.t > 2.5) {
        r.mesh.removeFromParent();
        this.reaper = null;
        this.reaperIn = cfg.reaperEverySec;
        return;
      }
    }
    this.poseReaper(r, dt, speed, swing);
  }

  poseReaper(r, dt, speed, swing) {
    const p = r.parts;
    const m = r.mesh;
    m.position.copy(r.pos);
    if (r.state !== 'fall') {
      let turn = r.heading - m.rotation.y;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      m.rotation.y += turn * Math.min(1, dt * 3);
    }
    r.step += dt * speed * 22;
    for (const [i, h] of p.hips.entries()) {
      const ph = r.step + i * Math.PI;
      h.rotation.z = speed > 0 ? 0.45 * Math.sin(ph) : 0;
      p.knees[i].rotation.z = speed > 0 ? -0.5 * Math.max(0, Math.sin(ph + 1)) : -0.1;
    }
    // the scythe: held across it as it walks; drawn back, then swept round low through the wheat
    const back = swing < 0.5 ? swing / 0.5 : 1 - (swing - 0.5) / 0.5;
    p.body.rotation.y = swing ? -1.0 * back + (swing > 0.5 ? 1.4 * ((swing - 0.5) / 0.5) * (1 - (swing - 0.5)) : 0) : 0;
    p.body.rotation.z = -0.2 - 0.25 * (swing > 0.5 ? 1 - back : 0) + Math.sin(r.t * 40) * 0.1 * r.jolt;
    p.shoulders[1].rotation.z = 1.3 + 0.6 * back;
    p.elbows[1].rotation.z = 0.8;
    p.shoulders[0].rotation.z = 1.1 + 0.4 * back;
    p.elbows[0].rotation.z = 1.0;
    p.skull.rotation.z = -0.25;
    if (r.parts.scythe) r.parts.scythe.rotation.x = -0.4 + 0.8 * (swing > 0.5 ? (swing - 0.5) / 0.5 : 0);
  }

  // ------------------------------------------------------------- the cow

  summonCow() {
    const s = this.s;
    const cfg = tuning.bone;
    const mesh = makeCow(Math.floor(Math.random() * 1000));
    mesh.scale.setScalar(cfg.cowSize);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.1), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.15, 0);
    mesh.add(target);
    const a = -0.1 * Math.PI + Math.random() * 1.2 * Math.PI;
    const R = s.lightRadius + 0.4;
    const cow = {
      name: 'an emaciated cow',
      mesh,
      parts: { ...mesh.userData },
      pos: new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R * 0.85),
      heading: 0,
      state: 'walk', // walk | graze
      goal: null,
      grazeFor: 0,
      fed: 0,
      milkIn: 0,
      t: 0,
      step: 0,
      moo: 0,
      pickPriority: true,
      onTap: () => {
        cow.moo = 1;
        sfx.moo(0.8);
      },
    };
    mesh.traverse((o) => (o.userData.entity = cow));
    cow.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.cow = cow;
    sfx.moo(1);
  }

  updateCow(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.bone;
    const cow = this.cow;
    cow.t += dt;
    cow.moo = Math.max(0, cow.moo - dt);
    cow.milkIn = Math.max(0, cow.milkIn - gameDt);
    let speed = 0;
    let mood = 'walk';
    const b = s.beest;
    if (cow.state === 'walk') {
      if (!cow.goal) {
        // a sheaf lying about, or the wheat (growing or ripe), or (with the beest hungry) to it
        const food = this.sheaves.find((x) => !x.gone && !x.held && !x.burning);
        const field = (this.plots ?? []).filter((p) => p.state === 'growing' || p.state === 'ripe');
        if (b?.belly.hungry && Math.random() < 0.5) cow.goal = { pos: b.pos.clone().setY(0), kind: 'beest' };
        else if (food) cow.goal = { pos: new THREE.Vector3(food.body.translation().x, 0, food.body.translation().z), kind: 'sheaf', it: food };
        else if (field.length) {
          const p = field[Math.floor(Math.random() * field.length)];
          cow.goal = { pos: p.pos.clone(), kind: 'plot', it: p };
        } else {
          const a = Math.random() * Math.PI * 2;
          cow.goal = { pos: new THREE.Vector3(Math.cos(a), 0, Math.sin(a) * 0.85).multiplyScalar(0.4 + Math.random() * (s.lightRadius - 0.5)), kind: 'wander' };
        }
      }
      const to = cow.goal.pos.clone().sub(cow.pos).setY(0);
      const d = to.length();
      if (d > 0.08) {
        speed = cfg.cowSpeed;
        cow.heading = Math.atan2(-to.z, to.x);
        cow.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      } else {
        cow.state = 'graze';
        cow.grazeFor = cfg.cowGrazeSec;
      }
    } else {
      mood = 'graze';
      cow.grazeFor -= gameDt;
      if (cow.grazeFor <= 0) {
        const g = cow.goal;
        if (g?.kind === 'plot' && ['growing', 'ripe'].includes(g.it.state)) {
          this.clear(g.it);
          cow.fed++;
          sfx.chew('straw');
        } else if (g?.kind === 'sheaf' && !g.it.gone && !g.it.held) {
          s.removeLoose(g.it);
          cow.fed += 2;
          sfx.chew('straw');
        }
        cow.goal = null;
        cow.state = 'walk';
      }
    }
    cow.pos.y = s.groundHeight(cow.pos.x, cow.pos.z);
    // a hungry beest near it drinks its thin milk
    if (b && b.belly.hungry && cow.milkIn <= 0 && !b.eating && ['idle', 'wobble'].includes(b.state)) {
      const udder = cow.parts.udder.getWorldPosition(new THREE.Vector3());
      if (Math.hypot(b.pos.x - udder.x, b.pos.z - udder.z) < cfg.milkReach) {
        cow.milkIn = cfg.milkEverySec;
        b.heading = Math.atan2(-(udder.z - b.pos.z), udder.x - b.pos.x);
        b.belly.eat('milk');
        b.eating = { t: 0, kind: 'milk', chews: 0, lap: true };
        sfx.slurp();
        s.afterDelay(0.5, () => sfx.moo(0.5));
      }
    }
    this.poseCow(cow, dt, speed, mood);
  }

  poseCow(cow, dt, speed, mood) {
    const p = cow.parts;
    const m = cow.mesh;
    m.position.copy(cow.pos);
    let turn = cow.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 3);
    cow.step += dt * speed * 40;
    const moving = speed > 0.01;
    for (const [i, leg] of p.legs.entries()) {
      const ph = cow.step + (i === 0 || i === 3 ? 0 : Math.PI);
      leg.hip.rotation.z = moving ? 0.3 * Math.sin(ph) : 0;
      leg.knee.rotation.z = (leg.front ? -1 : 1) * (moving ? 0.35 * Math.max(0, Math.cos(ph)) : 0);
    }
    // it fills out a little with every meal (it's never fat)
    const fat = Math.min(1.5, 1 + 0.06 * cow.fed);
    p.body.scale.set(1, 1 + (fat - 1) * 0.6, fat);
    const headGoal = mood === 'graze' ? -0.6 : -0.1 + 0.2 * cow.moo;
    p.neck.rotation.z += (headGoal - p.neck.rotation.z) * Math.min(1, dt * 3);
    p.head.rotation.y = mood === 'graze' ? Math.sin(cow.t * 5) * 0.15 : 0;
    p.tail.rotation.x = Math.sin(cow.t * 1.8) * 0.3;
  }

  /** Debug: the skull pile filled, and the windmill raised. */
  debugMill() {
    if (!this.farming) return;
    if (!this.plots) this.layField();
    if (!this.pile && !this.mill) this.startPile();
    if (this.pile) {
      this.pile.skulls = tuning.bone.pileSkulls - 1;
      this.raiseMill();
    }
  }

  /** Debug: every plot sown and ripe. */
  debugRipen() {
    if (!this.farming) return;
    if (!this.plots) this.layField();
    for (const p of this.plots) {
      if (p.state !== 'growing') this.sow(p);
      p.t = tuning.bone.growSec;
    }
  }

  // ------------------------------------------------------------- every frame

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.bone;
    this.rate = dt > 0 ? gameDt / dt : 1;
    this.updateSheaves(dt);
    if (this.plots) {
      for (const p of this.plots) {
        if (p.state === 'growing') {
          p.t += gameDt;
          const k = Math.min(1, p.t / cfg.growSec);
          this.colour(p, k);
          if (k >= 1) p.state = 'ripe';
        } else if (p.state === 'stubble') {
          p.t += gameDt;
          if (p.t >= cfg.stubbleSec) {
            p.state = 'bare';
            p.mesh.userData.stalks.visible = false;
          }
        }
        if (p.state === 'ripe' && p.mesh) p.mesh.userData.stalks.rotation.z = Math.sin(s.time * 1.4 + p.id) * 0.06;
      }
    }
    if (this.reaper) this.updateReaper(dt, gameDt);
    else if (this.farming && this.plots) {
      this.reaperIn = Math.max(0, this.reaperIn - gameDt);
      if (this.reaperIn <= 0 && this.ripe().length >= cfg.reaperAt) this.summonReaper();
    }
    if (this.cow) this.updateCow(dt, gameDt);
    else if (this.farming && this.cut >= cfg.cowAt) this.summonCow();
    // the farm's begun: a heap of skulls for a windmill, and the windmill
    if (this.farming && this.plots && !this.pile && !this.mill) this.startPile();
    this.updatePile();
    if (this.mill) this.updateMill(dt, gameDt);
  }

  meters() {
    if (!this.farming && !this.plots) return {};
    const out = {};
    if (this.plots) {
      const n = (st) => this.plots.filter((p) => p.state === st).length;
      out.field = `${n('growing')} growing, ${n('ripe')} ripe (reaper at ${tuning.bone.reaperAt}), ${n('bare')} bare, ${n('stubble')} stubble`;
    }
    if (this.reaper) out.reaper = `${this.reaper.state}, hp ${this.reaper.hp}`;
    out.sheaves = `${this.cut} cut${this.cow ? '' : ` (cow at ${tuning.bone.cowAt})`}`;
    if (this.cow) out.cow = `${this.cow.state}, fed ${this.cow.fed}`;
    if (this.plots) out.field = `${this.plots.length} plots: ` + out.field;
    if (this.pile) out['skull pile'] = `${this.pile.skulls} of ${tuning.bone.pileSkulls} (for a windmill)`;
    if (this.mill) out.windmill = `${this.mill.rise < 1 ? 'rising' : this.mill.queue ? `grinding (${this.mill.queue} sheaves in)` : 'idle'}, ${this.mill.loaves} loaves`;
    const guards = (s) => (s.horde?.list ?? []).filter((k) => k.guard).length;
    out.guards = guards(this.s);
    return out;
  }
}
