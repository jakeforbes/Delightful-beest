// The fruit merchant. See 5.6e (the fruit merchant) in docs/design.md.
//
// Once there are coins enough in the purse, now and then we cut to a close-up, like the minstrel's:
// a great owl out of the Garden of Earthly Delights, sitting on a nest of pale human legs, comes
// shuffling in on them. He cries his wares and holds out two hands from under him: in one a single
// red fruit, in the other a basket of five, and on each wrist hangs a little board with hollows in
// it, one or three: the price, in coins. Drag coins from the purse into a hand: when its hollows
// are filled, the fruit is yours (and he fills that hand again). Tap anywhere else, or his face,
// and he's done: what you've bought is set down in the box (coins paid toward a sale not made come
// back). With the purse empty he goes by himself.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { makeOwlMerchant, makeCoin, makeFruitBasket, makeApple, makeStrawberry, makeCherries } from './models.js';
import { FRUITS } from './fruit.js';
import { flyCoin, CoinHint } from './payhint.js';
import { FRUITERER_GREETING } from '../stages/text.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

/** A little model of a red fruit, to hold (as it'll look in the world). */
function fruitModel(kind) {
  const seed = Math.floor(Math.random() * 1e6);
  if (kind === 'apple') {
    const m = makeApple();
    m.scale.setScalar(tuning.apple.size * 0.45);
    return m;
  }
  const m = kind === 'strawberry' ? makeStrawberry(seed) : makeCherries(seed);
  m.scale.setScalar((kind === 'strawberry' ? tuning.fruit.strawberrySize : tuning.fruit.cherriesSize) * 0.5);
  return m;
}

/** Five for the basket: a mix, at least one of each kind. */
function basketOfFive() {
  const out = [...FRUITS];
  while (out.length < tuning.fruiterer.many) out.push(pick(FRUITS));
  return out.sort(() => Math.random() - 0.5);
}

export class FruitVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ onDone:(bought:string[])=>void }} opts
   */
  constructor(session, overlay, { onDone }) {
    this.s = session;
    this.overlay = overlay;
    this.onDone = onDone;
    // (the way to pay, shown now and then till something's paid: a ghost coin into the one fruit's hand)
    this.hint = new CoinHint(session, () => (this.phase === 'choose' && this.purse && !this.dragging && !this.flying && this.s.purse > 0 && !this.paidAny ? { purse: this.purse, hand: this.stands[0].hand } : null));
    this.blocking = true; // the world holds still; only he takes touches
    this.pickables = [];
    this.phase = 'enter';
    this.t = 0;
    this.clock = 0;
    this.offer = 0;
    this.bought = [];
    this.blink = 0;
    this.blinkIn = 2;
    this.swivel = 0;
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: 0x050604, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.backdrop.position.z = -1.3;
    this.backdrop.renderOrder = -1;
    this.rig.add(this.backdrop);
    // a soft green-gold light, as in the Garden, from the front and above; a cool rim behind
    const lamp = new THREE.PointLight(0xf0d8a0, 2.6, 3.2, 1);
    lamp.position.set(0.2, 0.35, -0.7);
    this.rig.add(lamp);
    this.lamp = lamp;
    const rim = new THREE.PointLight(0x80b0a0, 1.4, 2.4, 1);
    rim.position.set(-0.4, 0.5, -2.0);
    this.rig.add(rim);
    // him, facing you
    const m = makeOwlMerchant(Math.floor(Math.random() * 1000));
    m.scale.setScalar(tuning.fruiterer.size);
    m.position.set(0.6, tuning.fruiterer.at[1], tuning.fruiterer.at[2]);
    this.rig.add(m);
    this.m = m;
    this.parts = m.userData;
    // his wares: one fruit in the left hand, a basket of five in the right; a price board on each
    const cfg = tuning.fruiterer;
    this.stands = [
      { price: cfg.oneFor, arm: this.parts.offer[0] },
      { price: cfg.manyFor, arm: this.parts.offer[1] },
    ];
    for (const [i, st] of this.stands.entries()) {
      st.hand = st.arm.userData.hand;
      st.paid = 0;
      st.coins = [];
      st.goods = new THREE.Group();
      st.goods.position.set(0, 0.03, 0.045);
      st.hand.add(st.goods);
      // the board: a little plank hanging from the wrist, with a hollow for each coin
      const board = new THREE.Group();
      board.position.set(0, -0.045, 0.02);
      board.rotation.x = -0.25;
      st.hand.add(board);
      const w = 0.035 * st.price + 0.012;
      board.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.042, 0.008), new THREE.MeshLambertMaterial({ color: 0x7a5230 })));
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.03, 3), new THREE.MeshLambertMaterial({ color: 0x3a2a18 }));
      cord.position.y = 0.032;
      board.add(cord);
      st.hollows = [];
      for (let k = 0; k < st.price; k++) {
        const h = new THREE.Mesh(new THREE.CircleGeometry(0.013, 10), new THREE.MeshBasicMaterial({ color: 0x1a0e06 }));
        h.position.set(-w / 2 + 0.006 + 0.0175 + k * 0.035, 0, 0.0045);
        board.add(h);
        st.hollows.push(h);
      }
      st.board = board;
      // a big, invisible target round the hand and what's in it
      const target = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), invisible());
      target.position.set(0, 0.02, 0.04);
      st.hand.add(target);
      target.userData.entity = { name: i ? 'the basket' : 'the fruit', pickPriority: true, onTap: () => this.handTapped(st) };
      st.target = target;
      this.stock(st);
    }
    const faceTarget = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), invisible());
    this.parts.head.add(faceTarget);
    faceTarget.userData.entity = { name: 'fruit merchant', onTap: () => this.done(true) };
    this.faceTarget = faceTarget;
    this.purse = null;
    sfx.hoot(1, 0.7);
  }

  /** Fill a hand again: a fruit, or a basket of five. */
  stock(st) {
    st.goods.clear();
    if (st.price === tuning.fruiterer.oneFor) {
      st.kinds = [pick(FRUITS)];
      const f = fruitModel(st.kinds[0]);
      f.position.y = 0.02;
      st.goods.add(f);
    } else {
      st.kinds = basketOfFive();
      const basket = makeFruitBasket();
      basket.scale.setScalar(0.9);
      st.goods.add(basket);
      for (const [k, kind] of st.kinds.entries()) {
        const f = fruitModel(kind);
        f.scale.multiplyScalar(0.85);
        const a = (k / st.kinds.length) * Math.PI * 2;
        f.position.set(Math.cos(a) * 0.024 * (k ? 1 : 0), 0.012 + (k ? 0 : 0.022), Math.sin(a) * 0.024 * (k ? 1 : 0));
        basket.userData.bed.add(f);
      }
    }
    st.goods.scale.setScalar(0.001);
    st.grow = 0;
  }

  setPhase(p) {
    this.phase = p;
    this.t = 0;
  }

  say(lines, onDone) {
    this.box = new TextBox(this.overlay, lines, { hold: tuning.cutscene.lineHoldSec, onDone });
    this.lastLine = -1;
  }

  // ---------------------------------------------------------------- the purse

  /** The purse, at the bottom left above the words, its coins lying on it to be dragged out. */
  showPurse() {
    const cam = this.s.camera;
    const z = -0.6;
    const halfH = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -z;
    const halfW = halfH * cam.aspect;
    const g = new THREE.Group();
    g.scale.setScalar(0.8);
    g.position.set(-halfW * 0.08, -halfH * 0.36, z); // (low in the middle, between his hands)
    this.rig.add(g);
    const leather = new THREE.MeshLambertMaterial({ color: 0x6a4428 });
    const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.045, 9, 6), leather);
    pouch.scale.set(1, 0.85, 0.7);
    g.add(pouch);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 10), new THREE.MeshLambertMaterial({ color: 0x4a2e18 }));
    mouth.rotation.x = Math.PI / 2 - 0.5;
    mouth.position.y = 0.032;
    g.add(mouth);
    this.purse = g;
    this.purseCoins = [];
    this.layCoins();
  }

  /** The coins on the purse: as many as are in it (up to eight shown). */
  layCoins() {
    for (const c of this.purseCoins) c.mesh.removeFromParent();
    this.purseCoins = [];
    const n = this.s.purse ?? 0;
    for (let i = 0; i < Math.min(n, 8); i++) {
      const c = makeCoin(i + 1);
      c.scale.setScalar(1.6);
      c.rotation.x = Math.PI / 2 - 0.4; // (tipped up toward you)
      c.position.set(-0.03 + (i % 4) * 0.016, 0.045 + Math.floor(i / 4) * 0.03 + (i % 4) * 0.004, 0.02);
      this.purse.add(c);
      const target = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), invisible());
      c.add(target);
      const coin = {
        name: 'coin',
        mesh: c,
        home: c.position.clone(),
        holdToPick: false,
        pickPriority: true,
        onTap: () => this.tapPay(coin, this.stands[0]), // (a tap: it flies into the one fruit's hand)
        onDragStart: () => {
          sfx.clink();
          this.dragging = coin;
          this.hint.poke();
        },
        onDragMove: (e) => this.dragCoin(coin, e),
        onDragEnd: () => this.dropCoin(coin),
      };
      c.traverse((o) => (o.userData.entity = coin));
      this.purseCoins.push(coin);
    }
    this.pickables = [this.faceTarget, ...this.stands.map((st) => st.target), ...this.purseCoins.map((c) => c.mesh)];
  }

  /** The coin follows the finger, in the purse's plane. */
  dragCoin(coin, e) {
    const cam = this.s.camera;
    const z = this.purse.position.z;
    const halfH = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -z;
    const p = new THREE.Vector3(e.ndc.x * halfH * cam.aspect, e.ndc.y * halfH, z);
    coin.mesh.position.copy(this.purse.worldToLocal(this.rig.localToWorld(p)));
  }

  /** Let go: in (or near) one of his hands, it's paid toward that; anywhere else, back it goes. */
  dropCoin(coin) {
    this.dragging = null;
    // hardly moved: a tap (it flies into the one fruit's hand)
    if (coin.mesh.position.distanceTo(coin.home) < 0.012) return this.tapPay(coin, this.stands[0]);
    const cam = this.s.camera;
    const a = coin.mesh.getWorldPosition(new THREE.Vector3()).project(cam);
    let best = null;
    let bestD = tuning.fruiterer.handReach;
    for (const st of this.stands) {
      const b = st.hand.getWorldPosition(new THREE.Vector3()).project(cam);
      // (the distance in screen heights: NDC runs −1 … 1 across each)
      const d = Math.hypot((a.x - b.x) * cam.aspect, a.y - b.y) / 2;
      if (d < bestD) {
        best = st;
        bestD = d;
      }
    }
    if (this.phase === 'choose' && best) return this.pay(coin, best);
    const from = coin.mesh.position.clone();
    let t = 0;
    this.s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.25);
      coin.mesh.position.lerpVectors(from, coin.home, t);
      return t < 1;
    });
    sfx.clink();
  }

  /** A coin into a hand: it drops into the next hollow on the board. All filled: sold. */
  pay(coin, st) {
    const s = this.s;
    s.purse = Math.max(0, (s.purse ?? 0) - 1);
    this.paidAny = true;
    coin.mesh.removeFromParent();
    const c = makeCoin(9 + st.paid);
    c.scale.setScalar(1.6);
    c.rotation.x = Math.PI / 2;
    c.position.copy(st.hollows[st.paid].position).setZ(0.007);
    st.board.add(c);
    st.coins.push(c);
    st.paid++;
    sfx.clink();
    this.nod = 1;
    if (st.paid >= st.price) this.sell(st);
    this.layCoins();
    // nothing left to pay with, and nothing half paid for: he's done
    if (!(s.purse > 0) && this.stands.every((x) => x.paid === 0)) this.setPhase('sold out');
  }

  /** Sold: the coins swept off the board, the fruit handed over (to be set down in the box). */
  sell(st) {
    this.bought.push(...st.kinds);
    for (const c of st.coins) c.removeFromParent();
    st.coins = [];
    st.paid = 0;
    sfx.hootHoot(0.8);
    this.s.afterDelay?.(0.25, () => sfx.chime(0.4));
    this.happy = 1.2;
    this.stock(st);
  }

  /** A tap on a hand (the fruit in it): he holds it up a little, and a coin flies from the purse into it. */
  handTapped(st) {
    if (this.phase !== 'choose') return;
    st.lift = 1;
    sfx.hoot(1, 0.35);
    const coin = this.purseCoins?.[this.purseCoins.length - 1];
    if (this.s.purse > 0 && coin) this.tapPay(coin, st);
  }

  /** A coin flown from the purse into a hand: paid toward that (one at a time). */
  tapPay(coin, st) {
    if (this.phase !== 'choose' || this.flying || this.dragging) return;
    this.hint.poke();
    sfx.clink();
    if (flyCoin(this.s, this.purse, coin, st.hand, () => {
      this.flying = false;
      this.pay(coin, st);
    })) this.flying = true;
  }

  /** A tap anywhere but the purse and his hands, while he waits: that's all. */
  onTapAt(ndc, hit) {
    if (this.phase !== 'choose' || this.t < 0.4) return false;
    if (hit?.entity) return false; // (a coin, a hand, his face: theirs to hear)
    this.done();
    return true;
  }

  /** That's all: coins half paid come back; he hoots (pleased, if you bought), and goes. */
  done(poked = false) {
    if (this.phase !== 'choose') return;
    const s = this.s;
    for (const st of this.stands) {
      s.purse = (s.purse ?? 0) + st.paid;
      for (const c of st.coins) c.removeFromParent();
      st.coins = [];
      st.paid = 0;
    }
    if (poked) this.ruffle = 1;
    this.setPhase('bye');
  }

  hidePurse() {
    this.purse?.removeFromParent();
    this.purse = null;
  }

  // ---------------------------------------------------------------- per frame

  update(realDt, dt) {
    const cfg = tuning.fruiterer;
    this.t += realDt;
    this.hint.update(realDt);
    this.clock += realDt;
    this.box?.update(dt);
    if (this.box && this.box.index !== this.lastLine) {
      this.lastLine = this.box.index;
      sfx.hoot(1, 0.5);
      this.talk = 0.8;
      if (this.box.index === 2) this.handsOut = true; // "Ye wol bye, yis?": out come his hands
    }
    if (this.box?.done) this.box = null;
    const t = this.t;
    const bd = this.backdrop.material;
    switch (this.phase) {
      case 'enter': {
        // he shuffles in from the side on his many legs
        bd.opacity = Math.min(1, t / 0.6);
        const k = Math.min(1, t / cfg.walkInSec);
        this.m.position.x = 0.6 * (1 - k * (2 - k));
        this.walking = k < 1;
        if (k >= 1 && t > cfg.walkInSec + 0.3) {
          this.setPhase('greet');
          this.say(FRUITERER_GREETING, () => {
            this.setPhase('choose');
            passiveLine(this.overlay, FRUITERER_GREETING[2]);
            this.showPurse();
          });
        }
        break;
      }
      case 'sold out':
        if (t > 1.4) this.setPhase('bye');
        break;
      case 'bye':
        // a hoot (two, glad, if you bought), and he turns and shuffles off
        if (!this.said) {
          this.said = true;
          this.overlay.clear();
          this.pickables = [];
          this.hidePurse();
          this.handsOut = false;
          sfx.hoot(this.bought.length ? 2 : 1, this.bought.length ? 0.8 : 0.5);
        }
        if (t > 1.0) {
          const k = Math.min(1, (t - 1.0) / cfg.walkInSec);
          this.m.position.x = -0.7 * k * k;
          this.walking = true;
          bd.opacity = Math.max(0, 1 - (t - 1.0 - cfg.walkInSec * 0.6) / 0.6);
        }
        if (t > 1.0 + cfg.walkInSec * 0.8 && this.blocking) {
          this.blocking = false;
          this.onDone?.(this.bought);
        }
        if (t > 1.2 + cfg.walkInSec) this.dispose();
        break;
    }
    this.animate(realDt);
    this.lamp.intensity = 2.5 + 0.2 * Math.sin(this.clock * 1.7);
  }

  animate(dt) {
    const p = this.parts;
    const c = this.clock;
    const ease = (cur, goal, k = 6) => cur + (goal - cur) * Math.min(1, dt * k);
    // the legs: shuffling while he walks, shifting now and then while he stands
    for (const leg of p.legs) {
      const ph = leg.userData.phase;
      const step = this.walking ? Math.sin(c * 11 + ph) * 0.22 : Math.sin(c * 1.3 + ph) * 0.03;
      leg.rotation.x = ease(leg.rotation.x, step, 10);
      leg.rotation.z = ease(leg.rotation.z, this.walking ? Math.cos(c * 11 + ph) * 0.1 : 0, 10);
    }
    p.body.position.y = ease(p.body.position.y, 0.44 + (this.walking ? Math.abs(Math.sin(c * 11)) * 0.02 : Math.sin(c * 1.6) * 0.006), 10);
    // the body: a little rock as he goes; puffed up, ruffled, when poked; a bob when pleased
    this.ruffle = Math.max(0, (this.ruffle ?? 0) - dt * 1.2);
    this.happy = Math.max(0, (this.happy ?? 0) - dt);
    p.body.rotation.z = ease(p.body.rotation.z, this.walking ? Math.sin(c * 5.5) * 0.06 : Math.sin(c * 40) * 0.04 * this.ruffle);
    p.body.scale.setScalar(1 + 0.06 * this.ruffle);
    // the head: owls turn their heads, not their eyes. Toward the purse while you choose, back to
    // you; a slow swivel round as he leaves; a nod at a coin
    this.nod = Math.max(0, (this.nod ?? 0) - dt * 2.5);
    this.talk = Math.max(0, (this.talk ?? 0) - dt);
    const look = this.phase === 'choose' ? (this.dragging ? 0.35 : 0.15 * Math.sin(c * 0.7)) : this.phase === 'bye' && this.t > 0.6 ? -1.2 : 0;
    p.head.rotation.y = ease(p.head.rotation.y, look, 3);
    p.head.rotation.x = ease(p.head.rotation.x, 0.2 * Math.sin(Math.PI * this.nod) + (this.talk > 0 ? Math.sin(c * 9) * 0.05 : 0) - 0.12 * this.happy * Math.abs(Math.sin(c * 12)), 8);
    p.head.rotation.z = ease(p.head.rotation.z, this.phase === 'choose' ? 0.18 * Math.sin(c * 0.9) : 0, 3); // (that tilt)
    // blinking: now and then, slow
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkIn = 2 + Math.random() * 3;
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 3);
    const shut = Math.sin(Math.PI * this.blink);
    // (heavy-lidded at rest, knowing; rolling right down in a blink)
    for (const lid of p.lids) lid.rotation.x = 0.12 + shut * (Math.PI / 2 - 0.12);
    // the hands: out, offering, once he asks; one held up a little when tapped
    this.offer = ease(this.offer, this.handsOut ? 1 : 0, 3);
    for (const [i, st] of this.stands.entries()) {
      st.lift = Math.max(0, (st.lift ?? 0) - dt * 2);
      const side = i ? 1 : -1;
      st.arm.rotation.x = ease(st.arm.rotation.x, -0.5 * (1 - this.offer) - 0.25 * st.lift, 6);
      st.arm.rotation.y = ease(st.arm.rotation.y, side * 0.15 * (1 - this.offer), 6);
      st.grow = Math.min(1, (st.grow ?? 1) + dt * 3);
      st.goods.scale.setScalar(Math.max(0.001, st.grow * this.offer));
      st.board.visible = this.offer > 0.3;
      st.board.rotation.z = Math.sin(c * 2 + i) * 0.05 + Math.sin(c * 12) * 0.1 * st.lift;
    }
    // the side arms: gesturing, as he cries his wares
    for (const [i, a] of p.sideArms.entries()) {
      const side = i ? 1 : -1;
      const wave = this.phase === 'greet' ? Math.sin(c * 3 + i * 1.5) * 0.35 : Math.sin(c * 0.8 + i) * 0.08;
      a.rotation.z = ease(a.rotation.z, side * (0.2 + wave + 0.6 * this.happy), 5);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.hint.drop();
    this.blocking = false;
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
