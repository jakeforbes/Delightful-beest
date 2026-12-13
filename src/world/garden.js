// The garden age: the skin given, the naked folk tend the land. See 5.6 (the skin: the garden
// age) in docs/design.md.
//
// When the player let the skeleton have its skin, the naked souls that come after are gentle
// things: they never lay hands on the beest. They tend the gardens (kneeling in the green, which
// spreads the faster for it), they plant an orchard of apple trees beside the box, a few trees at
// first and more as it gives fruit, and when the trees bear they pick the apples and carry them
// to the beest, laying them at its feet. A grown orchard draws the great cats (cats.js).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeApple, BOX } from './models.js';
import { plantTree, spawnApple } from './wares2.js';

export class GardenAge {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.spots = null; // the orchard: { pos, tree, by }
    this.open = 0; // how many of its spots are to be planted so far
    this.harvested = 0;
    this.growAt = 0;
  }

  /** The skin was given: the naked folk tend the land. */
  get active() {
    const s = this.s;
    return !!(s.skinsAsked && s.skinsAllowed);
  }

  /** Does this one keep its hands off the beest? (all the naked folk, in the garden age) */
  spares(sk) {
    return this.active && !!sk.skinned && !this.s.fealty?.hostile; // (unless they've turned on it: fealty.js)
  }

  // ------------------------------------------------------------- the orchard

  /** Bare earth for a tree: in the light, off the box and its fallen walls, clear of the altar, pits, water and the field. */
  clear(p) {
    const s = this.s;
    if (Math.hypot(p.x, p.z) > s.lightRadius - 0.15) return false;
    if (Math.abs(p.x) < BOX.w / 2 + 0.12 && Math.abs(p.z) < BOX.d / 2 + 0.12) return false;
    if (s.groundHeight(p.x, p.z) > 0.002) return false; // (bare earth: not on a fallen wall)
    if (s.shrine?.altar && p.distanceTo(s.shrine.altar.pos.clone().setY(0)) < 0.3) return false;
    for (const h of s.wares2?.holes ?? []) if (p.distanceTo(h.at.clone().setY(0)) < 0.3) return false;
    if (s.waters?.siteAt(p, -0.08)) return false;
    for (const q of s.boneAge?.plots ?? []) if (q.pos.distanceTo(p) < 0.2) return false;
    for (const t of s.wares2?.trees ?? []) if (t.at.distanceTo(p) < 0.2) return false;
    return true;
  }

  /**
   * Lay out the orchard: a grid of tree spots, near the gardens if there are any, on whichever
   * side of the box has the most room; planted from the middle out.
   */
  layOrchard() {
    const s = this.s;
    const cfg = tuning.garden;
    const gardens = s.cherubs?.gardens ?? [];
    const sp = cfg.treeSpacing;
    let best = null;
    for (let i = 0; i < 72; i++) {
      const a = ((i % 24) / 24) * Math.PI * 2;
      // (as near in as it can be, and further out: some of its spots may only come into the light later)
      const r = 0.65 + Math.floor(i / 24) * 0.2;
      const c = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85);
      const grid = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) grid.push(c.clone().add(new THREE.Vector3(dx * sp, 0, dz * sp)));
      const ok = grid.filter((p) => this.clear(p)).length;
      const nearGarden = gardens.length ? Math.min(...gardens.map((g) => g.pos.distanceTo(c))) : 0;
      const score = ok * 10 - nearGarden * 3 - (c.z < 0 ? 4 : 0); // (in front of the box, where it's seen, if it can be)
      if (!best || score > best.score) best = { c, grid, score };
    }
    // from the middle out
    this.spots = best.grid.sort((a, b) => a.distanceTo(best.c) - b.distanceTo(best.c)).map((pos) => ({ pos, tree: null, by: null }));
    this.centre = best.c;
    this.open = cfg.firstTrees;
    this.growAt = cfg.growEveryApples;
  }

  /** The trees grown and bearing. */
  grown() {
    return (this.spots ?? []).filter((x) => x.tree && !x.tree.sapling && x.tree.t >= tuning.apple.growSec);
  }

  /** Apples lying near the beest already (it has enough to be going on with). */
  applesByBeest() {
    const b = this.s.beest;
    if (!b) return 0;
    let n = 0;
    for (const f of this.s.foods ?? []) {
      if (f.kind !== 'apple' || f.gone || f.held) continue;
      const q = f.body.translation();
      if (Math.hypot(q.x - b.pos.x, q.z - b.pos.z) < 0.35) n++;
    }
    return n;
  }

  // ------------------------------------------------------------- the naked folk's part

  walk(sk, goal, speed, dt, stop) {
    const to = goal.clone().sub(sk.pos).setY(0);
    const d = to.length();
    if (d > stop) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d - stop * 0.5, speed * dt));
    }
    return d;
  }

  /** A naked soul's work in the garden age (from its walk), or null. */
  tendDrive(sk, dt) {
    if (!this.active || !sk.skinned || sk.kind === 'banner' || this.s.fealty?.hostile) return null;
    const s = this.s;
    const cfg = tuning.garden;
    const walk = tuning.skeleton.walkSpeed * 1.2;
    const b = s.beest;
    if (!this.spots) this.layOrchard();
    const rate = this.rate ?? 1;
    // taught order (Bruegel's bargain, 5.6f): they build and stock the beest's offering altar too
    const offering = s.offering.drive(sk, dt, (goal, speed, stop) => this.walk(sk, goal, speed, dt, stop));
    if (offering) return offering;
    // carrying an apple: to the beest, and laid at its feet
    if (sk.carrying?.kind === 'apple') {
      if (!b || ['dead', 'taken'].includes(b.state)) return null;
      const d = this.walk(sk, b.pos.clone().setY(0), walk, dt, cfg.offerReach);
      if (d > cfg.offerReach) return { speed: walk, mood: 'carry' };
      const from = sk.carrying.mesh.getWorldPosition(new THREE.Vector3());
      sk.carrying.mesh.removeFromParent();
      sk.carrying = null;
      spawnApple(s, from.setY(Math.max(0.05, from.y)));
      sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
      sfx.chime(0.2);
      return { speed: 0, mood: 'worship' };
    }
    if (sk.carrying) return null;
    let job = sk.gjob;
    if (job && job.kind === 'pick' && (!job.spot.tree || job.spot.tree.sapling)) job = null;
    if (job && job.kind === 'plant' && job.spot.tree) job = null;
    if (job && job.kind === 'tend' && !(s.cherubs?.gardens ?? []).includes(job.g) && !(s.unicorns?.patches ?? []).includes(job.g)) job = null;
    if (job && job.kind === 'bathe' && (!job.site.water || job.site.body?.fetid)) job = this.outOfBath(sk); // (gone foul: out they get)
    sk.bathing = job?.kind === 'bathe' && !!job.in;
    if (!job) job = sk.gjob = this.pickJob(sk);
    if (!job) return null;
    if (job.kind === 'bathe') return this.bathe(sk, job, dt, walk);
    if (job.kind === 'plant' || job.kind === 'pick') job.spot.by = sk;
    const to = job.kind === 'tend' ? job.g.pos : job.spot.pos;
    const d = this.walk(sk, to.clone().setY(0), walk, dt, job.kind === 'pick' ? 0.07 : 0.04);
    if (d > (job.kind === 'pick' ? 0.08 : 0.05)) return { speed: walk, mood: 'creep' };
    job.t = (job.t ?? 0) + dt * rate;
    if (job.kind === 'plant') {
      if (Math.random() < dt * 3) s.dustPuff(to.clone().setY(s.groundHeight(to.x, to.z) + 0.01), false, 1);
      if (job.t >= cfg.plantSec) {
        // (unless another's planted the last one wanted meanwhile)
        if (this.spots.filter((x) => x.tree).length < this.open && this.clear(job.spot.pos)) job.spot.tree = plantTree(s, job.spot.pos.clone());
        job.spot.by = null;
        sk.gjob = null;
      }
      return { speed: 0, mood: 'till' };
    }
    if (job.kind === 'pick') {
      // reaching up into the branches
      sk.heading = Math.atan2(-(to.z - sk.pos.z), to.x - sk.pos.x);
      if (job.t >= cfg.pickSec) {
        job.spot.tree.appleIn = tuning.apple.fruitEverySec; // (the apple it would have dropped)
        job.spot.by = null;
        sk.gjob = null;
        const mesh = makeApple();
        mesh.scale.setScalar(tuning.apple.size * 0.8);
        // taught order, with room on the offering altar: it goes there, not at the beest's feet
        if (this.toAltar()) s.shrine.carry(sk, mesh, 'good', { good: 'apple', food: 'apple' });
        else s.shrine.carry(sk, mesh, 'apple');
        this.harvested++;
        sfx.rustle(0.6);
        s.fountain?.bless(tuning.fountain.holyFruit * 0.5);
        if (this.harvested >= this.growAt && this.open < this.spots.length) {
          this.open++;
          this.growAt += cfg.growEveryApples;
        }
      }
      return { speed: 0, mood: 'dance' };
    }
    // tending a garden: kneeling in the green, which spreads the faster for it
    s.stain?.paint(to.x + (Math.random() - 0.5) * 0.2, to.z + (Math.random() - 0.5) * 0.2, 1, 0.08, cfg.tendStain * dt);
    if (job.g.scale !== undefined) job.g.scale = Math.min(tuning.cherub.gardenMaxScale, job.g.scale + (cfg.tendGrows * dt * rate) / tuning.cherub.gardenGrowSec);
    if (job.t >= cfg.tendSec) sk.gjob = null;
    return { speed: 0, mood: 'till' };
  }

  /**
   * Bathing: to clear water, and into it, lying back up to the chest, arms out along the bank,
   * swaying a little, a while; then out again (5.6, the garden age).
   */
  bathe(sk, job, dt, walk) {
    const s = this.s;
    const cfg = tuning.garden;
    const to = job.site.pos.clone().setY(0);
    if (!job.in) {
      const d = this.walk(sk, to, walk, dt, 0.015);
      if (d > 0.03) return { speed: walk, mood: 'creep' };
      job.in = true;
      job.t = 0;
      sk.bathing = true;
      s.waters?.ripple(to, 1);
      sfx.plop?.(0.5);
      s.afterDelay(0.3, () => sfx.trickle?.(0.4));
    }
    job.t += dt * (this.rate ?? 1);
    sk.pos.x += (to.x - sk.pos.x) * Math.min(1, dt * 4);
    sk.pos.z += (to.z - sk.pos.z) * Math.min(1, dt * 4);
    sk.heading += Math.sin(sk.phase * 0.4) * 0.15 * dt; // (turning lazily)
    if (Math.random() < dt * 0.4) s.waters?.ripple(to, 0.4);
    if (job.t >= job.len) {
      this.outOfBath(sk);
      return { speed: 0, mood: 'pause' };
    }
    return { speed: 0, mood: 'bathe' };
  }

  /** Out of the bath (done, or the water's gone foul): back to work, no bath again for a while. */
  outOfBath(sk) {
    if (sk.gjob?.in) {
      this.s.waters?.ripple(sk.gjob.site.pos, 0.8);
      sfx.splurt?.(0.3);
    }
    sk.gjob = null;
    sk.bathing = false;
    sk.bathAt = this.s.time;
    return null;
  }

  /** Taught order (5.6f), and the offering altar built with room on it: apples go there. */
  toAltar() {
    const o = this.s.offering;
    return !!(this.s.taught && o.table && o.room() > 0);
  }

  /** What's to be done: pick a ripe tree's apple, plant a spot, or kneel in a garden. */
  pickJob(sk) {
    const s = this.s;
    const free = (spot) => !spot.by || spot.by === sk || !(s.horde?.list ?? []).includes(spot.by) || spot.by.gjob?.spot !== spot;
    // apples for the beest, if it hasn't some by it already
    if (this.applesByBeest() < tuning.garden.maxOffered || this.toAltar()) {
      const ripe = this.grown().filter((x) => free(x) && x.tree.appleIn < tuning.apple.fruitEverySec * 0.6);
      if (ripe.length) return { kind: 'pick', spot: ripe[Math.floor(Math.random() * ripe.length)], t: 0 };
    }
    // a bath, now and then, in clear water (never foul)
    const cfgG = tuning.garden;
    if (s.time - (sk.bathAt ?? -1e9) > cfgG.bathEverySec && Math.random() < cfgG.bathChance) {
      const baths = s.waters?.baths(sk) ?? [];
      if (baths.length) {
        const site = baths.reduce((a, b) => (a.pos.distanceTo(sk.pos) < b.pos.distanceTo(sk.pos) ? a : b));
        return { kind: 'bathe', site, t: 0, len: cfgG.bathSec[0] + Math.random() * (cfgG.bathSec[1] - cfgG.bathSec[0]) };
      }
    }
    // (any spot that's bare ground in the light, as long as fewer trees stand than are wanted)
    const planted = this.spots.filter((x) => x.tree).length;
    const bare = planted < this.open ? this.spots.filter((x) => !x.tree && free(x) && this.clear(x.pos)) : [];
    if (bare.length) return { kind: 'plant', spot: bare[0], t: 0 };
    const greens = [...(s.cherubs?.gardens ?? []), ...(s.unicorns?.patches ?? []).filter((_, i) => i % 4 === 0)];
    if (greens.length) return { kind: 'tend', g: greens[Math.floor(Math.random() * greens.length)], t: 0 };
    return null;
  }

  update(dt, gameDt) {
    this.rate = dt > 0 ? gameDt / dt : 1;
  }

  meters() {
    if (!this.active) return {};
    const out = {};
    if (this.spots) {
      const trees = this.spots.filter((x) => x.tree).length;
      out.orchard = `${trees} trees (${this.grown().length} bearing) of ${this.open} wanted (${this.spots.filter((x) => !x.tree && this.clear(x.pos)).length} spots free in the light), ${this.harvested} apples picked`;
    }
    out.gardeners = (this.s.horde?.list ?? []).filter((k) => k.skinned).map((k) => k.carrying?.kind ?? k.gjob?.kind ?? 'idle').join(', ') || 0;
    return out;
  }

  /** Debug: every open spot planted, and grown. */
  debugGrow() {
    if (!this.active) return;
    if (!this.spots) this.layOrchard();
    this.open = Math.max(this.open, 6);
    let n = this.spots.filter((x) => x.tree).length;
    for (const spot of this.spots) {
      if (!spot.tree && n < this.open && this.clear(spot.pos)) {
        spot.tree = plantTree(this.s, spot.pos.clone());
        n++;
      }
      if (spot.tree) {
        spot.tree.t = tuning.apple.growSec;
        spot.tree.appleIn = 1;
      }
    }
  }
}
