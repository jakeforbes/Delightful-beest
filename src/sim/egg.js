// The egg's hidden meters. See 5.3 in docs/design.md.
// Pure game logic: no rendering or physics. Feed it gestures and game time;
// it reports what happened through `on(type, fn)` events:
//   'care'      a warm period was counted ({ care })
//   'harm'      a tap streak crossed into harmful territory ({ level: 1 | 2 })
//   'scramble'  a finished streak added scramble ({ amount, total })
//   'break'     the 10th tap of a streak broke the egg
//   'cookStart' / 'cookStop'   warmth entered / left the cooking range
//   'smoulderStart' / 'smoulderStop'   warmth entered / left the smouldering range (a last warning)
//   'ignite'    warmth reached the fire threshold
//   'hatchStart' the hatching time arrived (see hatchAt)

import { tuning } from '../tuning.js';

export class EggSim {
  constructor() {
    this.warmth = 0;
    this.peakWarmth = 0; // the hottest it has been
    this.care = 0;
    this.lastCareAt = -Infinity;
    this.scramble = 0;
    this.wit = 0.5; // 0 = no sense of self-preservation, 1 = clever
    this.cookSec = 0; // time spent cooking, feeds Mania
    this.overWarmRubs = 0; // rubs that ended too hot (in the cooking range), feeds Mania
    this.cooking = false;
    this.halfTurns = 0;
    this.bloodDabs = 0; // touches on the egg with a bleeding finger: the beest is born spotted
    // Net direction the egg has been rolled, in screen heights of stroke:
    this.rolledUp = 0; // up minus down: lighter / darker
    this.rolledRight = 0; // right minus left: bluer / redder
    this.rolledFar = 0; // every way, all added up: a longer beak
    this.streak = 0; // taps in the current streak
    this.cooldown = 0; // seconds left before the streak ends
    this.time = 0; // game time since the egg was revealed
    this.bigDownSec = 0; // game time it has stood on end, the big end down (human feet)
    this.pointDownSec = 0; // game time balanced on its pointed end (human forearms)
    this.dead = null; // 'broken' | 'burned'
    this.phase = 'egg'; // 'egg' | 'hatching' | 'hatched'
    this.listeners = {};
  }

  on(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }

  emit(type, detail = {}) {
    for (const fn of this.listeners[type] ?? []) fn(detail);
  }

  // ------------------------------------------------------------- inputs

  /** Game time at which the egg starts to hatch; more care brings it sooner. */
  get hatchAt() {
    const h = tuning.hatch;
    return Math.max(h.minSec, h.baseSec - h.secPerCare * this.care);
  }

  /** True while taps, rubs and time still shape the egg. */
  get developing() {
    return !this.dead && this.phase === 'egg';
  }

  tap() {
    if (!this.developing) return;
    const t = tuning.tap;
    this.streak++;
    this.cooldown = t.cooldownSec;
    if (this.streak >= t.fatal) {
      this.die('broken');
      this.emit('break');
    } else if (this.streak === t.harmfulMin) {
      this.emit('harm', { level: 1 });
    } else if (this.streak === t.veryHarmfulMin) {
      this.emit('harm', { level: 2 });
    }
  }

  rubReversal() {
    if (!this.developing) return;
    this.warmth = Math.min(tuning.warmth.fire, this.warmth + tuning.warmth.perReversal);
    this.checkHeat();
  }

  rubEnd() {
    if (!this.developing) return;
    const w = tuning.warmth;
    const inGoodRange = this.warmth >= w.goodMin && this.warmth < w.cookStart;
    if (this.warmth >= w.cookStart) this.overWarmRubs++;
    if (inGoodRange && this.time - this.lastCareAt >= tuning.care.minGapSec) {
      this.care++;
      this.lastCareAt = this.time;
      this.emit('care', { care: this.care });
    }
  }

  /** A roll stroke on screen, as fractions of the screen height (dy down is positive). */
  rollStroke(dx, dy) {
    if (!this.developing) return;
    this.rolledUp -= dy;
    this.rolledRight += dx;
    this.rolledFar += Math.hypot(dx, dy);
  }

  /** Radians the egg has turned, from physics. */
  rolled(radians) {
    this.halfTurns += radians / Math.PI;
  }

  // ------------------------------------------------------------- time

  /** dt in game time (follows the debug speed). */
  update(dt) {
    if (!this.developing) return;
    this.time += dt;
    if (this.time >= this.hatchAt) {
      // A streak still running when it hatches counts as finished.
      if (this.streak > 0) this.endStreak();
      this.phase = 'hatching';
      this.cooking = false;
      this.emit('hatchStart');
      return;
    }
    const w = tuning.warmth;
    this.warmth = Math.max(0, this.warmth - w.decayPerSec * dt);
    if (this.cooking) this.cookSec += dt;
    this.checkHeat();

    if (this.streak > 0) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) this.endStreak();
    }
  }

  endStreak() {
    const t = tuning.tap;
    const n = this.streak;
    this.streak = 0;
    this.cooldown = 0;
    if (n >= t.veryHarmfulMin) this.addScramble(2);
    else if (n >= t.harmfulMin) this.addScramble(1);
    else this.wit = Math.min(1, this.wit + t.goodWit); // 1–3 taps: good for development
  }

  addScramble(amount) {
    this.scramble += amount;
    this.wit = Math.max(0, this.wit - 0.1 * amount);
    this.emit('scramble', { amount, total: this.scramble });
  }

  checkHeat() {
    const w = tuning.warmth;
    this.peakWarmth = Math.max(this.peakWarmth, this.warmth);
    if (this.warmth >= w.fire) {
      this.die('burned');
      this.emit('ignite');
      return;
    }
    const cooking = this.warmth >= w.cookStart;
    if (cooking !== this.cooking) {
      this.cooking = cooking;
      this.emit(cooking ? 'cookStart' : 'cookStop');
    }
    const smouldering = this.warmth >= w.smoulder;
    if (smouldering !== !!this.smouldering) {
      this.smouldering = smouldering;
      this.emit(smouldering ? 'smoulderStart' : 'smoulderStop');
    }
  }

  die(how) {
    this.dead = how;
    this.cooking = false;
    this.smouldering = false;
  }

  /** How hot it is, 0–1, for feedback (glow, sound). */
  get heat() {
    return this.warmth / tuning.warmth.fire;
  }

  /** 0 below cookStart, rising to 1 where it starts to smoulder. */
  get cookLevel() {
    const w = tuning.warmth;
    return Math.min(1, Math.max(0, (this.warmth - w.cookStart) / (w.smoulder - w.cookStart)));
  }

  /** 0 below smoulder, rising to 1 at fire. */
  get smoulderLevel() {
    const w = tuning.warmth;
    return Math.max(0, (this.warmth - w.smoulder) / (w.fire - w.smoulder));
  }

  meters() {
    return {
      warmth: this.warmth.toFixed(2),
      care: this.care,
      'tap streak': this.streak ? `${this.streak} (${this.cooldown.toFixed(1)}s)` : 0,
      scramble: this.scramble,
      wit: this.wit.toFixed(2),
      'half-turns': this.halfTurns.toFixed(2),
      ...(this.bloodDabs ? { 'blood dabs': this.bloodDabs } : {}),
      'rolled up': this.rolledUp.toFixed(2),
      'rolled right': this.rolledRight.toFixed(2),
      'rolled far': this.rolledFar.toFixed(2),
      'cook sec': this.cookSec.toFixed(1),
      'hot rubs': this.overWarmRubs,
      'egg time': this.time.toFixed(1),
      ...(this.bigDownSec ? { 'big end down': `${this.bigDownSec.toFixed(1)}s (${Math.round((100 * this.bigDownSec) / Math.max(1e-6, this.time))}%${this.bigDownSec >= tuning.egg.feetShare * this.time ? ', human feet' : ''})` } : {}),
      ...(this.pointDownSec ? { 'point down': `${this.pointDownSec.toFixed(1)}s (${Math.round((100 * this.pointDownSec) / Math.max(1e-6, this.time))}%${this.pointDownSec >= tuning.egg.armsShare * this.time ? ', human arms' : ''})` } : {}),
      'hatch at': this.hatchAt.toFixed(0),
      phase: this.phase,
    };
  }
}
