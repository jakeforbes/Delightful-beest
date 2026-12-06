// Death: Bosch walks back out of the fog and says his last words.
// Then touch to begin again.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { DEATH_LINES } from './text.js';

export const death = {
  enter(game, opts = {}) {
    if (!game.session) game.newSession('opened');
    game.gestures.enabled = false;
    game.session.summonStranger();
    game.session.setCamera('mourn', 3);
    game.ps1.fade = 0.8;
    this.how = opts.how ?? 'debug jump';
    this.box = new TextBox(game.overlay, DEATH_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      onDone: () => game.restart(),
    });
  },
  update(game, dt) {
    this.box?.update(dt);
  },
  exit(game) {
    if (!game.fading) game.ps1.fade = 1; // restart() fades it back in itself
    this.box = null;
    game.overlay.clear();
  },
  meters() {
    return { cause: this.how };
  },
};
