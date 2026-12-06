// The stage machine and the game clock.

import { Session } from './world/session.js';
import { title } from './stages/title.js';
import { cutscene } from './stages/cutscene.js';
import { box } from './stages/box.js';
import { egg } from './stages/egg.js';
import { hatchling } from './stages/hatchling.js';
import { merchant } from './stages/merchant.js';
import { death } from './stages/death.js';

export const STAGES = { title, cutscene, box, egg, hatchling, merchant, death };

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
    this.stageName = '';
    ps1.onResize = (aspect) => this.session?.setAspect(aspect);
  }

  newSession(preset) {
    this.session?.dispose();
    this.session = new Session(this, preset);
    this.runs++;
  }

  goto(name, opts = {}) {
    const next = STAGES[name];
    if (!next) throw new Error(`No stage "${name}"`);
    this.stage?.exit?.(this);
    this.stage = next;
    this.stageName = name;
    next.enter(this, opts);
  }

  /** After a death: back to the gift, which can now be skipped. */
  restart() {
    this.goto('cutscene');
  }

  /** Debug reset: a fresh box. */
  reset() {
    this.goto('box');
  }

  update(realDt) {
    const dt = realDt * this.speed;
    this.gameTime += dt;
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
