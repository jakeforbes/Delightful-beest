// Sigils. See 5.7b (the book) in docs/design.md.
//
// Each page of the merchant's book the beest eats is one sigil: at a random moment within
// `sigil.withinSec` of eating it, it opens its beak wide and speaks it: a glowing glyph hangs in the air before it, and something happens, at random:
//   transform  the nearest loose thing becomes another of the same rarity (lasting)
//   explode    the nearest skeleton (or loose thing) bursts: skeletons near break, things fly
//   light      a ball of light floats up and drifts about it
//   poop       a burst of poop all round it (lasting)
//   tone       a sustained tone that holds the skeletons near still, transfixed
// What isn't a lasting change (the light, the tone) goes on `sigil.lastsSec`, and its sigil hangs
// there as long.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { sigilTexture } from '../render/textures.js';
import { spawnApple } from './wares2.js';
import { spawnPage } from './book.js';
import { makeSpongeAt } from './sponge.js';
import { GEM_COLOURS } from './models.js';

export const SIGILS = ['transform', 'explode', 'light', 'poop', 'tone'];
const COLOUR = { transform: 0xc890ff, explode: 0xff7030, light: 0xfff0b0, poop: 0xb0a040, tone: 0x80c8ff };

// Things of the same rarity, and how to make one at a spot.
const COMMON = ['apple', 'skull', 'page'];
const RARE = ['gem', 'sword', 'sponge'];

const rand = ([a, b]) => a + Math.random() * (b - a);

export class Sigils {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.pages = 0; // pages it's eaten
    this.due = []; // game time till each page's sigil (one a page)
    this.shown = []; // { sprite, left, total }
    this.orb = null; // the ball of light
    this.toneLeft = 0;
    this.spoken = 0;
    this.forced = null; // (debug: the next one)
  }

  /** A page eaten: one sigil, at a random moment within `sigil.withinSec`. */
  pageEaten() {
    const b = this.s.beest;
    this.pages++;
    if (b) b.traits.arcane = this.pages;
    this.due.push(Math.random() * tuning.sigil.withinSec);
    sfx.shimmer(0.6);
  }

  /** It speaks one: beak wide, head up; a glyph in the air; and, a moment later, what it does. */
  speak(kind = this.forced ?? SIGILS[Math.floor(Math.random() * SIGILS.length)]) {
    const s = this.s;
    const b = s.beest;
    if (!b) return;
    this.forced = null;
    this.spoken++;
    b.speaking = 1;
    sfx.sigil();
    const lasting = kind === 'light' || kind === 'tone';
    const tex = sigilTexture(Math.floor(Math.random() * 1e6));
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: COLOUR[kind], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    const fwd = new THREE.Vector3(Math.cos(b.heading), 0, -Math.sin(b.heading));
    const at = b.mouth().addScaledVector(fwd, 0.08).add(new THREE.Vector3(0, 0.06, 0));
    sprite.position.copy(at);
    sprite.scale.setScalar(0.12);
    s.scene.add(sprite);
    const total = lasting ? tuning.sigil.lastsSec : 2.5;
    this.shown.push({ sprite, left: total, total, at: at.clone() });
    this.lastKind = kind;
    s.afterDelay(0.6, () => this[kind]?.(at));
  }

  // ------------------------------------------------------------- what they do

  /** The nearest loose thing (food, a ware) within reach, not held, not in the bag. */
  nearestThing(from, minD = 0) {
    const s = this.s;
    let best = null;
    let bestD = tuning.sigil.reach;
    for (const f of s.foods) {
      if (f.gone || f.held || f.stowed || f.eatenBy) continue;
      const p = f.body.translation();
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d < bestD && d >= minD) {
        best = f;
        bestD = d;
      }
    }
    return best;
  }

  /** One thing becomes another of the same rarity. */
  transform() {
    const s = this.s;
    const b = s.beest;
    const target = this.nearestThing(b.pos);
    if (!target) return sfx.fizzle(0.6);
    const kind = target.food.kind;
    const tier = RARE.includes(kind) ? RARE : COMMON;
    const others = tier.filter((k) => k !== kind);
    const into = others[Math.floor(Math.random() * others.length)];
    const p = target.body.translation();
    const at = new THREE.Vector3(p.x, p.y, p.z);
    s.removeLoose(target);
    this.sparkle(at, COLOUR.transform);
    sfx.shimmer(1);
    this.make(into, at);
  }

  /** A thing of this kind at `at`. */
  make(kind, at) {
    const s = this.s;
    if (kind === 'apple') return spawnApple(s, at.clone().setY(at.y + 0.05));
    if (kind === 'skull') return s.shrine?.dropSkull(at.clone().setY(0));
    if (kind === 'page') return spawnPage(s, at.clone().setY(at.y + 0.05));
    if (kind === 'gem') return s.gems?.spawn(at, GEM_COLOURS[Math.floor(Math.random() * GEM_COLOURS.length)]);
    if (kind === 'sword') return s.horde?.dropSword(at.clone().setY(Math.max(at.y, 0.1)));
    if (kind === 'sponge') return makeSpongeAt(s, at.clone().setY(at.y + 0.04));
    return null;
  }

  /** The nearest skeleton (or else the nearest loose thing, not right by it) bursts. */
  explode() {
    const s = this.s;
    const b = s.beest;
    const cfg = tuning.sigil;
    let at = null;
    let bestD = cfg.reach;
    for (const sk of s.horde?.list ?? []) {
      const d = Math.hypot(sk.pos.x - b.pos.x, sk.pos.z - b.pos.z);
      if (d < bestD && !b.grabbedBy?.has(sk)) {
        bestD = d;
        at = sk.pos.clone();
      }
    }
    if (!at) {
      const thing = this.nearestThing(b.pos, 0.15);
      if (!thing) return sfx.fizzle(0.8);
      const p = thing.body.translation();
      at = new THREE.Vector3(p.x, p.y, p.z);
      s.removeLoose(thing);
    }
    sfx.blast(1);
    s.shake = Math.max(s.shake ?? 0, 0.012);
    for (let i = 0; i < 16; i++) {
      s.flames?.spawn({
        pos: at.clone().add(new THREE.Vector3(0, 0.03, 0)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8),
        life: 0.4 + Math.random() * 0.4,
        size: 0.03,
        grow: 0.5,
        colors: [new THREE.Color(0xfff0a0), new THREE.Color(0xff4010)],
      });
    }
    s.dustPuff(at, false, 12);
    // skeletons near break; loose things are thrown
    for (const sk of [...(s.horde?.list ?? [])]) if (sk.pos.distanceTo(at) < cfg.blastReach) s.horde.breakApart(sk);
    for (const f of [...s.foods, ...(s.wares ?? [])]) {
      if (f.gone || f.held || f.stowed || !f.body || f.body.isFixed?.()) continue;
      const p = f.body.translation();
      const away = new THREE.Vector3(p.x - at.x, 0, p.z - at.z);
      const d = away.length();
      if (d > cfg.blastReach) continue;
      away.normalize().multiplyScalar(cfg.blastPush * (1 - d / cfg.blastReach));
      const m = f.body.mass();
      f.body.applyImpulse({ x: away.x * m, y: cfg.blastPush * 0.6 * m, z: away.z * m }, true);
    }
    if (b.pos.distanceTo(at) < cfg.blastReach * 1.5) b.startle = 1;
  }

  /** A ball of light floats up and drifts about it. */
  light() {
    const s = this.s;
    this.orb?.mesh.removeFromParent();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true }));
    const glow = new THREE.PointLight(0xffe8b0, 1.6, 1.4, 1.5);
    mesh.add(glow);
    s.scene.add(mesh);
    this.orb = { mesh, glow, left: tuning.sigil.lastsSec, t: 0 };
    sfx.shimmer(0.8);
  }

  /** A burst of poop all round it. */
  poop() {
    const s = this.s;
    const b = s.beest;
    const n = Math.round(rand(tuning.sigil.poops));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const r = 0.12 + Math.random() * 0.12;
      s.spawnPoop(new THREE.Vector3(b.pos.x + Math.cos(a) * r, 0, b.pos.z + Math.sin(a) * r), 0.7);
    }
    sfx.splurt(1);
    sfx.fart?.(0.8);
  }

  /** A sustained tone: the skeletons near stand transfixed while it lasts. */
  tone() {
    const s = this.s;
    const b = s.beest;
    this.toneLeft = tuning.sigil.lastsSec;
    sfx.sigilTone(tuning.sigil.lastsSec);
    for (const sk of s.horde?.list ?? []) {
      if (sk.pos.distanceTo(b.pos) < tuning.sigil.toneReach) {
        sk.transfixed = tuning.sigil.lastsSec;
        s.horde.release(sk);
      }
    }
    if (s.pet?.alive) s.pet.transfixed = true;
  }

  /** A puff of glittering motes. */
  sparkle(at, colour) {
    const s = this.s;
    for (let i = 0; i < 12; i++) {
      s.flames?.spawn({
        pos: at.clone().add(new THREE.Vector3(0, 0.02, 0)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3),
        life: 0.6 + Math.random() * 0.5,
        size: 0.012,
        grow: -0.6,
        colors: [new THREE.Color(0xffffff), new THREE.Color(colour)],
      });
    }
  }

  // ------------------------------------------------------------- every frame

  update(realDt, gameDt) {
    const s = this.s;
    const b = s.beest;
    // each page's sigil, when its time comes (held back while it's seized, held or eating)
    for (let i = 0; i < this.due.length; i++) this.due[i] -= gameDt;
    const free = b && !['dead', 'taken', 'held'].includes(b.state) && !b.grabbedBy?.size && !b.eating && !(b.speaking > 0);
    const i = this.due.findIndex((t) => t <= 0);
    if (free && i >= 0) {
      this.due.splice(i, 1);
      this.speak();
    }
    // the glyphs in the air: they fade in, turn slowly, bob, and fade away
    for (const g of this.shown) {
      g.left -= gameDt;
      const age = g.total - g.left;
      g.sprite.material.opacity = Math.min(1, age * 3, g.left * 1.5) * (0.75 + 0.25 * Math.sin(age * 9));
      g.sprite.material.rotation += realDt * 0.6;
      g.sprite.position.copy(g.at).add(new THREE.Vector3(0, 0.01 * Math.sin(age * 2), 0));
      if (g.left <= 0) g.sprite.removeFromParent();
    }
    this.shown = this.shown.filter((g) => g.left > 0);
    // the ball of light, drifting about it
    if (this.orb) {
      const o = this.orb;
      o.left -= gameDt;
      o.t += realDt;
      const c = b ? b.pos : new THREE.Vector3();
      o.mesh.position.set(c.x + Math.cos(o.t * 0.9) * 0.14, c.y + 0.2 + 0.03 * Math.sin(o.t * 2.1), c.z + Math.sin(o.t * 0.9) * 0.14);
      const k = Math.min(1, o.left);
      o.mesh.material.opacity = k;
      o.glow.intensity = 1.6 * k * (0.85 + 0.15 * Math.sin(o.t * 7));
      if (o.left <= 0) {
        o.mesh.removeFromParent();
        this.orb = null;
      }
    }
    // the tone: the transfixed held still
    if (this.toneLeft > 0) {
      this.toneLeft -= gameDt;
      if (this.toneLeft <= 0 && s.pet) s.pet.transfixed = false;
    }
    for (const sk of s.horde?.list ?? []) if (sk.transfixed > 0) sk.transfixed -= gameDt;
    // (the beest's open beak as it speaks)
    if (b) b.speaking = Math.max(0, (b.speaking ?? 0) - realDt * 0.8);
  }

  meters() {
    if (!this.pages) return {};
    const next = this.due.length ? `, next in ${Math.max(0, Math.min(...this.due)).toFixed(0)}s` : '';
    return { sigils: `${this.pages} page${this.pages === 1 ? '' : 's'} eaten; ${this.due.length} to come${next}; ${this.spoken} spoken${this.lastKind ? `, last ${this.lastKind}` : ''}` };
  }
}
