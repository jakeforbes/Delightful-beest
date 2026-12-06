// Cherubs: after the beest's second evolution, now and then a cherub flutters down out of the
// dark. It means no harm: left alone, it hovers low over a spot and the ground under it turns to
// a little green garden, and then it flies away. A tap startles it off to another spot; three
// kill it (it bursts into feathers and petals). A hungry or fierce beest goes after it and
// gulps it down. See 5.6b (cherubs) in docs/design.md.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeCherub, makeGarden } from './models.js';

let nextId = 1;

export class Cherubs {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    this.gardens = [];
    this.clock = 0;
    this.nextAt = null; // set once the beest has evolved twice
  }

  /** Living cherubs, as prey for a hunting beest: { pos, state, kill() }. */
  get preys() {
    return this.list.filter((c) => ['garden', 'arrive', 'startled'].includes(c.state));
  }

  /** A spot for it to tend: somewhere in the light, not on a garden already there. */
  /** Does the beest sing? (an evolved singer, the heavenly choir, or the choir beest) */
  singer() {
    const b = this.s.beest;
    return !!(b && (b.evolved?.sings || b.traits?.choir || b.evolved2?.fights === 'charm'));
  }

  pickSpot(avoid = null, near = null) {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      // anywhere in the light, or out at its edge; or, drawn by its singing, near the beest
      const r = near ? 0.15 + Math.random() * (tuning.cherub.singerSpotNear - 0.15) : 0.35 + Math.random() * 0.9;
      const p = near
        ? new THREE.Vector3(near.x + Math.cos(a) * r, 0, near.z + Math.sin(a) * r * 0.85)
        : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85);
      if (avoid && p.distanceTo(avoid) < 0.3) continue;
      if (this.gardens.some((g) => g.pos.distanceTo(p) < tuning.cherub.gardenRadius * 2)) continue;
      return p;
    }
    return new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 0.8);
  }

  spawn() {
    const s = this.s;
    const mesh = makeCherub();
    mesh.scale.setScalar(tuning.cherub.size);
    const b = s.beest;
    const spot = this.pickSpot(null, this.singer() && b ? b.pos : null);
    const from = spot.clone().setLength(2.2).setY(1.4);
    mesh.position.copy(from);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.05;
    mesh.add(target);
    const c = {
      id: nextId++,
      name: 'cherub',
      mesh,
      pos: mesh.position,
      spot,
      state: 'arrive', // arrive | garden | startled | leave
      taps: 0,
      tend: 0, // game time spent tending its spot, left alone
      garden: null,
      phase: Math.random() * 10,
      pickPriority: true,
      onTap: () => this.tap(c),
      /** Caught by the beest: gulped down in a burst of feathers. */
      kill: () => this.eaten(c),
    };
    mesh.traverse((o) => (o.userData.entity = c));
    s.pickables.push(mesh);
    this.list.push(c);
    sfx.coo();
    return c;
  }

  /** One tap startles it off to another spot (its garden starts over); three kill it. */
  tap(c) {
    if (!this.list.includes(c) || c.state === 'leave') return;
    c.taps++;
    sfx.buzz(12);
    if (c.taps >= tuning.cherub.tapsToKill) return this.burst(c);
    this.startle(c);
  }

  /** Startled: it squeaks and flits off to another spot (its half-grown garden withers). */
  startle(c) {
    if (!this.list.includes(c) || c.state === 'leave') return;
    sfx.squeak();
    c.state = 'startled';
    c.tend = 0;
    if (c.garden) {
      // the half-grown garden withers away
      c.garden.removeFromParent();
      c.garden = null;
    }
    c.spot = this.pickSpot(c.spot);
    c.startle = 1;
  }

  /** It bursts into feathers and petals. */
  burst(c, quiet = false) {
    const s = this.s;
    // killed by a tap or the beest (not by a hound or the frog): every third summons a hound of Hell
    if (!c.byWild && this.list.includes(c)) s.hounds?.cherubKilled();
    if (!quiet) {
      sfx.featherPop();
      sfx.coo(true);
    }
    for (let i = 0; i < 18; i++) {
      s.smoke.spawn({
        pos: c.pos.clone().add(new THREE.Vector3(0, 0.05, 0)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.4, (Math.random() - 0.5) * 0.5),
        life: 1.4,
        size: 0.015,
        grow: 0,
        colors: i % 3 ? [new THREE.Color(0xffffff), new THREE.Color(0xe8e0d8)] : [new THREE.Color(0xf0a0b0), new THREE.Color(0xc06080)],
        opacity: 0.9,
        gravity: 0.35,
      });
    }
    this.remove(c);
  }

  /** Snapped up by the beest. Returns null: there's nothing left of it to eat after. */
  eaten(c) {
    if (!this.list.includes(c)) return null;
    const b = this.s.beest;
    this.burst(c, true);
    sfx.snap();
    sfx.squeak();
    if (b && b.belly.wantsFood) {
      b.belly.eat('cherub', 1);
      b.eating = { t: 0, kind: 'cherub', chews: 0 };
    }
    return null;
  }

  remove(c) {
    c.mesh.removeFromParent();
    this.s.pickables = this.s.pickables.filter((x) => x !== c.mesh);
    this.list = this.list.filter((x) => x !== c);
  }

  /** realDt for flight, gameDt for tending and timing. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.cherub;
    const b = s.beest;
    if (b?.evolved2 && this.nextAt === null) this.nextAt = this.clock + cfg.firstAfterSec;
    if (this.nextAt !== null) {
      this.clock += gameDt;
      const ok = b && !['dead', 'taken'].includes(b.state);
      // a beest that sings draws them: more often, more at once, and each song brings one sooner
      const singer = this.singer();
      if (singer && b.singing > 0 && !this.heardSong) {
        this.heardSong = true;
        this.nextAt -= cfg.songDraws;
      }
      if (!(b?.singing > 0)) this.heardSong = false;
      const most = singer ? cfg.singerMaxAlive : cfg.maxAlive;
      if (ok && this.clock >= this.nextAt && this.list.length < most) {
        this.nextAt = this.clock + cfg.everySec * (singer ? cfg.singerEvery : 1);
        this.spawn();
      }
    }
    for (const c of [...this.list]) this.updateOne(c, dt, gameDt);
    for (const g of this.gardens) g.update?.(dt);
  }

  updateOne(c, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.cherub;
    c.phase += dt;
    const ground = s.groundHeight(c.spot.x, c.spot.z);
    // where it's flying to: over its spot, low while it tends it, higher when startled
    let goal;
    let speed = cfg.flySpeed;
    if (c.state === 'leave') {
      goal = c.spot.clone().setLength(2.5).setY(1.6);
      speed *= 1.2;
    } else {
      const low = c.state === 'garden' ? cfg.tendHeight : 0.3;
      goal = new THREE.Vector3(c.spot.x, ground + low, c.spot.z);
      if (c.state === 'startled') speed *= 1.8;
    }
    const to = goal.clone().sub(c.pos);
    const d = to.length();
    if (d > 0.01) c.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
    // bob in the air, wings beating
    const bob = Math.sin(c.phase * 4) * 0.012;
    c.mesh.userData.body.position.y = bob;
    const flap = Math.sin(c.phase * (c.state === 'garden' ? 18 : 28));
    for (const w of c.mesh.userData.wings) w.rotation.y = w.userData.s * (0.3 + 0.7 * Math.abs(flap));
    c.mesh.rotation.y = Math.atan2(-(goal.z - c.pos.z), goal.x - c.pos.x) * (d > 0.05 ? 1 : 0) + (d > 0.05 ? 0 : Math.sin(c.phase * 0.6) * 0.4);
    c.startle = Math.max(0, (c.startle ?? 0) - dt * 2);
    if (Math.random() < dt * 0.4) sfx.flutter();
    if (c.state === 'leave') {
      if (c.pos.length() > 2.3) this.remove(c);
      return;
    }
    if ((c.state === 'arrive' || c.state === 'startled') && d < 0.03) c.state = 'garden';
    if (c.state !== 'garden') return;
    // left alone, the ground under it greens
    c.tend += gameDt;
    if (c.tend < cfg.gardenStartSec) return;
    if (!c.garden) {
      c.garden = makeGarden(Math.floor(Math.random() * 1e6));
      c.garden.position.set(c.spot.x, ground + 0.004, c.spot.z);
      c.garden.scale.setScalar(0.01);
      s.scene.add(c.garden);
      c.garden.userData.pos = c.spot.clone();
      sfx.coo();
    }
    const k = Math.min(1, (c.tend - cfg.gardenStartSec) / cfg.gardenSec);
    c.garden.scale.setScalar(0.01 + 0.99 * k);
    if (Math.random() < dt * 2) {
      s.smoke.spawn({
        pos: c.pos.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.05, -0.08, (Math.random() - 0.5) * 0.05),
        life: 1,
        size: 0.01,
        grow: -0.5,
        colors: [new THREE.Color(0xfff8c0), new THREE.Color(0xa0d080)],
        opacity: 0.8,
      });
    }
    if (k >= 1) {
      // done: it flies away, and the garden stays
      this.gardens.push({ pos: c.spot.clone(), mesh: c.garden });
      // a grown garden gives off a soft green-gold light of its own, and keeps the dark off
      const glow = new THREE.PointLight(0xd8f0a0, cfg.gardenGlow, cfg.gardenLight * 2.8, 1.5);
      glow.position.y = 0.25;
      c.garden.add(glow);
      c.garden = null;
      c.state = 'leave';
      sfx.chime(0.5);
      sfx.coo();
    }
  }

  meters() {
    if (!this.list.length && !this.gardens.length && this.nextAt === null) return {};
    const cfg = tuning.cherub;
    return {
      cherubs:
        this.list.map((c) => (c.state === 'garden' ? `tending ${Math.max(0, cfg.gardenStartSec + cfg.gardenSec - c.tend).toFixed(0)}s` : c.state)).join(', ') ||
        (this.nextAt !== null ? `next in ${Math.max(0, this.nextAt - this.clock).toFixed(0)}s` : '-'),
      ...(this.gardens.length ? { gardens: this.gardens.length } : {}),
    };
  }
}
