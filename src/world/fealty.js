// Fealty: how the dead (the skeletons, and the naked folk who come after them) stand toward the
// beest. See 5.6 (fealty) in docs/design.md.
//
// One hidden meter, shared by them all, from −1 (hostile: they come for it) through 0 (their own
// masters: they kneel at their altar and go about their own work) to +1 (its servants: they dig
// gems for it). They start hostile. The mausoleum altar makes them their own masters. Past that,
// a vain beest demands service, and gets it, so long as it's feared (cross, or a fighting form)
// as much as it demands; a vain or cruel one that isn't feared enough, they turn against.

import { tuning } from '../tuning.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class Fealty {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.value = -1;
    this.target = -1;
    this.cruelty = 0; // skeletons broken lately (fading)
    this.broken = 0; // (the tally, last seen)
    this.forced = null; // the debug slider: held at this
  }

  /** How feared the beest is: a cross temper, a fighting form, a sceptre in its hand. 0 … 1. */
  fear(b) {
    const cfg = tuning.fealty;
    const fights = b.evolved?.bestial > 0 || ['burn', 'peck', 'tongue', 'grab'].includes(b.evolved2?.fights);
    // (its sceptre, its authority: regalia.js)
    return clamp(cfg.fearOfTemper * Math.max(0, b.temper) + (fights ? cfg.fearOfForm : 0) + (this.s.regalia?.authority() ?? 0));
  }

  /** How much it demands of them: its vanity, and its cruelty (skeletons broken lately). 0 … 1. */
  demand(b) {
    return clamp((b.traits.vanity ?? 0) + this.cruelty);
  }

  /** Hostile: they come for the beest. Never once there's an altar (it brings them some order). */
  get hostile() {
    if (this.s.shrine?.altar) return false;
    return this.value < tuning.fealty.hostileBelow;
  }

  get serving() {
    return this.value >= tuning.fealty.serveFrom;
  }

  /** What they're doing: 'hostile' | 'their own' | 'serving'. */
  get band() {
    return this.hostile ? 'hostile' : this.serving ? 'serving' : 'their own';
  }

  update(gameDt) {
    const s = this.s;
    const cfg = tuning.fealty;
    const b = s.beest;
    // cruelty: every skeleton broken (once there's an altar to kneel at) is remembered a while
    const broken = s.tally?.broken ?? 0;
    if (broken > this.broken && s.shrine?.altar) this.cruelty = clamp(this.cruelty + (broken - this.broken) * cfg.crueltyPerBroken);
    this.broken = broken;
    this.cruelty = Math.max(0, this.cruelty - gameDt / cfg.crueltyFadeSec);
    if (this.forced != null) {
      this.value = this.target = this.forced;
      return;
    }
    if (!s.shrine?.altar || !b || b.state === 'dead') this.target = -1;
    else {
      const fear = this.fear(b);
      const demand = this.demand(b);
      // demanding more than it's feared for: they turn on it; otherwise they serve as much as it's vain
      this.target = demand > fear + cfg.margin ? -clamp((demand - fear) * cfg.rebelGain) : clamp((b.traits.vanity ?? 0) * cfg.serveGain);
    }
    // they come round to the altar quickly; they turn (either way) slowly
    const sec = this.target > this.value && this.value < 0 ? cfg.calmSec : cfg.turnSec;
    this.value += (this.target - this.value) * Math.min(1, gameDt / sec);
  }

  meters() {
    if (this.value <= -0.999 && !this.s.shrine?.altar && this.forced == null) return {};
    const b = this.s.beest;
    const why = b && this.s.shrine?.altar ? ` (fear ${this.fear(b).toFixed(2)}, demand ${this.demand(b).toFixed(2)})` : '';
    return { fealty: `${this.value.toFixed(2)} → ${this.target.toFixed(2)}, ${this.band}${this.forced != null ? ', forced' : ''}${why}` };
  }
}
