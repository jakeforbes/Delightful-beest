// Feeding, made plain (5.5c): it shows what it wants, it has a favourite of its own to find, it can
// be fed without going up close, its refusals read for what they are, and food left lying can
// take root and bear.
//
// - **What it wants:** hungry, it looks to you as it begs, and the food in the bag it would most
//   like wiggles there (the shut bag itself twitches now and then: something in it).
// - **Its favourite:** each beest has one food of its own it loves above all, a secret till
//   it's fed it: it eats it with a little dance of joy (the first time, a burst of light).
// - **Fed in the world:** food carried and let go at its beak (or a food in the open bag tapped:
//   tossed to it), it eats there and then if it will, as from your hand up close; if it won't, it
//   says why.
// - **Refusals:** full, it pats its belly and shakes its head; picky, it sniffs and spits; wary of
//   you, it shrinks back, hissing (heart.js).
// - **Food that takes root:** red fruit left lying out in the light, untouched for
//   `patch.rootSec`, takes root as a little bush that bears that fruit (`patch.bearEverySec`, up
//   to `patch.maxFruit`); tap the bush and the ripest drops. A mushroom left so becomes a ring of
//   them.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { spawnFruit, FRUITS } from './fruit.js';
import { sproutMushroom } from './mushrooms.js';
import { makeEdenTree } from './endmodels.js';
import { makeApple, makeStrawberry, makeCherries, BOX } from './models.js';

/** The foods a beest's own favourite may be (not the red fruits: every beest loves those). */
export const FAVOURITES = ['mushroom', 'flower', 'bread', 'wheat', 'fly', 'beetle', 'roach', 'fish', 'egg', 'milk', 'bone', 'shell'];

const FRUIT_MODEL = { apple: () => makeApple(), strawberry: () => makeStrawberry(7), cherries: () => makeCherries(7) };

export class Feeding {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.bushes = [];
    this.rings = 0;
    this.lying = new Map(); // food → game seconds lying still out in the light
    this.pouchIn = 2;
  }

  get b() {
    return this.s.beest;
  }

  /** Its favourite, set once (kept through its changes). */
  favourite() {
    const b = this.b;
    if (!b) return null;
    const q = new URLSearchParams(location.search).get('favourite');
    b.favKind ??= FAVOURITES.includes(q) ? q : FAVOURITES[Math.floor(Math.random() * FAVOURITES.length)];
    return b.favKind;
  }

  /** Its favourite, offered while it wants food: it relishes it (session.js asks, in verdict). */
  loves(kind) {
    return !!kind && kind === this.favourite();
  }

  /** Eaten: if it was its favourite, a dance of joy (the first time, more so). */
  ate(kind) {
    const b = this.b;
    const s = this.s;
    if (!this.loves(kind)) return;
    const first = !b.favFound;
    b.favFound = true;
    b.bliss = 1;
    b.lookAt = 2;
    let n = 0;
    const hop = () => {
      if (['dead', 'taken'].includes(b.state) || n++ >= 3) return;
      b.squash = 1;
      b.heading += Math.PI * 0.66;
      sfx.chirp(0.6 + n * 0.15);
      s.afterDelay(0.32, hop);
    };
    s.afterDelay(tuning.food.chewSec * 0.6, hop);
    if (first) {
      s.afterDelay(tuning.food.chewSec * 0.6, () => {
        sfx.chime?.(0.6);
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          s.flames.spawn({ pos: b.pos.clone().setY(0.08), vel: new THREE.Vector3(Math.cos(a) * 0.35, 0.3 + Math.random() * 0.3, Math.sin(a) * 0.35), life: 0.9, size: 0.008, grow: -0.4, colors: [new THREE.Color(0xfff2b0), new THREE.Color(0xe8b040)] });
        }
      });
    }
  }

  // ---------------------------------------------------------------- fed in the world

  /**
   * A food let go: at its beak, out in the world (not up close)? It eats it there and then if it
   * will (as from your hand), or says why not, and it falls. True if eaten.
   */
  dropped(ent, ndc = null) {
    const s = this.s;
    const b = this.b;
    if (!b || !ent?.food || s.closeup?.active || s.visit || !['idle', 'wobble'].includes(b.state) || b.eating) return false;
    const p = ent.body.translation();
    const m = b.mouth();
    const reach = tuning.food.dropReach * (b.evolved3 ? 1.6 : b.evolved ? 1.25 : 1);
    // near its beak in the world, or where the finger let go, on the screen, over its head
    const onScreen = ndc && (() => {
      const q = m.clone().project(s.camera);
      return Math.hypot((q.x - ndc.x) * s.camera.aspect, q.y - ndc.y) / 2 < tuning.food.dropReachScreen;
    })();
    if (Math.hypot(p.x - m.x, p.z - m.z) > reach && !onScreen) return false;
    return this.offer(ent);
  }

  /** Offered at its beak: eaten (true) or turned down, readably. */
  offer(ent) {
    const s = this.s;
    const b = this.b;
    const kind = ent.food.kind;
    const v = s.heart?.wary() ? 'wary' : b.verdict(kind);
    if ((v === 'eat' || v === 'relish') && b.belly.wantsFood !== false) {
      const p = ent.body.translation();
      b.heading = Math.atan2(-(p.z - b.pos.z), p.x - b.pos.x);
      b.eat(ent);
      s.heart?.fedByHand();
      return true;
    }
    b.decline(v, ent);
    return false;
  }

  /** A food in the open bag tapped: tossed to it, landing at its beak (eaten if it will). */
  tossed(item) {
    const s = this.s;
    const b = this.b;
    const bag = s.bag;
    if (!b || !item?.mem?.food || s.closeup?.active || s.visit || !['idle', 'wobble'].includes(b.state)) return false;
    const fwd = new THREE.Vector3(Math.cos(b.heading), 0, -Math.sin(b.heading));
    const at = b.pos.clone().addScaledVector(fwd, 0.06);
    const ndc = at.clone().project(s.camera);
    const ent = bag.takeOut(item, new THREE.Vector2(ndc.x, ndc.y));
    // up out of the bag in an arc, down at its beak
    ent.body.setTranslation({ x: at.x, y: at.y + 0.22, z: at.z }, true);
    ent.body.setLinvel({ x: 0, y: -0.2, z: 0 }, true);
    sfx.swish?.(0.4);
    b.lookAt = 1.5;
    s.afterDelay(tuning.food.tossLandSec, () => {
      if (ent.gone || ent.held) return;
      if (['idle', 'wobble'].includes(b.state) && !b.eating) this.offer(ent);
    });
    return true;
  }

  // ---------------------------------------------------------------- every frame

  update(realDt, gameDt) {
    const s = this.s;
    const b = this.b;
    if (!b || ['dead', 'taken'].includes(b.state) || s.voided) return;
    this.favourite();
    this.showWant(realDt);
    this.takeRoot(gameDt);
    for (const bush of this.bushes) this.bear(bush, realDt, gameDt);
  }

  /** Hungry: the food in the bag it'd most like wiggles; the shut bag twitches now and then. */
  showWant(dt) {
    const s = this.s;
    const b = this.b;
    const bag = s.bag;
    if (!bag) return;
    for (const it of bag.items) it.wanted = false;
    if (!b.belly?.hungry || s.visit && !s.closeup?.active) return;
    let best = null;
    let bestScore = 0;
    for (const it of bag.items) {
      const kind = it.mem?.food ? it.ent?.food?.kind : null;
      if (!kind) continue;
      const v = b.verdict(kind);
      const score = v === 'relish' ? 2 : v === 'eat' ? 1 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }
    if (!best) return;
    best.wanted = true;
    if (!bag.open && bag.shown > 0.6) {
      this.pouchIn -= dt;
      if (this.pouchIn <= 0) {
        this.pouchIn = tuning.food.wantEverySec;
        bag.bounce = Math.max(bag.bounce, 0.6); // (something in it it wants)
      }
    }
  }

  /** Red fruit (or a mushroom) left lying out in the light, still and untouched: it takes root. */
  takeRoot(dt) {
    const s = this.s;
    const cfg = tuning.patch;
    const seen = new Set();
    for (const f of s.foods) {
      const kind = f.food?.kind;
      if (f.gone || f.held || !f.body || f.stowed || !(FRUITS.includes(kind) || kind === 'mushroom') || f.fromBush) continue;
      const p = f.body.translation();
      const r = Math.hypot(p.x, p.z);
      // out of the box, in the light, on the ground, at rest
      const inBox = Math.abs(p.x) < BOX.w / 2 + 0.05 && Math.abs(p.z) < BOX.d / 2 + 0.05;
      if (inBox || r > s.lightRadius * 0.9 || p.y > 0.12) continue;
      seen.add(f);
      const t = (this.lying.get(f) ?? 0) + dt;
      this.lying.set(f, t);
      if (t < cfg.rootSec) continue;
      this.lying.delete(f);
      if (kind === 'mushroom') this.ring(f, p);
      else if (this.bushes.length < cfg.maxBushes) this.bush(f, kind, p);
    }
    for (const f of this.lying.keys()) if (!seen.has(f)) this.lying.delete(f);
  }

  /** A fruit taken root: a little bush that bears it. */
  bush(f, kind, p) {
    const s = this.s;
    s.vanishLoose(f); // (not destroyed: something else may still keep it in a list of its own)
    const at = new THREE.Vector3(p.x, 0, p.z);
    const mesh = makeEdenTree(Math.floor(Math.random() * 1e6));
    mesh.scale.setScalar(0.01);
    mesh.position.copy(at);
    s.scene.add(mesh);
    const bush = { kind, at, mesh, grow: 0, fruit: [], bearIn: tuning.patch.bearEverySec * 0.5, shake: 0 };
    // drop the model's own fruit: it'll bear its own
    mesh.children.slice(2).forEach((c) => c.removeFromParent());
    const ent = { name: `a ${kind} bush`, onTap: () => this.shake(bush) };
    mesh.traverse((o) => (o.userData.entity = ent));
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.2;
    target.userData.entity = ent;
    mesh.add(target);
    s.pickables.push(mesh);
    bush.ent = ent;
    this.bushes.push(bush);
    sfx.rustle(0.6);
    s.dustPuff?.(at.clone(), false, 6);
  }

  /** A mushroom taken root: a ring of them comes up round where it lay. */
  ring(f, p) {
    const s = this.s;
    if (this.rings >= tuning.patch.maxRings) return;
    this.rings++;
    s.vanishLoose(f);
    const n = tuning.patch.ringOf;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      s.afterDelay(i * 0.25, () => sproutMushroom(s, new THREE.Vector3(p.x + Math.cos(a) * 0.09, 0, p.z + Math.sin(a) * 0.09), 'mushroom'));
    }
    sfx.rustle(0.4);
  }

  bear(bush, realDt, gameDt) {
    const cfg = tuning.patch;
    // growing up
    if (bush.grow < 1) {
      bush.grow = Math.min(1, bush.grow + realDt / cfg.growSec);
      const k = bush.grow * bush.grow * (3 - 2 * bush.grow);
      bush.mesh.scale.setScalar(Math.max(0.01, cfg.size * k));
    }
    // a shake, dying away
    if (bush.shake > 0) {
      bush.shake = Math.max(0, bush.shake - realDt * 2);
      bush.mesh.rotation.z = 0.12 * Math.sin(bush.shake * 30) * bush.shake;
    }
    if (bush.grow < 1 || bush.fruit.length >= cfg.maxFruit) return;
    bush.bearIn -= gameDt;
    if (bush.bearIn > 0) return;
    bush.bearIn = cfg.bearEverySec;
    // a fruit comes on, hanging in the crown
    const fm = FRUIT_MODEL[bush.kind]();
    const a = Math.random() * Math.PI * 2;
    const crown = bush.mesh.children[1];
    const h = crown ? crown.position.y : 0.25;
    fm.position.set(Math.cos(a) * 0.065, h - 0.03 + Math.random() * 0.04, Math.sin(a) * 0.065);
    fm.scale.setScalar(0.01);
    bush.mesh.add(fm);
    fm.traverse((o) => (o.userData.entity = bush.ent));
    bush.fruit.push(fm);
    let k = 0;
    this.s.animations.push((dt) => {
      k = Math.min(1, k + dt / 1.5);
      fm.scale.setScalar(Math.max(0.01, k / cfg.size));
      return k < 1;
    });
  }

  /** The bush tapped: it shakes, and the ripest fruit drops. */
  shake(bush) {
    const s = this.s;
    bush.shake = 1;
    sfx.rustle(0.7);
    const fm = bush.fruit.shift();
    if (!fm) return;
    const at = fm.getWorldPosition(new THREE.Vector3());
    fm.removeFromParent();
    const f = spawnFruit(s, bush.kind, at);
    if (f) f.fromBush = true; // (it won't take root again)
    sfx.plop?.(0.4);
  }

  meters() {
    const b = this.b;
    if (!b) return {};
    return { feeding: `favourite ${b.favKind ?? '?'}${b.favFound ? ' (found)' : ''}, ${this.bushes.length} bushes${this.lying.size ? `, ${this.lying.size} taking root` : ''}` };
  }
}
