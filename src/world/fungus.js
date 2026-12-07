// The mushroom wood. See 5.7d (the mushroom wood) in docs/design.md.
//
// Mushrooms dropped down holes feed something down there. Every `fungus.perLevel` of them (the
// first three start it) and it comes up: giant mushrooms, tall as saplings, rise out of the
// ground round about, and each time after, it spreads: more of them, and taller. Spores drift up
// off them; small ripe mushrooms come up round their feet now and then, to be plucked (and fed to
// the beest, or dropped down a hole, or kept in the bag); and from `fungus.glowFromLevel` on, their
// gills and flecks glow, pulsing slowly.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeGiantMushroom } from './models.js';
import { sproutMushroom } from './mushrooms.js';
import { G_WORLD, groups } from './groups.js';

export class Fungus {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.fed = 0; // mushrooms dropped down the holes
    this.level = 0;
    this.giants = []; // { mesh, at, t, size, body, shedIn, sway }
    this.due = 0; // giants still to come up for the levels reached
    this.nextIn = 0;
    this.shed = []; // small mushrooms that came up round them
  }

  /** A mushroom has landed, far below. */
  feed(n = 1) {
    this.fed += n;
    const level = Math.floor(this.fed / tuning.fungus.perLevel);
    if (level <= this.level) return false;
    const cfg = tuning.fungus;
    this.due += (level - this.level) * cfg.giantsPerLevel;
    this.level = level;
    this.nextIn = 0.5;
    // (the ones there already grow on, taller)
    for (const g of this.giants) g.goal = this.height();
    return true;
  }

  /** How tall a giant grows at the level reached. */
  height() {
    const cfg = tuning.fungus;
    return cfg.size * (1 + cfg.sizePerLevel * Math.max(0, this.level - 1));
  }

  /** Somewhere for one to come up: bare ground in the light, clear of the others and of holes. */
  spot() {
    const s = this.s;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = s.lightRadius * (0.5 + Math.random() * 0.55);
      const at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (s.groundHeight(at.x, at.z) > 0.002) continue;
      // (not between the camera and the box, where it'd hide everything)
      if (at.z > 0.1 && Math.abs(at.x) < s.lightRadius * 0.7) continue;
      const clear = (list, d) => list.every((p) => Math.hypot(p.x - at.x, p.z - at.z) > d);
      if (!clear(this.giants.map((g) => g.at), 0.32)) continue;
      if (!clear((s.wares2?.holes ?? []).map((h) => h.at), 0.3)) continue;
      if (!clear((s.belfry?.bells ?? []).map((b) => b.at), 0.4)) continue;
      if (!clear((s.wares2?.trees ?? []).map((t) => t.at), 0.3)) continue;
      return at;
    }
    return null;
  }

  rise(at) {
    const s = this.s;
    const mesh = makeGiantMushroom(Math.floor(Math.random() * 1e6));
    mesh.position.copy(at);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.02);
    s.scene.add(mesh);
    const cfg = tuning.fungus;
    this.giants.push({ mesh, at, t: 0, size: 0.02, goal: this.height(), shedIn: cfg.shedEverySec * (0.3 + Math.random() * 0.7), sway: Math.random() * 6 });
    s.dustPuff?.(at.clone().setY(0.02), false, 6);
    sfx.squelch(0.5);
    sfx.darkStir(0.4);
  }

  /** realDt for the movement, gameDt for the growing and the waits. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.fungus;
    if (this.due > 0 && this.giants.length < cfg.maxGiants) {
      this.nextIn -= gameDt;
      if (this.nextIn <= 0) {
        this.nextIn = 1.5 + Math.random() * 2;
        const at = this.spot();
        if (at) this.rise(at);
        this.due--;
      }
    }
    this.shed = this.shed.filter((m) => !m.gone && !m.stowed);
    const glow = this.level >= cfg.glowFromLevel ? 0.5 + 0.5 * Math.sin(s.time * 1.3) : 0;
    for (const g of this.giants) {
      g.t += gameDt;
      // growing up toward its height (and on, as the wood spreads)
      if (g.size < g.goal) {
        g.size = Math.min(g.goal, g.size + (gameDt * g.goal) / cfg.growSec);
        if (g.size >= g.goal * 0.6 && !g.body) {
          // tall enough to be in the way of loose things
          const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(g.at.x, 0.15, g.at.z));
          s.world.createCollider(RAPIER.ColliderDesc.cylinder(0.15, 0.06).setCollisionGroups(groups(G_WORLD, 0xffff)), body);
          g.body = body;
        }
      }
      g.sway += dt;
      g.mesh.scale.setScalar(g.size);
      g.mesh.userData.cap.rotation.z = 0.03 * Math.sin(g.sway * 0.7);
      const { glowMats, gillBase, fleckBase } = g.mesh.userData;
      glowMats[0].color.copy(gillBase).lerp(new THREE.Color(0x9affd0), glow * 0.7);
      glowMats[1].color.copy(fleckBase).lerp(new THREE.Color(0xd0fff0), glow * 0.5);
      // spores, drifting up off the cap
      if (g.size > 0.4 && Math.random() < dt * cfg.sporesPerSec * this.level) {
        const a = Math.random() * Math.PI * 2;
        s.smoke.spawn({
          pos: g.at.clone().add(new THREE.Vector3(Math.cos(a) * 0.15 * g.size, 0.45 * g.size, Math.sin(a) * 0.15 * g.size)),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.06 + Math.random() * 0.06, (Math.random() - 0.5) * 0.06),
          life: 3 + Math.random() * 2,
          size: 0.012,
          grow: 0.5,
          colors: [new THREE.Color(0xe8f0d0), new THREE.Color(0x90c0a8)],
          opacity: 0.55 + 0.3 * glow,
        });
      }
      // small ripe mushrooms come up round its foot now and then
      if (g.size >= g.goal * 0.9) {
        g.shedIn -= gameDt;
        if (g.shedIn <= 0) {
          g.shedIn = (cfg.shedEverySec / this.level) * (0.7 + Math.random() * 0.6);
          if (this.shed.length < cfg.shedMax) {
            const a = Math.random() * Math.PI * 2;
            const at = g.at.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.12 + Math.random() * 0.08));
            if (s.groundHeight(at.x, at.z) < 0.002) this.shed.push(sproutMushroom(s, at));
          }
        }
      }
    }
  }

  meters() {
    if (!this.fed) return {};
    const left = tuning.fungus.perLevel - (this.fed % tuning.fungus.perLevel);
    return { 'mushroom wood': `level ${this.level}, ${this.giants.length} giants (${this.fed} down the holes, ${left} to the next)` };
  }
}
