// Stage 5c: the skin. When the mausoleum altar reaches its fifth tier, a close-up of a skeleton
// caught slipping into a human skin, who pleads to keep it. See 5.6 in docs/design.md. The
// scene itself is src/world/skins.js; afterwards it's back to the hatchling stage.

import { TRAIT_PRESETS } from '../sim/traits.js';
import { SkinVisit } from '../world/skins.js';
import { hatchling } from './hatchling.js';

export const skins = {
  enter(game) {
    let s = game.session;
    if (!s?.beest) {
      // a debug jump: a healthy beest in the open box
      game.newSession('opened');
      s = game.session;
      s.hatchAtOnce(TRAIT_PRESETS.healthy);
    }
    s.skinsAsked = true;
    game.gestures.enabled = true;
    s.visit = new SkinVisit(s, game.overlay, {
      onDone: (allowed) => {
        s.skinsAllowed = !!allowed;
        game.goto('hatchling', { keepSession: true });
      },
    });
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    s.events.addEventListener('beestDead', this.onDead);
  },
  exit(game) {
    const s = game.session;
    s.visitorLeftAt = s.clock; // (the last visitor: the fruit merchant waits a while after, 5.6e)
    s.events.removeEventListener('beestDead', this.onDead);
    // cut short (a debug jump, say): it just ends
    if (s.visit?.blocking) s.visit.dispose();
    game.overlay.clear();
  },
  meters(game) {
    const s = game.session;
    return { ...hatchling.meters(game), skin: s.visit?.phase ?? '-' };
  },
};
