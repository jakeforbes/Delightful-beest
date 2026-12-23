// Food brought to the grown beest (5.6, provisioning): once it's an adult, its world feeds it. While
// it's hungry (or there's little lying about for it), now and then one of the dead (or the naked
// folk, in a garden world) comes in out of the dark in a harvester's straw hat, carrying something
// it'll eat (fruit from the garden, a mushroom, a loaf if the windmill bakes), lays it at its feet,
// bows, and goes back into the dark. A grown beest goes after food lying about as soon as it's
// hungry. The player can still feed it by hand.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { addWorkHat, makeApple, makeStrawberry, makeCherries, makeLoaf, makeMushroom, BOX } from './models.js';

const MODELS = {
  apple: () => makeApple(),
  strawberry: () => makeStrawberry(Math.floor(Math.random() * 1e6)),
  cherries: () => makeCherries(Math.floor(Math.random() * 1e6)),
  bread: () => makeLoaf(Math.floor(Math.random() * 1e6)),
  mushroom: () => makeMushroom(Math.floor(Math.random() * 1e6), 'mushroom'),
};

export class Provision {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.nextIn = tuning.provision.firstAfterSec;
    this.bringers = new Set();
    this.brought = 0;
  }

  /** Its world feeds it: grown, out in the world as ever (not at the end of it). */
  get on() {
    const s = this.s;
    const b = s.beest;
    return !!b?.evolved3 && !['dead', 'taken'].includes(b.state) && !s.voided && !s.eden && !s.endOfWorld;
  }

  /** What it'd eat, of what its world grows (garden fruit, the mill's bread, mushrooms). */
  pick() {
    const s = this.s;
    const b = s.beest;
    const garden = s.skinsAllowed || s.peach?.worldSide?.() === 'garden';
    const kinds = garden ? ['apple', 'strawberry', 'cherries', 'mushroom'] : [...(s.boneAge?.mill ? ['bread'] : []), 'mushroom', 'apple', 'cherries', 'strawberry'];
    const ok = kinds.filter((k) => ['eat', 'relish'].includes(b.verdict(k)));
    if (!ok.length) return null;
    // the first few are the world's own; mostly those
    return ok[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * ok.length)];
  }

  /** How many meals (of what they bring) lie near it now, where it can get at them. */
  lying() {
    const s = this.s;
    const b = s.beest;
    const bd = b.bounds();
    let n = 0;
    for (const f of s.foods) {
      if (f.gone || f.held || !f.body || !(f.food?.kind in MODELS)) continue;
      const p = f.body.translation();
      if (p.x < bd.xMin || p.x > bd.xMax || p.z < bd.zMin || p.z > bd.zMax) continue; // (over a wall from it)
      if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < tuning.provision.near) n++;
    }
    return n;
  }

  update(realDt, gameDt) {
    const s = this.s;
    // those home in the dark, gone; and any no longer in the world
    for (const sk of [...this.bringers]) {
      if (!s.horde?.list.includes(sk)) this.bringers.delete(sk);
      else if (sk.provision?.phase === 'gone') {
        this.bringers.delete(sk);
        s.horde.remove(sk);
      }
    }
    if (!this.on || s.visit?.blocking) return;
    const b = s.beest;
    const cfg = tuning.provision;
    // hungry, and nothing on its way or lying by it: one comes soon
    if (b.belly.hungry && !this.bringers.size) this.nextIn = Math.min(this.nextIn, 2);
    this.nextIn -= gameDt;
    if (this.nextIn > 0) return;
    this.nextIn = cfg.everySec * (0.75 + Math.random() * 0.5);
    if (this.bringers.size >= cfg.maxAtOnce) return;
    if (!b.belly.hungry && b.belly.hunger < cfg.fromHunger) return;
    if (this.lying() >= cfg.maxLying) return;
    const kind = this.pick();
    if (!kind || !s.horde) return;
    // in out of the dark, from anywhere round
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 0.3;
    const sk = s.horde.spawn('walk', new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8), 'common');
    if (!sk) return;
    sk.provision = { kind, phase: 'bring', from: sk.pos.clone() };
    sk.name = sk.skinned ? 'one of the folk, bringing food' : 'a skeleton, bringing food';
    if (!sk.hatted) {
      // a harvester's straw hat: at work (as the taught dead wear, 5.6)
      sk.hatted = true;
      const hat = addWorkHat(sk.mesh, (sk.id ?? 1) * 7 + 3);
      hat.traverse((o) => (o.userData.entity = sk));
      sk.parts.hat = hat;
    }
    const m = MODELS[kind]();
    m.scale.multiplyScalar(kind === 'bread' ? 0.8 : 1);
    s.shrine.carry(sk, m, 'good', { good: kind, food: kind === 'mushroom' ? 'mushroom' : null });
    this.bringers.add(sk);
  }

  /** The bringers' ways (skeletons.js asks this first, after the end of the world's). */
  drive(sk, dt) {
    const P = sk.provision;
    if (!P) return null;
    const s = this.s;
    const b = s.beest;
    const cfg = tuning.provision;
    const speed = tuning.skeleton.walkSpeed * cfg.walkSpeed;
    const step = (goal, reach) => {
      const to = goal.clone().sub(sk.pos).setY(0);
      const d = to.length();
      if (d > reach) {
        sk.heading = Math.atan2(-to.z, to.x);
        sk.pos.addScaledVector(to.normalize(), Math.min(d - reach, speed * dt));
      }
      return d;
    };
    if (P.phase === 'bring') {
      // dropped (knocked about): it goes home
      if (sk.carrying?.kind !== 'good') {
        P.phase = 'home';
        return { speed, mood: 'creep' };
      }
      if (!b || !this.on) {
        P.phase = 'home';
        return { speed, mood: 'carry' };
      }
      // to just before it, toward the view
      const goal = b.pos.clone().add(new THREE.Vector3(0, 0, cfg.layAt));
      const d = step(goal, 0.04);
      // held up (a wall of the box between, a crowd): getting no nearer, it tosses it over to it
      if (d < (P.bestD ?? Infinity) - 0.02) {
        P.bestD = d;
        P.stuck = 0;
      } else P.stuck = (P.stuck ?? 0) + dt;
      if (d > 0.04 && P.stuck < cfg.tossAfterSec) return { speed, mood: 'carry' };
      const c = sk.carrying;
      c.mesh.removeFromParent();
      sk.carrying = null;
      let at = sk.pos.clone().lerp(b.pos, 0.35).setY(s.groundHeight(sk.pos.x, sk.pos.z) + 0.04);
      if (P.stuck >= cfg.tossAfterSec) {
        // over the wall, in by it
        at = sk.pos.clone().lerp(b.pos, 0.6);
        if (Math.abs(b.pos.x) < BOX.w / 2 && Math.abs(b.pos.z) < BOX.d / 2) {
          at.x = Math.max(-BOX.w / 2 + 0.08, Math.min(BOX.w / 2 - 0.08, at.x));
          at.z = Math.max(-BOX.d / 2 + 0.08, Math.min(BOX.d / 2 - 0.08, at.z));
        }
        at.y = 0.3;
        sfx.rustle(0.3);
      }
      s.offering.place(c.good, c.food, at);
      this.brought++;
      sk.friend = true; // (it brought it food: it'd grieve to see it broken, heart.js)
      sfx.thud(0.2);
      if (Math.random() < 0.6) s.afterDelay(0.3, () => sfx.chatter());
      P.phase = 'bow';
      P.t = cfg.bowSec;
      return { speed: 0, mood: 'worship' };
    }
    if (P.phase === 'bow') {
      P.t -= dt;
      const f = b ? b.pos.clone().sub(sk.pos) : new THREE.Vector3(1, 0, 0);
      sk.heading = Math.atan2(-f.z, f.x);
      if (P.t <= 0) P.phase = 'home';
      return { speed: 0, mood: 'worship' };
    }
    // home: back out into the dark, and gone (or, held up out there a while, gone anyway)
    P.homeT = (P.homeT ?? 0) + dt;
    if (step(P.from, 0.05) <= 0.05 || Math.hypot(sk.pos.x, sk.pos.z) > s.lightRadius + 0.45 || P.homeT > 12) {
      P.phase = 'gone'; // (taken out of the world after the horde's turn: update)
      return { speed: 0, mood: 'pause' };
    }
    return { speed, mood: 'creep' };
  }

  meters() {
    return { provision: this.on ? `${this.bringers.size} coming, ${this.brought} brought, next in ${Math.max(0, this.nextIn).toFixed(0)}s` : '-' };
  }
}
