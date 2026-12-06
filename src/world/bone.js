// The age of bone. See 5.6 (the skin: the age of bone) in docs/design.md.
//
// When the player has refused the skeleton its skin, the skeletons organize. Those with nothing
// better to do (no poop to fetch) till and sow a field of wheat beside their altar. When enough
// of it is ripe, the reaper rises: a giant skeleton in a hooded robe, with a scythe. It cuts the
// ripe wheat into sheaves, and anything living in the sweep of its scythe too; the player can
// drive it off or bring it down. Sheaves can be eaten by the beest, or burnt. Enough sheaves cut
// and an emaciated cow wanders in to graze the wheat; a hungry beest can drink its thin milk.
// And some skeletons now come armed, in helmets with swords: guards, who patrol round the beest
// and cut down cherubs.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeWheatPlot, makeSheaf, makeReaper, makeCow, armGuard, BOX } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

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

  // ------------------------------------------------------------- the field

  /**
   * Lay out the field: a grid of plots beside the altar: to one side of it or out beyond it,
   * wherever there's room in the light, off the box's floor and clear of the altar.
   */
  layField() {
    const s = this.s;
    const cfg = tuning.bone;
    const a = s.shrine.altar.pos.clone().setY(0);
    const out = a.lengthSq() < 0.01 ? new THREE.Vector3(0, 0, 1) : a.clone().normalize();
    const across = new THREE.Vector3(-out.z, 0, out.x);
    const cols = Math.ceil(cfg.plots / 2);
    const lay = (centre) =>
      Array.from({ length: cfg.plots }, (_, i) =>
        centre
          .clone()
          .addScaledVector(across, ((i % cols) - (cols - 1) / 2) * cfg.plotSpacing)
          .addScaledVector(out, (Math.floor(i / cols) - 0.5) * cfg.plotSpacing),
      );
    const iw = BOX.w / 2;
    const id = BOX.d / 2;
    const lim = s.lightRadius - 0.12;
    // how badly a layout sits: plots in the dark, on the box's floor, or under the altar
    const badness = (ps) =>
      ps.reduce((n, p) => n + (p.length() > lim ? 1 : 0) + (Math.abs(p.x) < iw + 0.04 && Math.abs(p.z) < id + 0.04 ? 1 : 0) + (p.distanceTo(a) < 0.12 ? 2 : 0), 0);
    const w = (cols * cfg.plotSpacing) / 2 + 0.14;
    let best = null;
    for (const c of [
      a.clone().addScaledVector(across, w),
      a.clone().addScaledVector(across, -w),
      a.clone().addScaledVector(out, cfg.fieldOut),
      a.clone().addScaledVector(out, -cfg.fieldOut),
    ]) {
      const ps = lay(c);
      const bad = badness(ps);
      if (!best || bad < best.bad) best = { ps, bad };
    }
    this.plots = best.ps.map((pos, i) => ({ id: i, pos, state: 'bare', t: 0, mesh: null, by: null }));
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
    if (!this.active || sk.kind === 'banner' || sk.guard) return null;
    if (!this.plots) this.layField();
    const cfg = tuning.bone;
    const walk = tuning.skeleton.walkSpeed * 1.3;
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

  spawnSheaf(at) {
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
    this.cut++;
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

  /** Debug: every plot sown and ripe. */
  debugRipen() {
    if (!this.active) return;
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
    else if (this.active && this.plots) {
      this.reaperIn = Math.max(0, this.reaperIn - gameDt);
      if (this.reaperIn <= 0 && this.ripe().length >= cfg.reaperAt) this.summonReaper();
    }
    if (this.cow) this.updateCow(dt, gameDt);
    else if (this.active && this.cut >= cfg.cowAt) this.summonCow();
  }

  meters() {
    if (!this.active && !this.plots) return {};
    const out = {};
    if (this.plots) {
      const n = (st) => this.plots.filter((p) => p.state === st).length;
      out.field = `${n('growing')} growing, ${n('ripe')} ripe (reaper at ${tuning.bone.reaperAt}), ${n('bare')} bare, ${n('stubble')} stubble`;
    }
    if (this.reaper) out.reaper = `${this.reaper.state}, hp ${this.reaper.hp}`;
    out.sheaves = `${this.cut} cut${this.cow ? '' : ` (cow at ${tuning.bone.cowAt})`}`;
    if (this.cow) out.cow = `${this.cow.state}, fed ${this.cow.fed}`;
    const guards = (s) => (s.horde?.list ?? []).filter((k) => k.guard).length;
    out.guards = guards(this.s);
    return out;
  }
}
