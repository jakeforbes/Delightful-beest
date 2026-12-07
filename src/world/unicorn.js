// The unicorn. See 5.6 (cherubs: the unicorn) in docs/design.md.
//
// When cherubs have grown `unicorn.gardensToSummon` patches of garden, a unicorn walks in out of
// the dark, after the pale beast drinking at the pool in the Paradise panel of Bosch's Garden of
// Earthly Delights. It goes from garden to garden, grazing, and out over fresh ground, and
// garden springs up in its hoofprints as it goes. Its horn sheds a soft light, as a candle does
// (the hands keep out of it); skeletons and hounds of Hell keep clear of it; the beest grows
// content near it. Pestered with pokes, it leaves (what it's grown stays).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeUnicorn, makeGarden } from './models.js';

export class Unicorns {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.u = null;
    this.came = false;
    this.summonIn = null;
    this.patches = []; // { pos, mesh, r, grow } garden sprung up in its hoofprints
  }

  /** All the garden there is (cherubs' and its own), in m². */
  gardenArea() {
    const cr = tuning.cherub.gardenRadius;
    const pr = tuning.unicorn.patchRadius;
    const gardens = (this.s.cherubs?.gardens ?? []).reduce((n, g) => n + (cr * (g.scale ?? 1)) ** 2, 0); // (they spread as they age)
    return Math.PI * (gardens + this.patches.length * pr * pr);
  }

  /** A patch of garden springs up where it's stepped, if there's none there already. */
  sprout(at) {
    const s = this.s;
    const cfg = tuning.unicorn;
    const near = (p, r) => Math.hypot(p.x - at.x, p.z - at.z) < r;
    if (this.patches.some((q) => near(q.pos, cfg.patchSpacing))) return;
    if ((s.cherubs?.gardens ?? []).some((g) => near(g.pos, tuning.cherub.gardenRadius + cfg.patchRadius * 0.5))) return;
    const mesh = makeGarden(Math.floor(Math.random() * 1e6));
    const y = s.groundHeight(at.x, at.z);
    mesh.position.set(at.x, y + 0.002, at.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.01);
    s.scene.add(mesh);
    this.patches.push({ pos: new THREE.Vector3(at.x, 0, at.z), mesh, r: cfg.patchRadius, grow: 0 });
    if (Math.random() < 0.3) sfx.chime(0.15);
  }

  arrive() {
    const s = this.s;
    const cfg = tuning.unicorn;
    const mesh = makeUnicorn();
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0.02, 0.17, 0);
    mesh.add(target);
    // a pale glow round its horn
    const glow = new THREE.PointLight(0xfff4d8, 0, cfg.lightRadius * 2.5, 1.5);
    glow.position.set(0.03, 0.1, 0);
    mesh.userData.horn.add(glow);
    const a = -0.1 * Math.PI + Math.random() * 1.2 * Math.PI;
    const R = s.lightRadius + 0.5;
    const pos = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R * 0.85);
    const u = {
      name: 'unicorn',
      mesh,
      parts: { ...mesh.userData },
      glow,
      pos,
      heading: Math.atan2(pos.z, -pos.x),
      state: 'arrive', // arrive | walk | graze | leave
      goal: null,
      grazeFor: 0,
      step: 0,
      toss: 0,
      taps: [],
      t: 0,
      pickPriority: true,
      onTap: () => this.poked(),
    };
    mesh.traverse((o) => (o.userData.entity = u));
    u.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.u = u;
    this.came = true;
    sfx.chime(0.8);
    s.afterDelay(0.6, () => sfx.whinny(0.8));
  }

  poked() {
    const u = this.u;
    if (!u || u.state === 'leave') return;
    const s = this.s;
    const cfg = tuning.unicorn;
    u.toss = 1;
    sfx.whinny(0.7);
    sfx.buzz(10);
    u.taps = u.taps.filter((t) => s.time - t < cfg.tapWindowSec);
    u.taps.push(s.time);
    if (u.taps.length >= cfg.tapsToShoo) {
      u.state = 'leave';
      s.pickables = s.pickables.filter((x) => x !== u.mesh);
    }
  }

  /** Its light (as a candle's), and its gardens', for the lit space: the hands keep out of them. */
  lights() {
    const u = this.u;
    const out = this.patches.map((q) => ({ x: q.pos.x, z: q.pos.z, r: tuning.unicorn.patchLight }));
    if (u && u.state !== 'arrive') out.push({ x: u.pos.x, z: u.pos.z, r: tuning.unicorn.lightRadius });
    return out;
  }

  /** Somewhere in the light it hasn't greened yet. */
  freshGround() {
    const s = this.s;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.3 + Math.random() * (s.lightRadius - 0.4);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85);
      if (this.patches.some((q) => q.pos.distanceTo(p) < 0.25)) continue;
      return p;
    }
    return null;
  }

  /** Step toward goal; returns the distance before the step. */
  move(u, goal, speed, dt, stop = 0) {
    const to = goal.clone().sub(u.pos).setY(0);
    const d = to.length();
    if (d > stop && d > 1e-4) {
      u.heading = Math.atan2(-to.z, to.x);
      u.pos.addScaledVector(to.normalize(), Math.min(d - stop, speed * dt));
    }
    return d;
  }

  /** realDt for movement and look, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.unicorn;
    const gardens = s.cherubs?.gardens ?? [];
    if (!this.came) {
      if (gardens.length >= cfg.gardensToSummon) {
        this.summonIn = (this.summonIn ?? cfg.summonDelaySec) - gameDt;
        if (this.summonIn <= 0) this.arrive();
      }
      return;
    }
    // its gardens grow in, each over a moment
    const pr = tuning.unicorn.patchRadius / tuning.cherub.gardenRadius;
    for (const q of this.patches) {
      if (q.grow >= 1) continue;
      q.grow = Math.min(1, q.grow + dt / 1.2);
      q.mesh.scale.setScalar(Math.max(0.01, pr * q.grow * (2 - q.grow)));
    }
    const u = this.u;
    if (!u) return;
    u.t += dt;
    u.toss = Math.max(0, u.toss - dt * 1.5);
    let speed = 0;
    let mood = 'walk';
    if (u.state === 'arrive' || u.state === 'walk') {
      // to a garden (another than the one it's just grazed), or out over fresh ground
      if (!u.goal) {
        u.goalGarden = null;
        if (u.state === 'walk' && Math.random() < cfg.wanderChance) u.goal = this.freshGround();
        if (!u.goal) {
          const choices = gardens.filter((g) => g !== u.last);
          const g = choices[Math.floor(Math.random() * choices.length)] ?? gardens[0];
          u.goalGarden = g;
          u.goal = g ? g.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1)) : new THREE.Vector3();
        }
      }
      speed = cfg.walkSpeed;
      // garden springs up in its hoofprints, once it's in the light
      if (u.state === 'walk') {
        u.walked = (u.walked ?? 0) + speed * dt;
        if (u.walked >= cfg.patchEvery) {
          u.walked = 0;
          this.sprout(u.pos);
        }
      }
      if (this.move(u, u.goal, speed, dt, 0.02) < 0.05) {
        u.state = 'graze';
        u.grazeFor = cfg.grazeSec * (0.7 + Math.random() * 0.6);
        u.last = u.goalGarden;
        u.goal = null;
      }
    } else if (u.state === 'graze') {
      mood = 'graze';
      u.grazeFor -= gameDt;
      if (u.grazeFor <= 0) u.state = 'walk';
    } else if (u.state === 'leave') {
      const out = u.pos.clone().setY(0);
      if (out.lengthSq() < 1e-4) out.set(0, 0, 1);
      out.setLength(s.lightRadius + 0.9);
      speed = cfg.walkSpeed * 2;
      this.move(u, out, speed, dt);
      if (Math.hypot(u.pos.x, u.pos.z) > s.lightRadius + 0.8) {
        u.mesh.removeFromParent();
        this.u = null;
        return;
      }
    }
    u.pos.y = s.groundHeight(u.pos.x, u.pos.z);
    // its horn's light comes up as it comes into the light
    u.glow.intensity += ((u.state === 'leave' ? 0 : cfg.glow) - u.glow.intensity) * Math.min(1, dt * 0.8);
    // skeletons and hounds keep clear of it
    const shy = cfg.shyRadius;
    for (const k of [...(s.horde?.list ?? []), ...(s.hounds?.list ?? [])]) {
      if (['held', 'thrown', 'dying', 'summon'].includes(k.state)) continue;
      const away = k.pos.clone().sub(u.pos).setY(0);
      const d = away.length();
      if (d < shy && d > 1e-4) {
        k.pos.addScaledVector(away.normalize(), Math.min(shy - d, 0.4 * dt));
        if (k.grabbing) s.horde.release(k);
      }
    }
    // the beest grows content near it
    const b = s.beest;
    if (b && b.temper !== undefined && Math.hypot(b.pos.x - u.pos.x, b.pos.z - u.pos.z) < cfg.calmRadius) {
      b.temper = Math.max(-1, b.temper - cfg.calms * gameDt);
    }
    // a shimmer about it now and then
    if (Math.random() < dt * 2) {
      s.flames.spawn({
        pos: u.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.1 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2)),
        vel: new THREE.Vector3(0, 0.05, 0),
        life: 0.9,
        size: 0.008,
        grow: -0.5,
        colors: [new THREE.Color(0xfffff0), new THREE.Color(0xd8c8ff)],
      });
    }
    this.pose(u, dt, speed, mood);
  }

  pose(u, dt, speed, mood) {
    const p = u.parts;
    const m = u.mesh;
    m.position.copy(u.pos);
    let turn = u.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 4);
    u.step += dt * speed * 38;
    const moving = speed > 0.01;
    for (const [i, leg] of p.legs.entries()) {
      const ph = u.step + (i === 0 || i === 3 ? 0 : Math.PI);
      const swing = moving ? 0.35 * Math.sin(ph) : 0;
      const lift = moving ? 0.5 * Math.max(0, Math.cos(ph)) : 0;
      if (leg.front) {
        leg.hip.rotation.z = swing;
        leg.knee.rotation.z = -lift;
      } else {
        leg.hip.rotation.z = swing - 0.1;
        leg.knee.rotation.z = 0.15 + lift * 0.8;
      }
    }
    m.position.y += moving ? 0.004 * Math.abs(Math.sin(u.step)) : 0;
    // grazing: head down to the green, jaw working; walking: head up, nodding; tossed when poked
    const headGoal = mood === 'graze' ? -1.4 : 0.05 + (moving ? Math.sin(u.step * 2) * 0.05 : 0);
    p.neck.rotation.z += (headGoal + 0.5 * u.toss - p.neck.rotation.z) * Math.min(1, dt * 3);
    p.head.rotation.y = Math.sin(u.t * 9) * 0.3 * u.toss;
    p.jaw.rotation.z = mood === 'graze' ? -0.15 * Math.abs(Math.sin(u.t * 6)) : 0;
    // its tail swishes
    for (const [i, seg] of p.tail.entries()) seg.rotation.y = Math.sin(u.t * 2.2 - i * 0.6) * 0.25;
  }

  meters() {
    if (!this.came && !(this.s.cherubs?.gardens.length)) return {};
    const u = this.u;
    const out = { unicorn: this.came ? (u ? u.state : 'gone') : `at ${tuning.unicorn.gardensToSummon} gardens (${this.s.cherubs.gardens.length} now)` };
    if (this.came) out.garden = `${this.gardenArea().toFixed(2)} of ${tuning.fountain.gardenArea} m² (${this.patches.length} patches)`;
    return out;
  }
}
