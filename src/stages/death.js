// Death: Bosch's last words, then touch to begin again.
// Nothing can die yet; the debug panel can jump here to check the screen.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { DEATH_LINES } from './text.js';

export const death = {
  enter(game) {
    if (!game.session) game.newSession('opened');
    game.gestures.enabled = false;
    game.ps1.fade = 0.45;
    this.box = new TextBox(game.overlay, DEATH_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      onDone: () => game.restart(),
    });
  },
  update(game, dt) {
    this.box?.update(dt);
  },
  exit(game) {
    game.ps1.fade = 1;
    this.box = null;
    game.overlay.clear();
  },
};
