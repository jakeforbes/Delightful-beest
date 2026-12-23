// The dark, felt again (5.5e). The shadow hands are seldom seen, and the world's light keeps
// growing, so the dark pushes back:
//
// - **The dark hour:** every so often the light gutters (a flicker, a stir out in the dark), then
//   shrinks in to `night.shrink` of its reach for `night.hourSec`, a ring of great hands rising
//   at its edge, creeping in with it. Out past the shrunken edge is dark like any dark (5.5): keep
//   the beest near the middle, a candle, or in your hand. Then the light comes back, and they sink.
// - **Hands that take things:** food left near the edge of the light, or past it (fruit, a
//   mushroom, a bone…), or one of the dead wandering there, now and then is taken: a hand rises under it, closes, and
//   pulls it down, with a crunch.
// - **Signs:** now and then, quietly: fingers drumming on the outside of the box; a hand far out,
//   beckoning; nails scraping along the ground at the edge of the light.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeShadowHand, BOX } from './models.js';

const smooth = (k) => k * k * (3 - 2 * k);
const rand = ([a, b]) => a + Math.random() * (b - a);

export class Night {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.state = 'calm';
    this.t = 0;
    this.nextIn = tuning.night.firstAfterSec;
    this.snatchIn = rand(tuning.night.snatchEverySec);
    this.signIn = rand(tuning.night.signEverySec);
    this.hands = []; // the dark hour's ring
    this.busy = []; // a snatching hand, or a sign: { hand, update(dt) → keep? }
    s.dim = 1;
  }

  /** Out in the world, with the dark about it (not in a visit, not at the end of it). */
  get on() {
    const s = this.s;
    const b = s.beest;
    return !!b && ['idle', 'wobble', 'fallen', 'held'].includes(b.state) && !s.voided && !s.endOfWorld && !s.endgame?.active && !s.eden && !(s.visit && s.visit !== s.closeup);
  }

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.night;
    // what's going on goes on, whatever
    this.busy = this.busy.filter((x) => x.update(realDt));
    if (this.state !== 'calm') this.hour(realDt, gameDt);
    else if (this.on && s.canPan) {
      this.nextIn -= gameDt;
      if (this.nextIn <= 0) {
        this.state = 'warn';
        this.t = 0;
      }
    }
    if (!this.on) return;
    // hands that take things
    this.snatchIn -= gameDt * (this.state === 'hour' ? cfg.snatchInHour : 1);
    if (this.snatchIn <= 0) {
      this.snatchIn = rand(cfg.snatchEverySec);
      this.snatch();
    }
    // signs
    if (this.state === 'calm') {
      this.signIn -= gameDt;
      if (this.signIn <= 0) {
        this.signIn = rand(cfg.signEverySec);
        this.sign();
      }
    }
  }

  // ---------------------------------------------------------------- the dark hour

  hour(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.night;
    this.t += gameDt;
    if (this.state === 'warn') {
      // the light gutters: a flicker, a stir out in the dark
      s.dim = 1 - 0.08 * Math.max(0, Math.sin(this.t * 23) * Math.sin(this.t * 7.3));
      if (!this.warned) {
        this.warned = true;
        sfx.darkStir(0.5);
        s.afterDelay(1.2, () => sfx.darkStir(0.35));
      }
      if (this.t >= cfg.warnSec) {
        this.state = 'hour';
        this.t = 0;
        this.warned = false;
        this.ring();
        sfx.darkStir(0.9);
      }
      return;
    }
    if (this.state === 'hour') {
      const k = smooth(Math.min(1, this.t / cfg.closeSec));
      s.dim = 1 - (1 - cfg.shrink) * k;
      if (this.t >= cfg.hourSec) {
        this.state = 'lift';
        this.t = 0;
        sfx.sigh();
      }
    } else if (this.state === 'lift') {
      const k = smooth(Math.min(1, this.t / cfg.closeSec));
      s.dim = cfg.shrink + (1 - cfg.shrink) * k;
      if (this.t >= cfg.closeSec) {
        this.state = 'calm';
        s.dim = 1;
        this.nextIn = rand(cfg.everySec);
        for (const h of this.hands) h.mesh.removeFromParent();
        this.hands = [];
      }
    }
    // the ring of hands at the edge, creeping in with it (and sinking as it lifts)
    const edge = s.lightRadius * s.dim;
    const up = this.state === 'hour' ? Math.min(1, this.t / cfg.closeSec) : Math.max(0, 1 - this.t / cfg.closeSec);
    for (const h of this.hands) {
      const r = edge + cfg.ringPast;
      h.mesh.position.set(Math.cos(h.a) * r, -0.3 * h.size + 0.3 * h.size * smooth(up), Math.sin(h.a) * r);
      h.mesh.rotation.y = -h.a - Math.PI / 2;
      h.mesh.rotation.x = -(0.3 + 0.35 * up);
      const curl = 0.2 + 0.25 * Math.sin(this.t * 1.1 + h.phase);
      for (const finger of h.mesh.userData.fingers) finger.forEach((joint, k) => (joint.rotation.x = curl * (0.6 + 0.3 * k)));
    }
  }

  /** The great hands, round the edge of the light. */
  ring() {
    const s = this.s;
    const cfg = tuning.night;
    for (let i = 0; i < cfg.hands; i++) {
      const mesh = makeShadowHand(500 + i);
      const size = cfg.handSize * (0.8 + Math.random() * 0.4);
      mesh.scale.setScalar(size);
      s.scene.add(mesh);
      this.hands.push({ mesh, a: (i / cfg.hands) * Math.PI * 2 + Math.random() * 0.4, size, phase: Math.random() * 6 });
    }
  }

  // ---------------------------------------------------------------- hands that take things

  /** A loose thing near the edge, or past it, in no candle's light: a hand takes it. */
  snatch() {
    const s = this.s;
    const cfg = tuning.night;
    const edge = s.lightRadius * s.dim;
    const near = (p) => {
      const r = Math.hypot(p.x, p.z);
      return r > edge * cfg.snatchFrom && r < edge + cfg.snatchPast && !s.light?.candleLit(p) && !(Math.abs(p.x) < BOX.w / 2 && Math.abs(p.z) < BOX.d / 2);
    };
    const took = [];
    // (food only, of loose things: nothing another part of the world keeps track of, a ware, a tool, a coin)
    for (const f of s.foods) {
      if ((s.wares ?? []).includes(f) || f.ware || f.bagKind) continue;
      // (not a thing still hidden in the dark, waiting for a light to find it: that's the dark's own)
      if (f.gone || f.held || f.stowed || !f.body || f === s.beest || f.hiddenNow || f.pickable === false || !f.mesh?.visible || s.light?.hidden?.includes(f)) continue;
      const t = f.body.translation();
      if (near(t)) took.push({ ent: f, at: new THREE.Vector3(t.x, 0, t.z) });
    }
    for (const sk of s.horde?.list ?? []) {
      if (sk.state === 'grab' || sk.provision || sk.edenName || sk.parts?.hat) continue;
      if (near(sk.pos)) took.push({ sk, at: sk.pos.clone().setY(0) });
    }
    if (!took.length) return;
    const pick = took[Math.floor(Math.random() * took.length)];
    this.take(pick);
  }

  take({ ent, sk, at }) {
    const s = this.s;
    const mesh = makeShadowHand(700 + Math.floor(Math.random() * 99));
    const size = tuning.night.takeSize;
    mesh.scale.setScalar(size);
    const a = Math.atan2(at.z, at.x);
    mesh.position.set(at.x, -0.3 * size, at.z);
    mesh.rotation.y = -a - Math.PI / 2;
    s.scene.add(mesh);
    sfx.darkStir(0.45);
    // what it takes: out of the world, held in the hand
    let held = null;
    if (ent) {
      held = ent.mesh;
      s.vanishLoose(ent); // (not destroyed: something else may still keep it in a list of its own)
    } else if (sk) {
      held = sk.mesh;
      held.removeFromParent();
      s.horde.remove(sk);
    }
    if (held) {
      s.scene.add(held);
      held.position.copy(at);
    }
    let t = 0;
    const rise = 0.5;
    const close = 0.35;
    const sink = 0.7;
    this.busy.push({
      update: (dt) => {
        t += dt;
        const fingers = mesh.userData.fingers;
        if (t < rise) mesh.position.y = -0.3 * size + 0.3 * size * smooth(t / rise);
        else if (t < rise + close) {
          const k = (t - rise) / close;
          for (const finger of fingers) finger.forEach((j, n) => (j.rotation.x = 1.1 * k * (0.6 + 0.3 * n)));
        } else {
          const k = Math.min(1, (t - rise - close) / sink);
          mesh.position.y = -0.3 * size * smooth(k);
          if (held) held.position.y = mesh.position.y + 0.02 - 0.1 * k;
          if (!this.crunched && k > 0.6) {
            this.crunched = true;
            sfx.crunch();
          }
          if (k >= 1) {
            this.crunched = false;
            mesh.removeFromParent();
            held?.removeFromParent();
            return false;
          }
        }
        return true;
      },
    });
  }

  // ---------------------------------------------------------------- signs

  /** An angle round the box at which a point `r` out is on the screen (so a sign is seen), or null. */
  seenAt(r, y = 0.1) {
    const cam = this.s.camera;
    const v = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      v.set(Math.cos(a) * r, y, Math.sin(a) * r).project(cam);
      if (v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.75) return a;
    }
    return null;
  }

  sign() {
    const s = this.s;
    const kinds = ['beckon', 'scrape'];
    if (Object.values(s.walls ?? {}).some((w) => !w.fallen && !w.fall)) kinds.push('drum', 'drum');
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    this[kind]();
  }

  /** Fingers drumming on the outside of the box, over the top of a standing wall. */
  drum() {
    const s = this.s;
    const sides = Object.entries(s.walls ?? {}).filter(([, w]) => !w.fallen && !w.fall);
    if (!sides.length) return;
    const [side] = sides[Math.floor(Math.random() * sides.length)];
    // just outside that wall, fingertips up over its rim
    const out = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] }[side] ?? [0, -1];
    const at = new THREE.Vector3(out[0] * (BOX.w / 2 + 0.04) + (out[1] ? (Math.random() - 0.5) * 0.4 : 0), 0, out[1] * (BOX.d / 2 + 0.04) + (out[0] ? (Math.random() - 0.5) * 0.3 : 0));
    const mesh = makeShadowHand(900);
    const size = 0.9;
    mesh.scale.setScalar(size);
    const a = Math.atan2(at.z, at.x);
    mesh.rotation.y = -a - Math.PI / 2;
    mesh.rotation.x = -0.9;
    mesh.position.set(at.x, (BOX.h ?? 0.3) - 0.2, at.z);
    s.scene.add(mesh);
    let t = 0;
    let knocks = 0;
    this.busy.push({
      update: (dt) => {
        t += dt;
        const fingers = mesh.userData.fingers;
        fingers.forEach((f, i) => {
          const beat = Math.max(0, Math.sin(t * 14 - i * 0.9));
          f.forEach((j, n) => (j.rotation.x = 0.4 + 0.5 * beat * (0.6 + 0.3 * n)));
        });
        if (t > 0.3 + knocks * 0.16 && knocks < 8) {
          knocks++;
          sfx.knock(0.12 + 0.04 * (knocks % 4 === 0));
        }
        if (t > 2.2) {
          mesh.removeFromParent();
          return false;
        }
        return true;
      },
    });
  }

  /** A hand far out in the dark, beckoning, then gone. */
  beckon() {
    const s = this.s;
    const edge = s.lightRadius * s.dim;
    let r = edge + tuning.night.beckonPast;
    let a = this.seenAt(r, 0.15);
    if (a == null) {
      r = edge + 0.3;
      a = this.seenAt(r, 0.15);
    }
    if (a == null) return;
    const mesh = makeShadowHand(950);
    const size = tuning.night.handSize;
    mesh.scale.setScalar(size);
    mesh.position.set(Math.cos(a) * r, -0.3 * size, Math.sin(a) * r);
    mesh.rotation.y = -a - Math.PI / 2;
    s.scene.add(mesh);
    sfx.darkStir(0.25);
    let t = 0;
    this.busy.push({
      update: (dt) => {
        t += dt;
        const up = Math.min(1, t / 1.2) * Math.max(0, Math.min(1, (6 - t) / 1.2));
        mesh.position.y = -0.3 * size + 0.32 * size * smooth(up);
        // the forefinger curling, beckoning; the rest still
        const call = 0.15 + 0.9 * Math.max(0, Math.sin(t * 2.6));
        mesh.userData.fingers.forEach((f, i) => f.forEach((j, n) => (j.rotation.x = (i === 1 ? call : 0.5) * (0.6 + 0.3 * n))));
        if (t > 6) {
          mesh.removeFromParent();
          return false;
        }
        return true;
      },
    });
  }

  /** Nails scraping along the ground, at the edge of the light. */
  scrape() {
    const s = this.s;
    const edge = s.lightRadius * s.dim;
    const a0 = this.seenAt(edge + 0.08, 0.02);
    if (a0 == null) return;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const mesh = makeShadowHand(980);
    const size = tuning.night.handSize * 0.8;
    mesh.scale.setScalar(size);
    s.scene.add(mesh);
    sfx.grind(0.12);
    let t = 0;
    this.busy.push({
      update: (dt) => {
        t += dt;
        const a = a0 + dir * t * 0.12;
        const r = edge + 0.08;
        const up = Math.min(1, t / 0.6) * Math.max(0, Math.min(1, (3.5 - t) / 0.6));
        mesh.position.set(Math.cos(a) * r, -0.28 * size + 0.2 * size * up, Math.sin(a) * r);
        mesh.rotation.y = -a - Math.PI / 2;
        mesh.rotation.x = -1.1;
        mesh.userData.fingers.forEach((f) => f.forEach((j, n) => (j.rotation.x = (0.7 + 0.1 * Math.sin(t * 8)) * (0.6 + 0.3 * n))));
        if (Math.random() < dt * 1.5) sfx.grind(0.08);
        if (t > 3.5) {
          mesh.removeFromParent();
          return false;
        }
        return true;
      },
    });
  }

  meters() {
    if (this.state !== 'calm') return { night: `dark hour: ${this.state} ${this.t.toFixed(0)}s, light ×${this.s.dim.toFixed(2)}` };
    return { night: `dark hour in ${Math.max(0, this.nextIn).toFixed(0)}s, a sign in ${Math.max(0, this.signIn).toFixed(0)}s` };
  }
}
