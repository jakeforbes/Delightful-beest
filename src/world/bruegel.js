// Bruegel's visit. See 5.6f (Bruegel: sit for a portrait) in docs/design.md.
//
//   arrive → talk → choose ─ his open hand taken (tapped) → easel → sit → paint → show → leave
//                          └ a tap anywhere else (or his face), or nothing for long → no → leave
//
// When the skeletons' altar has made things for the beest (bread, eggs, mushrooms) and they've
// lain about a while with nobody minding them, a stranger walks up out of the dark behind the box:
// Pieter Bruegel the Elder, as he drew himself, beard, cap and brush. He scorns the skeletons for
// an unruly rabble and offers to teach them order, for a small price: that the player sit for
// his portrait. He holds out his hand, glimmering. Take it (tap it) and the bargain's made: he
// sets up his easel and the player is shown the front camera's view in an oval frame (if there's
// a camera, and it's allowed), a count, and a flash; he paints (src/render/portrait.js: a low-fi
// Bruegel filter over the likeness, or over the beest, with no camera), holds the painting up,
// and goes, his easel under his arm. The skeletons are taught: they build the beest its offering
// altar and keep it stocked (offering.js), and wear wide hats at their work. Nothing of the
// photo is sent anywhere or kept: the camera's stopped as soon as the frame's taken.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { BRUEGEL_OFFER, BRUEGEL_YES, BRUEGEL_NO } from '../stages/text.js';
import { makeBruegel, makeEasel, makeFramedPainting } from './models.js';
import { paintPortrait, beestLikeness } from '../render/portrait.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const span = (t, a, b) => smooth((t - a) / (b - a));
const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

/** The bottom text box, shown without taking touches, so the player can still act. */
function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

const RIG_Z = -0.5; // how far in front of the camera the painting is held up (m)

export class BruegelVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ renderer:THREE.WebGLRenderer, onDone:(accepted:boolean)=>void }} opts  renderer: for
   *   the beest's likeness, with no camera; onDone: he's going (accepted: the portrait sat for)
   */
  constructor(session, overlay, { renderer, onDone }) {
    this.s = session;
    this.renderer = renderer;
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
    this.reach = 0; // 0 … 1: his left hand held out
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
    // his face, to be poked (a no); his open hand, to be taken (a tap: yes)
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), invisible());
    face.scale.set(1, 1.3, 1);
    this.parts.head.add(face);
    face.userData.entity = { name: 'Bruegel', onTap: () => this.refuse() };
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), invisible());
    this.parts.palm.add(hand);
    hand.userData.entity = { name: 'his hand', pickPriority: true, onTap: () => this.accept() };
    this.faceTarget = face;
    this.handTarget = hand;
    // the close-up rig, in front of the camera, for the painting held up
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    const lamp = new THREE.PointLight(0xffe0b0, 0, 0.5, 1);
    lamp.position.set(0, 0.05, -0.35);
    this.rig.add(lamp);
    this.lamp = lamp;
    this.sparks = [];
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

  // ---------------------------------------------------------------- yes, or no

  /** His hand taken: the bargain's made. He sets up his easel. */
  accept() {
    if (this.phase !== 'choose') return;
    this.accepted = true;
    this.overlay.clear();
    this.pickables = [];
    for (const sp of this.sparks) sp.removeFromParent();
    this.sparks = [];
    sfx.chime(0.4);
    this.nod = 1;
    // the easel, by him on his right (his brush hand's side), its front to him
    const easel = makeEasel();
    // (turned with him, as he faces the view)
    const yaw = this.faceYaw ?? 0;
    const off = new THREE.Vector3(-0.38 - this.mesh.position.x, 0, -0.6 - this.stopZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    easel.position.set(this.mesh.position.x + off.x, 0, this.stopZ + off.z);
    easel.rotation.y = Math.atan2(0.28, -0.4) + yaw;
    easel.scale.setScalar(0.001);
    this.s.scene.add(easel);
    this.easel = easel;
    sfx.knock(0.3);
    this.setPhase('easel');
  }

  /** A tap anywhere but his hand, while he waits (or a poke in his face): no. */
  onTapAt(ndc, hit) {
    if (this.phase !== 'choose' || this.t < 0.5) return false;
    if (hit?.entity && hit.entity.name !== 'Bruegel') return false; // (his hand: its own to hear)
    this.refuse();
    return true;
  }

  refuse() {
    if (this.phase !== 'choose') return;
    this.accepted = false;
    this.overlay.clear();
    this.pickables = [];
    for (const sp of this.sparks) sp.removeFromParent();
    this.sparks = [];
    this.scorn = 1;
    sfx.huff();
    this.setPhase('no');
  }

  leave() {
    this.setPhase('leave');
    this.blocking = false;
    this.overlay.clear();
    this.stopCamera();
    this.rig.removeFromParent();
    if (this.easel) this.mesh.attach(this.easel); // (under his arm, as it were: it goes with him)
    this.onDone?.(!!this.accepted);
  }

  // ---------------------------------------------------------------- the sitting

  /**
   * The front camera, if there is one and it's allowed: its view in an oval frame, a count, a
   * flash, and the frame taken. Otherwise (no camera, refused, or nothing after
   * bruegel.cameraWaitSec) he paints the beest.
   */
  async sit() {
    this.overlay.show('<div class="ov-sitter"><div class="oval"><video playsinline muted autoplay></video></div><div class="count"></div><div class="flash"></div></div>', () => {});
    const video = this.overlay.q('.ov-sitter video');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera here (it needs https)');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } }, audio: false });
      this.stream = stream;
      if (this.phase !== 'sit') return this.stopCamera();
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => (video.videoWidth ? r() : video.addEventListener('loadeddata', r, { once: true })));
      this.video = video;
      this.counting = 0; // (counted in update, in real time)
    } catch (err) {
      this.noCamera = String(err?.message ?? err);
      if (this.phase === 'sit') this.takeLikeness(null);
    }
  }

  /** The likeness taken (from the camera's frame, or, with none, the beest): the flash, and to the easel. */
  takeLikeness(video) {
    if (this.likeness) return;
    let src;
    if (video) {
      src = paintPortrait(video, video.videoWidth, video.videoHeight, { mirror: true });
      const flash = this.overlay.q('.ov-sitter .flash');
      if (flash) flash.classList.add('on');
      sfx.tink(0.6);
    } else {
      const shot = beestLikeness(this.renderer, this.s.scene, this.s.beest, THREE);
      src = paintPortrait(shot, shot.width, shot.height);
    }
    this.stopCamera();
    this.likeness = src;
    const tex = new THREE.CanvasTexture(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    this.texture = tex;
    setTimeout(() => this.overlay.clear(), video ? 350 : 0);
    this.setPhase('paint');
  }

  stopCamera() {
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
    this.video = null;
  }

  /** The painting, held up before you in its frame. */
  showPainting() {
    const cam = this.s.camera;
    const h = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -RIG_Z;
    const w = h * cam.aspect;
    const framed = makeFramedPainting(this.texture);
    framed.scale.setScalar(Math.min(w * 1.3, h * 1.15));
    framed.position.set(0, -h * 2, RIG_Z);
    this.rig.add(framed);
    this.framed = framed;
    this.framedHome = new THREE.Vector3(0, h * 0.12, RIG_Z);
    this.framedLow = framed.position.clone();
    this.lamp.intensity = 0.8;
    this.lamp.position.set(0, h * 0.4, RIG_Z + 0.3);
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
      // "Sitte ye for me…" out comes his hand
      if (this.phase === 'talk' && this.box.index === 4) this.handOut = true;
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
            passiveLine(this.overlay, BRUEGEL_OFFER[4]);
            this.offerHand();
          });
        }
        break;
      case 'choose':
        // his hand glimmers: take it (tap it) for yes
        for (const sp of this.sparks) {
          const w = Math.max(0, Math.sin(this.clock * 3.2 + sp.userData.phase));
          sp.scale.setScalar(0.3 + 1.2 * w * w);
          sp.rotation.z = this.clock * 0.8 + sp.userData.phase;
          sp.lookAt(this.s.camera.getWorldPosition(new THREE.Vector3()));
        }
        if (t > cfg.waitSec) this.refuse();
        break;
      case 'easel':
        // the easel unfolds by him; he turns to it
        this.easel.scale.setScalar(Math.max(0.001, span(t, 0, 0.6)));
        if (t > 1) {
          this.setPhase('sit');
          this.sit();
        }
        break;
      case 'sit': {
        const cd = this.overlay.q('.ov-sitter .count');
        if (this.video && this.counting != null) {
          this.counting += realDt;
          const left = Math.ceil(cfg.sitSec - this.counting);
          if (cd) cd.textContent = left > 0 ? String(left) : '';
          if (this.counting >= cfg.sitSec) this.takeLikeness(this.video);
        } else if (!this.video && t > cfg.cameraWaitSec) this.takeLikeness(null); // (still asking: he paints the beest)
        break;
      }
      case 'paint':
        // he dabs at the panel; the painting comes up on it
        if (t > 0.3 && !this.onEasel) {
          this.onEasel = true;
          const face = this.easel.userData.face;
          face.material = new THREE.MeshBasicMaterial({ map: this.texture, fog: false });
        }
        if (Math.random() < realDt * 3) sfx.rustle(0.15);
        if (t > cfg.paintSec) {
          this.setPhase('show');
          this.showPainting();
          sfx.chime(0.5);
        }
        break;
      case 'show': {
        // held up before you, then he speaks; then it goes back, and so does he
        const up = span(t, 0, 0.7);
        this.framed.position.lerpVectors(this.framedLow, this.framedHome, up);
        this.framed.rotation.z = Math.sin(this.clock * 1.3) * 0.02;
        if (t > cfg.shownSec && !this.said) {
          this.said = true;
          this.say(BRUEGEL_YES, () => {
            this.lowering = 0;
          });
        }
        if (this.lowering != null) {
          this.lowering += realDt;
          this.framed.position.lerpVectors(this.framedHome, this.framedLow, span(this.lowering, 0, 0.6));
          if (this.lowering > 0.7) this.leave();
        }
        break;
      }
      case 'no':
        if (t > 0.3 && !this.said) {
          this.said = true;
          this.say(BRUEGEL_NO, () => this.leave());
        }
        break;
      case 'leave':
        // he turns his back and goes into the dark (with his easel, if he set it up)
        m.rotation.y = Math.min(Math.PI, m.rotation.y + realDt * 2.5);
        if (m.rotation.y > 2) m.position.z -= realDt * 1.1;
        if (m.position.z < -7.5) this.dispose();
        break;
    }
    this.animate(realDt);
  }

  /** His open hand, held out with a glimmer about it: take it, for yes. */
  offerHand() {
    const gold = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.sparks = [];
    for (let i = 0; i < 7; i++) {
      const st = new THREE.Group();
      st.add(new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.009), gold));
      st.add(new THREE.Mesh(new THREE.PlaneGeometry(0.009, 0.05), gold));
      const a = (i / 7) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.12, 0.02 + Math.sin(a) * 0.08, 0);
      st.userData.phase = Math.random() * 6;
      this.parts.palm.add(st);
      this.sparks.push(st);
    }
    this.pickables = [this.faceTarget, this.handTarget];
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
    // turned to his easel while he sets it up and paints, then back to you
    const atEasel = ['easel', 'sit', 'paint'].includes(ph);
    // (facing the view: it may have swung round him, Session.frameVisitor)
    const face = ph === 'arrive' ? 0 : this.faceYaw ?? 0;
    if (ph !== 'leave') this.mesh.rotation.y = ease(this.mesh.rotation.y, face + (atEasel ? -0.6 : 0), 3);
    // his left hand: out, palm up, from "Sitte ye for me…", to be taken
    const out = ph === 'choose' || (ph === 'talk' && this.handOut) ? 1 : 0;
    this.reach = ease(this.reach, out, 3);
    const take = arms.take;
    const swing = walking ? Math.sin(c * 4.5) * 0.25 : 0;
    take.shoulder.rotation.x = ease(take.shoulder.rotation.x, -0.15 - 0.95 * this.reach + swing);
    take.shoulder.rotation.z = ease(take.shoulder.rotation.z, 0.08 - 0.15 * this.reach);
    take.elbow.rotation.x = ease(take.elbow.rotation.x, -0.25 - 0.45 * this.reach);
    take.hand.rotation.x = ease(take.hand.rotation.x, Math.PI / 2 + 0.6 * this.reach); // (the palm tipped up toward you)
    // his right, the brush held up by his shoulder (swinging as he walks); at the easel, reached
    // out to it, dabbing
    const brush = arms.brush;
    const dab = ph === 'paint' ? Math.max(0, Math.sin(c * 9)) : 0;
    brush.shoulder.rotation.x = ease(brush.shoulder.rotation.x, ph === 'paint' ? -1.15 - 0.15 * dab : -0.45 - swing, 8);
    brush.shoulder.rotation.z = ease(brush.shoulder.rotation.z, ph === 'paint' ? -0.35 : -0.1);
    brush.elbow.rotation.x = ease(brush.elbow.rotation.x, ph === 'paint' ? -0.7 + 0.2 * dab : -1.7 + (this.talk > 0 ? Math.sin(c * 5) * 0.15 : 0), 8);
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
