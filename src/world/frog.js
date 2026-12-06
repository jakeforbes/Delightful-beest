// The frog. See 5.5 (flies) in docs/design.md.
//
// When the flies gather (`frog.summonAt` of them about), a small warty frog hops in out of the
// dark and sets to work: it sits, eyes them, and snatches them out of the air with a long
// sticky tongue, hopping after them when they're out of reach. Fed on flies it grows; grown,
// it goes for cherubs too (a low one in reach), though it doesn't always get them; and when
// it's eaten enough cherubs it takes the veil, like the pig in a nun's habit in Bosch's Hell.
// Poked enough it hops off; and when there have been no flies for a good while, it leaves (and
// comes back as it was, when they gather again).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeFrog, addNunHabit } from './models.js';

export class Frogs {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.frog = null;
    this.eaten = { fly: 0, cherub: 0 };
    this.stage = 'small'; // small | grown | nun (it keeps it between visits)
  }

  /** Its size for what it's become. */
  sizeFor(stage = this.stage) {
    const cfg = tuning.frog;
    return { small: cfg.smallSize, grown: cfg.size, nun: cfg.nunSize }[stage];
  }

  /** How far its reach goes, at its size (the tuning's figures are for a grown frog). */
  reach(x) {
    return (x * (this.frog?.mesh.scale.x ?? this.sizeFor())) / tuning.frog.size;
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
    for (const fly of this.liveFlies()) {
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
    const groundAt = (x, z) => (s.horde ? s.horde.footHeight(x, z) : s.groundHeight(x, z));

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
        f.pos.y = groundAt(f.pos.x, f.pos.z);
        if (f.state === 'hop') f.state = 'sit';
        if (Math.random() < 0.3) sfx.squelch(0.15);
      }
    } else if (f.state === 'tongue') {
      this.updateTongue(f, dt);
    } else if (f.state === 'sit') {
      f.pos.y = groundAt(f.pos.x, f.pos.z);
      f.catchIn -= gameDt;
      f.hopIn -= gameDt;
      const flies = this.liveFlies();
      const prey = f.catchIn <= 0 ? this.findPrey(f) : null;
      if (prey) {
        f.catchIn = cfg.catchEverySec;
        this.snatch(f, prey);
      } else if (f.hopIn <= 0 && flies.length) {
        // after the nearest of them
        f.hopIn = cfg.hopEverySec * (0.7 + Math.random() * 0.6);
        let near = flies[0];
        for (const fly of flies) if (fly.pos.distanceToSquared(f.pos) < near.pos.distanceToSquared(f.pos)) near = fly;
        if (Math.hypot(near.pos.x - f.pos.x, near.pos.z - f.pos.z) > this.reach(cfg.tongueReach) * 0.6) this.hopTo(f, near.pos.clone().setY(0));
      } else if (f.hopIn <= 0 && this.stage !== 'small') {
        // a low cherub, out of reach: it goes after that too
        const c = (s.cherubs?.preys ?? []).find((q) => q.pos.y < cfg.reachHeight);
        f.hopIn = cfg.hopEverySec * (1 + Math.random());
        if (c && Math.random() < 0.6) this.hopTo(f, c.pos.clone().setY(0));
      }
      // no flies for long: off it goes
      f.quietFor = flies.length ? 0 : f.quietFor + gameDt;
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
          if (this.stage === 'small' && this.eaten.fly >= tuning.frog.growAfterFlies) this.grow(f);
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

  /** Fed on enough flies: it swells up to its full size. */
  grow(f) {
    this.stage = 'grown';
    sfx.croak();
    this.s.afterDelay(0.3, () => sfx.croak());
    f.croak = 1;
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
    const legs = f.legs ?? 0;
    for (const h of p.hind) {
      h.thigh.rotation.z = -0.35 - 0.9 * legs;
      h.shin.rotation.z = -1.1 * legs;
    }
    p.body.rotation.z = 0.25 * legs - (f.state === 'sit' ? 0.12 : 0);
    // the throat swells and falls as it breathes, and balloons as it croaks
    const t = this.s.time;
    const swell = 1 + 0.12 * Math.sin(t * 5) + 1.2 * Math.sin(Math.PI * Math.min(1, f.croak));
    p.throat.scale.set(0.022 * swell, 0.012 * swell, 0.026 * swell);
    p.jaw.rotation.z = f.state === 'tongue' ? -0.35 : -0.05 * f.croak;
    // its eyes follow the nearest fly
    for (const e of p.eyes) e.rotation.y = Math.sin(t * 0.7 + e.position.z * 50) * 0.2;
  }

  meters() {
    const f = this.frog;
    if (!f && !this.eaten.fly && !this.eaten.cherub) return {};
    const cfg = tuning.frog;
    const next = this.stage === 'small' ? `grows at ${cfg.growAfterFlies} flies` : this.stage === 'grown' ? `takes the veil at ${cfg.evolveAfterCherubs} cherubs` : 'in its habit';
    return { frog: `${this.stage} (${next}), ${f ? f.state : 'gone'}; ate ${this.eaten.fly} flies, ${this.eaten.cherub} cherubs` };
  }
}
