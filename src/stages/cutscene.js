// Stage 1: the stranger gives you the box. He waddles up out of the fog (as the merchant does),
// bearing the box before him in his hands; only when he gets there, the King's Field-style text
// box. Then he stoops to set the box down, leaves it with you, and fades away. On a restart the
// whole thing can be skipped.

import { tuning } from '../tuning.js';
import { TextBox } from '../ui/overlay.js';
import { GIFT_LINES } from './text.js';

export const cutscene = {
  enter(game, opts = {}) {
    if (!opts.keepSession || !game.session?.stranger) game.newSession('start');
    const s = game.session;
    s.setCamera('stranger', 0);
    game.gestures.enabled = false;
    this.box = null;
    this.over = false;
    this.skipped = false;
    this.skippable = game.runs > 1;
    // out of the fog, toward the box, with the box (src/world/session.js: updateStranger)
    const st = s.stranger;
    st.mesh.position.set(0, 0, tuning.stranger.introFromZ);
    st.mesh.rotation.y = 0;
    st.leaving = false;
    st.arriving = true;
    st.stopZ = tuning.stranger.giftStopZ;
    s.strangerCarriesBox();
    if (this.skippable) {
      game.overlay.show('<div class="ov-skip">skip ›</div>', (ev) => {
        if (ev.target.closest?.('.ov-skip')) this.done(game, true);
      });
    }
  },
  /** He's at the box: his lines. */
  speak(game) {
    game.overlay.clear();
    this.box = new TextBox(game.overlay, GIFT_LINES, {
      hold: tuning.cutscene.lineHoldSec,
      skippable: this.skippable,
      onDone: () => this.done(game, this.skipped),
    });
    // (the text box's own skip)
    const el = game.overlay.q('.ov-skip');
    el?.addEventListener('pointerdown', () => (this.skipped = true), { capture: true });
  },
  /** His lines said (or skipped): he sets the box down and fades; then it's yours. */
  done(game, now = false) {
    if (this.over) return;
    this.over = true;
    game.overlay.clear();
    game.session.strangerSetsDownBox(now);
  },
  update(game, dt) {
    const s = game.session;
    if (!this.box && !this.over && s.stranger && !s.stranger.arriving) this.speak(game);
    this.box?.update(dt);
    if (this.over && (s.giftDone || !s.stranger)) game.goto('box', { keepSession: true });
  },
  exit(game) {
    this.box = null;
    game.overlay.clear();
  },
  meters() {
    return { line: this.box ? `${this.box.index + 1}/${GIFT_LINES.length}` : this.over ? 'setting it down' : 'he comes' };
  },
};
