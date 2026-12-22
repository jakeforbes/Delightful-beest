// The merchant's visit: a red devil wound in dirty bandages walks out of the dark
// behind the box and offers his wares for a finger. See 5.7b in docs/design.md.
//
//   arrive → talk → offer ─ tap the shears → snip → deal → wares → farewell → leave
//                         └ tap his face   → flinch → curse → leave
//
// The shears, the player's hand and the wares are held up close in front of the
// camera (in camera space), so they read on a small phone screen.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { MERCHANT_GREETING, MERCHANT_GREETING_2, MERCHANT_GREETING_3, MERCHANT_GREETING_4, MERCHANT_DEAL, MERCHANT_DEAL_3, MERCHANT_FAREWELL, MERCHANT_CURSE, MERCHANT_CURSE_3, MERCHANT_SWEARS, MERCHANT_GREETING_LAST, MERCHANT_LAST } from '../stages/text.js';
import { makeMerchant, makeScissors, makePlayerHand, makeBell, makeThimble, makeCandle, makeApple, makeKettle, makeShovel, makeBook, makeBall, makeWaferParcel, makeScepter, makeDie } from './models.js';
import { makeArkToy, makeTrowel, makeDrum } from './endmodels.js';

// His first visit's wares: three of these, drawn at random.
const WARES = [
  { kind: 'bell', make: makeBell, scale: 0.62, y: 0.0 },
  { kind: 'thimble', make: makeThimble, scale: 1.35, y: -0.012 },
  { kind: 'candle', make: makeCandle, scale: 0.8, y: -0.042 },
  { kind: 'ball', make: makeBall, scale: 0.75, y: 0.0 },
  { kind: 'wafers', make: makeWaferParcel, scale: 2.2, y: -0.012 },
];

/** Three of the first visit's wares, at random (in their order). */
function drawWares() {
  const pool = [...WARES];
  while (pool.length > 3) pool.splice(Math.floor(Math.random() * pool.length), 1);
  return pool;
}

// His second visit's wares (after the beest's second evolution): all three laid out.
const WARES_2 = [
  { kind: 'apple', make: makeApple, scale: 0.85, y: 0.0 },
  { kind: 'shovel', make: makeShovel, scale: 0.28, y: 0.0, turn: true },
  { kind: 'book', make: makeBook, scale: 0.42, y: -0.01, tilt: true },
];

// His third visit's wares (after the beest's third evolution): all three laid out.
const WARES_3 = [
  { kind: 'scepter', make: makeScepter, scale: 0.95, y: -0.075, lean: true },
  { kind: 'dice', make: makeDicePair, scale: 0.95, y: -0.03 },
  { kind: 'kettle', make: makeKettle, scale: 0.42, y: -0.03 },
];

// His fourth and last choice (after the beest's fourth round): the end of the world (5.9).
const WARES_4 = [
  { kind: 'ark', make: makeArkToy, scale: 0.45, y: -0.03 },
  { kind: 'trowel', make: makeTrowel, scale: 0.5, y: -0.02, turn: true },
  { kind: 'drum', make: makeDrum, scale: 0.42, y: -0.04 },
];

/** The pair of dice, as he lays them out: side by side, a little askew. */
function makeDicePair() {
  const g = new THREE.Group();
  for (const [x, ry, seed] of [[-0.03, 0.4, 977], [0.03, -0.3, 1954]]) {
    const d = makeDie(seed);
    d.scale.setScalar(0.03);
    d.position.set(x, 0.015, 0);
    d.rotation.set(0.15, ry, 0.1);
    g.add(d);
  }
  return g;
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const span = (t, a, b) => smooth((t - a) / (b - a));
const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

/** The bottom text box, shown without taking touches, so the player can still act. */
function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

export class MerchantVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ onDone:(choice:string|null)=>void, round?:number }} opts  onDone: the visit is over (he's
   *   leaving). round 2: his second visit, after the beest's second evolution: other wares, and
   *   another finger. round 3: his third, after its third: the sceptre, the dice, the kettle.
   */
  constructor(session, overlay, { onDone, round = 1 }) {
    this.s = session;
    this.round = round;
    this.overlay = overlay;
    this.onDone = onDone;
    this.phase = 'arrive';
    this.t = 0; // real time in this phase
    this.clock = 0;
    this.blocking = true; // while true, only his things take touches
    this.pickables = [];
    this.box = null;
    this.choice = null;
    this.talk = 0; // > 0 while his jaw is working
    this.flinch = 0;
    this.reach = 0; // 0 arms at rest … 1 right arm held out

    const mesh = makeMerchant();
    mesh.position.set(0.05, 0, -6.5);
    // a dull red glow from somewhere about him, so he shows out of the dark
    const glow = new THREE.PointLight(0xffc8a0, 1.1, 2.4, 1);
    glow.position.set(0.2, 1.65, 0.9);
    mesh.add(glow);
    session.scene.add(mesh);
    this.mesh = mesh;
    this.parts = mesh.userData;
    this.stopZ = -1.0;

    // his face, to be poked
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), invisible());
    face.scale.set(1, 1.2, 1);
    this.parts.head.add(face);
    face.userData.entity = { name: 'merchant', onTap: () => this.poked() };
    this.pickables.push(face);

    // the close-up: things held right in front of the player
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    const lamp = new THREE.PointLight(0xffd0a0, 1.6, 1.4, 1);
    lamp.position.set(0.15, 0.25, 0.05);
    this.rig.add(lamp);
    // a dark ground behind the shears and the hand, so they're all you see
    this.backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4),
      new THREE.MeshBasicMaterial({ color: 0x060403, transparent: true, opacity: 0, fog: false, depthWrite: false }),
    );
    this.backdrop.position.z = -1.2;
    this.backdrop.renderOrder = -1;
    this.backdrop.visible = false;
    this.rig.add(this.backdrop);
    sfx.darkStir(0.5);
  }

  /** Rig-space position of a point in the world. */
  toRig(world) {
    this.s.camera.updateMatrixWorld(true);
    return this.rig.worldToLocal(world.clone());
  }

  /** Half the width of the view at a distance in front of the camera. */
  halfWidth(dist) {
    const cam = this.s.camera;
    return dist * Math.tan(((cam.fov / 2) * Math.PI) / 180) * cam.aspect;
  }

  setPhase(phase) {
    this.phase = phase;
    this.t = 0;
  }

  say(lines, onDone) {
    this.box = new TextBox(this.overlay, lines, { hold: tuning.cutscene.lineHoldSec, onDone });
    this.lastLine = -1;
  }

  // ---------------------------------------------------------------- the bargain

  /** Done talking: he holds out his shears. "Be we acorded?" */
  offer() {
    this.setPhase('offer');
    passiveLine(this.overlay, this.round === 5 ? MERCHANT_GREETING_LAST[4] : MERCHANT_GREETING[5]); // Be we acorded? (the last time: one last finger)
    this.talk = 1;
    const sc = makeScissors();
    sc.scale.setScalar(0.62);
    this.mesh.updateMatrixWorld(true);
    const hand = this.parts.arms[1].elbow.localToWorld(new THREE.Vector3(0, -0.4, 0.05));
    sc.position.copy(this.toRig(hand));
    // held out, points toward you
    this.offerPose = {
      pos: new THREE.Vector3(0.01, -0.035, -0.46),
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, Math.PI - 0.75, 0.25)),
    };
    sc.quaternion.copy(this.offerPose.quat);
    this.scissorsFrom = sc.position.clone();
    this.rig.add(sc);
    this.scissors = sc;
    // (there's no refusing him: the shears are easy to touch, anywhere near them)
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 4), invisible());
    target.position.z = -0.03;
    sc.add(target);
    target.userData.entity = { name: 'shears', onTap: () => this.agree() };
    this.pickables.push(target);
    this.scissorsTarget = target;
  }

  setBlades(open) {
    const [a, b] = this.scissors.userData.blades;
    a.rotation.y = -open;
    b.rotation.y = open;
  }

  /** The player taps the shears: they hold out a hand. */
  agree() {
    if (this.phase !== 'offer' || this.t < 0.5) return;
    this.setPhase('snip');
    this.overlay.clear();
    this.pickables = [];
    sfx.tink(0.6);
    const hand = makePlayerHand();
    hand.scale.setScalar(0.75);
    this.rig.add(hand);
    this.hand = hand;
    // where it will stop, held out toward him, fingers spread a little
    // (from low down, wrist out of the bottom of the view, so you see the back of it)
    // turned inward so the fingers run across the view rather than straight away from it
    const pose = { pos: new THREE.Vector3(0.045, -0.085, -0.5), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.75, -0.15)) };
    this.handPose = pose;
    this.handFrom = new THREE.Vector3(0.14, -0.36, -0.3);
    hand.position.copy(pose.pos);
    hand.quaternion.copy(pose.quat);
    // which finger the shears take (never the pointer: you still need it)
    const which = this.round === 5 ? 0 : this.round === 4 ? tuning.merchant.fourthFinger : this.round === 3 ? tuning.merchant.thirdFinger : this.round === 2 ? tuning.merchant.secondFinger : tuning.merchant.snipFinger;
    const finger = hand.userData.fingers[which === 0 ? 0 : Math.max(1, Math.min(4, which))]; // (0: the pointer, the very last)
    this.finger = finger;
    this.which = which;
    // the fingers he has had already are gone from it
    // (the last time, all the rest are gone, whatever was taken before)
    for (const gone of this.round === 5 ? [1, 2, 3, 4] : (this.s.fingersCut ?? [])) {
      const f = hand.userData.fingers[gone];
      if (!f || f === finger) continue;
      f.tip.visible = false;
      const healed = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 4), new THREE.MeshLambertMaterial({ color: 0xb07060 }));
      healed.position.z = f.root.children[0].position.z * 2;
      f.root.add(healed);
    }
    this.s.camera.updateMatrixWorld(true);
    const along = new THREE.Vector3(0, 0, -1).applyQuaternion(pose.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.quat);
    const cut = this.rig.worldToLocal(finger.tip.getWorldPosition(new THREE.Vector3())).addScaledVector(along, 0.006);
    // the shears stand over the finger, blades down either side of it, opening across it
    const quat = pose.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    this.snipPose = { pos: cut.clone().addScaledVector(up, 0.03), quat };
    this.hoverPose = { pos: cut.clone().addScaledVector(up, 0.11), quat };
    this.scissorsFrom = this.scissors.position.clone();
    this.scissorsQuatFrom = this.scissors.quaternion.clone();
    hand.position.copy(this.handFrom);
    this.backdrop.visible = true;
  }

  /** Snip. */
  cut() {
    this.snipped = true;
    sfx.snip();
    sfx.buzz(60);
    this.setBlades(-0.04);
    // the end of the finger comes away and drops out of sight
    const tip = this.finger.tip;
    this.rig.attach(tip);
    this.tip = { mesh: tip, vel: new THREE.Vector3(-0.03, 0.04, 0.01), spin: new THREE.Vector3(5, 1, 7) };
    // and a few drops
    this.drops = [];
    const at = this.rig.worldToLocal(this.finger.root.localToWorld(new THREE.Vector3(0, 0, this.finger.root.children[0].position.z * 2)));
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.002 + Math.random() * 0.002, 4, 3), new THREE.MeshBasicMaterial({ color: 0x7a0806 }));
      d.position.copy(at);
      this.rig.add(d);
      this.drops.push({ mesh: d, vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, Math.random() * 0.05, (Math.random() - 0.5) * 0.03) });
    }
    // a bead of blood on what's left; no more than that
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 4), new THREE.MeshLambertMaterial({ color: 0x8a0a06 }));
    bead.position.z = this.finger.root.children[0].position.z * 2; // the end of what's left
    this.finger.root.add(bead);
    this.bead = bead;
    this.s.fingersLost = (this.s.fingersLost ?? 0) + 1;
    (this.s.fingersCut ??= []).push(this.which);
    // the very last: a deep, echoing thud of finality
    if (this.round === 5) this.s.afterDelay?.(0.15, () => sfx.finality());
  }

  /** The hand and the shears are gone: the bargain is made. */
  afterSnip() {
    this.hand.removeFromParent();
    this.scissors.removeFromParent();
    this.tip?.mesh.removeFromParent();
    for (const d of this.drops ?? []) d.mesh.removeFromParent();
    this.drops = [];
    this.hand = this.scissors = this.tip = null;
    this.backdrop.visible = false;
    // the stump bleeds a while, like a pricked finger
    this.s.bleedUntil = this.s.time + tuning.blood.bleedSec;
    this.setPhase('deal');
    // the last time: no wares; he goes
    if (this.round === 5) return this.say(MERCHANT_LAST, () => this.leave());
    sfx.chuckle();
    this.say(this.round === 3 ? MERCHANT_DEAL_3 : MERCHANT_DEAL, () => this.showWares());
  }

  showWares() {
    this.setPhase('wares');
    passiveLine(this.overlay, MERCHANT_DEAL[1]);
    const dist = 0.62;
    const hw = this.halfWidth(dist);
    // a scrap of dark cloth to lay them out on
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(hw * 2.1, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x3a1a14, side: THREE.DoubleSide }),
    );
    cloth.rotation.x = -1.15;
    cloth.position.set(0, -0.06, -dist);
    this.rig.add(cloth);
    this.cloth = cloth;
    const laid = this.round === 4 ? WARES_4 : this.round === 3 ? WARES_3 : this.round === 2 ? WARES_2 : drawWares();
    const gap = hw * (laid.length > 3 ? 0.46 : 0.64); // (four closer together, to fit the cloth)
    this.wares = laid.map((w, i) => {
      const holder = new THREE.Group();
      const x = (i - (laid.length - 1) / 2) * gap;
      holder.userData.home = new THREE.Vector3(x, -0.035, -dist);
      holder.position.set(x, -0.4, -dist);
      const obj = w.make();
      obj.scale.setScalar(w.scale);
      obj.position.y = w.y;
      if (w.turn) obj.rotation.z = 0.9; // the shovel, propped up so it fits
      if (w.tilt) obj.rotation.x = 0.9; // the book, tipped up toward you
      if (w.lean) obj.rotation.z = -0.35; // the sceptre, leant over a little
      holder.add(obj);
      const target = new THREE.Mesh(new THREE.SphereGeometry(Math.min(hw * 0.3, gap * 0.48), 6, 4), invisible());
      holder.add(target);
      target.userData.entity = { name: w.kind, onTap: () => this.choose(w.kind) };
      this.pickables.push(target);
      this.rig.add(holder);
      return { ...w, holder, obj, i };
    });
    this.reach = 0.6;
  }

  choose(kind) {
    if (this.phase !== 'wares' || this.t < 0.6) return;
    this.choice = kind;
    this.setPhase('take');
    this.pickables = [];
    this.overlay.clear();
    (kind === 'bell' ? sfx.bell : sfx.tink)(0.5);
  }

  // ---------------------------------------------------------------- the insult

  /** Poked in the face instead: no bargain. */
  poked() {
    if (this.phase !== 'offer') return;
    // there's no sending him away: he swears, and waits on the shears (5.7b)
    {
      const keep = this.pickables;
      this.setPhase('swear');
      this.pickables = [];
      this.flinch = 1;
      sfx.hiss();
      sfx.buzz(30);
      // (one of his oaths, at random: not the same twice running)
      const pool = MERCHANT_SWEARS.filter((l) => l !== this.lastSwear);
      this.lastSwear = pool[Math.floor(Math.random() * pool.length)];
      this.say([this.lastSwear], () => {
        this.setPhase('offer');
        this.flinch = 0.3;
        this.pickables = keep;
        passiveLine(this.overlay, this.round === 5 ? MERCHANT_GREETING_LAST[4] : MERCHANT_GREETING[5]);
      });
      return;
    }
    this.setPhase('flinch');
    this.overlay.clear();
    this.pickables = [];
    this.flinch = 1;
    sfx.hiss();
    sfx.buzz(30);
    this.scissorsFrom = this.scissors.position.clone();
  }

  leave() {
    this.setPhase('leave');
    this.blocking = false;
    this.overlay.clear();
    for (const w of this.wares ?? []) w.holder.removeFromParent();
    this.cloth?.removeFromParent();
    this.scissors?.removeFromParent();
    this.onDone?.(this.choice);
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
    }
    if (this.box?.done) this.box = null;

    const m = this.mesh;
    const t = this.t;
    switch (this.phase) {
      case 'arrive':
        m.position.z = Math.min(this.stopZ, m.position.z + realDt * 1.3);
        if (m.position.z >= this.stopZ) {
          this.setPhase('talk');
          this.say(this.round === 5 ? MERCHANT_GREETING_LAST : this.round === 4 ? MERCHANT_GREETING_4 : this.round === 3 ? MERCHANT_GREETING_3 : this.round === 2 ? MERCHANT_GREETING_2 : MERCHANT_GREETING.slice(0, 5), () => this.offer());
        }
        break;
      case 'offer': {
        // the shears come from his hand to just in front of you, and snick open and shut
        this.reach = Math.min(1, this.reach + realDt * 2);
        const k = span(t, 0, 0.9);
        this.scissors.position.lerpVectors(this.scissorsFrom, this.offerPose.pos, k);
        this.scissors.position.y += Math.sin(this.clock * 1.7) * 0.004 * k;
        const open = 0.32 + 0.14 * Math.sin(this.clock * 2.2);
        this.setBlades(open);
        if (Math.sin(this.clock * 2.2) < -0.98 && this.clock - (this.lastSnick ?? 0) > 1) {
          this.lastSnick = this.clock;
          sfx.tink(0.15);
        }
        break;
      }
      case 'snip': {
        const bd = this.backdrop.material;
        bd.opacity = span(t, 0, 0.5) * (1 - span(t, 3.0, 3.5));
        const sc = this.scissors;
        // the shears turn and hover over the finger, then come down on it
        if (t < 1.1) {
          const k = span(t, 0, 0.7);
          sc.position.lerpVectors(this.scissorsFrom, this.hoverPose.pos, k);
          sc.quaternion.slerpQuaternions(this.scissorsQuatFrom, this.hoverPose.quat, k);
          this.setBlades(0.32 + 0.16 * k);
        } else if (!this.snipped) {
          const k = span(t, 1.15, 1.6);
          sc.position.lerpVectors(this.hoverPose.pos, this.snipPose.pos, k);
          sc.quaternion.copy(this.snipPose.quat);
          if (t > 1.85) this.cut();
        } else {
          // closed, a beat, then away
          const k = span(t, 2.4, 3.1);
          sc.position.copy(this.snipPose.pos).add(new THREE.Vector3(0, 0.25 * k, -0.1 * k));
        }
        // the hand reaches out, trembling as the blades close in
        const h = this.hand;
        const reach = span(t, 0.3, 1.1) * (1 - span(t, 2.5, 3.2));
        h.position.lerpVectors(this.handFrom, this.handPose.pos, reach);
        const fear = span(t, 1.1, 1.8) * (this.snipped ? 2.5 * Math.max(0, 1 - (t - 1.85)) + 0.4 : 1);
        h.position.x += Math.sin(this.clock * 47) * 0.0012 * fear;
        h.position.y += Math.sin(this.clock * 39) * 0.0010 * fear;
        if (this.snipped) h.position.z += 0.02 * span(t, 1.85, 1.95) * (1 - span(t, 1.95, 2.4)); // flinches back
        if (this.tip) {
          const tip = this.tip;
          tip.vel.y -= 0.6 * realDt;
          tip.mesh.position.addScaledVector(tip.vel, realDt);
          tip.mesh.rotation.x += tip.spin.x * realDt;
          tip.mesh.rotation.z += tip.spin.z * realDt;
        }
        for (const d of this.drops ?? []) {
          d.vel.y -= 0.5 * realDt;
          d.mesh.position.addScaledVector(d.vel, realDt);
        }
        if (t > 3.5) this.afterSnip();
        break;
      }
      case 'wares':
        for (const w of this.wares) {
          const k = span(t, w.i * 0.15, 0.6 + w.i * 0.15);
          const home = w.holder.userData.home;
          w.holder.position.set(home.x, -0.4 + (home.y + 0.4) * k + Math.sin(this.clock * 1.3 + w.i) * 0.003, home.z);
          w.obj.rotation.y += realDt * 0.5;
          if (w.obj.userData.flame) w.obj.userData.flame.scale.y = 0.85 + 0.2 * Math.sin(this.clock * 13 + w.i);
        }
        break;
      case 'take': {
        // yours drops down into your hand; the rest go back under his wrappings
        const k = span(t, 0, 0.7);
        for (const w of this.wares) {
          const home = w.holder.userData.home;
          if (w.kind === this.choice) w.holder.position.set(home.x * (1 - k), home.y - 0.35 * k * k, home.z + 0.15 * k);
          else w.holder.position.set(home.x, home.y + 0.05 * k, home.z - 1.2 * k);
        }
        this.cloth.position.z = -0.62 - 1.2 * span(t, 0.2, 0.9);
        if (t > 0.9 && !this.box) {
          this.setPhase('farewell');
          this.reach = 0;
          for (const w of this.wares) w.holder.removeFromParent();
          this.cloth.removeFromParent();
          this.wares = [];
          this.say(MERCHANT_FAREWELL, () => this.leave());
        }
        break;
      }
      case 'flinch': {
        // he jerks back from your finger, snatching the shears away
        const k = span(t, 0, 0.5);
        this.scissors.position.lerpVectors(this.scissorsFrom, new THREE.Vector3(0.05, 0.1, -1.6), k);
        this.reach = Math.max(0, 1 - k * 2);
        if (t > 0.9) {
          this.scissors.removeFromParent();
          this.scissors = null;
          this.setPhase('curse');
          this.say(this.round === 3 ? MERCHANT_CURSE_3 : MERCHANT_CURSE, () => this.leave());
        }
        break;
      }
      case 'curse':
        this.flinch = Math.max(0.5, this.flinch - realDt);
        break;
      case 'swear':
        this.flinch = Math.max(0.3, this.flinch - realDt * 2);
        break;
      case 'leave':
        // he turns his back and goes into the dark
        m.rotation.y = Math.min(Math.PI, m.rotation.y + realDt * 3);
        if (m.rotation.y > 2) m.position.z -= realDt * 1.1;
        this.flinch = Math.max(0, this.flinch - realDt);
        if (m.position.z < -7.5) this.dispose();
        break;
    }
    // stopped, he turns to face the view (it may have swung round him: Session.frameVisitor)
    if (this.phase !== 'arrive' && this.phase !== 'leave') m.rotation.y += ((this.faceYaw ?? 0) - m.rotation.y) * Math.min(1, realDt * 3);
    this.animate(realDt);
  }

  /** His body: the shuffle, the breathing, the jaw, the arms, a flinch. */
  animate(dt) {
    const { body, head, jaw, eyes, arms, tails } = this.parts;
    const c = this.clock;
    const walking = (this.phase === 'arrive' && this.t > 0) || (this.phase === 'leave' && this.mesh.rotation.y > 2);
    body.position.y = walking ? Math.abs(Math.sin(c * 5)) * 0.03 : Math.sin(c * 1.6) * 0.006;
    body.rotation.z = walking ? Math.sin(c * 5) * 0.05 : Math.sin(c * 0.8) * 0.02;
    body.rotation.x = 0.18 - 0.25 * this.flinch;
    body.position.z = -0.1 * this.flinch;
    head.rotation.x = -0.45 * this.flinch + Math.sin(c * 0.9) * 0.04;
    head.rotation.z = Math.sin(c * 0.7) * 0.12 + (this.phase === 'curse' ? Math.sin(c * 18) * 0.06 : 0);
    // the jaw works while he talks
    this.talk = Math.max(0, this.talk - dt);
    jaw.position.y = -0.06 - (this.talk > 0 ? Math.abs(Math.sin(c * 13)) * 0.014 : 0) - 0.012 * this.flinch;
    for (const e of eyes) e.scale.setScalar(1 + 0.15 * Math.sin(c * 9 + e.position.x * 50) + 0.6 * this.flinch);
    // arms: hanging forward; the right one reaches out with the shears
    for (const [i, arm] of arms.entries()) {
      const out = i === 1 ? this.reach : this.reach * 0.6;
      const swing = walking ? Math.sin(c * 5 + i * Math.PI) * 0.25 : 0;
      arm.shoulder.rotation.x = -0.5 - 0.8 * out + swing;
      arm.elbow.rotation.x = -0.6 + 0.45 * out;
    }
    for (const [i, tail] of tails.entries()) tail.rotation.z = Math.sin(c * 2.1 + i * 1.7) * 0.25;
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
