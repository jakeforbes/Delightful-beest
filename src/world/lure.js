// The lure: a hand in the dark with a bell. See 5.5 (the dark) in docs/design.md.
//
// Some minutes after hatching, and now and then after that, one of the hands of the dark rises
// just past the edge of the light, holding up a little bell, and rings it. The beest, like any
// beest, goes where a bell rings: out into the dark, entranced, not scrambling back as it
// otherwise would, to where the hand can take it. A content beest is harder to lure. The
// player can tap the hand to send it down, ring their own bell to break the spell (and call the
// beest back), or bring a candle (its light drives the hand away).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeShadowHand, makeBell } from './models.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

export class LureHand {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.age = 0; // game time since the beest hatched
    this.nextIn = tuning.lure.firstAfterSec;
    this.hand = null;
    this.lured = 0; // times it's come
  }

  /** Somewhere just out in the dark the beest could walk to (inside the play space), in view. */
  findSpot() {
    const s = this.s;
    const cfg = tuning.lure;
    const b = s.light.bounds;
    const a0 = Math.random() * Math.PI * 2;
    for (const past of [cfg.pastEdge, cfg.pastEdge * 0.5]) {
      for (let i = 0; i < 24; i++) {
        const a = a0 + (i / 24) * Math.PI * 2;
        const R = s.lightRadius + past;
        const at = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
        if (at.z < -0.4) continue; // not behind the box, where it can't be seen
        if (at.x < b.xMin + 0.06 || at.x > b.xMax - 0.06 || at.z < b.zMin + 0.06 || at.z > b.zMax - 0.06) continue;
        if (!s.light.isDark(at)) continue;
        // and well in view (a portrait phone shows little to either side)
        const v = at.clone().setY(s.groundHeight(at.x, at.z) + 0.1).project(s.camera);
        if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.85) continue;
        return at;
      }
    }
    return null;
  }

  rise(at) {
    const s = this.s;
    const g = new THREE.Group();
    const hand = makeShadowHand(500 + this.lured);
    hand.scale.setScalar(1.3);
    g.add(hand);
    // a little bronze bell held up by its handle, catching what light there is
    const bell = makeBell();
    bell.scale.setScalar(0.8);
    bell.position.set(0, 0.11, 0.012);
    bell.traverse((o) => {
      if (o.isMesh && o.material.emissive) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(0x6a4818);
      }
    });
    g.add(bell);
    // a glint off it with every ring, to be seen by out in the dark
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    glint.position.set(0, 0.12, 0.03);
    glint.visible = false;
    g.add(glint);
    for (const finger of hand.userData.fingers) finger.forEach((joint, k) => (joint.rotation.x = 0.7 + 0.2 * k));
    const ground = s.groundHeight(at.x, at.z);
    g.position.set(at.x, ground - 0.4, at.z);
    g.rotation.y = -Math.atan2(at.z, at.x) - Math.PI / 2; // facing in, toward the light
    s.scene.add(g);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.06, 0);
    g.add(target);
    const entity = { name: 'hand with a bell', pickPriority: true, onTap: () => this.withdraw('tapped') };
    g.traverse((o) => (o.userData.entity = entity));
    s.pickables.push(g);
    this.hand = { mesh: g, glint, at, ground, t: 0, state: 'rise', ringLeft: tuning.lure.ringSec, ringIn: 0.6, shake: 0 };
    this.lured++;
    sfx.darkStir(0.5);
  }

  /** The player's own bell rang: the spell is broken, and the hand sinks away. */
  outRung() {
    if (this.hand?.state === 'ring' || this.hand?.state === 'rise') this.withdraw('outrung');
  }

  withdraw(why) {
    const h = this.hand;
    if (!h || h.state === 'sink') return;
    h.state = 'sink';
    h.t = 0;
    const s = this.s;
    s.pickables = s.pickables.filter((x) => x !== h.mesh);
    const b = s.beest;
    if (b?.called?.lure) b.called = null;
    if (why === 'tapped') {
      sfx.darkStir(0.8);
      sfx.handbell(0.3);
    } else if (why !== 'done') sfx.darkStir(0.5);
    this.nextIn = rand(tuning.lure.cooldownSec);
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const b = s.beest;
    if (!b) return;
    this.age += gameDt;
    if (this.hand) return this.updateHand(dt, gameDt);
    if (this.age < tuning.lure.firstAfterSec) return;
    this.nextIn -= gameDt;
    if (this.nextIn > 0) return;
    // wait for a quiet moment, with the beest out of the box (it can't come otherwise)
    if (!s.yardView || s.visit || !['idle', 'wobble', 'fallen'].includes(b.state) || b.called || b.darkness > 0) return;
    const at = this.findSpot();
    if (!at) {
      this.nextIn = 5;
      return;
    }
    this.rise(at);
  }

  updateHand(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.lure;
    const b = s.beest;
    const h = this.hand;
    h.t += dt;
    h.shake = Math.max(0, h.shake - dt * 2.5);
    const g = h.mesh;
    if (h.state === 'rise') {
      const k = Math.min(1, h.t / 0.9);
      g.position.y = h.ground - 0.4 + 0.42 * Math.sqrt(k);
      if (k >= 1) h.state = 'ring';
    } else if (h.state === 'sink') {
      const k = Math.min(1, h.t / 0.8);
      g.position.y = h.ground + 0.02 - 0.45 * k * k;
      if (k >= 1) {
        g.removeFromParent();
        this.hand = null;
      }
      return;
    } else {
      // ringing, ringing
      h.ringLeft -= gameDt;
      h.ringIn -= dt;
      if (h.ringIn <= 0) {
        h.ringIn = cfg.ringEverySec;
        h.shake = 1;
        sfx.handbell(0.9);
        // the beest heeds it (a content one less often): off it goes, out into the dark
        const content = Math.max(0, -(b.temper ?? 0));
        if (['idle', 'wobble'].includes(b.state) && Math.random() < cfg.heedChance * (1 - cfg.contentResists * content) * (s.heart?.h.lure ?? 1)) {
          b.called = { at: h.at.clone(), left: cfg.ringEverySec * 2, lure: true };
          b.lookAt = 0.6;
        }
      }
      // in reach of it, out in the dark: it's taken
      const d = Math.hypot(b.pos.x - h.at.x, b.pos.z - h.at.z);
      if (d < cfg.grabReach && s.light.isDark(b.pos) && !['dead', 'taken'].includes(b.state)) {
        b.darkness = tuning.dark.graceSec;
        this.withdraw('done');
      }
      // a candle's light drives it away; and it gives up in the end
      if (h.ringLeft <= 0 || ['dead', 'taken'].includes(b.state)) this.withdraw('done');
      else if (!s.light.isDark(h.at)) this.withdraw('lit');
    }
    // the wrist shakes the bell as it rings, and it glints
    g.rotation.z = Math.sin(h.t * 26) * 0.3 * h.shake;
    h.glint.visible = h.shake > 0.05;
    h.glint.scale.setScalar(0.01 + 0.035 * Math.sin(Math.PI * h.shake));
  }

  meters() {
    if (!this.s.beest) return {};
    if (this.hand) return { lure: `${this.hand.state}, ${Math.max(0, this.hand.ringLeft).toFixed(0)} s` };
    if (this.age < tuning.lure.firstAfterSec) return { lure: `in ${(tuning.lure.firstAfterSec - this.age).toFixed(0)} s` };
    return { lure: `in ${Math.max(0, this.nextIn).toFixed(0)} s` };
  }
}
