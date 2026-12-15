// Visitors seen clear (5.0, visitors in view): while a visitor stands behind the box (the
// merchant, Bruegel), whatever stands between the view and him (the box's front and lid, the
// Fountain of Life, a throne, a bell, a tree) fades almost away, and comes back once he's gone
// or it no longer stands in the way.
//
// A thing fades as a whole (everything it's built of), through its own copies of its materials
// (others may share them), swapped back when it's whole again.

import * as THREE from 'three';
import { tuning } from '../tuning.js';

export class SeeThrough {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.faded = new Map(); // top-level object → { k: 1 shown … fadeTo, want: bool }
    this.orig = new WeakMap(); // mesh → its own material(s), while faded
    this.copies = new Map(); // material → its fading copy
    this.checkIn = 0;
    this.ray = new THREE.Raycaster();
  }

  /** Who must be seen: the visitor standing behind the box, if any. */
  visitor() {
    const v = this.s.visit;
    return v?.mesh?.parent ? v.mesh : null;
  }

  /** The points of him that must be seen (head to hips). */
  points(m) {
    m.updateMatrixWorld(true);
    const bb = new THREE.Box3();
    m.traverseVisible((o) => o.isMesh && o.material?.visible !== false && !(o.material?.transparent && o.material.opacity < 0.2) && bb.expandByObject(o));
    if (bb.isEmpty()) return [];
    const c = bb.getCenter(new THREE.Vector3());
    const size = bb.getSize(new THREE.Vector3());
    const out = [];
    for (const fy of [0.95, 0.8, 0.62, 0.45, 0.3]) for (const fx of [-0.35, 0, 0.35]) out.push(new THREE.Vector3(c.x + fx * size.x, bb.min.y + fy * size.y, c.z));
    return out;
  }

  /** The top-level things standing between the view and him now. */
  between(m) {
    const s = this.s;
    const skip = new Set([m, s.camera, s.beest?.mesh].filter(Boolean));
    const tops = s.scene.children.filter((t) => t.visible && !skip.has(t));
    const eye = s.camera.position;
    this.ray.camera = s.camera; // (sprites — glints, sigils — need it to be hit-tested at all, or they throw)
    const hit = new Set();
    for (const p of this.points(m)) {
      const d = p.clone().sub(eye);
      this.ray.set(eye, d.clone().normalize());
      this.ray.far = d.length() - 0.05;
      for (const h of this.ray.intersectObjects(tops, true)) {
        const o = h.object;
        if (!o.isMesh || o.isSprite) continue;
        let top = o;
        while (top.parent && top.parent !== s.scene) top = top.parent;
        if (top.parent !== s.scene || skip.has(top)) continue;
        hit.add(top);
      }
    }
    return hit;
  }

  /** A fading copy of a material (one per material: the same fade for all who share it). */
  copyOf(mat) {
    let c = this.copies.get(mat);
    if (!c) {
      c = mat.clone();
      c.onBeforeCompile = mat.onBeforeCompile; // (the PS1 look: render/ps1.js)
      if (mat.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) c.customProgramCacheKey = mat.customProgramCacheKey;
      c.transparent = true;
      c.depthWrite = false;
      c.userData = { ...c.userData, baseOpacity: mat.opacity, fadeOf: mat };
      this.copies.set(mat, c);
    }
    return c;
  }

  /** Every mesh of it drawn with fading copies (any put in since included), at k of full. */
  apply(top, k) {
    top.traverse((o) => {
      if (!o.isMesh || o.isSprite || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.every((mt) => mt.userData?.fadeOf)) {
        this.orig.set(o, o.material);
        o.material = Array.isArray(o.material) ? o.material.map((mt) => this.copyOf(mt)) : this.copyOf(o.material);
      }
      for (const mt of Array.isArray(o.material) ? o.material : [o.material]) mt.opacity = mt.userData.baseOpacity * k;
    });
  }

  /** Whole again: its own materials back. */
  restore(top) {
    top.traverse((o) => {
      const mat = this.orig.get(o);
      if (!mat) return;
      // (unless game code has since given it another: then that one stands)
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.every((mt) => mt?.userData?.fadeOf)) o.material = mat;
      this.orig.delete(o);
    });
  }

  /** Real time (the fade is a look, not a game timer). */
  update(realDt) {
    const cfg = tuning.visitor;
    const m = this.visitor();
    this.checkIn -= realDt;
    if (this.checkIn <= 0) {
      this.checkIn = cfg.fadeCheckSec;
      const now = m ? this.between(m) : new Set();
      for (const top of now) if (!this.faded.has(top)) this.faded.set(top, { k: 1 });
      for (const [top, f] of this.faded) f.want = now.has(top) && !!top.parent;
    }
    const step = realDt / cfg.fadeSec;
    for (const [top, f] of this.faded) {
      f.k = f.want ? Math.max(cfg.fadeTo, f.k - step) : Math.min(1, f.k + step);
      if (f.k >= 1 && !f.want) {
        this.restore(top);
        this.faded.delete(top);
      } else this.apply(top, f.k);
    }
  }

  /** All back as it was at once (the session's going). */
  clear() {
    for (const top of this.faded.keys()) this.restore(top);
    this.faded.clear();
  }
}
