// Boot: physics engine, renderer, input, debug tools, then the game loop.

import '@fontsource/unifrakturmaguntia';
import '@fontsource/im-fell-english';
import './style.css';
import RAPIER from '@dimforge/rapier3d-compat';
import { PS1Renderer } from './render/ps1.js';
import { Gestures } from './input/gestures.js';
import { Overlay } from './ui/overlay.js';
import { Game, STAGES } from './game.js';
import { Debug } from './debug/debug.js';
import * as sfx from './audio/sfx.js';
import { tuning } from './tuning.js';

async function boot() {
  await RAPIER.init();

  const canvas = document.getElementById('view');
  const ps1 = new PS1Renderer(canvas, document.getElementById('stage'));
  const overlay = new Overlay(document.getElementById('overlay'));

  let game = null;
  const gestures = new Gestures(canvas, (ndc) => game.pick(ndc));
  // Any touch can start audio (needed when a debug jump skips the title).
  gestures.onAnyDown = () => {
    sfx.unlock();
    sfx.startWind();
  };

  game = new Game({ ps1, overlay, gestures });
  gestures.onPress = (hit) => game.session?.onPress(hit);
  gestures.onTapAt = (ndc, hit) => game.session?.onTapAt(ndc, hit) ?? false;
  gestures.onHoldAt = (ndc, hit) => game.session?.onHoldAt(ndc, hit) ?? false;
  // every pick-up says so: a small "tup", and a tick of the phone (input: touch clarity)
  gestures.isCarried = (e) => !!(game.session?.holdables?.has(e) || e?.carried);
  gestures.onPickUp = () => {
    sfx.tup();
    sfx.buzz(tuning.input.pickBuzzMs);
  };
  // a drag on the bare ground moves the view (5.5, moving the view)
  gestures.onPanStart = (ndc) => game.session?.panStart(ndc) ?? false;
  gestures.onPan = (from, to) => game.session?.panBy(from, to);
  gestures.onPanEnd = () => game.session?.panEnd();
  gestures.onHoldEnd = () => {
    game.session?.endPool();
    game.session?.closeup?.withdrawFinger();
  };
  const debug = new Debug(document.getElementById('debug-root'), game);
  window.beest = game; // handy in the browser console

  // ?start=box|egg|... jumps straight to a stage.
  const start = new URLSearchParams(location.search).get('start');
  game.goto(STAGES[start] ? start : 'title');

  let last = performance.now();
  function frame(now) {
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // (where the finger is, while it carries something: the view moves as it nears the screen's edge)
    if (game.session) game.session.carryNdc = gestures.active?.mode === 'drag' ? gestures.active.lastNdc : null;
    game.update(realDt);
    ps1.render(game.session.scene, game.session.camera);
    debug.update(realDt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
