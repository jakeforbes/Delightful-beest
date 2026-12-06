// Stage 2: the closed box. Tap the lock until it breaks and falls, then drag the
// lid open. See 5.2 in docs/design.md.

import { tuning } from '../tuning.js';

export const box = {
  enter(game, opts = {}) {
    if (!opts.keepSession) game.newSession('box');
    const s = game.session;
    s.setCamera('box', opts.keepSession ? 2.5 : 0);
    game.gestures.enabled = true;
    this.onOpen = () => game.goto('egg', { keepSession: true });
    s.events.addEventListener('lidOpened', this.onOpen);
  },
  exit(game) {
    game.session.events.removeEventListener('lidOpened', this.onOpen);
  },
  meters(game) {
    const s = game.session;
    return {
      'lock taps': `${s.lock.taps}/${tuning.lock.tapsToBreak}`,
      lock: s.lock.attached ? 'on the box' : 'fallen',
      'lid angle': `${Math.round((s.lid.angle() * 180) / Math.PI)}°`,
    };
  },
};
