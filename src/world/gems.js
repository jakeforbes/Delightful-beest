// Gems. See 5.6 (gems) in docs/design.md.
//
// Once the dead serve the beest (fealty.js) and their altar is big enough, now and then one of
// them goes off to the edge of the light, scratches at the earth there, and (as often as not)
// comes back with a gem, which it sets down before the beest, bowing. A gem is food (mineral):
// eaten, crystals sprout on the beest, in the gem's colour, and with enough it's crystalline
// through, chiming faintly as it lands. Left lying, the beest gathers the gems up in its beak,
// one at a time, into a hoard (where it set the first one down), and now and then it sits on it,
// content.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeGem, addCrystals, GEM_COLOURS, BOX } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

export class Gems {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = []; // loose gems
    this.hoard = null; // { at }
    this.nextIn = 6; // game time till the next goes off to dig
    this.carried = null; // { mesh, colour } in the beest's beak
    this.found = 0;
    this.eaten = 0;
  }

  /** Do they dig for it? They serve it, and their altar's big enough. */
  get on() {
    const altar = this.s.shrine?.altar;
    return !!altar && this.s.fealty?.serving && altar.size + 1 >= tuning.gems.altarTier;
  }

  // ------------------------------------------------------------- the diggers

  miners() {
    return (this.s.horde?.list ?? []).filter((sk) => sk.mining).length;
  }

  /** A skeleton's (or one of the naked folk's) duty, if it's digging. Called before their other work. */
  drive(sk, dt) {
    const s = this.s;
    const cfg = tuning.gems;
    if (sk.kind === 'banner' || sk.guard) return null;
    let m = sk.mining;
    if (!m) {
      if (!this.on || sk.carrying || this.nextIn > 0 || this.miners() >= cfg.miners || this.lying().length >= cfg.maxLying) return null;
      // off to dig, at the edge of the light
      this.nextIn = rand(cfg.mineEverySec);
      const a = Math.random() * Math.PI * 2;
      const r = Math.max(0.3, s.lightRadius - cfg.edgeIn);
      const at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      m = sk.mining = { phase: 'out', at, left: cfg.digSec };
      if (Math.random() < 0.5) sfx.chatter();
    }
    const work = tuning.skeleton.walkSpeed * tuning.shrine.workSpeed;
    const shrine = s.shrine;
    if (m.phase === 'out') {
      const d = shrine.walk(sk, m.at, work, dt, 0.03);
      if (d > 0.03) return { speed: work, mood: 'creep' };
      m.phase = 'dig';
    }
    if (m.phase === 'dig') {
      // (its time's kept in game time: update)
      if (m.left > 0) return { speed: 0, mood: 'till' };
      if (Math.random() < cfg.findChance) {
        const colour = GEM_COLOURS[Math.floor(Math.random() * GEM_COLOURS.length)];
        shrine.carry(sk, makeGem(colour, Math.floor(Math.random() * 1e6)), 'gem', { colour });
        m.phase = 'bring';
        this.found++;
        sfx.tink(0.7);
        sfx.chatter();
        return { speed: 0, mood: 'pause' };
      }
      sk.mining = null; // nothing there
      sfx.chatter();
      return { speed: 0, mood: 'pause' };
    }
    if (m.phase === 'bring') {
      const b = s.beest;
      if (!b || b.state === 'dead' || sk.carrying?.kind !== 'gem') {
        shrine.dropCarried(sk);
        sk.mining = null;
        return null;
      }
      const d = shrine.walk(sk, b.pos.clone().setY(0), work, dt, cfg.giveReach);
      if (d > cfg.giveReach) return { speed: work, mood: 'carry' };
      // set down before it, with a bow
      const { mesh, colour } = sk.carrying;
      mesh.removeFromParent();
      sk.carrying = null;
      const toward = sk.pos.clone().sub(b.pos).setY(0);
      const at = b.pos.clone().addScaledVector(toward.normalize(), 0.09);
      this.spawn(at, colour);
      b.lookAt = 1.5;
      m.phase = 'bow';
      m.left = 1.5;
      return { speed: 0, mood: 'worship' };
    }
    if (m.phase === 'bow') {
      if (m.left <= 0) sk.mining = null;
      return { speed: 0, mood: 'worship' };
    }
    return null;
  }

  // ------------------------------------------------------------- the gems

  /** A loose gem at `at`. Returns it. */
  spawn(at, colour = GEM_COLOURS[0], hoarded = false) {
    const s = this.s;
    const mesh = makeGem(colour, Math.floor(Math.random() * 1e6));
    const y = s.groundHeight(at.x, at.z) + 0.05;
    mesh.position.set(at.x, y, at.z);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, y, at.z).setLinearDamping(1.2).setAngularDamping(2));
    s.world.createCollider(
      RAPIER.ColliderDesc.ball(0.016).setDensity(900).setFriction(1).setRestitution(0.3).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const gem = {
      name: 'gem',
      body,
      mesh,
      colour,
      hoarded,
      prevVel: new THREE.Vector3(),
      food: { kind: 'gem', amount: 1 },
      onTap: () => {
        sfx.tink(0.5);
        gem.glintT = 1;
      },
      onRollMove: (e) => s.nudge(gem, e, 0.9, 1.4),
      onPick: () => {
        sfx.tink(0.3);
        gem.hoarded = false; // (taken off its hoard: it'll go and get it back)
      },
      afterEaten: () => this.crystallize(colour),
    };
    s.holdable(gem, 0.12);
    mesh.traverse((o) => (o.userData.entity = gem));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(gem);
    s.foods.add(gem);
    this.list.push(gem);
    sfx.tink(0.4);
    return gem;
  }

  /** Gems lying about, not on its hoard (nor held, nor in the bag). */
  lying() {
    return this.list.filter((g) => !g.gone && !g.held && !g.stowed && !g.hoarded);
  }

  /** A gem eaten: crystals sprout on it, in the gem's colour. */
  crystallize(colour) {
    const b = this.s.beest;
    if (!b) return;
    const t = b.traits;
    t.crystal = Math.min(1, (t.crystal ?? 0) + tuning.gems.crystalPerGem);
    addCrystals(b.mesh, colour, this.eaten, Math.floor(Math.random() * 1e6));
    this.eaten++;
    sfx.tink(1);
    this.s.afterDelay(0.2, () => sfx.tink(0.7));
    b.startle = 1;
  }

  // ------------------------------------------------------------- the hoard

  /** Can it get from where it is to `p` (not over the box's standing walls)? */
  reachable(p) {
    const s = this.s;
    const b = s.beest;
    const iw = BOX.w / 2 - BOX.wall;
    const id = BOX.d / 2 - BOX.wall;
    const inBox = (q) => Math.abs(q.x) < iw && Math.abs(q.z) < id;
    if (inBox(b.pos) === inBox(p)) return true;
    return Object.values(s.openSides ?? {}).some(Boolean);
  }

  /**
   * When it thinks what to do next (not hungry, not seen to up close): carry the gem in its beak to
   * its hoard; fetch a gem lying near; or go and sit on its hoard a while. Returns true if it does.
   */
  hoardHop(b) {
    const cfg = tuning.gems;
    if (b.tended || b.belly.hungry) return false;
    const pos = b.pos;
    const hopTo = (p, stop) => {
      const dir = p.clone().sub(pos).setY(0);
      const d = dir.length();
      b.startHop(pos.clone().add(dir.setLength(Math.min(0.18, Math.max(0, d - stop)))));
      return true;
    };
    // a gem in its beak: to the hoard
    if (this.carried) {
      this.hoard ??= { at: pos.clone().setY(0) }; // (the first: here's where its hoard is)
      const at = this.hoard.at;
      if (Math.hypot(at.x - pos.x, at.z - pos.z) > cfg.hoardReach && this.reachable(at)) return hopTo(at, cfg.hoardReach * 0.5);
      // set down on it
      const { mesh, colour } = this.carried;
      mesh.removeFromParent();
      this.carried = null;
      const a = Math.random() * Math.PI * 2;
      const r = 0.015 + Math.random() * 0.03;
      this.spawn(at.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), colour, true);
      b.peck = 1;
      sfx.chirp(0.4);
      return true;
    }
    if (Math.random() > cfg.seekChance) return false;
    // a gem lying near: go and get it
    let best = null;
    let bestD = cfg.seekRange;
    for (const g of this.lying()) {
      const p = g.body.translation();
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bestD && Math.hypot(p.x, p.z) < this.s.lightRadius && this.reachable(new THREE.Vector3(p.x, 0, p.z))) {
        best = g;
        bestD = d;
      }
    }
    if (best) {
      const p = best.body.translation();
      const at = new THREE.Vector3(p.x, 0, p.z);
      if (bestD > cfg.pickReach) return hopTo(at, cfg.pickReach * 0.6);
      // taken up in its beak
      b.heading = Math.atan2(-(at.z - pos.z), at.x - pos.x);
      b.peck = 1;
      const colour = best.colour;
      this.s.removeLoose(best);
      this.list = this.list.filter((g) => g !== best);
      const mesh = makeGem(colour, Math.floor(Math.random() * 1e6));
      mesh.scale.setScalar(0.8);
      this.s.scene.add(mesh);
      this.carried = { mesh, colour };
      sfx.tink(0.5);
      return true;
    }
    // its hoard: now and then it goes and sits on it
    const hoarded = this.list.filter((g) => !g.gone && g.hoarded).length;
    if (this.hoard && hoarded && Math.random() < cfg.broodChance && this.reachable(this.hoard.at)) {
      const at = this.hoard.at;
      if (Math.hypot(at.x - pos.x, at.z - pos.z) > cfg.hoardReach) return hopTo(at, 0.02);
      b.brooding = cfg.broodSec;
      b.squash = Math.max(b.squash, 0.5);
      sfx.contentPurr(1.2);
      return true;
    }
    return false;
  }

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.gems;
    const b = s.beest;
    this.list = this.list.filter((g) => !g.gone || g.stowed);
    if (this.on) this.nextIn -= gameDt;
    for (const sk of s.horde?.list ?? []) {
      if (!sk.mining) continue;
      sk.mining.left -= gameDt;
      // scratching at the earth: dust, and the scrape of it
      if (sk.mining.phase === 'dig' && Math.random() < realDt * 3) {
        s.dustPuff(sk.pos.clone().add(new THREE.Vector3(0.04 * Math.cos(sk.heading), 0.01, -0.04 * Math.sin(sk.heading))), false, 1);
        if (Math.random() < 0.4) sfx.rustle(0.3);
      }
    }
    // their glints
    for (const g of this.list) {
      if (g.gone) continue;
      s.impactSound(g, (v) => sfx.tink(0.2 + 0.3 * v));
      const glint = g.mesh.userData.glint;
      g.glintT = Math.max(0, (g.glintT ?? 0) - realDt * 1.5);
      const tw = Math.max(0, Math.sin(s.time * 2.3 + g.mesh.id)) ** 8;
      glint.material.opacity = Math.max(tw, g.glintT) * 0.9;
    }
    if (!b) return;
    // a gem in its beak, at the tip of it (dropped if it's seized, or dies, or is seen to up close)
    if (this.carried) {
      if (b.state === 'dead' || b.grabbedBy?.size || b.state === 'held' || b.tended) {
        const { mesh, colour } = this.carried;
        mesh.removeFromParent();
        this.carried = null;
        this.spawn(b.pos.clone(), colour);
      } else this.carried.mesh.position.copy(b.mouth());
    }
    // sitting on its hoard: lower, purring now and then, content
    if ((b.brooding ?? 0) > 0) {
      b.brooding = Math.max(0, b.brooding - gameDt);
      b.hopIn = Math.max(b.hopIn, 0.5);
      b.temper = Math.max(-1, b.temper - cfg.broodSoothes * gameDt);
      if (Math.random() < gameDt / 3) sfx.contentPurr(1);
      if (b.hop || b.tended || b.belly.hungry || b.grabbedBy?.size) b.brooding = 0;
    }
    // crystalline through: a faint chime as it lands
    if ((b.traits.crystal ?? 0) >= 1 && this.wasHopping && !b.hop) sfx.tink(0.25);
    this.wasHopping = !!b.hop;
  }

  /** Debug: three gems before the beest (and the dead made its servants, with a big enough altar). */
  debugGems() {
    const b = this.s.beest;
    if (!b) return;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      this.spawn(b.pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15)), GEM_COLOURS[i % GEM_COLOURS.length]);
    }
  }

  meters() {
    const out = {};
    const miners = this.miners();
    if (this.on || miners || this.found) out.gems = `${this.on ? 'they dig for it' : 'not digging'}${miners ? `, ${miners} at it` : ''}${this.on ? ` (next in ${Math.max(0, this.nextIn).toFixed(0)}s)` : ''}; ${this.found} found`;
    const hoarded = this.list.filter((g) => !g.gone && g.hoarded).length;
    if (this.hoard || this.carried) out.hoard = `${hoarded} gem${hoarded === 1 ? '' : 's'}${this.carried ? ', one in its beak' : ''}${this.s.beest?.brooding > 0 ? ', sitting on it' : ''}`;
    const c = this.s.beest?.traits.crystal;
    if (c) out.crystal = `${c.toFixed(2)}${c >= 1 ? ' (crystalline)' : ''}`;
    return out;
  }
}
