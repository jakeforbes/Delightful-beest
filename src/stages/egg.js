// Stage 3: the egg in its nest of straw. See 5.3 in docs/design.md.
//
// The egg's hidden meters (src/sim/egg.js) start running when this stage
// begins. Breaking it with taps or burning it by over-rubbing ends the run.
// Hatching comes in the next milestone.

export const egg = {
  enter(game, opts = {}) {
    if (!opts.keepSession) game.newSession('opened');
    const s = game.session;
    s.setCamera('egg', opts.keepSession ? 2.5 : 0);
    s.egg.active = true;
    game.gestures.enabled = true;
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    s.events.addEventListener('eggDead', this.onDead);
  },
  exit(game) {
    game.session.events.removeEventListener('eggDead', this.onDead);
  },
  meters(game) {
    const s = game.session;
    return {
      ...s.egg.sim.meters(),
      fate: s.egg.sim.dead ?? 'alive',
    };
  },
};
