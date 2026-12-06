// Stage 1: the stranger gives you the box. A King's Field-style text box over a
// dim figure in the fog. Afterwards he walks back into the dark.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { GIFT_LINES } from './text.js';

export const cutscene = {
  enter(game, opts = {}) {
    if (!opts.keepSession || !game.session?.stranger) game.newSession('start');
    game.session.setCamera('stranger', 0);
    game.gestures.enabled = false;
    this.box = new TextBox(game.overlay, GIFT_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      skippable: game.runs > 1,
      onDone: () => {
        if (game.session.stranger) game.session.stranger.leaving = true;
        game.goto('box', { keepSession: true });
      },
    });
  },
  update(game, dt) {
    this.box?.update(dt);
  },
  exit(game) {
    this.box = null;
    game.overlay.clear();
  },
  meters() {
    return { line: this.box ? `${this.box.index + 1}/${GIFT_LINES.length}` : '-' };
  },
};
