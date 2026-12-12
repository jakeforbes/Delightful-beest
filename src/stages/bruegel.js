// Stage 5.6f: Bruegel's visit. Once the skeletons' altar has made things for the beest and they've
// lain about unminded a while, Pieter Bruegel the Elder walks up out of the dark and offers to teach
// the skeletons order, if the player will sit for his portrait. See 5.6f in docs/design.md. The
// visit itself is src/world/bruegel.js; afterwards it's back to the hatchling stage (the skeletons
// taught, if the bargain was made).

import { TRAIT_PRESETS } from '../sim/traits.js';
import { BruegelVisit } from '../world/bruegel.js';
import { hatchling } from './hatchling.js';

export const bruegel = {
  enter(game) {
    let s = game.session;
    if (!s?.beest) {
      // a debug jump: a healthy beest in the open box, an altar with a skeleton or two
      game.newSession('opened');
      s = game.session;
      s.hatchAtOnce(TRAIT_PRESETS.healthy);
      s.shrine.debugAltar();
    }
    s.bruegelAsked = true;
    game.gestures.enabled = true;
    s.visit = new BruegelVisit(s, game.overlay, {
      renderer: game.ps1.renderer,
      onDone: (accepted) => {
        s.bruegelDeal = accepted ? 'made' : 'refused';
        if (accepted) s.teachOrder();
        game.goto('hatchling', { keepSession: true });
      },
    });
    // the view centred on where he'll stop, with nothing in the way
    s.frameVisitor(s.visit, 2.5);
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
    return { ...hatchling.meters(game), bruegel: s.visit?.phase ?? '-' };
  },
};
