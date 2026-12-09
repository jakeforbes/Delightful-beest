// Stage 3: the egg in its nest of straw. See 5.3 in docs/design.md.
//
// The egg's hidden meters (src/sim/egg.js) start running when this stage
// begins. Breaking it with taps or burning it by over-rubbing ends the run;
// otherwise it hatches when its time comes, and the hatchling stage begins.

export const egg = {
  enter(game, opts = {}) {
    if (!opts.keepSession) game.newSession('opened');
    const s = game.session;
    // Once a wall is down the egg can roll out of the box, so pull back to the yard view
    // then, as the hatchling stage does (otherwise the egg can roll out of frame).
    const anyDown = Object.values(s.openSides).some(Boolean);
    s.setCamera(anyDown ? 'yard' : 'egg', opts.keepSession ? 2.5 : 0);
    s.yardView = anyDown;
    this.onWall = () => {
      s.setCamera('yard', 2.5);
      s.yardView = true;
    };
    s.events.addEventListener('wallFalling', this.onWall);
    s.egg.active = true;
    s.canPan = true; // (the view can be moved over the world: 5.5)
    game.gestures.enabled = true;
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    this.onHatched = () => game.goto('hatchling', { keepSession: true });
    s.events.addEventListener('eggDead', this.onDead);
    s.events.addEventListener('hatched', this.onHatched);
  },
  exit(game) {
    game.session.yardView = false; // the next stage sets its own view
    game.session.canPan = false;
    game.session.events.removeEventListener('wallFalling', this.onWall);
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
