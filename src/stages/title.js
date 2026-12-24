// Stage 0: tap to begin. The first tap also starts audio, which browsers require.

import * as sfx from '../audio/sfx.js';

export const title = {
  enter(game) {
    game.newSession('start');
    game.overlay.show(
      `<div class="ov-title">
         <h1>A Delightful<br/>Julafton</h1>
         <div class="ov-hint">touch to begin</div>
         <div class="ov-note">(sound recommended)</div>
       </div>`,
      () => {
        sfx.unlock();
        sfx.startWind();
        game.goto('cutscene', { keepSession: true });
      },
    );
  },
  exit(game) {
    game.overlay.clear();
  },
};
