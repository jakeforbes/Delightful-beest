// Stage 4: the hatchling. See 5.4 and 5.5 in docs/design.md.
//
// The beest's look and behaviour come from its traits, worked out from the egg
// (src/sim/traits.js). A beest too weak to walk, or a stillbirth, ends the run.
// Hunger, feeding, skeletons and evolution come next.

import { TRAIT_PRESETS, describeTraits } from '../sim/traits.js';

export const hatchling = {
  enter(game, opts = {}) {
    if (!opts.keepSession) {
      const preset = new URLSearchParams(location.search).get('traits');
      const traits = opts.traits ?? TRAIT_PRESETS[preset] ?? TRAIT_PRESETS.healthy;
      game.newSession('opened');
      game.session.hatchAtOnce(traits);
    }
    const s = game.session;
    s.setCamera('hatchling', opts.keepSession ? 2 : 0);
    game.gestures.enabled = true;
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    s.events.addEventListener('beestDead', this.onDead);
  },
  exit(game) {
    game.session.events.removeEventListener('beestDead', this.onDead);
  },
  meters(game) {
    const s = game.session;
    const b = s.beest;
    return {
      beest: b ? (b.hop ? 'hopping' : b.state) : s.traits?.stillborn ? 'stillborn' : '-',
      ...describeTraits(s.traits),
    };
  },
};
