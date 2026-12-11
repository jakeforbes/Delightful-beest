// Round four's ways (5.7, round four: the turn). How its new body moves (arms swinging, the
// scarab's extra legs, the moth's wings), its grace (the blessing, its wounds dripping), and the
// insects' habits: the scarab rolls dung into a ball; the moth goes to the lights.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

const rand = ([a, b]) => a + Math.random() * (b - a);
/** Is it showing (it and everything it's on)? */
const shown = (o) => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};
const _v = new THREE.Vector3();

export class Fourth {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.blessIn = null;
    this.blessing = 0; // game time left of its hand raised
    this.blessK = 0; // (how far up, for the look of it)
    this.dripIn = null;
    this.rollIn = null;
    this.roll = null; // { poop, to, t }
    this.flyIn = null;
    this.visit = null; // { light, t, a }
    this.rolled = 0;
    this.blessings = 0;
    this.sprouted = 0; // limbs out (sprouting)
  }

  get beest() {
    return this.s.beest;
  }

  get evo() {
    return this.beest?.evolved4 ?? null;
  }

  /** Just changed: its timers start. */
  begin() {
    this.sprouted = 0;
    const g = tuning.grace;
    this.blessIn = rand(g.blessEverySec) * 0.5;
    this.dripIn = rand(g.dripEverySec);
    this.rollIn = rand(tuning.scarab.rollEverySec) * 0.4;
    this.flyIn = rand(tuning.moth4.flyEverySec) * 0.4;
  }

  /** Free to do as it likes (not eating, carried, fallen, busy with its adult ways). */
  free(b) {
    if (this.s.throne?.mode === 'going') return false;
    return b.state === 'idle' && !b.eating && !b.held && (b.squat ?? 0) <= 0 && !this.s.adult?.tend && !(this.s.adult?.court > 0) && !this.s.adult?.prey;
  }

  /** Walk (or flutter) toward `to`, a step at a time; its own wandering waits. Its distance. */
  goTo(to, step = 0.2) {
    const b = this.beest;
    const d = Math.hypot(to.x - b.pos.x, to.z - b.pos.z);
    if (d > 0.04 && b.state === 'idle' && !b.hop && !b.eating) {
      const dir = new THREE.Vector3(to.x - b.pos.x, 0, to.z - b.pos.z);
      b.startHop(b.pos.clone().add(dir.setLength(Math.min(d, step))));
    }
    b.hopIn = Math.max(b.hopIn, 0.6);
    return d;
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const b = this.beest;
    const e = this.evo;
    if (!e || !b || ['dead', 'taken', 'evolving'].includes(b.state)) {
      this.roll = this.visit = null;
      this.blessing = 0;
      return;
    }
    const g = tuning.grace;
    // --- the blessing: it stops, turns to look out at you, and raises its right hand
    if (e.aspects.blessing) {
      if (this.blessing > 0) {
        this.blessing -= gameDt;
        const cam = this.s.camera.position;
        b.heading = Math.atan2(-(cam.z - b.pos.z), cam.x - b.pos.x);
        b.lookAt = Math.max(b.lookAt ?? 0, 0.5);
        b.hopIn = Math.max(b.hopIn, 0.5);
      } else if (this.free(b) && !b.hop && !this.roll && !this.visit) {
        this.blessIn -= gameDt;
        if (this.blessIn <= 0) {
          this.blessIn = rand(g.blessEverySec);
          this.blessing = g.blessSec;
          this.blessings++;
          sfx.chime(0.5);
          this.shimmer();
        }
      }
    }
    this.blessK += ((this.blessing > 0 ? 1 : 0) - this.blessK) * Math.min(1, dt * 5);
    // --- its wounds: now and then a drop of blood
    if (e.aspects.stigmata && e.wounds?.length) {
      this.dripIn -= gameDt;
      if (this.dripIn <= 0) {
        this.dripIn = rand(g.dripEverySec);
        this.drip();
      }
    }
    if (e.sprouts) this.sprout(dt);
    if (e.insect === 'scarab') this.scarab(gameDt);
    if (e.insect === 'moth') this.moth(gameDt);
  }

  /** A drop of blood from one of its wounds, falling to the ground. */
  drip() {
    const e = this.evo;
    const w = e.wounds[Math.floor(Math.random() * e.wounds.length)];
    if (!shown(w)) return;
    const at = w.getWorldPosition(new THREE.Vector3());
    this.s.smoke.spawn({
      pos: at,
      vel: new THREE.Vector3(0, -0.05, 0),
      life: 1.4,
      size: 0.012,
      grow: -0.3,
      colors: [new THREE.Color(0x9a0a12), new THREE.Color(0x600008)],
      opacity: 1,
      gravity: 1.2,
      floor: this.s.groundHeight(at.x, at.z) + 0.004,
    });
  }

  shimmer() {
    const b = this.beest;
    const at = b.mesh.position.clone().add(new THREE.Vector3(0, 0.25, 0));
    for (let i = 0; i < 14; i++) {
      this.s.flames.spawn({
        pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.15, Math.random() * 0.1, (Math.random() - 0.5) * 0.15)),
        vel: new THREE.Vector3(0, 0.15 + Math.random() * 0.1, 0),
        life: 1.4,
        size: 0.02,
        grow: -0.5,
        colors: [new THREE.Color(0xfff4c0), new THREE.Color(0xd8a840)],
        opacity: 0.8,
      });
    }
  }

  /** Sprouting: more limbs as it eats; each new one squirms out from under it. */
  sprout(dt) {
    const b = this.beest;
    const e = this.evo;
    const cfg = tuning.sprout;
    const due = Math.min(e.sprouts.length, cfg.start + Math.floor(Math.max(0, b.belly.meals - (e.atMeals ?? 0)) / cfg.everyMeals));
    while (this.sprouted < due) {
      const limb = e.sprouts[this.sprouted++];
      limb.visible = true;
      limb.userData.grow = 0;
      b.jerk = 1;
      sfx.squelch(0.7);
      this.s.afterDelay(0.3, () => sfx.squelch(0.4));
    }
    for (const limb of e.sprouts) {
      const u = limb.userData;
      if (!limb.visible || u.grow >= 1) continue;
      u.grow = Math.min(1, u.grow + dt / cfg.growSec);
      const k = u.grow * u.grow * (3 - 2 * u.grow);
      u.holder.scale.setScalar(Math.max(0.001, k));
    }
  }

  /** The scarab: finds a dropping, and rolls it about, growing it into a ball. */
  scarab(gameDt) {
    const b = this.beest;
    const cfg = tuning.scarab;
    const R = this.roll;
    if (!R) {
      if (!this.free(b) || this.blessing > 0 || this.s.throne?.busy) return;
      this.rollIn -= gameDt;
      if (this.rollIn > 0) return;
      this.rollIn = rand(cfg.rollEverySec);
      let best = null;
      let bd = cfg.reach;
      for (const p of this.s.poops ?? []) {
        if (p.gone || p.runny || p.squished || p.held || p.planted || !p.body) continue;
        const q = p.body.translation();
        const d = Math.hypot(q.x - b.pos.x, q.z - b.pos.z);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      if (!best) return;
      // where to: somewhere else in the light
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * Math.max(0.1, this.s.lightRadius * 0.6 - 0.2);
      this.roll = { poop: best, to: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85), t: 0, pushing: false };
      return;
    }
    const p = R.poop;
    if (p.gone || p.squished || p.held || !this.s.poops?.has(p) || b.state !== 'idle' || R.t > cfg.rollSec * 3) {
      this.roll = null;
      return;
    }
    const q = p.body.translation();
    const toGoal = new THREE.Vector3(R.to.x - q.x, 0, R.to.z - q.z);
    const left = toGoal.length();
    toGoal.normalize();
    // behind the ball, on the far side from where it's going
    const behind = _v.set(q.x, 0, q.z).addScaledVector(toGoal, -0.075);
    const d = this.goTo(behind, 0.12);
    if (!R.pushing) {
      R.t += gameDt * 0.3;
      if (d < 0.06) {
        R.pushing = true;
        sfx.squelch(0.3);
      }
      return;
    }
    R.t += gameDt;
    if (left < 0.05 || R.t > cfg.rollSec) {
      // left where it was rolled to (heavy and still, not rolling back)
      this.roll = null;
      this.rolled++;
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      p.body.setLinearDamping(6);
      p.body.setAngularDamping(8);
      sfx.squelch(0.5);
      return;
    }
    if (d < 0.12) {
      const v = p.body.linvel();
      p.body.setLinvel({ x: toGoal.x * cfg.pushSpeed, y: v.y, z: toGoal.z * cfg.pushSpeed }, true);
      p.body.setAngvel({ x: toGoal.z * cfg.pushSpeed * 30, y: 0, z: -toGoal.x * cfg.pushSpeed * 30 }, true);
      p.ball = Math.min(cfg.ballGrow, (p.ball ?? 1) + (gameDt * (cfg.ballGrow - 1)) / cfg.rollSec);
      if (Math.random() < gameDt * 1.5) sfx.rustle(0.1);
    }
  }

  /** The moth: flutters to a light, and round it a while. */
  moth(gameDt) {
    const b = this.beest;
    const cfg = tuning.moth4;
    const V = this.visit;
    if (!V) {
      if (!this.free(b) || this.blessing > 0 || this.s.throne?.busy) return;
      this.flyIn -= gameDt;
      if (this.flyIn > 0) return;
      this.flyIn = rand(cfg.flyEverySec);
      let best = null;
      let bd = cfg.reach;
      for (const l of this.s.braziers?.lasting() ?? []) {
        const d = Math.hypot(l.x - b.pos.x, l.z - b.pos.z);
        if (d < bd && d > 0.05) {
          bd = d;
          best = l;
        }
      }
      if (!best) return;
      this.visit = { light: best, t: 0, a: Math.atan2(b.pos.z - best.z, b.pos.x - best.x) };
      return;
    }
    if (b.state !== 'idle' || V.t > cfg.circleSec * 3) {
      this.visit = null;
      return;
    }
    const L = V.light;
    const d = Math.hypot(L.x - b.pos.x, L.z - b.pos.z);
    if (d > cfg.circleRadius * 1.6) {
      V.t += gameDt * 0.3;
      this.goTo(new THREE.Vector3(L.x, 0, L.z), 0.25);
      return;
    }
    V.t += gameDt;
    V.near = true;
    if (V.t > cfg.circleSec) {
      this.visit = null;
      return;
    }
    // round and round it, shedding dust
    if (Math.random() < gameDt * 3) {
      this.s.smoke.spawn({
        pos: b.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.12, (Math.random() - 0.5) * 0.1)),
        vel: new THREE.Vector3(0, -0.04, 0),
        life: 1.6,
        size: 0.012,
        grow: 0.5,
        colors: [new THREE.Color(0xd8ccb0), new THREE.Color(0x8a7a60)],
        opacity: 0.6,
      });
    }
    if (!b.hop) {
      V.a += 1.1;
      this.goTo(new THREE.Vector3(L.x + Math.cos(V.a) * cfg.circleRadius, 0, L.z + Math.sin(V.a) * cfg.circleRadius), 0.3);
    }
  }

  /** Every frame, after the legs: its arms, extra legs and wings (real time). */
  pose(b, dt, upright) {
    const e = b.evolved4;
    if (!e) return;
    const walking = !!b.hop?.walk;
    const stride = b.stride ?? 0;
    const k = this.blessK;
    for (const arm of e.arms ?? []) {
      const right = arm.side > 0;
      const swing = walking ? 0.45 * Math.sin(stride + (right ? 0 : Math.PI)) : 0.04 * Math.sin(b.t * 1.3 + arm.side);
      const bless = right ? k : 0;
      if (arm.sprout) {
        // a sprouted arm: hanging, slowly groping about, swinging out as it walks; the first on its
        // right raised in blessing
        const blessing = right && arm === e.arms.find((x) => x.sprout && x.side > 0 && shown(x.shoulder)) ? k : 0;
        const ph = arm.index * 1.7;
        arm.shoulder.rotation.z = 0.35 * Math.sin(b.t * 0.9 + ph) + (walking ? 0.5 * Math.sin(stride * 0.5 + ph) : 0) + 2.2 * blessing;
        arm.shoulder.rotation.x = arm.side * (0.15 * Math.sin(b.t * 0.7 + ph * 2) + 0.6 * blessing);
        arm.elbow.rotation.z = 0.4 + 0.3 * Math.sin(b.t * 1.3 + ph) + 1.2 * blessing;
        continue;
      }
      if (arm.elbow) {
        // an arm: hanging at its side (whatever the tilt of its body), swinging as it walks; held
        // out from its sides when it's cross, folded when it's content and still; raised in
        // blessing, forearm up, palm out
        const cross = Math.max(0, Math.min(1, (b.temper - 0.35) * 3)) * (1 - bless);
        const folded = walking ? 0 : Math.max(0, Math.min(1, (-b.temper - 0.35) * 3)) * (1 - bless);
        this.armK ??= {};
        const key = arm.side;
        const prev = this.armK[key] ?? { cross: 0, folded: 0 };
        prev.cross += (cross - prev.cross) * Math.min(1, dt * 4);
        prev.folded += (folded - prev.folded) * Math.min(1, dt * 4);
        this.armK[key] = prev;
        arm.shoulder.rotation.z = -upright + swing * (1 - bless) + 1.25 * bless + 0.35 * prev.folded;
        arm.shoulder.rotation.x = arm.side * (0.12 + 0.25 * bless + 0.75 * prev.cross - 0.1 * prev.folded);
        arm.shoulder.rotation.y = -arm.side * 1.1 * prev.folded;
        arm.elbow.rotation.z = 0.25 + 1.55 * bless + 0.5 * prev.cross + 1.2 * prev.folded;
        arm.hand.rotation.y = -arm.side * (Math.PI / 2) * bless;
      } else if (arm.foreleg || arm.insectLeg) {
        // a foreleg (or a scarab's front leg) lifted
        arm.shoulder.rotation.z += 1.3 * bless;
        if (arm.insectLeg) arm.shoulder.position.y = 0.012 * bless;
      } else if (arm.small) {
        arm.hand.rotation.z = 0.2 * Math.sin(b.t * 2 + arm.side) - 1.6 * bless;
      }
    }
    // the sprouted legs shuffle as it walks (each in its own time), and twitch now and then
    for (const leg of e.sprouts ?? []) {
      if (!leg.visible || leg.userData.arm) continue;
      const ph = leg.userData.phase;
      leg.rotation.y = walking ? 0.35 * Math.sin(stride * 0.8 + ph) : 0.04 * Math.sin(b.t * 1.1 + ph);
      leg.position.y = 0.075 + (walking ? 0.012 * Math.max(0, Math.sin(stride * 0.8 + ph + 1.2)) : 0);
    }
    // the scarab's extra legs scuttle as it walks
    for (const leg of e.extraLegs ?? []) {
      leg.rotation.z = walking ? 0.5 * Math.sin(stride * 1.3 + leg.userData.phase) : 0.05 * Math.sin(b.t * 2 + leg.userData.phase);
    }
    // the sun disc turns slowly
    if (e.sunDisc) e.sunDisc.rotation.y = 0.35 * Math.sin(b.t * 0.6);
    // the moth's wings: folded back at rest, flickering open and shut as it flutters
    for (const hinge of e.mothWings ?? []) {
      const s = hinge.userData.side;
      const flying = b.hop && !b.hop.walk;
      const open = flying ? 0.5 + 0.5 * Math.sin(b.t * 38) : b.state === 'held' ? 0.6 + 0.3 * Math.sin(b.t * 20) : 0.05 + 0.04 * Math.sin(b.t * 1.5);
      hinge.rotation.x = s * (0.35 - 1.2 * open);
    }
  }

  meters() {
    const e = this.evo;
    if (!e) return {};
    return {
      'round four': `${e.plan}${e.insect ? ` (${e.insect})` : ''}, grace ${e.grace.toFixed(2)}`,
      ...(e.aspects.blessing ? { blessings: `${this.blessings}${this.blessing > 0 ? ' (blessing now)' : ''}` } : {}),
      ...(e.sprouts ? { sprouted: `${this.sprouted} of ${e.sprouts.length} limbs` + (this.sprouted < e.sprouts.length ? ` (next at ${(e.atMeals ?? 0) + tuning.sprout.everyMeals * (this.sprouted - tuning.sprout.start + 1)} meals)` : '') } : {}),
      ...(e.insect === 'scarab' ? { 'dung rolled': `${this.rolled}${this.roll ? (this.roll.pushing ? ' (rolling)' : ' (going to it)') : ''}` } : {}),
      ...(e.insect === 'moth' ? { 'to the light': !this.visit ? 'no' : this.visit.near ? `circling (${this.visit.t.toFixed(1)}s)` : 'flying to it' } : {}),
    };
  }
}
