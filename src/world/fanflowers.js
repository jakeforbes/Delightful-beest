// Peacock fan flowers, out in the dark. See 5.5 (light and dark) in docs/design.md.
//
// With lights enough burning (candles, lit braziers, the cherubs' gardens, the unicorn's glow), now
// and then one of Bosch's peacock fan flowers comes up out in the dark, just past the edge of one
// of their circles of light: a shoot of red leaves first, then the stalk, then the head, whose
// spines open out over its speckled fan. It grows only while the lights hold; once grown it stays,
// swaying a little, its fan and head glimmering faintly. Only to be looked at, for now.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeFanFlower } from './models.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

export class FanFlowers {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    this.sproutIn = rand(tuning.fanFlower.everySec) * 0.5;
  }

  /** Enough lights burning for them to come up (and grow). */
  enough() {
    return (this.s.braziers?.lightCount() ?? 0) >= tuning.fanFlower.lightsFrom;
  }

  /** A spot out in the dark, just past the edge of one of the lights: or null. */
  spot() {
    const s = this.s;
    const cfg = tuning.fanFlower;
    const lights = s.braziers?.lasting() ?? [];
    if (!lights.length) return null;
    for (let i = 0; i < 16; i++) {
      const l = lights[Math.floor(Math.random() * lights.length)];
      const a = Math.random() * Math.PI * 2;
      const d = l.r + rand(cfg.pastEdge);
      const at = new THREE.Vector3(l.x + Math.cos(a) * d, 0, l.z + Math.sin(a) * d);
      const r = Math.hypot(at.x, at.z);
      if (r < s.lightRadius + 0.15 || r > tuning.world.radius) continue; // out of the box's light, in the world
      if (s.light.candleLit(at)) continue; // in the dark, in no light
      if (this.list.some((f) => f.at.distanceTo(at) < cfg.apart)) continue;
      if ((s.braziers?.list ?? []).some((b) => b.at.distanceTo(at) < 0.3)) continue;
      return at;
    }
    return null;
  }

  /** One comes up here (`grown`: already full-grown, for the debug tools). */
  sprout(at, grown = false) {
    const s = this.s;
    const cfg = tuning.fanFlower;
    const mesh = makeFanFlower(Math.floor(Math.random() * 1e6), cfg.glow);
    mesh.scale.setScalar(rand(cfg.size));
    mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
    mesh.rotation.y = (Math.random() - 0.5) * 0.7; // its fan turned toward the view, more or less
    s.scene.add(mesh);
    const f = { at: at.clone().setY(0), mesh, t: grown ? 1 : 0, phase: Math.random() * Math.PI * 2, bloomed: grown };
    mesh.userData.grow(f.t);
    this.list.push(f);
    return f;
  }

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.fanFlower;
    const enough = this.enough();
    if (enough && this.list.length < cfg.max) {
      this.sproutIn -= gameDt;
      if (this.sproutIn <= 0) {
        this.sproutIn = rand(cfg.everySec);
        const at = this.spot();
        if (at) this.sprout(at);
      }
    }
    for (const f of this.list) {
      const ud = f.mesh.userData;
      if (f.t < 1 && enough) {
        f.t = Math.min(1, f.t + gameDt / cfg.growSec);
        ud.grow(f.t);
        if (f.t >= 1 && !f.bloomed) {
          f.bloomed = true;
          sfx.shimmer(0.25); // its spines open
        }
      }
      // swaying a little on its stalk (real time), the head nodding after it
      const w = s.time * cfg.swayHz * Math.PI * 2 + f.phase;
      ud.stem.rotation.z = cfg.sway * Math.sin(w);
      ud.stem.rotation.x = cfg.sway * 0.5 * Math.sin(w * 0.7 + 1);
      ud.crown.rotation.z = cfg.sway * 0.8 * Math.sin(w - 0.8);
    }
  }

  meters() {
    if (!this.list.length && !this.enough()) return {};
    const growing = this.list.filter((f) => f.t < 1).length;
    const next = this.list.length >= tuning.fanFlower.max ? 'all up' : this.enough() ? `next in ${Math.max(0, this.sproutIn).toFixed(0)}s` : 'too few lights';
    return { 'fan flowers': `${this.list.length}${growing ? ` (${growing} growing)` : ''}; ${next}` };
  }
}
