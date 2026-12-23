// Room for the big things (5.0, a world that spreads): a throne, the ark, the tower, a peach… each
// new one stands clear of what's already there, and not in front of it or behind it as the view
// looks from the front, so nothing hides another. The more there is, the wider apart they're set.
//
// What's already there is read off the scene itself (anything standing a good height and breadth:
// the box, the Fountain of Life, a throne, a bell, a tree…), so nothing has to sign up for it.

import * as THREE from 'three';
import { tuning } from '../tuning.js';

const box = new THREE.Box3();
const size = new THREE.Vector3();
const centre = new THREE.Vector3();

export class Sites {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
  }

  /** The big things standing in the world now: { x, z, r, h, obj }. */
  standing(except = []) {
    const s = this.s;
    const cfg = tuning.sites;
    const mobile = new Set([s.beest?.mesh, ...(s.horde?.list ?? []).map((k) => k.mesh), ...except].filter(Boolean));
    const out = [];
    for (const o of s.scene.children) {
      if (!o.visible || o.isLight || o.isCamera || o.isSprite || o.isPoints || o === s.groundMesh || mobile.has(o) || o.userData.erased) continue;
      box.setFromObject(o);
      if (box.isEmpty()) continue;
      box.getSize(size);
      const r = Math.max(size.x, size.z) / 2;
      if (size.y < cfg.tallFrom || r < cfg.broadFrom || r > cfg.broadTo) continue;
      box.getCenter(centre);
      out.push({ x: centre.x, z: centre.z, r, h: size.y, obj: o });
    }
    return out;
  }

  /**
   * The nearest spot to `want` where a thing `r` across (radius, m) and `h` tall stands clear of
   * the rest: not on them, not in front of them, not behind them (as the view looks from the
   * front, +z), within `within` m of the middle. `ok(at)`: any test of the caller's own.
   */
  find(want, r, h, { within = Infinity, ok = () => true, except = [] } = {}) {
    const s = this.s;
    const cfg = tuning.sites;
    const there = this.standing(except);
    // the more there is, the wider apart
    const gap = cfg.gap + cfg.gapPerThing * there.length;
    const cost = (p) => {
      if (Math.hypot(p.x, p.z) > within || !ok(p)) return Infinity;
      let c = Math.hypot(p.x - want.x, p.z - want.z);
      for (const t of there) {
        const dx = Math.abs(p.x - t.x);
        const dz = p.z - t.z;
        const apart = Math.hypot(dx, dz) - r - t.r;
        if (apart < gap) c += cfg.overlapCost * (1 + (gap - apart) / gap);
        // in a line with it from the front: whichever is behind is hidden by the other
        const across = dx - r - t.r;
        if (across < gap * 0.5) {
          if (dz > 0 && h > t.h * 0.4) c += cfg.hideCost; // in front of it, and tall enough to hide it
          if (dz < 0 && t.h > h * 0.4) c += cfg.hideCost; // behind it, and it hides this
        }
      }
      return c;
    };
    let best = null;
    let bestC = cost(want);
    if (bestC < cfg.hideCost * 0.5) {
      const at = want.clone().setY(0);
      at.crowded = false;
      return at;
    }
    for (let ring = 1; ring <= cfg.rings; ring++) {
      const d = ring * cfg.ringStep;
      const n = 8 + ring * 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const p = new THREE.Vector3(want.x + Math.cos(a) * d, 0, want.z + Math.sin(a) * d);
        const c = cost(p);
        if (c < bestC) {
          bestC = c;
          best = p;
        }
      }
    }
    const at = (best ?? want.clone()).setY(0);
    at.crowded = bestC - Math.hypot(at.x - want.x, at.z - want.z) >= cfg.hideCost * 0.5; // (no clear spot to be had)
    return at;
  }
}
