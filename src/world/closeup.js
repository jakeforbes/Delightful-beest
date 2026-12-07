// The beest up close. See 5.5 (up close) in docs/design.md.
//
// Double-tap the beest and the view comes down close to it, in front of it and a little above,
// and it stays put, facing you. Up close is where it's cared for: a slow stroke along it pets it
// (it leans into the finger and purrs), a gentle rub soothes it, and the bag opens, so that food
// carried in it can be fed to it: drag a thing out of the bag to its beak and let go. It eats it,
// gladly if it's its favourite; or it won't, and shows why: full (it turns its beak away), picky
// (a sniff, a recoil, a spit: see src/sim/diet.js) or sick (poisoned: only medicine). Up close you
// can see what's wrong with it too: its scratches, the dirt on it, a poisoned green.
//
// With a bleeding finger (pricked on the lock's spike, in the world or in the bag), press and hold
// on it up close: it licks the blood from your finger, a little at a time, so long as it'll take
// blood (full, picky or sick, it turns away), until the finger stops bleeding or is lifted.
//
// The world goes on meanwhile. Tap anywhere else to look up again; and if it's picked up, grabbed,
// or taken, or it starts to change, the view pulls back by itself.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

const UP = new THREE.Vector3(0, 1, 0);

export class CloseUp {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.active = false;
    this.closeup = true; // (Session.onTapAt: a non-blocking view that still hears taps)
    this.blocking = false;
    this.ownCamera = true;
    this.pickables = [];
  }

  /** Can it be seen to now? Not while it's being carried off, held, or changing. */
  canTend(b) {
    return !!b && ['idle', 'wobble', 'fallen'].includes(b.state) && !b.grabbedBy.size && !b.drop && !b.abyss && !b.held;
  }

  /** Down close to it. Returns false if it can't be (then the tap's an ordinary poke). */
  open() {
    const s = this.s;
    const b = s.beest;
    if (this.active || s.visit || !this.canTend(b)) return false;
    // how big it is (it grows as it evolves): the visible parts only
    const box = new THREE.Box3();
    b.mesh.traverse((o) => {
      if (o.isMesh && o.visible && o.material?.visible !== false && !o.children.length) box.expandByObject(o);
    });
    const size = box.getSize(new THREE.Vector3());
    this.r = Math.max(0.04, Math.max(size.x, size.y, size.z) / 2);
    // straight in along the line it's seen along now (nothing's in the way along that line: the
    // box's walls, say), tipped a little lower to look it more in the face if no wall's then in
    // the way (else just along the line, or a little steeper)
    const cam = s.camera.position;
    const mid = b.mesh.position.clone().addScaledVector(UP, this.r * 0.8);
    const line = cam.clone().sub(mid).normalize();
    for (const tip of [tuning.closeup.tipDown, 1, 1.25, 1.6]) {
      this.dir = line.clone();
      this.dir.y = Math.max(0.05, this.dir.y * tip);
      this.dir.normalize();
      if (!this.blocked(mid, b.mesh.position)) break;
    }
    this.from = { pos: cam.clone(), look: s.camLook.clone(), fov: s.camera.fov };
    this.active = true;
    s.visit = this;
    b.tended = true;
    b.lookAt = 1.5;
    b.hop = null;
    s.bag.peer(this);
    sfx.rustle(0.3);
    sfx.chirp(0.4);
    return true;
  }

  /** Would the box (its walls standing, the lid) come between the close camera and it? */
  blocked(mid, feet) {
    const s = this.s;
    const solid = [...Object.values(s.walls ?? {}).map((w) => w.mesh), s.lid?.mesh].filter(Boolean);
    const eye = mid.clone().addScaledVector(this.dir, this.r * tuning.closeup.distance);
    const ray = new THREE.Raycaster();
    for (const to of [mid, feet]) {
      const d = eye.clone().sub(to);
      ray.set(to, d.clone().normalize());
      ray.far = d.length();
      if (ray.intersectObjects(solid, true).length) return true;
    }
    return false;
  }

  /** Look up again (the camera goes back where it was, or to the yard). */
  leave() {
    const s = this.s;
    if (!this.active) return;
    this.withdrawFinger();
    this.active = false;
    if (s.beest) s.beest.tended = false;
    s.bag.unpeer();
    if (s.visit === this) s.visit = null;
    if (!s.yardView) s.camGoal = { pos: this.from.pos, look: this.from.look, fov: this.from.fov, rate: 2.5 };
  }

  /** A tap that isn't on it or the bag: look up again. */
  onTapAt(ndc, hit) {
    const e = hit?.entity;
    if (e && (e === this.s.beest || this.s.bag.owns(e))) return false;
    this.leave();
    return true;
  }

  /**
   * A thing from the bag let go of: fed to it if it's at its beak and it'll eat it (then true);
   * otherwise it goes back in the bag (and, if it was at its beak, it shows why not).
   */
  drop(item, ndc) {
    const s = this.s;
    const b = s.beest;
    if (!this.active || !b) return false;
    const cam = s.camera;
    const m = b.mouth().project(cam);
    if (Math.hypot((ndc.x - m.x) * cam.aspect, ndc.y - m.y) / 2 > tuning.closeup.mouthReach) return false;
    const kind = item.ent.food?.kind;
    if (!kind) {
      // no food at all: a puzzled sniff
      b.refuse = 1;
      b.lookAt = 1;
      sfx.sniff(0.5);
      return false;
    }
    if (b.eating) {
      sfx.huff(); // (its mouth's full)
      return false;
    }
    const v = b.verdict(kind);
    if (v !== 'eat' && v !== 'relish') {
      b.decline(v);
      return false;
    }
    b.relishing = v === 'relish';
    const ent = s.bag.takeOut(item, ndc);
    const mouth = b.mouth();
    ent.body.setTranslation({ x: mouth.x, y: mouth.y, z: mouth.z }, true);
    ent.mesh.position.copy(mouth);
    b.eat(ent);
    return true;
  }

  /** A bleeding finger held on it: it licks the blood from it (if it'll take blood). Returns true. */
  offerFinger() {
    const b = this.s.beest;
    if (!this.active || !b) return false;
    const v = b.verdict('blood');
    if (v !== 'eat' && v !== 'relish') {
      b.decline(v);
      return true; // (the hold's taken all the same: it isn't picked up)
    }
    b.relishing = v === 'relish';
    this.licking = { next: 0.25, sipped: 0 };
    b.lookAt = 1.5;
    sfx.sniff(0.5);
    return true;
  }

  /** The finger lifted (or no longer bleeding): it stops licking. */
  withdrawFinger() {
    const l = this.licking;
    if (!l) return;
    this.licking = null;
    const b = this.s.beest;
    if (b && l.sipped > 0) {
      b.lick = 0;
      if (b.relishing) {
        b.squash = 1;
        sfx.chirp(0.7);
      } else sfx.smack();
      b.relishing = false;
    }
  }

  /** Each lick: a little blood, a little less bleeding; four licks make a meal of blood. */
  lick(realDt) {
    const s = this.s;
    const b = s.beest;
    const l = this.licking;
    const cfg = tuning.blood;
    if (!s.bleeding || !['eat', 'relish'].includes(b.verdict('blood'))) return this.withdrawFinger();
    l.next -= realDt;
    if (l.next > 0) return;
    l.next = cfg.lickEverySec;
    b.lick = 1;
    b.peck = 0.6;
    b.lookAt = 1;
    sfx.slurp();
    sfx.buzz(6);
    s.bleedUntil -= cfg.lickStanchSec;
    b.belly.eat('blood', cfg.lickAmount, false);
    l.sipped += cfg.lickAmount;
    // a whole meal's worth: it counts as a meal of blood (for its diet, and toward evolving)
    if (l.sipped >= 1 - 1e-6) {
      l.sipped -= 1;
      b.belly.eat('blood', 0, true);
    }
  }

  /** Every frame (non-blocking: the world goes on). realDt for the camera. */
  update(realDt) {
    const s = this.s;
    const b = s.beest;
    if (!this.active) return;
    if (!this.canTend(b)) return this.leave();
    if (this.licking) this.lick(realDt);
    // in front of it, a little above, looking at its middle
    const cfg = tuning.closeup;
    const mid = b.mesh.position.clone().addScaledVector(UP, this.r * 0.8);
    const pos = mid.clone().addScaledVector(this.dir, this.r * cfg.distance);
    // looking a little below it, so it sits in the upper part of the view, clear of the bag
    const look = mid.clone().addScaledVector(UP, -this.r * cfg.lookBelow);
    s.camGoal = { pos, look, fov: cfg.fov, rate: 4 };
  }

  dispose() {
    if (this.active) this.leave();
  }

  meters() {
    return this.active ? { 'up close': 'yes' } : {};
  }
}
