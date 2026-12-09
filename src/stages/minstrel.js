// Stage 5d: the minstrel. After the second merchant, once a while has gone by with no skeleton
// dying, a close-up of a musician from Bosch's Hell who offers to stay and play. See 5.6d in
// docs/design.md. The scene is src/world/minstrel.js; afterwards it's back to the hatchling
// stage (with him, if he's let stay).

import { TRAIT_PRESETS } from '../sim/traits.js';
import { MinstrelVisit } from '../world/minstrel.js';
import { hatchling } from './hatchling.js';

export const minstrel = {
  enter(game) {
    let s = game.session;
    if (!s?.beest) {
      // a debug jump: a healthy beest in the open box
      game.newSession('opened');
      s = game.session;
      s.hatchAtOnce(TRAIT_PRESETS.healthy);
    }
    s.minstrelAsked = true;
    s.minstrelBroke = false;
    game.gestures.enabled = true;
    s.visit = new MinstrelVisit(s, game.overlay, {
      onDone: (stays, broke) => {
        s.minstrelStays = !!stays;
        s.minstrelBroke = !!broke; // (sent away for want of a penny: he may come again)
        if (stays) s.minstrel.join();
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
    if (s.visit?.blocking) s.visit.dispose();
    game.overlay.clear();
  },
  meters(game) {
    const s = game.session;
    return { ...hatchling.meters(game), minstrel: s.visit?.phase ?? '-' };
  },
};
