// Bruegel's visit. See 5.6f (Bruegel: the bag for order) in docs/design.md.
//
//   arrive → talk → choose ─ the bag dragged into his hand → take → tip → yes → leave
//                          └ a tap anywhere else (or his face), or nothing for long → no → leave
//
// When the skeletons' altar has made things for the beest (bread, eggs, mushrooms) and they've
// lain about a while with nobody minding them, a stranger walks up out of the dark behind the box:
// Pieter Bruegel the Elder, as he drew himself, beard, cap and brush. He scorns the skeletons for
// an unruly rabble, and offers to teach them order, for the player's bag. The bag comes up in the
// corner of the view, glimmering; drag it into his outstretched hand and the bargain's made: he
// tips what's in it out into the box, tucks it under his arm and goes, and the bag's gone for
// good (the player keeps nothing by them any more). The skeletons are taught: they build the
// beest its offering altar and keep it stocked (offering.js), and wear wide hats at their work.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { BRUEGEL_OFFER, BRUEGEL_YES, BRUEGEL_NO } from '../stages/text.js';
import { makeBruegel, makeBag } from './models.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const span = (t, a, b) => smooth((t - a) / (b - a));
const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

/** The bottom text box, shown without taking touches, so the player can still act. */
function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

const BAG_Z = -0.5; // how far in front of the camera the offered bag hangs (m)

export class BruegelVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ onDone:(accepted:boolean)=>void }} opts  onDone: he's going (accepted: the bag's his)
   */
  constructor(session, overlay, { onDone }) {
    this.s = session;
    this.overlay = overlay;
    this.onDone = onDone;
    this.phase = 'arrive';
    this.t = 0;
    this.clock = 0;
    this.blocking = true; // only his things take touches
    this.pickables = [];
    this.box = null;
    this.accepted = null;
    this.talk = 0;
    this.reach = 0; // 0 … 1: his left hand held out for the bag
    this.scorn = 0;
    const cfg = tuning.bruegel;
    const mesh = makeBruegel();
    mesh.scale.setScalar(cfg.size);
    mesh.position.set(-0.1, 0, -6.5);
    const glow = new THREE.PointLight(0xffd8b0, 1.1, 2.6, 1);
    glow.position.set(0.1, 1.7, 0.9);
    mesh.add(glow);
    session.scene.add(mesh);
    this.mesh = mesh;
    this.parts = mesh.userData;
    this.stopZ = -1.0;
    // his face, to be poked (a no); his open hand (a tap: he nods at the bag)
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), invisible());
    face.scale.set(1, 1.3, 1);
    this.parts.head.add(face);
    face.userData.entity = { name: 'Bruegel', onTap: () => this.refuse() };
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), invisible());
    this.parts.palm.add(hand);
    hand.userData.entity = { name: 'his hand', pickPriority: true, onTap: () => (this.nod = 1) };
    this.faceTarget = face;
    this.handTarget = hand;
    // the close-up rig, in front of the camera, for the bag
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    const lamp = new THREE.PointLight(0xffe0b0, 0, 0.5, 1);
    lamp.position.set(0, 0.05, -0.35);
    this.rig.add(lamp);
    this.lamp = lamp;
    this.bag = null;
    sfx.darkStir(0.4);
  }

  setPhase(p) {
    this.phase = p;
    this.t = 0;
  }

  say(lines, onDone) {
    this.box = new TextBox(this.overlay, lines, { hold: tuning.cutscene.lineHoldSec, onDone });
    this.lastLine = -1;
  }

  /** The view's half-height and half-width at the bag's distance. */
  half() {
    const cam = this.s.camera;
    const h = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -BAG_Z;
    return { h, w: h * cam.aspect };
  }

  // ---------------------------------------------------------------- the bag, offered up

  /** The player's bag comes up in the bottom left corner, glimmering: it's what he wants. */
  showBag() {
    const { h, w } = this.half();
    const holder = new THREE.Group();
    const home = new THREE.Vector3(-w * 0.58, -h * 0.05, BAG_Z);
    holder.position.copy(home).add(new THREE.Vector3(0, -h, 0));
    this.rig.add(holder);
    const pouch = makeBag();
    pouch.scale.setScalar(0.07);
    holder.add(pouch);
    // the glimmer: little four-pointed stars that wink on and off about it
    const gold = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 1, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = [];
    for (let i = 0; i < 7; i++) {
      const st = new THREE.Group();
      st.add(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.0022), gold));
      const v = new THREE.Mesh(new THREE.PlaneGeometry(0.0022, 0.012), gold);
      st.add(v);
      const a = (i / 7) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.035 - 0.005, 0.03);
      st.userData.phase = Math.random() * 6;
      holder.add(st);
      sparks.push(st);
    }
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), invisible());
    holder.add(target);
    const ent = {
      name: 'bag',
      pickPriority: true,
      holdToPick: false,
      onTap: () => {
        this.bag.wiggle = 1;
        sfx.bagOpen(false);
      },
      onDragStart: () => {
        this.bag.dragging = true;
        sfx.bagOpen(true);
      },
      onDragMove: (e) => this.dragBag(e),
      onDragEnd: () => this.dropBag(),
    };
    holder.traverse((o) => (o.userData.entity = ent));
    this.bag = { holder, pouch, sparks, home, wiggle: 0, dragging: false };
    this.pickables = [holder, this.faceTarget, this.handTarget];
  }

  /** The bag follows the finger. */
  dragBag(e) {
    const { h, w } = this.half();
    this.bag.holder.position.set(e.ndc.x * w, e.ndc.y * h, BAG_Z);
  }

  /** How far the bag is from his palm, on the screen (in screen heights). */
  bagToPalm() {
    const cam = this.s.camera;
    const a = this.bag.holder.getWorldPosition(new THREE.Vector3()).project(cam);
    const b = this.parts.palm.getWorldPosition(new THREE.Vector3()).project(cam);
    return Math.hypot((a.x - b.x) * cam.aspect, a.y - b.y) / 2;
  }

  /** Let go in (or near) his hand: it's his. Anywhere else, it drops back into the corner. */
  dropBag() {
    const bag = this.bag;
    bag.dragging = false;
    if (this.phase === 'choose' && this.bagToPalm() < tuning.bruegel.palmReach) return this.accept();
    const from = bag.holder.position.clone();
    let t = 0;
    this.s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.3);
      if (!this.bag || this.bag.dragging) return false;
      bag.holder.position.lerpVectors(from, bag.home, t);
      return t < 1;
    });
    sfx.bagOpen(false);
  }

  // ---------------------------------------------------------------- yes, or no

  /** The bag in his hand: the bargain's made. */
  accept() {
    if (this.phase !== 'choose') return;
    this.accepted = true;
    this.overlay.clear();
    this.pickables = [];
    // the bag goes from the screen to his palm, in the world
    const bag = this.bag;
    const holder = bag.holder;
    for (const sp of bag.sparks) sp.removeFromParent();
    this.parts.palm.attach(holder);
    this.bagFrom = holder.position.clone();
    this.bagScaleFrom = holder.scale.x;
    sfx.bagStow();
    sfx.chime(0.4);
    this.setPhase('take');
  }

  /** A tap anywhere but the bag and his hand, while he waits (or a poke in his face): no. */
  onTapAt(ndc, hit) {
    if (this.phase !== 'choose' || this.t < 0.5) return false;
    if (hit?.entity && hit.entity.name !== 'Bruegel') return false; // (the bag, his hand: theirs to hear)
    this.refuse();
    return true;
  }

  refuse() {
    if (this.phase !== 'choose') return;
    this.accepted = false;
    this.overlay.clear();
    this.pickables = [];
    this.scorn = 1;
    this.bag?.holder.removeFromParent();
    this.bag = null;
    sfx.huff();
    this.setPhase('no');
  }

  leave() {
    this.setPhase('leave');
    this.blocking = false;
    this.overlay.clear();
    this.rig.removeFromParent();
    this.onDone?.(!!this.accepted);
  }

  // ---------------------------------------------------------------- per frame

  /** realDt for movement, dt (game time) for the text. */
  update(realDt, dt) {
    this.t += realDt;
    this.clock += realDt;
    this.box?.update(dt);
    if (this.box && this.box.index !== this.lastLine) {
      this.lastLine = this.box.index;
      this.talk = 1.1;
      // "Fy, for shame!" a shake of the head at them
      if (this.phase === 'talk' && this.box.index === 1) this.scorn = 1;
      // "…Yif me youre bagge." out comes his hand, palm up
      if (this.phase === 'talk' && this.box.index === 3) this.handOut = true;
    }
    if (this.box?.done) this.box = null;
    const m = this.mesh;
    const t = this.t;
    const cfg = tuning.bruegel;
    switch (this.phase) {
      case 'arrive':
        m.position.z = Math.min(this.stopZ, m.position.z + realDt * 1.2);
        if (m.position.z >= this.stopZ) {
          this.setPhase('talk');
          this.say(BRUEGEL_OFFER, () => {
            this.setPhase('choose');
            passiveLine(this.overlay, BRUEGEL_OFFER[3]);
            this.showBag();
          });
        }
        break;
      case 'choose': {
        // the bag rises into the corner and glimmers; he waits, hand out
        const bag = this.bag;
        if (!bag.dragging) {
          const k = span(t, 0, 0.6);
          const { h } = this.half();
          if (t < 0.7) bag.holder.position.set(bag.home.x, bag.home.y - h * (1 - k), bag.home.z);
        }
        bag.wiggle = Math.max(0, bag.wiggle - realDt * 3);
        bag.pouch.rotation.set(0.2, -0.3 + 0.25 * Math.sin(bag.wiggle * 10) * bag.wiggle, 0.05 * Math.sin(this.clock * 2));
        const near = bag.dragging ? Math.max(0, 1 - this.bagToPalm() / (cfg.palmReach * 2)) : 0;
        bag.pouch.scale.setScalar(0.07 * (1 + 0.04 * Math.sin(this.clock * 3) + 0.15 * near));
        for (const sp of bag.sparks) {
          const w = Math.max(0, Math.sin(this.clock * 3.2 + sp.userData.phase));
          sp.scale.setScalar(0.3 + 1.2 * w * w);
          sp.rotation.z = this.clock * 0.8 + sp.userData.phase;
        }
        this.lamp.intensity = 0.6 + 0.4 * Math.sin(this.clock * 3.2);
        this.lamp.position.copy(bag.holder.position).add(new THREE.Vector3(0.02, 0.05, 0.12));
        // nothing done for long: he takes it for a no
        if (!bag.dragging && t > cfg.waitSec) this.refuse();
        break;
      }
      case 'take': {
        // into his hand, at the bag's size in the world
        const k = span(t, 0, 0.6);
        const h = this.bag.holder;
        h.position.lerpVectors(this.bagFrom, new THREE.Vector3(0, 0.08, 0), k);
        const goal = cfg.bagSize / 0.07 / (cfg.size * 1.25); // (the pouch is 0.07 of the holder; the hand's scaled 1.25, and he's scaled by size)
        h.scale.setScalar(this.bagScaleFrom + (goal - this.bagScaleFrom) * k);
        this.lamp.intensity = Math.max(0, this.lamp.intensity - realDt * 2);
        if (t > 0.9) {
          this.setPhase('tip');
          sfx.rustle(0.6);
        }
        break;
      }
      case 'tip':
        // he turns it over and shakes out what's in it, into the box
        this.tipping = span(t, 0, 0.5) * (1 - span(t, 1.6, 2.1));
        if (t > 0.6 && !this.spilled) {
          this.spilled = true;
          this.s.bag.surrender();
        }
        if (t > 2.2) {
          this.setPhase('yes');
          this.say(BRUEGEL_YES, () => this.leave());
        }
        break;
      case 'no':
        if (t > 0.3 && !this.said) {
          this.said = true;
          this.say(BRUEGEL_NO, () => this.leave());
        }
        break;
      case 'leave':
        // he turns his back and goes into the dark (with the bag under his arm, if it's his)
        m.rotation.y = Math.min(Math.PI, m.rotation.y + realDt * 2.5);
        if (m.rotation.y > 2) m.position.z -= realDt * 1.1;
        if (m.position.z < -7.5) this.dispose();
        break;
    }
    this.animate(realDt);
  }

  /** His body: the walk, the breathing, a talking nod, the head shaken in scorn, the arms. */
  animate(dt) {
    const { body, head, arms } = this.parts;
    const c = this.clock;
    const ph = this.phase;
    const ease = (cur, goal, k = 5) => cur + (goal - cur) * Math.min(1, dt * k);
    const walking = ph === 'arrive' || (ph === 'leave' && this.mesh.rotation.y > 2);
    body.position.y = walking ? Math.abs(Math.sin(c * 4.5)) * 0.025 : Math.sin(c * 1.4) * 0.005;
    body.rotation.z = walking ? Math.sin(c * 4.5) * 0.04 : Math.sin(c * 0.7) * 0.015;
    this.talk = Math.max(0, this.talk - dt);
    this.scorn = Math.max(0, this.scorn - dt * 0.8);
    this.nod = Math.max(0, (this.nod ?? 0) - dt * 2);
    // a heavy, sceptical look; a nod as he talks; his head shaken at the skeletons' rabble
    head.rotation.x = -0.05 + (this.talk > 0 ? Math.sin(c * 7) * 0.04 : 0) + 0.2 * Math.sin(Math.PI * this.nod);
    head.rotation.y = 0.25 + Math.sin(c * 14) * 0.15 * this.scorn + (ph === 'no' ? -0.3 : 0);
    head.rotation.z = Math.sin(c * 0.6) * 0.05;
    // his left hand: out, palm up, from "Yif me youre bagge" (and the bag in it, turned over to
    // tip it out; then held close)
    const out = ['choose', 'take'].includes(ph) || (ph === 'talk' && this.handOut) ? 1 : ph === 'tip' ? 0.8 : 0;
    this.reach = ease(this.reach, out, 3);
    const take = arms.take;
    const swing = walking ? Math.sin(c * 4.5) * 0.25 : 0;
    take.shoulder.rotation.x = ease(take.shoulder.rotation.x, -0.15 - 0.95 * this.reach + swing);
    take.shoulder.rotation.z = ease(take.shoulder.rotation.z, 0.08 - 0.15 * this.reach);
    take.elbow.rotation.x = ease(take.elbow.rotation.x, -0.25 - 0.45 * this.reach);
    take.hand.rotation.x = ease(take.hand.rotation.x, Math.PI / 2 + 0.6 * this.reach); // (the palm tipped up toward you)
    take.hand.rotation.z = ease(take.hand.rotation.z, (this.tipping ?? 0) * 2.4 + (this.tipping > 0.5 ? Math.sin(c * 20) * 0.25 : 0), 8);
    // his right, the brush held up by his shoulder (swinging as he walks)
    const brush = arms.brush;
    brush.shoulder.rotation.x = ease(brush.shoulder.rotation.x, -0.45 - swing);
    brush.shoulder.rotation.z = ease(brush.shoulder.rotation.z, -0.1);
    brush.elbow.rotation.x = ease(brush.elbow.rotation.x, -1.7 + (this.talk > 0 ? Math.sin(c * 5) * 0.15 : 0));
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.blocking = false;
    this.mesh.removeFromParent();
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
