# A Delightful Beest

Touch-first browser game prototype: a virtual pet with opaque rules, Bosch/Bruegel art and a
PS1-era renderer. The developer works on it from both a phone (Claude Code cloud sessions) and a PC,
and play-tests on a phone: the published build on GitHub Pages, or the dev server on the same Wi-Fi.

## Read first

- `docs/design.md` is the source of truth for the game's rules. If a request conflicts with it,
  say so, and update the design doc in the same change when a rule changes.
- `src/tuning.js` holds every number from the design doc's Tuning section. Never hard-code a
  timer, limit or rate anywhere else. Keep the doc's table and the file in step.

## Stack

- Vite + plain JavaScript (ES modules)
- Three.js for rendering
- Rapier (`@dimforge/rapier3d-compat`) for physics

## Commands

- `npm install`
- `npm run dev`: local dev server. Use `--host` to test on a phone on the same Wi-Fi.
- `npm run build`: production build into `dist/`. It must pass before any pull request.

## Layout

- `src/main.js`: boot and the frame loop
- `src/game.js`: stage machine and game clock (`speed` is the debug time-speed)
- `src/tuning.js`: all tunable numbers
- `src/input/gestures.js`: gesture recognition (tap, drag/flick, rub, roll). Objects accept a
  gesture by having its handler (`onTap`, `onDragStart`…, `onRollMove`, `onRubReversal`).
- `src/render/`: PS1-style renderer (`ps1.js`) and procedural placeholder textures
- `src/world/`: the `Session` (scene, camera, physics, objects), low-poly models, `skeletons.js` (the skeleton pests),
  `merchant.js` (the merchant's visit), `wares.js` (bell, thimble, candle and moth) and `groups.js` (collision groups)
- `src/stages/`: one file per stage (title, cutscene, box, egg, hatchling, merchant, death)
- `src/sim/`: game logic without rendering: the egg's meters (`egg.js`), traits (`traits.js`), the belly (`belly.js`), evolution (`evolution.js`)
- `src/audio/sfx.js`: procedural Web Audio sound effects
- `src/ui/overlay.js`: title, text box and death overlays
- `src/debug/`: overlay, time-speed control, reset, stage jumps
- `public/assets/`: art and audio. Record every file's source in `ASSETS.md`.

## Conventions

- Game logic timers use game time (`dt`, which follows the debug speed). Physics, camera moves and
  animation use real time, so they look right at any debug speed.
- `window.beest` is the running game, for poking at in the browser console.

## Rules for every change

- Work on a branch and open a pull request. Don't push straight to `main`. Merged to `main`, it's
  published to GitHub Pages by `.github/workflows/pages.yml`
  (https://jakeforbes.github.io/Delightful-beest/), the build shared with friends. There are no
  per-branch preview links: a branch is tried on a phone with `npm run dev -- --host`.
- Touch is the primary input. The mouse must behave like one finger on PC. Check that nothing
  depends on hover, right-click or the keyboard.
- Keep the debug tools working: the overlay, time-speed, reset and `?start=` stage jumps. Every
  timer must follow the debug time-speed control.
- Use only public-domain art (Bosch, Bruegel, or original work) and note the source in `ASSETS.md`.
- Keep the Middle English text exactly as written in the design doc.
- Keep it light: no frameworks or large dependencies unless asked.
- In the pull request description, say what to try on the phone to test the change.
