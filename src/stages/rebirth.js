// The end of the world, the rebirth (5.9): after the merchant's last visit, the egg in the dark,
// its hatching, and the Garden of Eden (src/world/eden.js). The player only watches: no touches
// (the bag and the purse are put away), but for "begin again" once the garden's made.

import { tuning } from '../tuning.js';
import { Eden } from '../world/eden.js';
import { hatchling } from './hatchling.js';
import { TRAIT_PRESETS } from '../sim/traits.js';

export const rebirth = {
  enter(game, opts = {}) {
    if (!game.session?.beest) {
      // a debug jump (?start=rebirth): a healthy beest, grown, its nature from ?rule= (royalty,
      // nurturer or tyrant)
      game.newSession('opened');
      game.session.hatchAtOnce(TRAIT_PRESETS.healthy);
      game.session.debugEvolve('straw');
      const rule = new URLSearchParams(location.search).get('rule');
      if (rule) game.session.beest.evolved3 = { ...(game.session.beest.evolved3 ?? {}), personality: rule };
    }
    const s = game.session;
    game.gestures.enabled = false;
    game.overlay.clear();
    if (!s.voided) s.toVoid(); // (a debug jump: the world not ended yet)
    this.eden = null;
    this.offered = false;
  },
  update(game, dt) {
    const s = game.session;
    // the merchant gone back into the dark, the light glows up round the egg
    if (!this.eden && !s.visit) {
      s.setCamera('egg', 2);
      this.eden = new Eden(s);
      this.eden.begin();
    }
    // the garden made and ruled a while: a way to begin again (the only thing to touch)
    if (!this.offered && s.eden?.phase === 'rule' && s.eden.ruleT > tuning.rebirth.againAfterSec) {
      this.offered = true;
      game.overlay.showPassive('<div class="ov-again"><button class="ov-again-btn">begin again</button></div>');
      const btn = document.querySelector('.ov-again-btn');
      btn?.addEventListener('click', (e) => {
        e.stopPropagation();
        game.overlay.clear();
        game.restart();
      });
    }
  },
  exit(game) {
    game.overlay.clear();
    const s = game.session;
    if (s) s.noBag = false;
  },
  meters(game) {
    return { ...hatchling.meters(game), ...(game.session.eden?.meters() ?? {}) };
  },
};
