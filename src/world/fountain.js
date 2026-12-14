// The Fountain of Life. See 5.6 (cherubs: the unicorn; the fountain) in docs/design.md.
//
// With a unicorn about and enough garden grown (the cherubs' and the unicorn's together), the
// floor of the box gives way to the Fountain of Life of Bosch's Paradise: the straw sinks
// away, water wells up to fill the box, and out of it rises a rose-pink spire on a dark blue
// rock. It comes up simple, a plain stump with a trickle over its top, and grows more elaborate
// as holy things happen (the garden's things: cherubs coming and their gardens growing, the
// unicorn grazing and its hoofprints greening, chimes, fruit; the beest singing, wading in its
// pool, gaining the heavenly choir; never skeletons): tier on tier, rings, an owl looking out
// of the globe at its foot, spouts, crockets, curling branches, and last the crescent moon. A
// beest standing in its pool is slowly healed, and grows content.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX, NEST, makeFountain } from './models.js';
import { G_WORLD, G_LOOSE, G_THROWN, groups } from './groups.js';

export class Fountain {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.f = null;
    this.t = 0;
    this.trickleIn = 1;
    this.blinkIn = 3;
    this.holy = 0; // holiness gathered since it rose
    this.stage = 0;
  }

  /** Something holy has happened: it grows toward its next stage. */
  bless(amount) {
    if (!this.f || this.f.rise < 1) return;
    if (this.s.orb?.tower) return; // (the black tower's risen: it grows no more, orb.js)
    this.holy += amount;
    const at = tuning.fountain.stageAt;
    let st = 0;
    for (let i = 0; i < at.length; i++) if (this.holy >= at[i]) st = i;
    if (st > this.stage) this.grow(st);
  }

  /** It grows a stage: more of it shows, it's bigger, a chime and a shimmer. */
  grow(stage) {
    const s = this.s;
    this.stage = stage;
    this.show();
    sfx.chime(0.8);
    s.afterDelay(0.4, () => sfx.chime(0.6));
    if (stage === tuning.fountain.stageAt.length - 1) s.afterDelay(0.8, () => sfx.choir?.(2));
    const top = this.f.mesh.userData.spire.localToWorld(new THREE.Vector3(0, this.topOf(stage), 0));
    for (let i = 0; i < 24; i++) {
      s.flames.spawn({
        pos: top.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, -Math.random() * 0.6, (Math.random() - 0.5) * 0.3)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.1 + Math.random() * 0.1, (Math.random() - 0.5) * 0.1),
        life: 1.2,
        size: 0.012,
        grow: -0.5,
        colors: [new THREE.Color(0xfffff0), new THREE.Color(0xffd8e8)],
      });
    }
  }

  /** The top of its shaft at a stage (in the spire's frame). */
  topOf(stage) {
    const tops = this.f.mesh.userData.tierTops;
    return tops[tuning.fountain.stageTiers[stage] - 1];
  }

  /** Show what's grown by its stage. */
  show() {
    const tiers = tuning.fountain.stageTiers[this.stage];
    this.f.mesh.userData.spire.traverse((o) => {
      const g = o.userData.grow;
      if (!g) return;
      o.visible = g.stage <= this.stage && (g.tier === undefined || g.tier < tiers);
    });
  }

  /** Inside the box (where the pool is)? */
  inPool(p) {
    return Math.abs(p.x) < BOX.w / 2 - BOX.wall && Math.abs(p.z) < BOX.d / 2 - BOX.wall;
  }

  raise() {
    const s = this.s;
    const iw = BOX.w / 2 - BOX.wall;
    const id = BOX.d / 2 - BOX.wall;
    const floor = NEST.centre;
    const level = NEST.rise * 0.75; // the water's surface, over the floor's lowest point
    const k = tuning.fountain.scale;
    const mesh = makeFountain(iw - 0.005, id - 0.005, level, k * tuning.fountain.stageSize[0]);
    mesh.position.set(0, floor - 0.6 * k, 0);
    s.scene.add(mesh);
    this.f = { mesh, floor, level, rise: 0 };
    this.show();
    const b0 = s.beest;
    this.seen = {
      gardens: s.cherubs?.gardens.length ?? 0,
      patches: s.unicorns?.patches.length ?? 0,
      cherub: Math.max(0, ...(s.cherubs?.list ?? []).map((c) => c.id)),
      grazing: s.unicorns?.u?.state === 'graze',
      choir: !!b0?.traits.choir,
      singing: false,
    };
    // something solid for loose things to knock against
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, floor, 0));
    s.world.createCollider(RAPIER.ColliderDesc.cylinder(0.18 * k, 0.06 * k).setTranslation(0, 0.18 * k, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)), body);
    const entity = { name: 'the Fountain of Life', onTap: () => sfx.chime(0.3) };
    mesh.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(mesh);
    // the straw sinks away; loose tufts in the box float off and are gone
    for (const t of [...(s.tufts ?? [])]) {
      if (t.gone || t.held) continue;
      const p = t.body.translation();
      if (!this.inPool(p)) continue;
      s.dustPuff(new THREE.Vector3(p.x, p.y, p.z), false, 2);
      s.removeLoose(t);
    }
    s.tufts = (s.tufts ?? []).filter((t) => !t.gone);
    // the unicorn's garden in the box comes up with the water, and floats: little green islands
    this.floating = (s.unicorns?.patches ?? []).filter((q) => this.inPool(q.pos));
    sfx.grind(0.7);
    sfx.chime(1);
    s.afterDelay(1.2, () => sfx.chime(0.8));
    s.afterDelay(2.4, () => sfx.choir?.(1.5));
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.fountain;
    if (!this.f) {
      const U = s.unicorns;
      if (U?.u && U.u.state !== 'leave' && U.gardenArea() >= cfg.gardenArea && !s.orb?.tower) this.raise(); // (not with the black tower risen)
      return;
    }
    const f = this.f;
    this.t += dt;
    // rising: the straw sinking, the whole of it coming up out of the floor
    if (f.rise < 1) {
      f.rise = Math.min(1, f.rise + dt / cfg.riseSec);
      const k = f.rise * f.rise * (3 - 2 * f.rise);
      f.mesh.position.y = f.floor - 0.6 * cfg.scale * (1 - k);
      if (s.strawGroup) {
        s.strawGroup.scale.y = Math.max(0.01, 1 - Math.min(1, f.rise * 2));
        if (f.rise >= 0.5) s.strawGroup.visible = false;
      }
      if (Math.random() < dt * 10) s.dustPuff(new THREE.Vector3((Math.random() - 0.5) * 0.9, f.floor + 0.05, (Math.random() - 0.5) * 0.5), false, 1);
    }
    const ud = f.mesh.userData;
    // it grows (in size) toward its stage
    const goal = cfg.scale * cfg.stageSize[this.stage];
    if (Math.abs(ud.spire.scale.x - goal) > 1e-3) ud.spire.scale.setScalar(ud.spire.scale.x + (goal - ud.spire.scale.x) * Math.min(1, dt * 0.8));
    // holy things, since it rose, make it more
    if (f.rise >= 1) this.watch(gameDt);
    for (const q of this.floating ?? []) {
      q.mesh.position.y = Math.max(q.mesh.position.y, f.mesh.position.y + f.level + 0.002);
      q.mesh.rotation.y += dt * 0.05;
    }
    // the beest can't stand inside it: it's nudged aside
    const bb = s.beest;
    if (bb && f.rise > 0.5) {
      // (round its rock: wider than it is deep)
      const rx = 0.115 * ud.spire.scale.x;
      const rz = 0.09 * ud.spire.scale.x;
      const e = Math.hypot(bb.pos.x / rx, bb.pos.z / rz);
      if (e < 1) {
        if (e < 1e-4) bb.pos.x = rx;
        else {
          bb.pos.x /= e;
          bb.pos.z /= e;
        }
      }
    }
    // the water ripples
    const pos = ud.pool.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const r = Math.hypot(x, y);
      pos.setZ(i, 0.003 * Math.sin(r * 40 - this.t * 4) * Math.min(1, r * 6));
    }
    pos.needsUpdate = true;
    ud.pool.geometry.computeVertexNormals();
    // water jets from its spouts and arcs into the pool (before it has spouts, it trickles
    // over the top of its stump and runs down)
    if (f.rise > 0.85) {
      const k = ud.spire.scale.x;
      const jets =
        this.stage >= 2
          ? ud.spouts
          : [0, 1, 2].map((i) => ({ at: new THREE.Vector3(0, this.topOf(this.stage), 0), dir: new THREE.Vector3(Math.cos(i * 2.1) * 0.4, 0.2, Math.sin(i * 2.1) * 0.4) }));
      for (const sp of jets) {
        if (Math.random() > dt * (this.stage >= 2 ? 14 : 6)) continue;
        const at = ud.spire.localToWorld(sp.at.clone());
        s.smoke.spawn({
          pos: at,
          vel: sp.dir.clone().multiplyScalar((0.35 + Math.random() * 0.1) * Math.sqrt(k) * (this.stage >= 2 ? 1 : 0.35)),
          life: 0.7 * Math.sqrt(k),
          size: 0.012 * k * 0.7,
          grow: 0.3,
          colors: [new THREE.Color(0xe0f4ff), new THREE.Color(0x80b8d8)],
          opacity: 0.6,
          gravity: 1.2,
          floor: f.floor + f.level,
        });
      }
      this.trickleIn -= dt;
      if (this.trickleIn <= 0) {
        this.trickleIn = 0.5 + Math.random() * 0.8;
        sfx.trickle?.(0.4);
      }
    }
    // the owl blinks
    this.blinkIn -= dt;
    const shut = this.blinkIn < 0.12;
    for (const e of ud.owlEyes) e.visible = !shut;
    if (this.blinkIn <= 0) this.blinkIn = 2 + Math.random() * 4;
    ud.owl.rotation.y = Math.sin(this.t * 0.7) * 0.4;
    // a beest standing in its pool is healed, and grows content
    const b = s.beest;
    if (b && f.rise >= 1 && this.inPool(b.pos) && !['dead', 'taken'].includes(b.state)) {
      b.injury = Math.max(0, (b.injury ?? 0) - cfg.heals * gameDt);
      if (b.temper !== undefined) b.temper = Math.max(-1, b.temper - cfg.calms * gameDt);
      if (Math.random() < dt * 0.8) {
        const p = b.pos;
        s.smoke.spawn({
          pos: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.1, f.floor + f.level + 0.005, p.z + (Math.random() - 0.5) * 0.1),
          vel: new THREE.Vector3(0, 0.02, 0),
          life: 0.8,
          size: 0.02,
          grow: 2,
          colors: [new THREE.Color(0xd0ecff), new THREE.Color(0x6aa0c0)],
          opacity: 0.35,
        });
      }
    }
  }

  /** Holy things happening, since it rose (the rest come by bless(): chimes, fruit, trees). */
  watch(gameDt) {
    const s = this.s;
    const cfg = tuning.fountain;
    const seen = this.seen;
    for (const c of s.cherubs?.list ?? []) {
      if (c.id > seen.cherub) {
        seen.cherub = c.id;
        this.bless(cfg.holyCherub);
      }
    }
    const gardens = s.cherubs?.gardens.length ?? 0;
    if (gardens > seen.gardens) this.bless(cfg.holyGarden * (gardens - seen.gardens));
    seen.gardens = gardens;
    const patches = s.unicorns?.patches.length ?? 0;
    if (patches > seen.patches) this.bless(cfg.holyPatch * (patches - seen.patches));
    seen.patches = patches;
    const grazing = s.unicorns?.u?.state === 'graze';
    if (grazing && !seen.grazing) this.bless(cfg.holyUnicorn);
    seen.grazing = grazing;
    const b = s.beest;
    if (!b) return;
    const singing = b.singing > 0;
    if (singing && !seen.singing) this.bless(cfg.holySong);
    seen.singing = singing;
    if (b.traits.choir && !seen.choir) this.bless(cfg.holyChoir);
    seen.choir = !!b.traits.choir;
    if (this.inPool(b.pos) && !['dead', 'taken'].includes(b.state)) this.bless(cfg.holyWadeSec * gameDt);
  }

  meters() {
    if (!this.f) return {};
    const next = tuning.fountain.stageAt[this.stage + 1];
    const growth = `stage ${this.stage}, holiness ${this.holy.toFixed(1)}${next !== undefined ? ` (next at ${next})` : ''}`;
    return { fountain: this.f.rise < 1 ? `rising ${(this.f.rise * 100).toFixed(0)}%` : `flowing; ${growth}` };
  }
}
