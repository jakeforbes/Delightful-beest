// A Delightful Julafton (5.J in docs/design.md): the box is open, a bell in the straw. Ring it, and
// the julafton runs (src/world/julafton.js). There's no way to fail: it's a toy.

import { Julafton } from '../world/julafton.js';

export const julafton = {
  enter(game, opts = {}) {
    if (!opts.keepSession) {
      // a debug jump (?start=julafton): the box already open, the bell in it
      game.newSession('opened');
    }
    const s = game.session;
    s.julafton ??= new Julafton(s);
    s.julafton.giftBell();
    s.julafton.begin();
    s.setCamera('egg', opts.keepSession ? 2.5 : 0);
    game.gestures.enabled = true;
  },
  exit(game) {
    game.session.yardView = false;
    game.session.canPan = false;
  },
  meters(game) {
    return game.session.julafton?.meters() ?? {};
  },
};
