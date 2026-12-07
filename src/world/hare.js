// The hell-hare: the unicorn's opposite. See 5.6 (pits and water: the hell-hare) in
// docs/design.md.
//
// When enough of the ground has gone to plague, a monstrous hare comes lolloping in out of the
// dark, after the hare in the Hell panel of Bosch's Garden of Earthly Delights that goes hunting
// with a horn, a sinner trussed to a pole over its shoulder. It goes from pit to pit and out over
// fresh ground, sniffing, and plague spreads in its tracks. Now and then it stops and blows its
// horn, and out of the plague near it a skeleton claws its way up. Cherubs flee it; the beest
// grows cross near it. Pestered with pokes, it leaves (the plague stays).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeHellHare } from './models.js';

export class Hares {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.h = null;
    this.came = false;
    this.summonIn = null;
  }

  arrive() {
    const s = this.s;
    const cfg = tuning.hare;
    const mesh = makeHellHare(Math.floor(Math.random() * 1000));
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.15, 0);
    mesh.add(target);
    const a = -0.1 * Math.PI + Math.random() * 1.2 * Math.PI;
    const R = s.lightRadius + 0.5;
    const pos = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R * 0.85);
    const h = {
      name: 'hell-hare',
      mesh,
      parts: { ...mesh.userData },
      pos,
      heading: Math.atan2(pos.z, -pos.x),
      state: 'arrive', // arrive | walk | sniff | horn | leave
      goal: null,
      for: 0,
      hop: 0,
      hornIn: cfg.hornEverySec * 0.5,
      jolt: 0,
      taps: [],
      t: 0,
      pickPriority: true,
      onTap: () => this.poked(),
    };
    mesh.traverse((o) => (o.userData.entity = h));
    h.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.h = h;
    this.came = true;
    sfx.horn(0.7);
    sfx.darkStir(0.6);
  }

  poked() {
    const h = this.h;
    if (!h || h.state === 'leave') return;
    const s = this.s;
    const cfg = tuning.hare;
    h.jolt = 1;
    sfx.squeak();
    sfx.buzz(10);
    h.taps = h.taps.filter((t) => s.time - t < cfg.tapWindowSec);
    h.taps.push(s.time);
    if (h.taps.length >= cfg.tapsToShoo) {
      h.state = 'leave';
      s.pickables = s.pickables.filter((x) => x !== h.mesh);
    }
  }

  /** Where next: a pit into the abyss, the edge of the plague, or fresh ground. */
  nextGoal(h) {
    const s = this.s;
    const pits = (s.wares2?.holes ?? []).filter((p) => p.open);
    const r = Math.random();
    if (pits.length && r < 0.4) {
      const p = pits[Math.floor(Math.random() * pits.length)];
      const a = Math.random() * Math.PI * 2;
      return p.at.clone().setY(0).add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.22));
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = 0.4 + Math.random() * (s.lightRadius - 0.5);
      const p = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr * 0.85);
      if (s.stain && s.stain.inBox(p.x, p.z)) continue;
      if (s.stain && s.stain.at(p.x, p.z) < -0.5 && Math.random() < 0.7) continue; // (fresh ground, mostly)
      return p;
    }
    return new THREE.Vector3(0, 0, s.lightRadius * 0.7);
  }

  move(h, goal, speed, dt, stop = 0) {
    const to = goal.clone().sub(h.pos).setY(0);
    const d = to.length();
    if (d > stop && d > 1e-4) {
      h.heading = Math.atan2(-to.z, to.x);
      h.pos.addScaledVector(to.normalize(), Math.min(d - stop, speed * dt));
    }
    return d;
  }

  /** It blows its horn: a long low call, and the dead stir in the plague. */
  blow(h) {
    const s = this.s;
    h.state = 'horn';
    h.for = 2;
    sfx.horn(1);
    s.afterDelay(1.2, () => {
      const p = s.stain?.plaguePixel();
      if (!p || !s.horde) return;
      if (p.distanceTo(h.pos) > 1.2) p.copy(h.pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4));
      s.horde.spawn('rise', p.setY(0));
    });
  }

  /** realDt for movement and look, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.hare;
    if (!this.came) {
      if ((s.stain?.plagueArea ?? 0) >= cfg.plagueToSummon) {
        this.summonIn = (this.summonIn ?? cfg.summonDelaySec) - gameDt;
        if (this.summonIn <= 0) this.arrive();
      }
      return;
    }
    const h = this.h;
    if (!h) return;
    h.t += dt;
    h.jolt = Math.max(0, h.jolt - dt * 2);
    let speed = 0;
    if (h.state === 'arrive' || h.state === 'walk') {
      if (!h.goal) h.goal = this.nextGoal(h);
      speed = cfg.walkSpeed;
      // plague in its tracks, once it's in the light
      if (h.state === 'walk' || Math.hypot(h.pos.x, h.pos.z) < s.lightRadius) {
        h.state = 'walk';
        s.stain?.paint(h.pos.x, h.pos.z, -1, cfg.trailRadius, cfg.trailAmount * dt * 10);
      }
      if (this.move(h, h.goal, speed, dt, 0.02) < 0.05) {
        h.state = 'sniff';
        h.for = cfg.sniffSec * (0.7 + Math.random() * 0.6);
        h.goal = null;
      }
      h.hornIn -= gameDt;
      if (h.hornIn <= 0) {
        h.hornIn = cfg.hornEverySec * (0.7 + Math.random() * 0.6);
        this.blow(h);
      }
    } else if (h.state === 'sniff' || h.state === 'horn') {
      h.for -= gameDt;
      if (h.state === 'sniff') s.stain?.paint(h.pos.x, h.pos.z, -1, cfg.trailRadius * 1.5, cfg.trailAmount * gameDt * 3);
      if (h.for <= 0) h.state = 'walk';
    } else if (h.state === 'leave') {
      const out = h.pos.clone().setY(0);
      if (out.lengthSq() < 1e-4) out.set(0, 0, 1);
      out.setLength(s.lightRadius + 0.9);
      speed = cfg.walkSpeed * 2;
      this.move(h, out, speed, dt);
      if (Math.hypot(h.pos.x, h.pos.z) > s.lightRadius + 0.8) {
        h.mesh.removeFromParent();
        this.h = null;
        return;
      }
    }
    h.pos.y = s.groundHeight(h.pos.x, h.pos.z);
    // cherubs flee it
    for (const c of [...(s.cherubs?.preys ?? [])]) {
      if (Math.hypot(c.pos.x - h.pos.x, c.pos.z - h.pos.z) < cfg.shyRadius) s.cherubs.startle(c);
    }
    // the beest grows cross near it
    const b = s.beest;
    if (b && b.temper !== undefined && Math.hypot(b.pos.x - h.pos.x, b.pos.z - h.pos.z) < cfg.crossRadius) b.temper = Math.min(1, b.temper + cfg.crosses * gameDt);
    // a sour reek about it
    if (Math.random() < dt * 2) {
      s.smoke.spawn({
        pos: h.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.05 + Math.random() * 0.15, (Math.random() - 0.5) * 0.15)),
        vel: new THREE.Vector3(0, 0.04, 0),
        life: 1.2,
        size: 0.02,
        grow: 1,
        colors: [new THREE.Color(0xa89a3a), new THREE.Color(0x5a4a1a)],
        opacity: 0.4,
      });
    }
    this.pose(h, dt, speed);
  }

  pose(h, dt, speed) {
    const p = h.parts;
    const m = h.mesh;
    m.position.copy(h.pos);
    let turn = h.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 4);
    // a lolloping hop: the hind legs kick out together, the forelegs reach
    const moving = speed > 0.01;
    h.hop += dt * speed * 30;
    const ph = h.hop % (Math.PI * 2);
    const air = moving ? Math.max(0, Math.sin(ph)) : 0;
    m.position.y += 0.03 * air;
    for (const leg of p.legs) {
      if (leg.front) leg.hip.rotation.z = moving ? 0.5 * Math.sin(ph + 0.6) : 0;
      else leg.hip.rotation.z = moving ? -0.6 * air : 0;
    }
    // (hunched: its back slopes down to its short forelegs)
    p.body.rotation.z = -0.22 + (moving ? 0.15 * Math.cos(ph) : h.state === 'horn' ? 0.55 : h.state === 'sniff' ? -0.15 : 0);
    // head: down sniffing, up blowing the horn, twitching; the ears swivel
    p.head.rotation.z = h.state === 'sniff' ? -0.6 + 0.1 * Math.sin(h.t * 14) : h.state === 'horn' ? 0.6 : 0.1 * Math.sin(h.t * 2);
    p.head.rotation.y = 0.5 * Math.sin(h.t * 20) * h.jolt;
    for (const [i, ear] of p.ears.entries()) ear.rotation.x = (i ? 1 : -1) * (0.25 + 0.2 * Math.sin(h.t * 3 + i)) + (h.jolt ? 0.4 * h.jolt : 0);
    p.horn.rotation.z = h.state === 'horn' ? 1.2 : 0;
    p.horn.position.y = h.state === 'horn' ? 0.02 : -0.035;
    // the soul on its pole swings as it goes
    p.soul.rotation.x = Math.sin(h.t * 3) * 0.25 + (moving ? 0.25 * Math.cos(ph) : 0);
  }

  meters() {
    const plague = this.s.stain?.plagueArea ?? 0;
    if (!this.came && plague < 0.05) return {};
    const h = this.h;
    return { 'hell-hare': this.came ? (h ? h.state : 'gone') : `at ${tuning.hare.plagueToSummon} m² of plague` };
  }
}
