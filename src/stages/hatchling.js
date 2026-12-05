// Stage 4: the hatchling. See 5.5 in docs/design.md.
//
// So far the beest trembles, then hops and pecks about the nest; taps startle
// it and rubs make it lean in. Traits from the egg, hunger, feeding, skeletons
// and evolution come next.

export const hatchling = {
  enter(game, opts = {}) {
    if (!opts.keepSession) {
      game.newSession('opened');
      game.session.hatchAtOnce();
    }
    const s = game.session;
    s.setCamera('hatchling', opts.keepSession ? 2 : 0);
    game.gestures.enabled = true;
  },
  meters(game) {
    const s = game.session;
    const b = s.beest;
    const sim = s.egg.sim;
    return {
      beest: b ? (b.hop ? 'hopping' : b.state) : '-',
      'from egg: care': sim.care,
      'from egg: scramble': sim.scramble,
      'from egg: wit': sim.wit.toFixed(2),
      'from egg: half-turns': sim.halfTurns.toFixed(2),
      'from egg: cook sec': sim.cookSec.toFixed(1),
    };
  },
};
