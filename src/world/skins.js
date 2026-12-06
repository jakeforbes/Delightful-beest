// The skin. See 5.6 (skulls and the shrine: the skin) in docs/design.md.
//
// When the mausoleum altar reaches its fifth tier, we cut to a close-up, like the merchant's: a
// skeleton caught in the act of slipping into a human skin, the legs pulled on, the rest of it
// hanging limp in front. It starts, stares, and pleads. The player answers with the skin:
// pull it up (or just tap away, and let him be) and he dresses in it, glad; pull it down (or
// poke him in the head) and he's left in his bones. Allowed, the skeletons that come after
// come as the pale naked folk of Bosch's Garden.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { makeSkeleton, makeHumanSkin, dressInSkin } from './models.js';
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
    this.on = 0.25; // how far the skin's pulled up: 0 at his knees … 0.25 legs on … 1 all on
    this.drop = 0; // pulled down off him, to his ankles
    this.allowed = null;
    this.box = null;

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
    const lamp = new THREE.PointLight(0xffd8b0, 2.2, 2.2, 1);
    lamp.position.set(0.3, 0.35, -0.35);
    this.rig.add(lamp);
    this.lamp = lamp;

    // the skeleton, facing you, caught with a skin half on
    const sk = makeSkeleton();
    sk.scale.setScalar(1.45);
    sk.position.set(0, -0.2, -0.85); // high enough that the skin's dangling face shows above the words
    sk.rotation.y = -Math.PI / 2 + 0.25;
    sk.visible = false;
    this.rig.add(sk);
    this.sk = sk;
    this.parts = sk.userData;
    const skin = makeHumanSkin();
    skin.position.y = 0.2; // at its hips
    sk.add(skin);
    this.skin = skin;

    // touch: the skin (drag it up or down), his head (a poke)
    const grab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.16), invisible());
    grab.position.set(0.03, 0.0, 0);
    skin.add(grab);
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
    if (dy >= 0) {
      this.on = Math.min(1, this.onFrom + dy * 2.2);
      this.drop = Math.max(0, this.dropFrom - dy * 3);
    } else {
      this.on = Math.max(0.25, this.onFrom + dy * 2.2);
      this.drop = Math.min(1, this.dropFrom - dy * 2.5);
    }
    if (this.on > 0.7) this.allow('pulled up');
    else if (this.drop > 0.6) this.refuse('pulled down');
  }

  dragEnd() {
    this.dragFrom = undefined;
  }

  allow() {
    if (this.phase !== 'choose') return;
    this.allowed = true;
    this.overlay.clear();
    this.pickables = [];
    this.setPhase('dress');
    sfx.squelch(0.5);
  }

  refuse() {
    if (this.phase !== 'choose') return;
    this.allowed = false;
    this.overlay.clear();
    this.pickables = [];
    this.setPhase('bare');
    this.jolt = 1;
    sfx.clatter(0.8);
  }

  leave() {
    this.setPhase('leave');
    this.overlay.clear();
  }

  // ---------------------------------------------------------------- per frame

  update(realDt, dt) {
    this.t += realDt;
    this.clock += realDt;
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
        // to black; and there he is, fumbling with it, head down
        bd.opacity = Math.min(1, t / 0.6);
        this.sk.visible = t > 0.4;
        if (t > 1.6) {
          this.setPhase('caught');
          this.jolt = 1;
          sfx.clatter(1);
          sfx.buzz(20);
        }
        break;
      case 'caught':
        if (t > 0.7) {
          this.setPhase('plead');
          this.say(SKIN_PLEA, () => {
            this.setPhase('choose');
            passiveLine(this.overlay, SKIN_PLEA[2]);
          });
        }
        break;
      case 'choose':
        // the skin trembles in his hands, waiting
        break;
      case 'dress':
        // up it comes, over the ribs, the face over the skull; and he's one of the naked folk
        this.on = Math.min(1, this.on + realDt * 1.5);
        if (this.on >= 1 && !this.dressed) {
          this.dressed = true;
          this.skin.visible = false;
          dressInSkin(this.sk, 7);
          sfx.squelch(0.6);
          this.say(SKIN_YES, () => this.leave());
        }
        break;
      case 'bare':
        // down it goes, to his ankles, and he looks down at it
        this.drop = Math.min(1, this.drop + realDt * 1.5);
        this.on = Math.max(0, this.on - realDt);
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
  }

  animate(dt) {
    const p = this.parts;
    const c = this.clock;
    const caught = this.phase !== 'enter';
    this.jolt = Math.max(0, this.jolt - dt * 1.5);
    this.talk = Math.max(0, this.talk - dt);
    // fumbling, head down at the skin; then a start, and staring straight at you
    p.body.rotation.z = caught ? 0.05 - 0.25 * this.jolt : -0.35 + Math.sin(c * 6) * 0.04;
    p.body.position.y = 0.2 + 0.02 * this.jolt;
    p.skull.rotation.z = caught ? (this.phase === 'bare' && this.drop > 0.3 ? -0.5 : 0.1) : -0.6;
    p.skull.rotation.y = caught ? Math.sin(c * 1.3) * 0.06 : Math.sin(c * 3) * 0.2;
    // the jaw drops in surprise, and works as he talks
    const gape = 0.5 * this.jolt + (this.talk > 0 ? Math.abs(Math.sin(c * 13)) * 0.35 : 0);
    p.jaw.rotation.z = -gape;
    // hands holding the skin at his waist (up at his chest as he pulls it on); a tremble
    const shake = this.phase === 'choose' ? Math.sin(c * 30) * 0.03 : 0;
    const lift = Math.min(1, Math.max(0, (this.on - 0.25) / 0.75));
    for (const [i, sh] of p.shoulders.entries()) {
      sh.rotation.z = 0.5 + 0.9 * lift + 0.6 * this.jolt + shake;
      sh.rotation.x = (i ? 1 : -1) * 0.25;
      p.elbows[i].rotation.z = 0.9 + 0.4 * lift;
    }
    // knees a little bent (caught mid-step into it)
    for (const [i, h] of p.hips.entries()) {
      h.rotation.z = i ? 0.15 : -0.05;
      p.knees[i].rotation.z = i ? -0.3 : -0.1;
    }
    // the skin: legs on (or slid down to the ankles); the upper half swinging up from hanging
    const s = this.skin.userData;
    if (this.skin.visible) {
      s.legs.position.y = -0.17 * this.drop;
      s.legs.scale.y = 1 - 0.55 * this.drop;
      s.upper.position.y = -0.17 * this.drop - 0.02 * (1 - lift);
      s.upper.position.x = 0.03 * (1 - lift);
      s.upper.rotation.z = -Math.PI * (1 - lift) * (1 - 0.15 * this.drop) + (this.phase === 'choose' ? Math.sin(c * 4) * 0.05 : 0);
      for (const m of s.sag) m.scale.x = (m === s.sag[0] ? 0.8 : 0.55) * (0.35 + 0.65 * lift);
      s.sag[0].scale.y = 0.75 + 0.25 * lift; // slack, it hangs short and crumpled
      // hanging upside down, its empty face still turned out at you
      s.face.rotation.y = Math.PI * (1 - lift);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.blocking = false;
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
