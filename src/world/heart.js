// The beest's heart (5.5b): its humour, its trust in you, and the moments that stay with it.
//
// - Its **humour**, one of the four (sanguine, choleric, melancholic, phlegmatic), is set at
//   hatching: tilted by how the egg was kept, with chance mixed in. It changes how it feels
//   things, not how it looks: how it takes petting, how it begs, how long it bears a grudge, how
//   far it strays toward the dark, what it does with itself when it's idle.
// - Its **trust** in you grows with care (meals from your hand, petting, rescues) and falls with
//   ill use (pokes, throws, swats, going hungry). Trusting, it greets you after a visitor's gone;
//   wary, it won't eat from your hand and flinches from it.
// - **Moments:** jealous when you fuss over another creature; grieving when one who fed it is
//   broken; a tantrum when food's held out to it and taken away.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

export const HUMOURS = ['sanguine', 'choleric', 'melancholic', 'phlegmatic'];

/** Which humour a hatchling gets: tilted by its egg (its traits), then chance. */
export function humourFor(traits, rnd = Math.random) {
  const t = traits ?? {};
  const v = t.vigour ?? 0.7;
  const m = t.mania ?? 0;
  const b = t.balance ?? 0.7;
  const w = {
    sanguine: 0.4 + v * (1 - m), // warm and well kept
    choleric: 0.3 + 1.6 * m, // overheated, prodded
    melancholic: 0.3 + 1.4 * (1 - v), // cold, neglected
    phlegmatic: 0.3 + (1 - m) * b * 0.8, // left still, steady
  };
  let r = rnd() * Object.values(w).reduce((a, x) => a + x, 0);
  for (const h of HUMOURS) if ((r -= w[h]) <= 0) return h;
  return 'sanguine';
}

const CREATURE = /cherub|cat|hare|frog|unicorn|hound|bird|lizard|fish|roach|beetle|owl|goat|cow/i;

export class Heart {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.habitIn = 20;
    this.teased = 0;
    this.teaseAt = -9;
    this.jealousAt = -99;
    this.lureWas = false;
    this.wasVisit = null;
    this.darkPeak = 0;
  }

  /** Its humour and trust, set once, when it hatches (kept through its changes). */
  begin(beest) {
    const q = new URLSearchParams(location.search).get('humour');
    beest.humour ??= HUMOURS.includes(q) ? q : humourFor(beest.traits);
    beest.trust ??= tuning.trust.start + tuning.trust.fromVigour * (beest.traits?.vigour ?? 0.5);
  }

  get b() {
    return this.s.beest;
  }

  /** Its humour's ways (tuning.humours). */
  get h() {
    return tuning.humours[this.b?.humour] ?? tuning.humours.sanguine;
  }

  /** Trust up (+) or down (−), clamped. */
  trust(by) {
    const b = this.b;
    if (!b || b.trust == null) return;
    b.trust = Math.max(0, Math.min(1, b.trust + by));
  }

  /** Too wary of you to eat from your hand (unless it's hungry: then it snatches it, hissing). */
  wary() {
    return (this.b?.trust ?? 1) < tuning.trust.waryBelow && !this.b?.belly?.hungry;
  }

  /** Wary of you, whether or not hunger overrides it. */
  distrusts() {
    return (this.b?.trust ?? 1) < tuning.trust.waryBelow;
  }

  // ---------------------------------------------------------------- what's done to it

  /** Poked: a poke's temper (times its humour's), less trust; woken, cross, if it dozed. */
  poked() {
    const b = this.b;
    this.trust(tuning.trust.perPoke * this.h.hurt);
    if (b.habit) {
      if (b.habit.kind === 'nap') {
        b.temper = Math.min(1, b.temper + 0.2); // (woken: grumpy)
        sfx.huff?.();
      }
      this.endHabit();
    }
    return this.h.temperGain; // (times the poke's temper)
  }

  thrown() {
    this.trust(tuning.trust.perThrow * this.h.hurt);
    this.endHabit();
  }

  swatted() {
    this.trust(tuning.trust.perSwat * this.h.hurt);
    this.endHabit();
  }

  /**
   * Petted (px of stroke): how much of the stroke's bliss it takes (times), by its humour and
   * trust. A choleric one bears it only so long, then nips; a melancholic one, wary, flinches at
   * first; a phlegmatic one hardly notices.
   */
  petted(px) {
    const b = this.b;
    const h = this.h;
    const now = this.s.time;
    this.endHabit();
    // a stroke going on: how long
    if (now - (this.petLast ?? -9) > 1) this.petFrom = now;
    this.petLast = now;
    this.trust(tuning.trust.perPetPx * px);
    if (b.trust < tuning.trust.flinchBelow || (h.shy && b.trust < h.shy)) {
      // wary of the hand: it flinches, the first touch of each stroke
      if (now - (this.flinchAt ?? -9) > 2.5) {
        this.flinchAt = now;
        b.startle = 1;
        b.jerk = 0.5;
        sfx.hiss?.(0.4);
      }
      return 0.15;
    }
    if (h.nipAfterSec && now - this.petFrom > h.nipAfterSec && now - (this.nipAt ?? -9) > 4) {
      // borne long enough: a nip at the finger
      this.nipAt = now;
      b.peck = 1;
      b.snapJaw = 1;
      b.temper = Math.min(1, b.temper + 0.15);
      sfx.snap();
      sfx.squawk(0.5);
      return 0;
    }
    return h.bliss;
  }

  /** Fed from your hand (up close): trust grows. */
  fedByHand() {
    const b = this.b;
    if (this.distrusts()) {
      // hungry enough to take it, but wary of you: it snatches it, hissing
      b.startle = 1;
      sfx.hiss();
    }
    this.trust(tuning.trust.perHandMeal);
    this.teased = 0;
  }

  /** A creature (not it) tapped or handled near it: it may be jealous. */
  touchedOther(entity) {
    const s = this.s;
    const b = this.b;
    if (!b || !entity || entity === b || !CREATURE.test(entity.name ?? '') || !['idle', 'wobble'].includes(b.state)) return;
    if (b.trust < tuning.trust.jealousAbove || s.time - this.jealousAt < tuning.trust.jealousEverySec) return;
    const at = entity.mesh?.getWorldPosition?.(new THREE.Vector3()) ?? entity.pos;
    if (!at || at.distanceTo(b.pos) > tuning.trust.jealousReach) return;
    this.jealousAt = s.time;
    this.endHabit();
    // it pushes in between, squawking
    const to = b.pos.clone().lerp(at.clone().setY(0), 0.5);
    b.startHop?.(to, 1.2, false);
    b.temper = Math.min(1, b.temper + 0.2);
    b.lookAt = 1.5;
    sfx.squawk(0.9);
    s.afterDelay(0.5, () => b.state !== 'dead' && sfx.squawk(0.6));
  }

  /** One of the horde broken: if it brought it food, it grieves. */
  lost(sk) {
    const b = this.b;
    if (!b || !sk?.friend || ['dead', 'taken'].includes(b.state)) return;
    if (sk.pos && sk.pos.distanceTo(b.pos) > this.s.lightRadius * 1.2) return;
    this.endHabit();
    b.melancholy = Math.max(b.melancholy ?? 0, tuning.trust.griefSec * this.h.grief);
    b.lookAt = 1.5;
    sfx.whimper(1);
    this.s.afterDelay(1.4, () => b.state !== 'dead' && sfx.longSigh?.());
  }

  /** A visitor's gone: a trusting beest greets you, hopping toward you, chirping. */
  greet() {
    const b = this.b;
    if (!b || b.trust < tuning.trust.greetAbove || !['idle', 'wobble'].includes(b.state) || b.belly?.hungry) return;
    const cam = this.s.camera.position;
    const toward = new THREE.Vector3(cam.x - b.pos.x, 0, cam.z - b.pos.z).setLength(0.12);
    this.s.afterDelay(0.6, () => {
      if (!['idle', 'wobble'].includes(b.state)) return;
      b.startHop?.(b.pos.clone().add(toward), 1.3, false);
      b.lookAt = 2;
      sfx.chirp(0.8);
      this.s.afterDelay(0.35, () => sfx.chirp(0.9));
      this.s.afterDelay(0.7, () => sfx.flutter?.());
    });
  }

  // ---------------------------------------------------------------- how it begs

  /** Its humour's way of begging: 'cheer' (as a nestling), 'scream', 'whimper', 'stare'. */
  begStyle() {
    return this.h.beg;
  }

  /** How much longer between bouts of begging (its humour's). */
  begTimes() {
    return this.h.begTimes;
  }

  // ---------------------------------------------------------------- every frame

  update(dt, gameDt) {
    const s = this.s;
    const b = this.b;
    if (!b || ['dead', 'taken'].includes(b.state)) return;
    if (b.humour == null) this.begin(b);
    const tc = tuning.trust;
    // going hungry, past half its time: it holds it against you
    if (b.belly?.hungry && b.belly.hungrySec > tuning.hunger.starveSec * 0.5) this.trust(tc.perNeglectSec * gameDt);
    // and in time it forgets, little by little, back toward where it began
    const home = tc.start + tc.fromVigour * (b.traits?.vigour ?? 0.5);
    if (b.trust < home) this.trust(Math.min(home - b.trust, tc.mendPerSec * gameDt));
    // rescued from the dark (carried out of it, the hands rising)
    this.darkPeak = b.darkness > 0 ? Math.max(this.darkPeak, b.darkness) : this.darkPeak;
    if (b.state === 'held' && this.darkPeak > tuning.dark.fleeAfterSec) this.rescuing = true;
    if (b.darkness <= 0 && this.darkPeak > 0) {
      if (this.rescuing) {
        this.trust(tc.perRescue);
        b.lookAt = 1.5;
        s.afterDelay(0.4, () => sfx.chirp(0.7));
      }
      this.darkPeak = 0;
      this.rescuing = false;
    }
    // food held out to it, and taken away again uneaten: teased (a tantrum, enough times)
    const lure = !!b.lure;
    if (this.lureWas && !lure && !b.eating && b.belly?.hungry && s.time - this.teaseAt > 1.5) {
      this.teaseAt = s.time;
      if (++this.teased >= this.h.tantrumAfter) this.tantrum();
    }
    if (b.eating) this.teased = 0;
    this.lureWas = lure;
    // a visitor gone: it may greet you
    const v = s.visit && s.visit !== s.closeup ? s.visit : null;
    if (this.wasVisit && !v) this.greet();
    this.wasVisit = v;
    // its habit, going on
    if (b.habit) this.runHabit(dt, gameDt);
    // the tantrum, going on
    if (this.fit) {
      this.fit.t -= dt;
      if (Math.random() < dt * 3) {
        b.jerk = 0.7;
        b.squash = 0.8;
      }
      if (this.fit.t <= 0) this.fit = null;
    }
  }

  /** Teased once too often: it throws a fit, on its back, kicking and squawking. */
  tantrum() {
    const b = this.b;
    const s = this.s;
    this.teased = 0;
    this.endHabit();
    if (!['idle', 'wobble'].includes(b.state)) return;
    b.state = 'fallen';
    b.fallen = tuning.trust.tantrumSec;
    b.fallSide = Math.random() < 0.5 ? -1 : 1;
    b.temper = Math.min(1, b.temper + 0.35);
    this.trust(tuning.trust.perTantrum);
    this.fit = { t: tuning.trust.tantrumSec };
    sfx.squawk(1.1);
    s.afterDelay(0.4, () => sfx.squawk(0.9));
    s.afterDelay(0.9, () => sfx.squawk(1));
    s.afterDelay(1.5, () => sfx.huff?.());
  }

  // ---------------------------------------------------------------- what it does with itself

  /**
   * Idle, fed, nothing else on: now and then it does what its humour does (skeletons.js has
   * nothing to do with it; session.js asks this before it hops). True while it's at it.
   */
  idle(dt, gameDt) {
    const b = this.b;
    const s = this.s;
    if (b.habit) return true;
    if (b.belly?.hungry || b.tended || b.lure || b.called || s.visit || this.fit || (b.melancholy ?? 0) > 0) return false;
    this.habitIn -= gameDt;
    if (this.habitIn > 0) return false;
    const r = tuning.trust.habitEverySec;
    this.habitIn = r[0] + Math.random() * (r[1] - r[0]);
    const kind = Math.random() < 0.8 ? this.h.habit : HUMOURS.map((x) => tuning.humours[x].habit)[Math.floor(Math.random() * 4)];
    this.startHabit(kind);
    return true;
  }

  startHabit(kind) {
    const b = this.b;
    const s = this.s;
    const sec = tuning.trust.habitSec[kind] ?? 4;
    b.habit = { kind, t: 0, for: sec, next: 0 };
    b.hopIn = Math.max(b.hopIn, sec);
    if (kind === 'sulk') {
      // its back to you, head hung
      const c = s.camera.position;
      b.heading = Math.atan2(c.z - b.pos.z, -(c.x - b.pos.x));
      b.melancholy = Math.max(b.melancholy ?? 0, sec);
      sfx.longSigh?.();
    } else if (kind === 'nap') {
      b.state = 'fallen';
      b.fallen = sec;
      b.fallSide = Math.random() < 0.5 ? -1 : 1;
      sfx.sigh();
    } else if (kind === 'kick') {
      sfx.huff?.();
    }
  }

  runHabit(dt, gameDt) {
    const b = this.b;
    const s = this.s;
    const H = b.habit;
    H.t += gameDt;
    H.next -= gameDt;
    b.hopIn = Math.max(b.hopIn, 0.5);
    if (H.kind === 'sing') {
      // a little song: head up, beak opening on each note, a bob
      b.singing = 0.5 + 0.5 * Math.abs(Math.sin(H.t * 6));
      b.lookAt = 0.8;
      if (H.next <= 0) {
        H.next = 0.32 + Math.random() * 0.2;
        sfx.chirp(0.4 + Math.random() * 0.6);
        b.squash = Math.max(b.squash, 0.35);
      }
    } else if (H.kind === 'kick') {
      // kicking at the straw, pecking at the ground, cross with the world
      if (H.next <= 0) {
        H.next = 0.45 + Math.random() * 0.3;
        b.peck = 1;
        b.jerk = 0.5;
        sfx.bonk(0.4);
        if (Math.random() < 0.4) s.dustPuff?.(b.pos.clone(), false, 4);
        if (Math.random() < 0.25) sfx.huff?.();
      }
    } else if (H.kind === 'nap') {
      // asleep in the straw, eyes shut, breathing slow; now and then a snore
      b.blinking = 1;
      if (H.next <= 0) {
        H.next = 2.2 + Math.random();
        sfx.purr(0.25);
      }
      if (b.state !== 'fallen') H.t = H.for; // (got up: it's over)
    }
    if (H.t >= H.for) this.endHabit();
  }

  endHabit() {
    const b = this.b;
    if (!b?.habit) return;
    if (b.habit.kind === 'sing') b.singing = 0;
    if (b.habit.kind === 'nap' && b.state === 'fallen') b.fallen = Math.min(b.fallen, 0.3);
    b.habit = null;
  }

  meters() {
    const b = this.b;
    if (!b || b.humour == null) return {};
    return { heart: `${b.humour}, trust ${b.trust.toFixed(2)}${b.habit ? `, ${b.habit.kind}` : ''}${this.fit ? ', tantrum' : ''}${(b.melancholy ?? 0) > 0 && b.habit?.kind !== 'sulk' ? ', grieving' : ''}` };
  }
}
