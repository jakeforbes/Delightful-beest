// The Fountain of Life. See 5.6 (cherubs: the unicorn; the fountain) in docs/design.md.
//
// With a unicorn about and enough garden grown (the cherubs' and the unicorn's together), the
// floor of the box gives way to the Fountain of Life of Bosch's Paradise: the straw sinks
// away, water wells up to fill the box, and out of it rises a rose-pink spire on a dark blue
// rock, an owl looking out of the globe at its foot, water jetting from its spouts. A beest
// standing in its pool is slowly healed, and grows content.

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
    const mesh = makeFountain(iw - 0.005, id - 0.005, level, k);
    mesh.position.set(0, floor - 0.6 * k, 0);
    s.scene.add(mesh);
    this.f = { mesh, floor, level, rise: 0 };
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
      if (U?.u && U.u.state !== 'leave' && U.gardenArea() >= cfg.gardenArea) this.raise();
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
    for (const q of this.floating ?? []) {
      q.mesh.position.y = Math.max(q.mesh.position.y, f.mesh.position.y + f.level + 0.002);
      q.mesh.rotation.y += dt * 0.05;
    }
    // the beest can't stand inside it: it's nudged aside
    const bb = s.beest;
    if (bb && f.rise > 0.5) {
      // (round its rock: wider than it is deep)
      const rx = 0.115 * cfg.scale;
      const rz = 0.09 * cfg.scale;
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
    // water jets from its spouts and arcs into the pool
    if (f.rise > 0.85) {
      for (const sp of ud.spouts) {
        if (Math.random() > dt * 14) continue;
        const at = f.mesh.localToWorld(sp.at.clone());
        s.smoke.spawn({
          pos: at,
          vel: sp.dir.clone().multiplyScalar((0.35 + Math.random() * 0.1) * Math.sqrt(cfg.scale)),
          life: 0.7 * Math.sqrt(cfg.scale),
          size: 0.012 * cfg.scale * 0.7,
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

  meters() {
    if (!this.f) return {};
    return { fountain: this.f.rise < 1 ? `rising ${(this.f.rise * 100).toFixed(0)}%` : 'flowing' };
  }
}
