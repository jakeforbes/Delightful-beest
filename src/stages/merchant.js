// Stage 5b: the merchant's visit, shortly after the beest first evolves. See 5.7b
// in docs/design.md. The visit itself is src/world/merchant.js; afterwards it's
// back to the hatchling stage, with whatever ware was bought lying in the box.

import { TRAIT_PRESETS } from '../sim/traits.js';
import { MerchantVisit } from '../world/merchant.js';
import { hatchling } from './hatchling.js';

export const merchant = {
  enter(game, opts = {}) {
    let s = game.session;
    if (!opts.keepSession || !s?.beest) {
      // a debug jump: a healthy beest, evolved at once
      game.newSession('opened');
      s = game.session;
      s.hatchAtOnce(TRAIT_PRESETS.healthy);
      s.debugEvolve('straw');
    }
    const round = opts.round ?? (s.beest?.evolved4 && s.merchantCame3 ? 4 : s.beest?.evolved3 ? 3 : s.beest?.evolved2 ? 2 : 1);
    if (round === 2) s.merchantCame2 = true;
    if (round === 3) s.merchantCame3 = true;
    if (round === 4) s.merchantCame4 = true;
    if (round === 5) s.merchantCameLast = true;
    else s.merchantCame = true;
    game.gestures.enabled = true;
    s.visit = new MerchantVisit(s, game.overlay, {
      round,
      onDone: (choice) => {
        // the very last time (5.9): no ware; the rebirth
        if (round === 5) return game.goto('rebirth');
        if (round === 4) s.merchantDeal4 = choice;
        else if (round === 3) s.merchantDeal3 = choice ?? 'spurned';
        else if (round === 2) s.merchantDeal2 = choice ?? 'spurned';
        else s.merchantDeal = choice ?? 'spurned';
        if (choice) s.spawnWare(choice);
        game.goto('hatchling', { keepSession: true });
      },
    });
    // the view centred on where he'll stop, with nothing in the way
    s.frameVisitor(s.visit, opts.keepSession ? 2.5 : 0);
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    s.events.addEventListener('beestDead', this.onDead);
  },
  exit(game) {
    const s = game.session;
    s.visitorLeftAt = s.clock; // (the last visitor: the fruit merchant waits a while after, 5.6e)
    s.events.removeEventListener('beestDead', this.onDead);
    // cut short (the beest died, or a debug jump): he just goes
    if (s.visit?.blocking) s.visit.dispose();
    game.overlay.clear();
  },
  meters(game) {
    const s = game.session;
    return { ...hatchling.meters(game), merchant: s.visit?.phase ?? '-', 'fingers lost': s.fingersLost ?? 0 };
  },
};
