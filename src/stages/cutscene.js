// Stage 1: the stranger gives you the box. He waddles up out of the fog to the box (as the
// merchant does), and only then the King's Field-style text box. Afterwards he walks back into
// the dark. On a restart the whole thing can be skipped.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { GIFT_LINES } from './text.js';

export const cutscene = {
  enter(game, opts = {}) {
    if (!opts.keepSession || !game.session?.stranger) game.newSession('start');
    game.session.setCamera('stranger', 0);
    game.gestures.enabled = false;
    this.box = null;
    this.over = false;
    this.skippable = game.runs > 1;
    // out of the fog, toward the box (src/world/session.js: updateStranger)
    const st = game.session.stranger;
    st.mesh.position.set(0, 0, tuning.stranger.introFromZ);
    st.mesh.rotation.y = 0;
    st.leaving = false;
    st.arriving = true;
    st.stopZ = -0.95; // just behind the box, as if across a table
    if (this.skippable) {
      game.overlay.show('<div class="ov-skip">skip ›</div>', (ev) => {
        if (ev.target.closest?.('.ov-skip')) this.done(game);
      });
    }
  },
  /** He's at the box: his lines. */
  speak(game) {
    game.overlay.clear();
    this.box = new TextBox(game.overlay, GIFT_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      skippable: this.skippable,
      onDone: () => this.done(game),
    });
  },
  done(game) {
    if (this.over) return;
    this.over = true;
    if (game.session.stranger) game.session.stranger.leaving = true;
    game.goto('box', { keepSession: true });
  },
  update(game, dt) {
    if (!this.box && game.session.stranger && !game.session.stranger.arriving) this.speak(game);
    this.box?.update(dt);
  },
  exit(game) {
    this.box = null;
    game.overlay.clear();
  },
  meters() {
    return { line: this.box ? `${this.box.index + 1}/${GIFT_LINES.length}` : 'he comes' };
  },
};
