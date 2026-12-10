// The book up close. See 5.7b (the book) in docs/design.md.
//
// Double-tap the book and the view comes down over it, looking down on it from your side, the bag
// open along the bottom. Tap the cover to open it or shut it; pull a page across (a stroke over the
// open book, far enough) to tear it out: up close, a torn page goes straight into the bag (if
// there's room). Like the beest up close, what comes after it out in the world holds still
// meanwhile. Tap anywhere else to look up again; and if the book's picked up, taken or burnt, the
// view pulls back by itself.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

export class BookView {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.active = false;
    this.closeup = true; // (Session.onTapAt: a view that still hears taps)
    this.blocking = false;
    this.ownCamera = true;
    this.pickables = [];
    this.book = null;
  }

  /** Down over it. Returns false if it can't be (then the tap's an ordinary one). */
  open(book) {
    const s = this.s;
    if (this.active || s.visit || book.gone || book.held || book.stowed) return false;
    this.book = book;
    this.from = { pos: s.camera.position.clone(), look: s.camLook.clone(), fov: s.camera.fov };
    // from whichever side of it is nearer you now (its lines the right way up from there, or upside
    // down: as a book lying on a table)
    const q = book.body.rotation();
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).setY(0).normalize();
    const toCam = s.camera.position.clone().sub(book.mesh.position).setY(0).normalize();
    this.side = fwd.dot(toCam) >= 0 ? 1 : -1;
    this.active = true;
    s.visit = this;
    s.bag.peer(this);
    sfx.pageTurn();
    return true;
  }

  /** A tap that isn't on the book or the bag: look up again. */
  onTapAt(ndc, hit) {
    const e = hit?.entity;
    if (e && (e === this.book || this.s.bag.owns(e))) return false;
    this.leave();
    return true;
  }

  /** A thing from the bag let go of: it goes back in (there's nothing to do with it here). */
  drop() {
    return false;
  }

  leave() {
    const s = this.s;
    if (!this.active) return;
    this.active = false;
    this.book = null;
    s.bag.unpeer();
    if (s.visit === this) s.visit = null;
    if (!s.yardView) s.camGoal = { pos: this.from.pos, look: this.from.look, fov: this.from.fov, rate: 2.5 };
  }

  update() {
    const s = this.s;
    if (!this.active) return;
    const b = this.book;
    if (b.gone || b.held || b.stowed) return this.leave();
    // above it, a little back toward you along its length, looking down on it
    const cfg = tuning.book;
    const q = b.body.rotation();
    const fwd = new THREE.Vector3(0, 0, this.side).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).setY(0).normalize();
    const p = b.body.translation();
    const look = new THREE.Vector3(p.x, p.y + 0.02, p.z);
    s.camGoal = { pos: look.clone().addScaledVector(fwd, cfg.viewBack).add(new THREE.Vector3(0, cfg.viewHeight, 0)), look, fov: cfg.viewFov, rate: 3 };
  }
}
