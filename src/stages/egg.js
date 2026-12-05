// Stage 3: the egg in its nest of straw.
//
// So far this only gives the egg its feel: taps jostle it, one-way strokes roll
// it, rubbing makes it purr and glow. The hidden meters, hatching and fail
// states (5.3–5.4 in docs/design.md) come in the next milestone, in src/sim/.

export const egg = {
  enter(game, opts = {}) {
    if (!opts.keepSession) game.newSession('opened');
    game.session.setCamera('egg', opts.keepSession ? 2.5 : 0);
    game.gestures.enabled = true;
  },
  meters(game) {
    const e = game.session.egg;
    const s = game.session;
    return {
      'egg taps': e.taps,
      'rub reversals': e.reversals,
      'half-turns': e.halfTurns().toFixed(2),
      glow: e.glow.toFixed(2),
      'fallen lock taps': s.lock.looseTaps,
    };
  },
};
