// Death: Bosch walks back out of the fog and says his last words. Then a summary: how long the
// beest lived and what it died of. Then touch to begin again.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { DEATH_LINES } from './text.js';

/** What it died of, said plainly (the `how` each death passes along). */
const CAUSES = {
  starved: 'starvation',
  burned: 'burned',
  poisoned: 'poison',
  stillborn: 'stillborn',
  'too weak': 'too weak to live',
  broken: 'the egg was broken',
  'taken by the dark': 'taken by the dark',
  'fell into the abyss': 'fell into the abyss',
  'dragged away by skeletons': 'dragged away by skeletons',
  'cut down by the reaper': 'cut down by the reaper',
  'mauled by a hound of Hell': 'mauled by a hound of Hell',
};

/** Game seconds as "4 minutes 12 seconds" (or "1 hour 3 minutes"). */
export function lifespan(sec) {
  const n = (v, unit) => `${v} ${unit}${v === 1 ? '' : 's'}`;
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${n(h, 'hour')}${m ? ` ${n(m, 'minute')}` : ''}`;
  if (m) return `${n(m, 'minute')} ${n(s % 60, 'second')}`;
  return n(s, 'second');
}

export const death = {
  enter(game, opts = {}) {
    if (!game.session) game.newSession('opened');
    const s = game.session;
    game.gestures.enabled = false;
    s.summonStranger();
    s.setCamera('mourn', 3);
    game.ps1.fade = 0.8;
    this.how = opts.how ?? 'debug jump';
    this.summaryT = null;
    // how long it lived: from hatching to its death (an egg that died never hatched)
    const egg = this.how === 'broken' || (this.how === 'burned' && s.bornAt == null);
    this.lived = s.bornAt == null ? null : (s.diedAt ?? s.clock ?? 0) - s.bornAt;
    this.cause = (egg && this.how === 'burned' ? 'burned in the egg' : CAUSES[this.how]) ?? this.how;
    this.box = new TextBox(game.overlay, DEATH_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      onDone: () => this.summary(game),
    });
  },
  /** After his lines: how long it lived, and what of; touch to begin again. */
  summary(game) {
    this.box = null;
    this.summaryT = 0; // (taps are ignored for a moment, so tapping through his lines doesn't skip it)
    const lived = this.lived == null ? 'Your beest never hatched.' : `Your beest lived ${lifespan(this.lived)}.`;
    const cause = this.cause.charAt(0).toUpperCase() + this.cause.slice(1);
    game.overlay.show(
      `<div class="ov-summary">
         <div class="lived">${lived}</div>
         <div class="cause">Cause of death: ${cause}</div>
         <div class="ov-hint">touch to begin again</div>
       </div>`,
      () => {
        if (this.summaryT < tuning.death.summaryHoldSec) return;
        game.overlay.clear();
        game.restart();
      },
    );
  },
  update(game, dt) {
    this.box?.update(dt);
    if (this.summaryT != null) this.summaryT += dt;
  },
  exit(game) {
    if (!game.fading) game.ps1.fade = 1; // restart() fades it back in itself
    this.box = null;
    game.overlay.clear();
  },
  meters() {
    return { cause: this.how, lived: this.lived == null ? 'never hatched' : lifespan(this.lived) };
  },
};
