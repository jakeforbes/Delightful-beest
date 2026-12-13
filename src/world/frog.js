// The frog. See 5.5 (flies) in docs/design.md.
//
// When the flies gather (`frog.summonAt` of them about), a small warty frog hops in out of the
// dark and sets to work: it sits, eyes them, and snatches them out of the air with a long
// sticky tongue, hopping after them when they're out of reach. Fed on flies it grows a little
// every few; full grown, it stands up on its hind legs with a little blunderbuss and shoots them
// instead (a gold coin for the purse each; now and then a nice shot: "NICE SHOT!", and more). Grown, it goes for cherubs too (a low
// one in reach, with its tongue still), though it doesn't always get them; and when
// it's eaten enough cherubs it takes the veil, like the pig in a nun's habit in Bosch's Hell.
// Poked enough it hops off; and when there have been no flies for a good while, it leaves (and
// comes back as it was, when they gather again). Once the Fountain of Life has risen, it hops
// over into its pool and lives there, paddling about, snatching what comes near (it doesn't
// leave it for want of flies).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeFrog, addNunHabit, makeBlunderbuss, BOX } from './models.js';
import { popCaption } from '../ui/popup.js';

export class Frogs {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.frog = null;
    this.eaten = { fly: 0, cherub: 0 };
    this.shot = 0; // flies it's shot, grown (a coin for each)
    this.nice = 0; // of them, nice shots
    this.niceIn = tuning.frog.gun.niceGapSec[0]; // game time till a shot may be a nice one
    this.stage = 'small'; // small | grown | nun (it keeps it between visits)
    this.BOXW = BOX.w / 2 - BOX.wall; // the pool's half-width and half-depth (the box's inside)
    this.BOXD = BOX.d / 2 - BOX.wall;
  }

  /** Its size for what it's become (small, it grows a step every `frog.growEveryFlies` flies). */
  sizeFor(stage = this.stage) {
    const cfg = tuning.frog;
    if (stage === 'small') {
      const steps = Math.floor(cfg.grownAtFlies / cfg.growEveryFlies);
      const step = Math.min(steps, Math.floor(this.eaten.fly / cfg.growEveryFlies));
      return cfg.smallSize + ((cfg.size - cfg.smallSize) * step) / steps;
    }
    return { grown: cfg.size, nun: cfg.nunSize }[stage];
  }

  /** Grown: it stands on its hind legs and carries a blunderbuss. */
  get armed() {
    return this.stage !== 'small';
  }

  /** Give it its blunderbuss (held at its chest, along its front). */
  arm(f) {
    if (f.gun) return;
    const gun = makeBlunderbuss();
    gun.position.set(0.03, 0.13, 0.014);
    gun.visible = false; // (till it's up on its legs)
    f.mesh.add(gun);
    gun.traverse((o) => (o.userData.entity = f));
    f.gun = gun;
  }

  /** How far its reach goes, at its size (the tuning's figures are for a grown frog). */
  reach(x) {
    return (x * (this.frog?.mesh.scale.x ?? this.sizeFor())) / tuning.frog.size;
  }

  /** The fountain, once it's risen (the frog lives in its pool), or null. */
  fountain() {
    const F = this.s.fountain;
    return F?.f && F.f.rise >= 1 ? F : null;
  }

  /** In the fountain's pool (and clear of its rock)? */
  inPool(p) {
    const F = this.fountain();
    return !!F && F.inPool(p);
  }

  /** The water's surface, if there's a fountain. */
  waterY() {
    const f = this.s.fountain.f;
    return f.mesh.position.y + f.level;
  }

  /** How far out from its rock a point is: under 1, inside it. */
  rockE(p) {
    const k = this.s.fountain.f.mesh.userData.spire.scale.x;
    return Math.hypot(p.x / (0.115 * k), p.z / (0.09 * k));
  }

  /** A spot in the pool, open water between the rock and the rim, near `near` if it can be. */
  poolSpot(near) {
    const { BOXW, BOXD } = this;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < 40; i++) {
      const p = new THREE.Vector3((Math.random() * 2 - 1) * (BOXW - 0.06), 0, (Math.random() * 2 - 1) * (BOXD - 0.05));
      if (this.rockE(p) < 1.3) continue;
      const d = near ? p.distanceTo(near.clone().setY(0)) : Math.random();
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best ?? new THREE.Vector3((near?.x ?? 1) < 0 ? -(BOXW - 0.08) : BOXW - 0.08, 0, 0);
  }

  liveFlies() {
    return (this.s.flies ?? []).filter((f) => f.state !== 'dead' && !f.caught);
  }

  /** It hops in out of the dark, toward the flies. */
  arrive() {
    const s = this.s;
    const cfg = tuning.frog;
    const mesh = makeFrog(Math.floor(Math.random() * 1000));
    if (this.stage === 'nun') addNunHabit(mesh);
    mesh.scale.setScalar(this.sizeFor());
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.04, 0);
    mesh.add(target);
    // from the dark, toward the front or the sides (where it'll be seen coming)
    const a = -0.1 * Math.PI + Math.random() * 1.2 * Math.PI;
    const R = s.lightRadius + 0.35;
    const pos = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R * 0.85);
    const frog = {
      name: 'frog',
      mesh,
      parts: { ...mesh.userData },
      pos,
      heading: Math.atan2(pos.z, -pos.x),
      state: 'sit', // sit | hop | tongue | leave
      hop: null,
      catchIn: 1,
      hopIn: 0,
      croakIn: 2,
      croak: 0,
      quietFor: 0,
      taps: [],
      pickPriority: true,
      onTap: () => this.poked(),
    };
    mesh.traverse((o) => (o.userData.entity = frog));
    frog.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.frog = frog;
    if (this.armed) {
      this.arm(frog);
      frog.stand = 1;
    }
    sfx.croak();
    // in it comes, hop by hop
    this.hopTo(frog, pos.clone().multiplyScalar((s.lightRadius - 0.25) / R));
  }

  /** A hop toward `to` (or as far as one hop goes), kept inside the play space. */
  hopTo(f, to, big = false) {
    const cfg = tuning.frog;
    const b = this.s.light.bounds;
    const dir = to.clone().sub(f.pos).setY(0);
    const d = Math.min(dir.length(), this.reach(cfg.hopDistance) * (big ? 1.6 : 1));
    if (d < 0.01) return;
    const goal = f.pos.clone().add(dir.setLength(d));
    goal.x = Math.min(b.xMax - 0.05, Math.max(b.xMin + 0.05, goal.x));
    goal.z = Math.min(b.zMax - 0.05, Math.max(b.zMin + 0.05, goal.z));
    f.hop = { from: f.pos.clone(), to: goal, t: 0, dur: cfg.hopSec * (0.8 + d / cfg.hopDistance * 0.4), height: 0.05 + d * 0.35 };
    f.heading = Math.atan2(-(goal.z - f.pos.z), goal.x - f.pos.x);
    f.state = 'hop';
  }

  poked() {
    const f = this.frog;
    if (!f || f.state === 'leave') return;
    const s = this.s;
    const cfg = tuning.frog;
    sfx.croak();
    sfx.buzz(10);
    f.croak = 1;
    f.taps = f.taps.filter((t) => s.time - t < cfg.tapWindowSec);
    f.taps.push(s.time);
    if (f.taps.length >= cfg.tapsToShoo) return this.leave();
    if (f.state === 'sit') {
      if (this.inPool(f.pos)) return this.hopTo(f, this.poolSpot(), true); // (to another bit of the pool)
      const a = Math.random() * Math.PI * 2;
      this.hopTo(f, f.pos.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.2)), true);
    }
  }

  leave() {
    const f = this.frog;
    f.state = 'leave';
    f.hop = null;
    this.s.pickables = this.s.pickables.filter((x) => x !== f.mesh);
  }

  /** Something to snatch, in reach of its tongue: a fly, or a low cherub. */
  findPrey(f) {
    const cfg = tuning.frog;
    const mouth = f.parts.head.getWorldPosition(new THREE.Vector3());
    let best = null;
    let bestD = this.reach(cfg.tongueReach);
    const high = this.reach(cfg.reachHeight);
    for (const fly of this.armed ? [] : this.liveFlies()) {
      // (armed, flies are for the blunderbuss)
      const d = fly.pos.distanceTo(mouth);
      if (d < bestD && fly.pos.y < high) {
        bestD = d;
        best = { kind: 'fly', it: fly, at: () => fly.pos.clone() };
      }
    }
    if (best || this.stage === 'small') return best; // (too small yet for cherubs)
    for (const c of this.s.cherubs?.preys ?? []) {
      const d = c.pos.distanceTo(mouth);
      if (d < this.reach(cfg.tongueReach) && c.pos.y < high) return { kind: 'cherub', it: c, at: () => c.pos.clone().add(new THREE.Vector3(0, 0.03, 0)) };
    }
    return null;
  }

  /** A fly for the blunderbuss: the nearest in its reach and low enough. */
  findShot(f) {
    const g = tuning.frog.gun;
    let best = null;
    let bestD = this.reach(g.reach);
    for (const fly of this.liveFlies()) {
      const d = Math.hypot(fly.pos.x - f.pos.x, fly.pos.z - f.pos.z);
      if (d < bestD && fly.pos.y < this.reach(g.height)) {
        bestD = d;
        best = fly;
      }
    }
    return best;
  }

  /** Bang: the fly drops dead, out of the air, and the player's paid for the shot. */
  fire(f, fly) {
    const s = this.s;
    const g = tuning.frog.gun;
    sfx.gunshot();
    f.kick = 1;
    f.mesh.updateMatrixWorld(true);
    const muzzle = f.gun.userData.muzzle.getWorldPosition(new THREE.Vector3());
    const dir = fly.pos.clone().sub(muzzle).normalize();
    // a flash and a cloud of smoke out of the bell
    s.smoke.spawn({ pos: muzzle.clone(), vel: dir.clone().multiplyScalar(0.1), life: 0.12, size: 0.03, grow: 1, colors: [new THREE.Color(0xfff0a0), new THREE.Color(0xff7a20)], opacity: 1 });
    for (let i = 0; i < 9; i++) {
      s.smoke.spawn({
        pos: muzzle.clone(),
        vel: dir.clone().multiplyScalar(0.25 + Math.random() * 0.35).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05 + Math.random() * 0.08, (Math.random() - 0.5) * 0.12)),
        life: 1 + Math.random() * 0.8,
        size: 0.02 + Math.random() * 0.015,
        grow: 2,
        colors: [new THREE.Color(0xd8d0c0), new THREE.Color(0x6a6460)],
        opacity: 0.65,
      });
    }
    if (fly.state === 'dead' || !(s.flies ?? []).includes(fly)) return; // (gone before it fired)
    // the fly: a puff of bits, and it drops dead, flung a little, to be eaten
    for (let i = 0; i < 5; i++) {
      s.smoke.spawn({ pos: fly.pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, Math.random() * 0.3, (Math.random() - 0.5) * 0.4), life: 0.4, size: 0.006, grow: 0, colors: [new THREE.Color(0x202018), new THREE.Color(0x60584a)], opacity: 0.9, gravity: 1 });
    }
    const at = fly.pos.clone();
    const dead = s.killFly(fly);
    dead?.body?.setLinvel({ x: dir.x * 0.6, y: 0.4, z: dir.z * 0.6 }, true);
    this.shot++;
    // the pay: a coin, quietly; now and then (not too often) a nice shot: NICE SHOT! and more
    const nice = this.niceIn <= 0 && Math.random() < g.niceChance;
    const coins = nice ? g.niceCoins : g.coins;
    s.purse = (s.purse ?? 0) + coins;
    s.coinsShot = (s.coinsShot ?? 0) + coins;
    s.purseUI?.bump();
    s.afterDelay(0.05, () => sfx.clink());
    if (!nice) return;
    this.nice++;
    this.niceIn = g.niceGapSec[0] + Math.random() * (g.niceGapSec[1] - g.niceGapSec[0]);
    s.afterDelay(0.05, () => sfx.arcade());
    const v = at.project(s.camera);
    const el = document.getElementById('stage');
    const w = el?.clientWidth ?? window.innerWidth;
    const h = el?.clientHeight ?? window.innerHeight;
    if (Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 && v.z < 1) popCaption(((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, 'NICE SHOT!', `+${coins} GOLD`);
  }

  /** Drawing a bead on a fly, then firing (game time). */
  updateAim(f, dt, gameDt) {
    const g = tuning.frog.gun;
    const A = f.aim;
    A.t += gameDt;
    const fly = A.fly;
    if (fly.state !== 'dead') {
      f.heading = Math.atan2(-(fly.pos.z - f.pos.z), fly.pos.x - f.pos.x);
      f.mesh.updateMatrixWorld(true);
      const from = f.gun.getWorldPosition(new THREE.Vector3());
      f.aimPitch = Math.max(-0.4, Math.min(1.1, Math.atan2(fly.pos.y - from.y, Math.hypot(fly.pos.x - from.x, fly.pos.z - from.z))));
    }
    if (A.t >= g.aimSec && !A.fired) {
      A.fired = true;
      if (fly.state !== 'dead') this.fire(f, fly);
    }
    if (A.t >= g.aimSec + 0.5) {
      f.aim = null;
      f.state = 'sit';
    }
  }

  /** Out shoots the tongue. */
  snatch(f, prey) {
    const s = this.s;
    const cfg = tuning.frog;
    f.state = 'tongue';
    const target = prey.at();
    f.heading = Math.atan2(-(target.z - f.pos.z), target.x - f.pos.x);
    f.lick = { prey, target, t: 0, got: false };
    if (prey.kind === 'fly') {
      // stuck fast the moment it's aimed at: it stops buzzing about
      const fly = prey.it;
      fly.caught = true;
      s.removeFly?.(fly);
    } else {
      f.lick.got = Math.random() < (this.stage === 'nun' ? cfg.nunCherubChance : cfg.cherubChance);
    }
    sfx.tongue();
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.frog;
    const f = this.frog;
    if (!f) {
      if (this.liveFlies().length >= cfg.summonAt) this.arrive();
      return;
    }
    const p = f.parts;
    f.croak = Math.max(0, f.croak - dt * 1.5);
    const groundAt = (x, z) => {
      // in the fountain, it sits low in the water
      if (this.inPool({ x, z })) return this.waterY() - cfg.fountainSink * (f.mesh.scale.x / cfg.size);
      return s.horde ? s.horde.footHeight(x, z) : s.groundHeight(x, z);
    };
    const swimming = this.inPool(f.pos);

    if (f.state === 'leave') {
      // hop, hop, away into the dark, and gone
      if (!f.hop) {
        const out = f.pos.clone().setY(0);
        if (out.lengthSq() < 1e-4) out.set(0, 0, 1);
        out.setLength(s.lightRadius + 0.8);
        const dir = out.sub(f.pos).setY(0);
        const goal = f.pos.clone().add(dir.setLength(Math.min(dir.length(), cfg.hopDistance * 1.5)));
        f.hop = { from: f.pos.clone(), to: goal, t: 0, dur: cfg.hopSec, height: 0.08 };
        f.heading = Math.atan2(-(goal.z - f.pos.z), goal.x - f.pos.x);
        if (Math.hypot(f.pos.x, f.pos.z) > s.lightRadius + 0.7) {
          f.mesh.removeFromParent();
          this.frog = null;
          return;
        }
      }
    }

    if (f.hop) {
      const h = f.hop;
      h.t += dt / h.dur;
      const k = Math.min(1, h.t);
      f.pos.lerpVectors(h.from, h.to, k);
      f.pos.y = groundAt(f.pos.x, f.pos.z) + Math.sin(Math.PI * k) * h.height;
      f.legs = Math.sin(Math.PI * k);
      if (k >= 1) {
        f.hop = null;
        f.legs = 0;
        // (never left standing in the fountain's rock)
        if (this.inPool(f.pos) && this.rockE(f.pos) < 1.15) f.pos.multiplyScalar(1.15 / Math.max(0.05, this.rockE(f.pos)));
        f.pos.y = groundAt(f.pos.x, f.pos.z);
        if (f.state === 'hop') f.state = 'sit';
        if (this.inPool(f.pos)) this.splash(f, !this.inPool(h.from));
        else if (Math.random() < 0.3) sfx.squelch(0.15);
      }
    } else if (f.state === 'tongue') {
      this.updateTongue(f, dt);
    } else if (f.state === 'aim') {
      this.updateAim(f, dt, gameDt);
    } else if (f.state === 'sit') {
      f.pos.y = groundAt(f.pos.x, f.pos.z);
      f.catchIn -= gameDt;
      f.hopIn -= gameDt;
      const flies = this.liveFlies();
      f.shootIn = (f.shootIn ?? 0) - gameDt;
      this.niceIn -= gameDt;
      const shot = this.armed && f.gun && (f.stand ?? 0) > 0.9 && f.shootIn <= 0 ? this.findShot(f) : null;
      const prey = !shot && f.catchIn <= 0 ? this.findPrey(f) : null;
      if (shot) {
        // up comes the blunderbuss
        f.shootIn = tuning.frog.gun.everySec;
        f.state = 'aim';
        f.aim = { fly: shot, t: 0 };
        sfx.lockClick?.();
      } else if (prey) {
        f.catchIn = cfg.catchEverySec;
        this.snatch(f, prey);
      } else if (this.fountain() && !swimming) {
        // the fountain's risen: over to its pool, hop by hop
        if (f.hopIn <= 0) {
          f.hopIn = cfg.fountainHopEverySec;
          if (!f.home || this.rockE(f.home) < 1.3) f.home = this.poolSpot(f.pos);
          this.hopTo(f, f.home);
        }
      } else if (swimming) {
        // paddling about its pool: now and then a hop to another bit of it
        f.home = null;
        if (f.hopIn <= 0) {
          f.hopIn = cfg.fountainPaddleSec * (0.6 + Math.random() * 0.8);
          const flyIn = flies.find((x) => this.inPool(x.pos));
          this.hopTo(f, flyIn ? this.poolSpot(flyIn.pos) : this.poolSpot(f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.3))));
        }
        if (Math.random() < dt * 0.6) this.ripple(f, 0.6);
      } else if (f.hopIn <= 0 && flies.length) {
        // after the nearest of them
        f.hopIn = cfg.hopEverySec * (0.7 + Math.random() * 0.6);
        let near = flies[0];
        for (const fly of flies) if (fly.pos.distanceToSquared(f.pos) < near.pos.distanceToSquared(f.pos)) near = fly;
        const reach = this.armed ? this.reach(cfg.gun.reach) * 0.8 : this.reach(cfg.tongueReach) * 0.6; // (armed, it needn't go so near)
        if (Math.hypot(near.pos.x - f.pos.x, near.pos.z - f.pos.z) > reach) this.hopTo(f, near.pos.clone().setY(0));
      } else if (f.hopIn <= 0 && this.stage !== 'small') {
        // a low cherub, out of reach: it goes after that too
        const c = (s.cherubs?.preys ?? []).find((q) => q.pos.y < cfg.reachHeight);
        f.hopIn = cfg.hopEverySec * (1 + Math.random());
        if (c && Math.random() < 0.6) this.hopTo(f, c.pos.clone().setY(0));
      }
      // no flies for long: off it goes
      f.quietFor = flies.length || swimming ? 0 : f.quietFor + gameDt; // (in the fountain, it stays)
      if (f.quietFor > cfg.leaveAfterSec) this.leave();
      // now and then, a croak, its throat swelling
      f.croakIn -= dt;
      if (f.croakIn <= 0) {
        f.croakIn = 4 + Math.random() * 6;
        f.croak = 1;
        sfx.croak();
      }
    }
    this.pose(f, dt);
  }

  updateTongue(f, dt) {
    const s = this.s;
    const L = f.lick;
    const tongue = f.parts.tongue;
    L.t += dt;
    const out = 0.11;
    const back = 0.16;
    // aimed at the prey, in the head's own frame
    f.mesh.updateMatrixWorld(true);
    const local = f.parts.head.worldToLocal(L.target.clone()).sub(tongue.position);
    const len = local.length();
    tongue.visible = true;
    tongue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), local.clone().normalize());
    let k;
    if (L.t < out) k = L.t / out;
    else {
      // reached: the fly (or the cherub) stuck to its tip, and back it comes
      if (!L.stuck) {
        L.stuck = true;
        if (L.prey.kind === 'fly') {
          const m = L.prey.it.mesh;
          tongue.userData.tip.add(m);
          m.position.set(0, 0, 0);
          m.scale.setScalar(tuning.flies.size / f.mesh.scale.x); // (the tip undoes the tongue's stretch)
          this.eaten.fly++;
          if (this.stage === 'small') {
            if (this.eaten.fly >= tuning.frog.grownAtFlies) s.afterDelay(0.4, () => this.grow(f));
            else if (this.eaten.fly % tuning.frog.growEveryFlies === 0) this.swell(f); // (a little bigger)
          }
        } else if (L.got && s.cherubs.preys.includes(L.prey.it)) {
          L.prey.it.byWild = true; // (the frog's kill summons no hounds)
          s.cherubs.burst(L.prey.it);
          this.eaten.cherub++;
          sfx.croak();
          if (this.stage === 'grown' && this.eaten.cherub >= tuning.frog.evolveAfterCherubs) s.afterDelay(0.8, () => this.takeVeil(f));
        } else {
          s.cherubs.startle(L.prey.it); // a miss: it squeaks and flits away
        }
      }
      k = Math.max(0, 1 - (L.t - out) / back);
    }
    tongue.scale.set(Math.max(0.001, len * k), 1, 1);
    tongue.userData.tip.scale.set(1 / Math.max(0.05, len * k), 1, 1);
    if (L.t >= out + back) {
      tongue.visible = false;
      tongue.scale.set(0.001, 1, 1);
      for (const c of [...tongue.userData.tip.children]) c.removeFromParent();
      f.lick = null;
      f.state = 'sit';
      f.croak = 0.6; // a gulp
      if (L.prey.kind === 'fly') sfx.chew('fly');
    }
  }

  /** A ring spreading on the water round it. */
  ripple(f, strength = 1) {
    const y = this.waterY() + 0.004;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.s.smoke.spawn({
        pos: new THREE.Vector3(f.pos.x + Math.cos(a) * 0.02, y, f.pos.z + Math.sin(a) * 0.02),
        vel: new THREE.Vector3(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08),
        life: 0.8,
        size: 0.008,
        grow: 0.5,
        colors: [new THREE.Color(0xe8f6ff), new THREE.Color(0x90c0dc)],
        opacity: 0.5 * strength,
      });
    }
  }

  /** It lands in the water: a plop (a splash, if it's just jumped in). */
  splash(f, into) {
    const s = this.s;
    sfx.plop?.();
    this.ripple(f, into ? 1 : 0.7);
    if (!into) return;
    sfx.croak();
    for (let i = 0; i < 10; i++) {
      s.smoke.spawn({
        pos: f.pos.clone().setY(this.waterY() + 0.01),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.3),
        life: 0.6,
        size: 0.008,
        grow: 0,
        colors: [new THREE.Color(0xe8f6ff), new THREE.Color(0x90c0dc)],
        opacity: 0.7,
        gravity: 1.2,
        floor: this.waterY(),
      });
    }
  }

  /** Every few flies: a croak, and it swells a little bigger (pose eases it to its new size). */
  swell(f) {
    sfx.croak();
    f.croak = 1;
  }

  /**
   * Fed on enough flies: it swells up to its full size and gets up on its hind legs, and out
   * comes a little blunderbuss.
   */
  grow(f) {
    if (this.stage !== 'small' || this.frog !== f) return;
    const s = this.s;
    this.stage = 'grown';
    sfx.croak();
    s.afterDelay(0.3, () => sfx.croak());
    f.croak = 1;
    this.arm(f);
    s.afterDelay(1.1, () => sfx.lockClick?.());
    f.shootIn = 1.5;
  }

  /**
   * Fed on enough cherubs: in a puff of dark smoke and a toll of a little bell, it comes out of
   * it in a nun's veil and wimple, bigger still.
   */
  takeVeil(f) {
    if (this.stage === 'nun' || this.frog !== f) return;
    const s = this.s;
    this.stage = 'nun';
    for (let i = 0; i < 10; i++) {
      s.smoke.spawn({
        pos: f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.03 + Math.random() * 0.1, (Math.random() - 0.5) * 0.15)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.12, (Math.random() - 0.5) * 0.1),
        life: 1.4,
        size: 0.05,
        grow: 1.5,
        colors: [new THREE.Color(0x3a3036), new THREE.Color(0x141014)],
        opacity: 0.7,
      });
    }
    addNunHabit(f.mesh);
    f.mesh.traverse((o) => (o.userData.entity = f));
    f.parts = { ...f.mesh.userData };
    sfx.handbell(0.7);
    s.afterDelay(0.5, () => sfx.handbell(0.5));
    s.afterDelay(0.9, () => sfx.croak());
    f.croak = 1;
  }

  pose(f, dt) {
    const p = f.parts;
    const m = f.mesh;
    m.position.copy(f.pos);
    // it grows (or swells into its habit) over a moment
    const goal = this.sizeFor();
    if (Math.abs(m.scale.x - goal) > 1e-3) m.scale.setScalar(m.scale.x + (goal - m.scale.x) * Math.min(1, dt * 1.8));
    let turn = f.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 10);
    // in the air its hind legs kick out straight; sat, folded
    const legs = (f.legs ?? 0) || (f.state === 'sit' && this.inPool(f.pos) ? 0.15 + 0.12 * Math.sin(this.s.time * 3) : 0); // (paddling)
    for (const h of p.hind) {
      h.thigh.rotation.z = -0.35 - 0.9 * legs;
      h.shin.rotation.z = -1.1 * legs;
    }
    p.body.rotation.z = 0.25 * legs - (f.state === 'sit' ? 0.12 : 0);
    this.poseStanding(f, dt, legs);
    // the throat swells and falls as it breathes, and balloons as it croaks
    const t = this.s.time;
    const swell = 1 + 0.12 * Math.sin(t * 5) + 1.2 * Math.sin(Math.PI * Math.min(1, f.croak));
    p.throat.scale.set(0.022 * swell, 0.012 * swell, 0.026 * swell);
    p.jaw.rotation.z = f.state === 'tongue' ? -0.35 : -0.05 * f.croak;
    // its eyes follow the nearest fly
    for (const e of p.eyes) e.rotation.y = Math.sin(t * 0.7 + e.position.z * 50) * 0.2;
  }

  /**
   * Grown, it stands: up on its hind legs, its body upright, its face still to the front, its
   * little front legs holding the blunderbuss at its chest (aimed, it tilts up after a fly; fired,
   * it kicks). Blended in over a moment as it gets up.
   */
  poseStanding(f, dt, legs) {
    const p = f.parts;
    const goal = this.armed && f.gun ? 1 : 0;
    f.stand = (f.stand ?? 0) + (goal - (f.stand ?? 0)) * Math.min(1, dt * 2.5);
    const k = f.stand;
    if (k < 0.002 && !f.gun) return;
    const mix = (a, b) => a + (b - a) * k;
    f.kick = Math.max(0, (f.kick ?? 0) - dt * 4);
    const t = this.s.time;
    const hop = legs; // (a hop on its hind legs: they straighten)
    p.body.position.y = mix(0.04, 0.122 + 0.01 * Math.sin(t * 2));
    p.body.rotation.z = mix(p.body.rotation.z, 1.28 - 0.22 * f.kick);
    p.head.rotation.z = mix(0, -1.22 + 0.15 * f.kick);
    for (const [i, h] of p.hind.entries()) {
      const sd = i ? 1 : -1;
      h.thigh.position.set(mix(-0.04, -0.012), mix(0.03, 0.085), sd * mix(0.04, 0.03));
      h.thigh.rotation.z = mix(h.thigh.rotation.z, -1.25 - 0.25 * hop);
      h.shin.rotation.z = mix(h.shin.rotation.z, Math.PI - 0.55 + 0.4 * hop);
      h.foot.rotation.z = mix(0, -(-1.25 - 0.25 * hop + Math.PI - 0.55 + 0.4 * hop) + Math.PI);
      h.foot.position.set(mix(-0.04, -0.056), mix(-0.012, 0), sd * 0.006);
    }
    for (const [i, leg] of p.front.entries()) {
      const sd = i ? 1 : -1;
      leg.position.set(mix(0.04, 0.03), mix(0.03, 0.15), sd * mix(0.032, 0.026));
      leg.rotation.z = mix(-0.25, 1.15 + (f.aimPitch ?? 0) * 0.6);
    }
    if (f.gun) {
      f.gun.visible = k > 0.6;
      const aiming = f.state === 'aim';
      f.aimPitch = aiming ? f.aimPitch ?? 0 : (f.aimPitch ?? 0) * Math.max(0, 1 - dt * 3);
      const rest = 1.15; // (at rest, shouldered: muzzle up by its head)
      const pitchGoal = aiming ? f.aimPitch : rest;
      f.gunPitch = (f.gunPitch ?? rest) + (pitchGoal - (f.gunPitch ?? rest)) * Math.min(1, dt * 8);
      f.gun.rotation.z = f.gunPitch + 0.45 * f.kick;
      const shouldered = Math.max(0, Math.min(1, (f.gunPitch - 0.3) / 0.85)); // (up by its shoulder, off to the side)
      f.gun.position.set(0.03 - 0.015 * f.kick - 0.025 * shouldered, 0.13 - 0.03 * shouldered, 0.014 + 0.02 * shouldered);
    }
  }

  meters() {
    const f = this.frog;
    if (!f && !this.eaten.fly && !this.eaten.cherub) return {};
    const cfg = tuning.frog;
    const next = this.stage === 'small' ? `stands up armed at ${cfg.grownAtFlies} flies` : this.stage === 'grown' ? `takes the veil at ${cfg.evolveAfterCherubs} cherubs` : 'in its habit';
    return { frog: `${this.stage} (${next}), ${f ? f.state + (this.inPool(f.pos) ? ' in the fountain' : '') : 'gone'}; ate ${this.eaten.fly} flies, ${this.eaten.cherub} cherubs; shot ${this.shot} flies (${this.nice} nice; next may be in ${Math.max(0, this.niceIn).toFixed(0)}s)` };
  }
}
