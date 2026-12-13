// Fish grown out of the water. See 5.5 (the thimble: water; fish out of the water) in
// docs/design.md.
//
// A fish that's lived long enough in clear water (`water.fishLeaveSec`) leaves it. Where the
// world is a garden (green on the ground well over the plague), it grows wings and flies up out of
// the pond, beats about the light a while and flies off into the dark. Elsewhere it grows legs,
// a pale man's, and stands up out of the water on them, a fish on top, as a mermaid turned about;
// it wanders the light a while, and walks off into the dark.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeLegfish, makeWingfish } from './models.js';

export class FishFolk {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = []; // { kind: 'walk' | 'fly', mesh, parts, pos, heading, state, t, ... }
    this.walked = 0;
    this.flown = 0;
  }

  /** Is the world a garden (green on the ground, well over the plague: `fishFolk.wingsGreen` m² more)? */
  get garden() {
    const st = this.s.stain;
    if (!st) return false;
    return st.area(1) - st.area(-1) >= tuning.fishFolk.wingsGreen;
  }

  /** A fish out of the pond (water.js): grown legs, or (in a garden) wings. */
  leave(fish, water) {
    const s = this.s;
    const cfg = tuning.fishFolk;
    const fly = this.garden;
    const seed = Math.floor(Math.random() * 1e6);
    const mesh = fly ? makeWingfish(seed) : makeLegfish(seed);
    const at = fish.pos.clone().setY(0);
    mesh.position.copy(at);
    mesh.rotation.y = fish.heading;
    mesh.scale.setScalar(tuning.water.fishSize);
    s.scene.add(mesh);
    const f = {
      name: fly ? 'winged fish' : 'walking fish',
      kind: fly ? 'fly' : 'walk',
      mesh,
      parts: mesh.userData,
      pos: at.clone(),
      heading: fish.heading,
      state: 'rise', // rise | wander | pause | leave
      t: 0,
      stay: (fly ? cfg.flySec : cfg.walkSec) * (0.8 + Math.random() * 0.4),
      goal: null,
      step: 0,
      pickPriority: true,
      onTap: () => this.startle(f),
    };
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = fly ? 0 : 0.06;
    mesh.add(target);
    mesh.traverse((o) => (o.userData.entity = f));
    s.pickables.push(mesh);
    this.list.push(f);
    if (fly) this.flown++;
    else this.walked++;
    // out of the water: a splash
    water.ripple(at, 1.2);
    sfx.splurt?.(0.5);
    s.afterDelay(0.2, () => sfx.plop?.(0.6));
    for (let i = 0; i < 8; i++) {
      s.smoke.spawn({
        pos: at.clone().setY(0.02),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
        life: 0.5,
        size: 0.006,
        grow: 0,
        colors: [new THREE.Color(0xc8dcec), new THREE.Color(0x6a8aa8)],
        opacity: 0.8,
        gravity: 1,
      });
    }
    return f;
  }

  /** Tapped: a walker hops and scurries off a way; a flier darts. */
  startle(f) {
    f.goal = null;
    f.state = 'wander';
    f.hurry = 1.2;
    f.hop = 1;
    sfx.splurt?.(0.25);
  }

  /** Somewhere in the light, not in water. */
  spot(height = 0) {
    const s = this.s;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.3 + Math.random() * (s.lightRadius - 0.4);
      const p = new THREE.Vector3(Math.cos(a) * r, height, Math.sin(a) * r * 0.8);
      if (!s.waters?.siteAt(p, -0.05)) return p;
    }
    return new THREE.Vector3(0.4, height, 0.5);
  }

  /** realDt for movement and look, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.fishFolk;
    for (const f of [...this.list]) {
      f.t += dt;
      f.hop = Math.max(0, (f.hop ?? 0) - dt * 3);
      f.hurry = Math.max(1, (f.hurry ?? 1) - dt * 0.3);
      if (f.state !== 'leave') {
        f.stay -= gameDt;
        if (f.stay <= 0) {
          f.state = 'leave';
          const out = f.pos.clone().setY(0);
          if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
          f.goal = out.setLength(s.lightRadius + 0.8).setY(f.kind === 'fly' ? 1.2 : 0);
        }
      }
      if (f.kind === 'fly') this.updateFlier(f, dt, cfg);
      else this.updateWalker(f, dt, cfg);
      if (f.state === 'leave' && Math.hypot(f.pos.x, f.pos.z) > s.lightRadius + 0.7) {
        f.mesh.removeFromParent();
        s.pickables = s.pickables.filter((x) => x !== f.mesh);
        this.list = this.list.filter((x) => x !== f);
      }
    }
  }

  /** Up on its new legs out of the water, then wandering the light, pausing, and away. */
  updateWalker(f, dt, cfg) {
    const s = this.s;
    const size = tuning.water.fishSize * cfg.walkerGrow;
    let speed = 0;
    if (f.state === 'rise') {
      // standing up out of the pond, growing as it comes
      const k = Math.min(1, f.t / 1.6);
      f.mesh.scale.setScalar(tuning.water.fishSize + (size - tuning.water.fishSize) * k);
      f.pos.y = -0.06 * (1 - k);
      if (k >= 1) {
        f.state = 'wander';
        sfx.rustle?.(0.2);
      }
    } else if (f.state === 'pause') {
      f.pauseFor -= dt;
      if (f.pauseFor <= 0) f.state = 'wander';
    } else {
      if (!f.goal) f.goal = this.spot(0);
      speed = cfg.walkSpeed * f.hurry * (f.state === 'leave' ? 1.3 : 1);
      const to = f.goal.clone().sub(f.pos).setY(0);
      const d = to.length();
      if (d > 0.02) {
        f.heading = Math.atan2(-to.z, to.x);
        f.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      } else if (f.state !== 'leave') {
        f.goal = null;
        f.state = 'pause';
        f.pauseFor = 1 + Math.random() * 3;
      }
      // (round water, not through it)
      const w = s.waters?.siteAt(f.pos, -0.03);
      if (w) f.pos.add(f.pos.clone().sub(w.pos).setY(0).setLength(0.4 * dt));
      f.pos.y = 0;
    }
    // its legs: a stiff, high-stepping walk; its tail flicking
    f.step += dt * speed * 70;
    for (const [i, leg] of f.parts.legs.entries()) {
      const ph = f.step + i * Math.PI;
      const sw = speed > 0 ? 0.5 * Math.sin(ph) : 0;
      leg.hip.rotation.z = sw;
      leg.knee.rotation.z = speed > 0 ? -0.6 * Math.max(0, Math.sin(ph + Math.PI / 2)) : 0;
    }
    f.parts.tail.rotation.y = Math.sin(f.t * (speed > 0 ? 7 : 3)) * 0.4;
    f.parts.fish.rotation.y = Math.sin(f.t * 1.3) * 0.15; // (looking about)
    const m = f.mesh;
    m.position.copy(f.pos);
    m.position.y += (speed > 0 ? 0.004 * Math.abs(Math.sin(f.step)) : 0) + 0.03 * Math.sin(Math.PI * f.hop);
    let turn = f.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 5);
  }

  /** Up out of the pond on its new wings, beating about the light, and off into the dark. */
  updateFlier(f, dt, cfg) {
    let speed = cfg.flySpeed * f.hurry;
    if (f.state === 'rise') {
      // up out of the water, wings beating hard
      f.pos.y += dt * 0.35;
      speed = 0;
      if (f.pos.y >= cfg.flyHeight[0]) f.state = 'wander';
    } else {
      if (!f.goal) f.goal = this.spot(cfg.flyHeight[0] + Math.random() * (cfg.flyHeight[1] - cfg.flyHeight[0]));
      const to = f.goal.clone().sub(f.pos);
      const d = to.length();
      if (d < 0.05 && f.state !== 'leave') f.goal = null;
      else {
        // a swooping, bobbing flight: it turns toward its goal, never quite straight
        const want = Math.atan2(-to.z, to.x);
        let turn = want - f.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        f.heading += turn * Math.min(1, dt * 2.2);
        f.pos.x += Math.cos(f.heading) * speed * dt;
        f.pos.z -= Math.sin(f.heading) * speed * dt;
        f.pos.y += Math.max(-0.3, Math.min(0.3, to.y)) * dt + Math.sin(f.t * 3) * 0.03 * dt;
      }
    }
    const beat = Math.sin(f.t * (f.state === 'rise' ? 26 : 16));
    for (const [i, w] of f.parts.wings.entries()) w.rotation.x = (i ? -1 : 1) * 0.7 * beat;
    f.parts.tail.rotation.y = Math.sin(f.t * 9) * 0.4;
    const m = f.mesh;
    m.position.copy(f.pos);
    m.rotation.y = f.heading;
    m.rotation.z = Math.sin(f.t * 2) * 0.12; // (pitching as it flies)
    m.scale.setScalar(tuning.water.fishSize * cfg.flierGrow);
  }

  meters() {
    if (!this.list.length && !this.walked && !this.flown) return {};
    return { fishFolk: `${this.list.length} out (${this.walked} walked, ${this.flown} flown); world ${this.garden ? 'a garden: wings' : 'not a garden: legs'}` };
  }
}
