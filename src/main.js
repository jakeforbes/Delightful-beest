// Boot: physics engine, renderer, input, debug tools, then the game loop.

// (first: from here on, anything that goes wrong is caught and written up)
import { crash } from './debug/crash.js';
import '@fontsource/unifrakturmaguntia';
import '@fontsource/im-fell-english';
import '@fontsource/press-start-2p';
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
  // the browser dropping the game's drawing (on a phone, most often short of memory): no error is
  // thrown, the picture just stops: that's written up too
  canvas.addEventListener('webglcontextlost', () => crash.report(new Error('WebGL context lost: the browser dropped the game\'s drawing (often memory)'), 'webgl'));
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
  crash.attach(game);
  gestures.listeners.add((name, detail) => crash.note(name, detail)); // (touches, for a report)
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
  gestures.onPinchStart = () => game.session?.pinchStart() ?? false;
  gestures.onPinch = (ratio) => game.session?.pinchBy(ratio);
  gestures.onPinchEnd = () => game.session?.pinchEnd();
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
    // the next frame is asked for first: whatever goes wrong in this one, the game goes on (and
    // what went wrong is written up: src/debug/crash.js)
    requestAnimationFrame(frame);
    crash.frame(now);
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    crash.guard('update', () => {
      if (game.crashTest) {
        game.crashTest = false;
        throw new Error('Test crash (from the debug panel)');
      }
      // (where the finger is, while it carries something: the view moves as it nears the screen's edge)
      if (game.session) game.session.carryNdc = gestures.active?.mode === 'drag' ? gestures.active.lastNdc : null;
      game.update(realDt);
    });
    // (pulled back to the wide yard view, it renders finer: things keep about their pixels)
    crash.guard('render', () => {
      ps1.setDetail(game.session?.detail ?? 1);
      game.session.batcher?.watch(); // (any batched meshes moved since: drawn as themselves again)
      ps1.render(game.session.scene, game.session.camera, game.session.camLook);
    });
    crash.guard('debug', () => debug.update(realDt));
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => crash.report(err, 'boot'));
