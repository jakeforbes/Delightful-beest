// Getting about the tiny world (5.5d): the view follows the beest, an arrow at the screen's edge
// points to it when it's out of sight (tap it: the view comes back to it), a tap on the bare
// ground calls it there (if it trusts you), and a tap that just misses a small loose thing still
// takes it.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

export class Wayfinding {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.follow = new THREE.Vector3(); // added to the yard view's framing (session.updateCamera)
    this.arrow = null;
  }

  // ---------------------------------------------------------------- the view follows it

  /** The yard view drifts after the beest (not while the player has moved it, nor in a visit). */
  update(realDt) {
    const s = this.s;
    const b = s.beest;
    const cfg = tuning.way;
    const goal = new THREE.Vector3();
    const free = s.yardView && !s.visit && !s.panning && !s.pinching && s.pan.lengthSq() < 1e-4 && b && !['dead', 'taken', 'scripted'].includes(b.state) && !s.voided;
    if (free) {
      const off = new THREE.Vector3(b.pos.x, 0, b.pos.z);
      const d = off.length();
      if (d > cfg.followFrom) goal.copy(off).setLength((d - cfg.followFrom) * cfg.followShare);
    }
    this.follow.lerp(goal, 1 - Math.exp(-cfg.followRate * realDt));
    this.updateArrow();
  }

  // ---------------------------------------------------------------- the arrow

  /** Out of sight: an arrow at the edge of the screen, toward it. Tapped: the view comes back. */
  updateArrow() {
    const s = this.s;
    const b = s.beest;
    let show = false;
    let x = 0;
    let y = 0;
    let ang = 0;
    if (b && !['dead', 'taken', 'scripted'].includes(b.state) && !s.visit && s.canPan && !s.voided) {
      const p = b.mesh.getWorldPosition(new THREE.Vector3()).project(s.camera);
      const behind = p.z > 1;
      if (behind) {
        p.x = -p.x;
        p.y = -p.y;
      }
      const out = behind || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
      if (out) {
        show = true;
        // onto the edge, a little in
        const k = 1 / Math.max(Math.abs(p.x), Math.abs(p.y), 1e-3);
        const m = tuning.way.arrowInset;
        x = Math.max(-1 + m, Math.min(1 - m, p.x * k));
        y = Math.max(-1 + m * 0.6, Math.min(1 - m * 0.6, p.y * k));
        ang = Math.atan2(-p.y, p.x);
      }
    }
    if (!show) {
      if (this.arrow) this.arrow.style.display = 'none';
      return;
    }
    if (!this.arrow) {
      const el = document.createElement('button');
      el.className = 'way-arrow';
      el.setAttribute('aria-label', 'where the beest is');
      el.innerHTML = '<span>➤</span>';
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.s.recentre();
        sfx.tick();
      });
      document.body.appendChild(el);
      this.arrow = el;
    }
    const el = this.arrow;
    el.style.display = 'block';
    // starving, out of sight: it glows red and pulses (5.5c)
    el.classList.toggle('way-urgent', !!b.belly?.hungry && b.belly.hungrySec > b.belly.starveSec * 0.5);
    el.style.left = `${((x + 1) / 2) * 100}%`;
    el.style.top = `${((1 - y) / 2) * 100}%`;
    el.firstChild.style.transform = `rotate(${ang}rad)`;
  }

  // ---------------------------------------------------------------- calling it with a tap

  /** A tap on the bare ground: a soft snap of the fingers, and (trusting you) it comes. */
  called(ndc) {
    const s = this.s;
    const b = s.beest;
    if (!b || s.visit || s.closeup?.active || !['idle', 'wobble'].includes(b.state) || b.called || b.held || b.hop) return false;
    const at = s.groundPoint(ndc, 0);
    if (!at) return false;
    const bd = b.bounds();
    if (at.x < bd.xMin || at.x > bd.xMax || at.z < bd.zMin || at.z > bd.zMax || Math.hypot(at.x, at.z) > s.lightRadius) return false;
    if (at.distanceTo(b.pos) < tuning.way.callFrom) return false;
    sfx.tick();
    if ((b.trust ?? 0.5) >= tuning.trust.comeAbove) {
      s.callBeest(at);
      b.called.left = tuning.way.callSec;
    } else {
      // not trusting you enough: it only looks
      b.heading = Math.atan2(-(at.z - b.pos.z), at.x - b.pos.x);
      b.lookAt = 0.8;
    }
    return true;
  }

  // ---------------------------------------------------------------- near misses

  /** No hit: the nearest small loose thing within a fingertip of the tap, if any. */
  nearMiss(ndc) {
    const s = this.s;
    const reach = tuning.way.nearMiss * (s.yardView ? 1.5 : 1);
    const v = new THREE.Vector3();
    let best = null;
    let bestD = reach;
    for (const ent of s.holdables) {
      if (ent.gone || ent.stowed || !ent.mesh?.parent || ent.held) continue; // (not "visible": a batched one is drawn by its batch)
      ent.mesh.getWorldPosition(v).project(s.camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x - ndc.x) * s.camera.aspect, v.y - ndc.y) / 2; // (screen heights)
      if (d < bestD) {
        bestD = d;
        best = ent;
      }
    }
    if (!best) return null;
    return { entity: best, point: best.mesh.getWorldPosition(new THREE.Vector3()), normal: null, object: best.mesh };
  }

  dispose() {
    this.arrow?.remove();
    this.arrow = null;
  }
}
