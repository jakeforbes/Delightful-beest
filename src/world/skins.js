// The skin. See 5.6 (skulls and the shrine: the skin) in docs/design.md.
//
// When the mausoleum altar reaches its fifth tier, we cut to a close-up, like the merchant's: a
// skeleton caught in the act of slipping into a human skin, low red light on him, the legs
// pulled on and the rest hanging off his hips, folded down, the empty face dangling. He gasps,
// covers himself, and pleads, then waits, swaying, the hem in his hands. The player answers
// with the skin: pull it up (or just tap away, and let him be) and it slithers up over his
// bones and he sighs; pull it down (or poke him in the head) and it slumps round his ankles.
// Allowed, the skeletons that come after come as the pale naked folk of Bosch's Garden.
// The skin itself is cloth (src/world/cloth.js).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { makeSkeleton } from './models.js';
import { SoftSkin } from './cloth.js';
import { SKIN_PLEA, SKIN_YES, SKIN_NO } from '../stages/text.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

export class SkinVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ onDone:(allowed:boolean)=>void }} opts
   */
  constructor(session, overlay, { onDone }) {
    this.s = session;
    this.overlay = overlay;
    this.onDone = onDone;
    this.blocking = true; // the world holds still; only he takes touches
    this.pickables = [];
    this.phase = 'enter';
    this.t = 0;
    this.clock = 0;
    this.talk = 0;
    this.jolt = 0;
    this.shiver = 0;
    this.on = 0.25; // how far the skin's pulled up: 0.25 legs on … 1 all on
    this.drop = 0; // pulled down off him, to his ankles
    this.allowed = null;
    this.box = null;
    this.slitherIn = 0;

    // the close-up, on a rig held in front of the camera, against black
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ color: 0x050302, transparent: true, opacity: 0, fog: false, depthWrite: false }),
    );
    this.backdrop.position.z = -1.0; // just behind him: nothing of the world comes between
    this.backdrop.renderOrder = -1;
    this.rig.add(this.backdrop);
    // low, warm, reddish light from below and to the side; a cold edge of light behind him
    const lamp = new THREE.PointLight(0xff8a64, 2.4, 2.2, 1);
    lamp.position.set(0.3, -0.25, -0.4);
    this.rig.add(lamp);
    this.lamp = lamp;
    const rim = new THREE.PointLight(0x6a7ac8, 1.4, 1.6, 1);
    rim.position.set(-0.25, 0.35, -1.0);
    this.rig.add(rim);

    // the skeleton, facing you, caught with a skin half on
    const sk = makeSkeleton();
    sk.scale.setScalar(1.45);
    sk.position.set(0, -0.2, -0.85); // high enough that the skin's dangling face shows above the words
    sk.rotation.y = -Math.PI / 2 + 0.25;
    sk.visible = false;
    this.rig.add(sk);
    this.sk = sk;
    this.parts = sk.userData;
    this.cloth = new SoftSkin(sk);

    // touch: the skin (drag it up or down), his head (a poke)
    const grab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.16), invisible());
    grab.position.set(0.04, 0.2, 0);
    sk.add(grab);
    grab.userData.entity = {
      name: 'skin',
      holdToPick: false,
      onDragStart: (e) => this.dragStart(e),
      onDragMove: (e) => this.dragMove(e),
      onDragEnd: () => this.dragEnd(),
    };
    this.pickables.push(grab);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), invisible());
    this.parts.skull.add(face);
    face.userData.entity = { name: 'skeleton', pickPriority: true, onTap: () => this.refuse('poked') };
    this.pickables.push(face);
    sfx.darkStir(0.5);
  }

  setPhase(p) {
    this.phase = p;
    this.t = 0;
  }

  say(lines, onDone) {
    this.box = new TextBox(this.overlay, lines, { hold: tuning.cutscene.lineHoldSec, onDone });
    this.lastLine = -1;
  }

  /** How far up the body the skin is on, for the cloth: 0 ankles … 0.48 hips … 1 crown. */
  hem() {
    if (this.drop > 0) return 0.48 - 0.53 * this.drop;
    return 0.48 + ((this.on - 0.25) / 0.75) * 0.56;
  }

  // ---------------------------------------------------------------- the answer

  /** A tap anywhere that isn't him or the skin: let him be (consent). */
  onTapAt(ndc, hit) {
    if (this.phase !== 'choose' || this.t < 0.4) return false;
    if (hit?.entity) return false; // (his head, or the skin: theirs to hear)
    this.allow('tap');
    return true;
  }

  dragStart(e) {
    if (this.phase !== 'choose') return;
    this.dragFrom = e.ndc.y;
    this.onFrom = this.on;
    this.dropFrom = this.drop;
  }

  dragMove(e) {
    if (this.phase !== 'choose' || this.dragFrom === undefined) return;
    const dy = e.ndc.y - this.dragFrom; // up the screen is +
    const was = this.on - this.drop;
    if (dy >= 0) {
      this.on = Math.min(1, this.onFrom + dy * 2.2);
      this.drop = Math.max(0, this.dropFrom - dy * 3);
    } else {
      this.on = Math.max(0.25, this.onFrom + dy * 2.2);
      this.drop = Math.min(1, this.dropFrom - dy * 2.5);
    }
    if (Math.abs(this.on - this.drop - was) > 0.002) this.slither(0.6);
    if (this.on > 0.7) this.allow('pulled up');
    else if (this.drop > 0.6) this.refuse('pulled down');
  }

  dragEnd() {
    this.dragFrom = undefined;
  }

  /** A wet slither of hide on bone, not too often. */
  slither(strength) {
    if (this.slitherIn > 0) return;
    this.slitherIn = 0.28;
    sfx.slither(strength);
  }

  allow() {
    if (this.phase !== 'choose') return;
    this.allowed = true;
    this.overlay.clear();
    this.pickables = [];
    this.setPhase('dress');
  }

  refuse() {
    if (this.phase !== 'choose') return;
    this.allowed = false;
    this.overlay.clear();
    this.pickables = [];
    this.setPhase('bare');
    this.jolt = 0.6;
    sfx.clatter(0.6);
  }

  leave() {
    this.setPhase('leave');
    this.overlay.clear();
  }

  // ---------------------------------------------------------------- per frame

  update(realDt, dt) {
    this.t += realDt;
    this.clock += realDt;
    this.slitherIn = Math.max(0, this.slitherIn - realDt);
    this.box?.update(dt);
    if (this.box && this.box.index !== this.lastLine) {
      this.lastLine = this.box.index;
      this.talk = 1.1;
      sfx.chatter();
    }
    if (this.box?.done) this.box = null;
    const t = this.t;
    const bd = this.backdrop.material;
    switch (this.phase) {
      case 'enter':
        // to black; and there he is, wriggling it up over his hips, head down, unaware
        bd.opacity = Math.min(1, t / 0.6);
        this.sk.visible = t > 0.4;
        if (t > 0.5 && Math.random() < realDt * 3) this.slither(0.4);
        if (t > 2.0) {
          this.setPhase('caught');
          this.jolt = 1;
          sfx.gasp(1);
          sfx.clatter(0.8);
          sfx.buzz(20);
        }
        break;
      case 'caught':
        if (t > 0.9) {
          this.setPhase('plead');
          this.say(SKIN_PLEA, () => {
            this.setPhase('choose');
            passiveLine(this.overlay, SKIN_PLEA[2]);
          });
        }
        break;
      case 'choose':
        break;
      case 'dress':
        // up it slithers, over the hips, the ribs, the arms, the face over the skull
        this.on = Math.min(1, this.on + realDt * 0.6);
        this.slither(0.8);
        if (this.on >= 1 && !this.dressed) {
          this.dressed = true;
          this.shiver = 1;
          sfx.longSigh(1);
        }
        if (this.dressed && !this.said && this.t > 0) {
          this.sighFor = (this.sighFor ?? 0) + realDt;
          if (this.sighFor > 1.4) {
            this.said = true;
            this.say(SKIN_YES, () => this.leave());
          }
        }
        break;
      case 'bare':
        // down it slumps, in a heap round his ankles, and he covers himself
        this.drop = Math.min(1, this.drop + realDt * 0.9);
        if (this.drop < 1) this.slither(0.6);
        if (this.drop >= 1 && !this.said) {
          this.said = true;
          this.say(SKIN_NO, () => this.leave());
        }
        break;
      case 'leave':
        bd.opacity = Math.max(0, 1 - t / 0.8);
        this.sk.visible = t < 0.35;
        if (t > 0.35 && this.blocking) {
          this.blocking = false;
          this.onDone?.(this.allowed);
        }
        if (t > 0.9) this.dispose();
        break;
    }
    this.animate(realDt);
    // his hands hold it up by the shoulders, until it's on (or he lets it fall)
    const lift = Math.min(1, Math.max(0, (this.on - 0.25) / 0.75));
    const held = { enter: 1, caught: 1, plead: 1, choose: 1, dress: 1 - Math.max(0, (lift - 0.8) / 0.2), bare: 0, leave: 0 }[this.phase];
    this.cloth.hold(held);
    if (this.sk.visible) this.cloth.update(realDt, this.hem());
    // the light breathes, slow and warm
    this.lamp.intensity = 2.2 + 0.35 * Math.sin(this.clock * 1.7);
  }

  /** His body, by turns: busy, caught, coy, pleading, swaying, sighing, ashamed. */
  animate(dt) {
    const p = this.parts;
    const c = this.clock;
    const ph = this.phase;
    this.jolt = Math.max(0, this.jolt - dt * 1.5);
    this.talk = Math.max(0, this.talk - dt);
    this.shiver = Math.max(0, this.shiver - dt * 0.8);
    const lift = Math.min(1, Math.max(0, (this.on - 0.25) / 0.75));
    const ease = (cur, goal, k = 6) => cur + (goal - cur) * Math.min(1, dt * k);
    // the hips: a wriggle as he works it on; a slow sway as he waits for you; still, ashamed
    const sway = ph === 'enter' ? Math.sin(c * 7) * 0.14 : ph === 'choose' || ph === 'plead' ? Math.sin(c * 1.6) * 0.12 : 0;
    p.body.rotation.x = ease(p.body.rotation.x, sway, 8) + Math.sin(c * 47) * 0.04 * this.shiver;
    const lean = { enter: -0.35, caught: 0.08, plead: 0.12, choose: -0.05, dress: -0.12 - 0.15 * lift, bare: 0.3, leave: 0 }[ph];
    p.body.rotation.z = ease(p.body.rotation.z, lean - 0.3 * this.jolt);
    p.body.position.y = 0.2 + 0.02 * this.jolt;
    // the head: bent to his work; snapped up at you; tilted, coy; thrown back; hung
    const headZ = { enter: -0.6, caught: 0.15, plead: 0.05, choose: 0.05, dress: 0.25 * lift, bare: -0.55, leave: 0 }[ph];
    const headX = ph === 'choose' || ph === 'plead' ? 0.32 + Math.sin(c * 1.6) * 0.06 : ph === 'caught' ? 0.2 : 0;
    p.skull.rotation.z = ease(p.skull.rotation.z, headZ);
    p.skull.rotation.x = ease(p.skull.rotation.x, headX, 4);
    p.skull.rotation.y = Math.sin(c * 1.3) * 0.05;
    // the jaw: dropped in surprise, working as he talks, hanging a little open as he waits
    const gape = 0.55 * this.jolt + (this.talk > 0 ? Math.abs(Math.sin(c * 13)) * 0.35 : 0) + (ph === 'choose' ? 0.12 : 0) + (this.shiver > 0 ? 0.3 * this.shiver : 0);
    p.jaw.rotation.z = -gape;
    // the arms: at the hem; flung up to cover his ribs when caught; clasped, pleading; the hem
    // carried up with the skin; crossed over himself when it's pulled down
    const tremble = ph === 'choose' ? Math.sin(c * 30) * 0.03 : 0;
    for (const [i, sh] of p.shoulders.entries()) {
      const side = i ? 1 : -1;
      // (by default: holding the skin up in front of himself, by its shoulders)
      let z = 0.95;
      let x = side * 0.3;
      let el = 0.75;
      if (ph === 'enter') {
        // tugging it about, busy
        z = 0.75 + 0.15 * Math.sin(c * 7 + i);
        el = 0.9;
      } else if (ph === 'caught' || ph === 'plead') {
        // clutching it to his bare ribs
        z = 1.05 + 0.05 * Math.sin(c * 2);
        x = side * 0.75;
        el = 1.7;
      } else if (ph === 'dress') {
        // drawing it up over himself, hands rising to his shoulders
        z = 0.95 + 0.75 * lift;
        x = side * (0.3 + 0.15 * lift);
        el = 0.75 + 0.9 * lift;
      } else if (ph === 'bare') {
        z = 0.55;
        x = side * 0.85;
        el = 1.4;
      }
      sh.rotation.z = ease(sh.rotation.z, z + tremble);
      sh.rotation.x = ease(sh.rotation.x, x);
      p.elbows[i].rotation.z = ease(p.elbows[i].rotation.z, el);
    }
    // knees a little bent, one turned in
    for (const [i, h] of p.hips.entries()) {
      h.rotation.z = ease(h.rotation.z, i ? 0.15 : -0.05);
      h.rotation.x = ease(h.rotation.x, i ? -0.08 : 0);
      p.knees[i].rotation.z = ease(p.knees[i].rotation.z, i ? -0.3 : -0.1);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.blocking = false;
    this.cloth.dispose();
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
