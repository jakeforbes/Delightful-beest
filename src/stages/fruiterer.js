// Stage 5e: the fruit merchant. Once the purse holds coins enough, now and then a close-up of an owl
// on many legs out of the Garden of Earthly Delights, selling red fruit. See 5.6e in
// docs/design.md. The scene is src/world/fruiterer.js; afterwards it's back to the hatchling
// stage, with whatever was bought set down in the box.

import * as THREE from 'three';
import { TRAIT_PRESETS } from '../sim/traits.js';
import { FruitVisit } from '../world/fruiterer.js';
import { spawnFruit } from '../world/fruit.js';
import { tuning } from '../tuning.js';
import { hatchling } from './hatchling.js';

export const fruiterer = {
  enter(game) {
    let s = game.session;
    if (!s?.beest) {
      // a debug jump: a healthy beest in the open box, coins in the purse
      game.newSession('opened');
      s = game.session;
      s.hatchAtOnce(TRAIT_PRESETS.healthy);
      s.purse = Math.max(s.purse ?? 0, 5);
    }
    game.gestures.enabled = true;
    s.visit = new FruitVisit(s, game.overlay, {
      onDone: (bought) => {
        s.fruitVisits = (s.fruitVisits ?? 0) + 1;
        s.fruitIn = tuning.fruiterer.everySec; // (and again, in a while, if there are coins)
        // what was bought, set down in the box, in a row before the beest
        for (const [i, kind] of bought.entries()) {
          const at = new THREE.Vector3(-0.3 + (i % 5) * 0.15, 0.4 + Math.floor(i / 5) * 0.12, 0.12 - (i % 2) * 0.1);
          s.afterDelay(0.6 + i * 0.12, () => s.beest && spawnFruit(s, kind, at));
        }
        game.goto('hatchling', { keepSession: true });
      },
    });
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    s.events.addEventListener('beestDead', this.onDead);
  },
  exit(game) {
    const s = game.session;
    s.visitorLeftAt = s.clock;
    s.events.removeEventListener('beestDead', this.onDead);
    if (s.visit?.blocking) s.visit.dispose();
    game.overlay.clear();
  },
  meters(game) {
    const s = game.session;
    return { ...hatchling.meters(game), 'fruit merchant': s.visit?.phase ?? '-', purse: s.purse ?? 0 };
  },
};
