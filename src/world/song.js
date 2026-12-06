// The bell's secret: rung near it, the beest grows musical, and after a few rings it starts a
// little game of copying. It sings a pattern of short and long notes; the player answers with
// the bell. Three patterns answered right and it gains the heavenly choir.
// See 5.7b (the bell's song) in docs/design.md.
//
// Notes and pauses are heard in real time, like any rhythm: the debug speed doesn't hurry them.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

// Each pattern is groups of notes, S short and L long; between groups, a pause.
export const PATTERNS = [
  [['S']], // 1) a short ring
  [['L'], ['S']], // 2) long ring, pause, short ring
  [['L'], ['S', 'S'], ['L']], // 3) long ring, pause, short ring, short ring, pause, long ring
];

const show = (groups) => groups.map((g) => g.join('')).join(' ');

export class BellSong {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.rings = 0; // rings the beest has heard
    this.step = 0; // which pattern it's on
    this.state = 'idle'; // idle | singing | waiting | done
    this.fails = 0;
    this.restIn = 0; // real time before it starts (or tries again)
    this.heard = []; // the player's rings while it waits: times
    this.ringing = null; // the burst of rings now being struck: { start, last }
    this.notes = []; // the player's notes so far: { kind: 'S'|'L', at, end }
  }

  get beest() {
    return this.s.beest;
  }

  /** Can the beest play just now? */
  get ready() {
    const b = this.beest;
    return b && b.state === 'idle' && !b.eating && !b.belly.hungry && !b.grabbedBy.size && !b.tongue;
  }

  /** The bell rang. played: struck by the player (a tap, or jiggled), not just knocking about. */
  onRing(played) {
    const b = this.beest;
    if (!b || ['dead', 'taken'].includes(b.state)) return;
    const cfg = tuning.song;
    // every ring it hears makes it a little more musical, and once it is, it chirps back
    this.rings++;
    b.traits.musical = Math.min(1, (b.traits.musical ?? 0) + cfg.musicalPerRing);
    if (this.state === 'idle' && b.traits.musical >= 0.2 && this.ready) {
      this.s.afterDelay(0.35, () => b.state === 'idle' && (sfx.note(false), (b.singing = 0.2)));
    }
    if (this.state === 'waiting' && played) this.heard.push(this.s.time);
  }

  /** It sings the pattern for this step. */
  sing() {
    const b = this.beest;
    const cfg = tuning.song;
    this.state = 'singing';
    this.heard = [];
    let at = 0.2;
    const groups = PATTERNS[this.step];
    groups.forEach((group, gi) => {
      group.forEach((kind, ni) => {
        const dur = kind === 'L' ? cfg.longSec : cfg.shortSec;
        this.s.afterDelay(at, () => {
          if (this.state !== 'singing') return;
          sfx.note(kind === 'L', b.traits.choir);
          b.singing = dur;
          b.lookAt = Math.max(b.lookAt, dur + 0.3);
          this.sparkle(kind === 'L' ? 5 : 2);
        });
        at += dur + (ni < group.length - 1 ? cfg.gapSec : 0);
      });
      if (gi < groups.length - 1) at += cfg.pauseSec;
    });
    // then it looks up at you, waiting
    this.s.afterDelay(at + 0.3, () => {
      if (this.state !== 'singing') return;
      this.state = 'waiting';
      this.waitSince = this.s.time;
      b.lookAt = 2;
      b.eager = 0.6; // a little bounce of expectation
    });
  }

  /** A few golden motes rising from its beak as it sings. */
  sparkle(n) {
    const m = this.beest.mouth();
    for (let i = 0; i < n; i++) {
      this.s.flames.spawn({
        pos: m.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.15),
        life: 0.9,
        size: 0.012,
        grow: -0.5,
        colors: [new THREE.Color(0xfff0b0), new THREE.Color(0xc0a040)],
      });
    }
  }

  /** The rings it heard, grouped into notes (bursts of rings) and the notes into groups (by pauses). */
  parse(times) {
    const cfg = tuning.song;
    const notes = [];
    for (const t of times) {
      const last = notes[notes.length - 1];
      if (last && t - last.end < cfg.burstGapSec) last.end = t;
      else notes.push({ start: t, end: t });
    }
    const groups = [];
    let prev = null;
    for (const n of notes) {
      const kind = n.end - n.start >= cfg.longRingSec ? 'L' : 'S';
      if (!prev || n.start - prev.end >= cfg.pauseHeardSec) groups.push([kind]);
      else groups[groups.length - 1].push(kind);
      prev = n;
    }
    return groups;
  }

  /** realDt */
  update() {
    const b = this.beest;
    const cfg = tuning.song;
    if (!b || this.state === 'done' || ['dead', 'taken'].includes(b.state)) return;
    const now = this.s.time;
    if (this.state === 'idle') {
      if (this.rings < cfg.ringsToStart || !this.ready) return;
      if (now < this.restIn) return;
      this.sing();
    } else if (this.state === 'waiting') {
      const last = this.heard[this.heard.length - 1];
      // the player has finished answering once the bell has been quiet a while
      if (last !== undefined && now - last > cfg.answerEndSec) this.judge();
      else if (last === undefined && now - this.waitSince > cfg.waitSec) {
        // no answer: it gives up for now, with a sad little peep
        sfx.peep(0.5);
        this.state = 'idle';
        this.restIn = now + cfg.retrySec;
      }
    }
  }

  judge() {
    const b = this.beest;
    const cfg = tuning.song;
    const heard = this.parse(this.heard);
    const want = PATTERNS[this.step];
    this.lastHeard = show(heard);
    if (show(heard) === show(want)) {
      this.step++;
      this.fails = 0;
      sfx.chirp(1);
      this.s.afterDelay(0.15, () => sfx.chirp(0.8));
      b.squash = 1;
      this.sparkle(8);
      if (this.step >= PATTERNS.length) return this.gainChoir();
      this.state = 'idle';
      this.restIn = this.s.time + cfg.nextSec;
    } else {
      // wrong: a puzzled squawk, and it tries the same one again later
      sfx.squawk(0.6);
      b.refuse = 1;
      this.fails++;
      this.state = 'idle';
      this.restIn = this.s.time + (this.fails >= cfg.failsBeforeRest ? cfg.retrySec : cfg.nextSec);
      if (this.fails >= cfg.failsBeforeRest) this.fails = 0;
    }
  }

  /** All three answered: the heavenly choir. A halo, and its songs are sung by many voices. */
  gainChoir() {
    const b = this.beest;
    this.state = 'done';
    b.traits.choir = true;
    b.giveHalo();
    this.s.afterDelay(0.6, () => {
      sfx.choir(3);
      b.singing = 3;
      b.lookAt = 3;
      this.sparkle(20);
    });
  }

  meters() {
    if (!this.rings) return {};
    const st = this.state === 'done' ? 'heavenly choir' : this.state === 'idle' && this.rings < tuning.song.ringsToStart ? `${this.rings}/${tuning.song.ringsToStart} rings` : `${this.state}, pattern ${this.step + 1}/3`;
    return { song: st + (this.lastHeard ? ` (heard ${this.lastHeard})` : '') };
  }
}
