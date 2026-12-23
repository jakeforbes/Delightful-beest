// Paying the minstrel and the fruit merchant, made plain (5.6d, 5.6e). Drag a coin into a hand, as
// ever; or just tap a coin, or the hand (the fruit in it): a coin flies from the purse into it.
// And while nothing's paid, now and then a ghost of a coin glides from the purse to the hand and
// fades, to show the way.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import { makeCoin } from './models.js';

const smooth = (k) => k * k * (3 - 2 * k);

/**
 * A coin of the purse flown into a hand (its mesh a child of the purse group), then `onArrive`.
 * @returns {boolean} whether it went
 */
export function flyCoin(s, purse, coin, hand, onArrive) {
  if (!purse || !coin || coin.flying) return false;
  coin.flying = true;
  const from = coin.mesh.position.clone();
  let t = 0;
  s.animations.push((dt) => {
    t = Math.min(1, t + dt / tuning.purse.flySec);
    const to = purse.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    const k = smooth(t);
    coin.mesh.position.lerpVectors(from, to, k);
    coin.mesh.position.y += Math.sin(k * Math.PI) * 0.04; // (a little arc)
    coin.mesh.rotation.y += dt * 12;
    if (t >= 1) onArrive();
    return t < 1;
  });
  return true;
}

/** Now and then, while nothing's been paid, a ghost coin glides from the purse to a hand. */
export class CoinHint {
  /**
   * @param {object} s the session
   * @param {() => {purse: THREE.Object3D, hand: THREE.Object3D} | null} where (null: not now)
   */
  constructor(s, where) {
    this.s = s;
    this.where = where;
    this.idle = 0;
    this.ghost = null;
  }

  /** The player did something toward paying: the hint waits again. */
  poke() {
    this.idle = 0;
    this.drop();
  }

  update(realDt) {
    const w = this.where();
    if (!w?.purse || !w.hand) return this.drop();
    this.idle += realDt;
    const cfg = tuning.purse;
    if (!this.ghost && this.idle >= cfg.hintAfterSec) {
      const g = makeCoin(42);
      g.scale.setScalar(1.6);
      g.rotation.x = Math.PI / 2 - 0.4;
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0;
        o.material.depthWrite = false;
      });
      g.position.set(0, 0.06, 0.03);
      w.purse.add(g);
      this.ghost = { mesh: g, t: 0, from: g.position.clone() };
    }
    const G = this.ghost;
    if (!G) return;
    G.t += realDt / (cfg.flySec * 3); // (slower than a real coin: a gentle showing)
    const k = smooth(Math.min(1, G.t));
    const to = w.purse.worldToLocal(w.hand.getWorldPosition(new THREE.Vector3()));
    G.mesh.position.lerpVectors(G.from, to, k);
    G.mesh.position.y += Math.sin(k * Math.PI) * 0.04;
    G.mesh.rotation.y += realDt * 6;
    const fade = G.t < 0.2 ? G.t / 0.2 : G.t > 1 ? Math.max(0, 1 - (G.t - 1) / 0.4) : 1;
    G.mesh.traverse((o) => o.isMesh && (o.material.opacity = 0.8 * fade));
    if (G.t > 1.4) {
      this.drop();
      this.idle = cfg.hintAfterSec - cfg.hintEverySec; // (again, in a while)
    }
  }

  drop() {
    if (!this.ghost) return;
    this.ghost.mesh.removeFromParent();
    this.ghost.mesh.traverse((o) => o.isMesh && o.material.dispose());
    this.ghost = null;
  }
}
