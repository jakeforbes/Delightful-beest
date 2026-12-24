// The stage machine and the game clock.

import { crash } from './debug/crash.js';
import { Session } from './world/session.js';
import { tuning } from './tuning.js';
import { title } from './stages/title.js';
import { cutscene } from './stages/cutscene.js';
import { box } from './stages/box.js';
import { egg } from './stages/egg.js';
import { hatchling } from './stages/hatchling.js';
import { merchant } from './stages/merchant.js';
import { skins } from './stages/skins.js';
import { minstrel } from './stages/minstrel.js';
import { bruegel } from './stages/bruegel.js';
import { fruiterer } from './stages/fruiterer.js';
import { death } from './stages/death.js';
import { rebirth } from './stages/rebirth.js';
import { julafton } from './stages/julafton.js';

export const STAGES = { title, cutscene, box, egg, hatchling, merchant, skins, minstrel, fruiterer, bruegel, death, rebirth, julafton };

export class Game {
  constructor({ ps1, overlay, gestures }) {
    this.ps1 = ps1;
    this.overlay = overlay;
    this.gestures = gestures;
    this.speed = 1; // debug time-speed: every game timer follows it
    this.gameTime = 0;
    this.runs = 0;
    this.session = null;
    this.stage = null;
    this.fading = null; // { from, to, t, sec, then } while the view fades
    this.stageName = '';
    ps1.onResize = (aspect) => this.session?.setAspect(aspect);
  }

  newSession(preset) {
    // a finger still down on something of the old world (dragging the lid, say) lets go of it now,
    // while that world's still there: after it's freed, its things can't be touched (the physics
    // engine would throw at every move of the finger)
    this.gestures?.abandon();
    this.session?.dispose();
    this.session = new Session(this, preset);
    this.runs++;
  }

  goto(name, opts = {}) {
    const next = STAGES[name];
    if (!next) throw new Error(`No stage "${name}"`);
    if (this.fading) {
      // a jump in the middle of a fade: just show the new stage
      this.fading = null;
      this.ps1.fade = 1;
    }
    crash.note('stage', name);
    this.stage?.exit?.(this);
    this.stage = next;
    this.stageName = name;
    next.enter(this, opts);
  }

  /** After a death: fade to black, then back to the gift (which can now be skipped), fading in. */
  restart() {
    this.fadeTo(0, tuning.death.fadeOutSec, () => {
      this.goto('cutscene');
      this.ps1.fade = 0;
      this.fadeTo(1, tuning.death.fadeInSec);
    });
  }

  /** Fade the whole view toward `to` (0 black … 1 normal) over `sec` of game time, then call `then`. */
  fadeTo(to, sec, then = null) {
    this.fading = { from: this.ps1.fade, to, t: 0, sec, then };
  }

  /** Debug reset: a fresh box. */
  reset() {
    this.goto('box');
  }

  update(realDt) {
    const dt = realDt * this.speed;
    this.gameTime += dt;
    if (this.fading) {
      const f = this.fading;
      f.t += dt;
      const k = Math.min(1, f.t / f.sec);
      this.ps1.fade = f.from + (f.to - f.from) * k * k * (3 - 2 * k);
      if (k >= 1) {
        this.fading = null;
        f.then?.();
      }
    }
    this.stage?.update?.(this, dt);
    this.session?.update(dt, realDt);
  }

  meters() {
    return this.stage?.meters?.(this) ?? {};
  }

  pick(ndc) {
    return this.session?.pick(ndc) ?? null;
  }
}
