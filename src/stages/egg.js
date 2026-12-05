// Stage 3: the egg in its nest of straw. See 5.3 in docs/design.md.
//
// The egg's hidden meters (src/sim/egg.js) start running when this stage
// begins. Breaking it with taps or burning it by over-rubbing ends the run;
// otherwise it hatches when its time comes, and the hatchling stage begins.

export const egg = {
  enter(game, opts = {}) {
    if (!opts.keepSession) game.newSession('opened');
    const s = game.session;
    s.setCamera('egg', opts.keepSession ? 2.5 : 0);
    s.egg.active = true;
    game.gestures.enabled = true;
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    this.onHatched = () => game.goto('hatchling', { keepSession: true });
    s.events.addEventListener('eggDead', this.onDead);
    s.events.addEventListener('hatched', this.onHatched);
  },
  exit(game) {
    game.session.events.removeEventListener('eggDead', this.onDead);
    game.session.events.removeEventListener('hatched', this.onHatched);
  },
  meters(game) {
    const s = game.session;
    return {
      ...s.egg.sim.meters(),
      fate: s.egg.sim.dead ?? 'alive',
    };
  },
};
