// Every tunable number in the game lives here. Keep this in step with the
// Tuning section of docs/design.md. Times are seconds of game time, so they
// follow the debug time-speed control.

export const tuning = {
  input: {
    tapMaxMs: 250, // longest press that still counts as a tap
    slopPx: 10, // movement (CSS px) before a press becomes a drag, rub or roll
    segmentPx: 14, // movement that makes one stroke segment, for spotting changes of direction
    reversalDot: -0.3, // a new segment pointing this far against the last one is a change of direction
    rubReversals: 2, // changes of direction before a stroke counts as a rub
    flickPxPerSec: 900, // release speed that turns a drag into a flick
  },

  render: {
    internalHeight: 400, // low internal resolution, scaled up with nearest-neighbour
    minAspect: 0.45, // portrait game: wider screens get black bars
    maxAspect: 0.62,
    colorLevels: 32, // levels per colour channel (PS1 used 15-bit colour)
  },

  cutscene: {
    lineFadeSec: 0.8,
    lineHoldSec: 4.0, // a line moves on by itself after this long
  },

  lock: {
    tapsToBreak: 5,
    tapsToSharpen: 4, // taps on the fallen lock (milestone 4)
  },

  lid: {
    openAngle: 100, // degrees; past this the lid stays open
    maxAngle: 110, // degrees; the hinge stops here
    lockedPlay: 2, // degrees the lid can rattle while locked
    dragDegPerScreen: 300, // lid degrees per full screen height of finger travel
  },

  egg: {
    rollPerScreen: 12, // radians of roll per full screen height of finger travel
    rollFollow: 8, // how quickly the egg catches up with the finger (lower = more resistance)
    rollDrift: 0.12, // drift per screen height of stroke, world units
    driftMax: 0.07, // how far the egg can drift from the middle of the nest
    glowPerReversal: 0.25, // warm glow added per change of direction while rubbing (feedback only)
    glowDecayPerSec: 0.25,
  },

  warmth: {
    perReversal: 0.08,
    decayPerSec: 0.012,
    goodMin: 0.2,
    cookStart: 0.75,
    cookHard: 0.9,
    fire: 1.0,
  },

  care: { minGapSec: 15 },

  tap: {
    cooldownSec: 10,
    goodWit: 0.05,
    harmfulMin: 4,
    veryHarmfulMin: 7,
    fatal: 10,
  },

  scramble: { stillborn: 4 },

  hatch: { baseSec: 90, secPerCare: 15, minSec: 60 },

  turns: { tooMany: 6 }, // half-turns

  hunger: { firstAfterSec: 60, starveSec: 60 },

  straw: { tufts: 8 },

  blood: { cooldownSec: 5 },

  skeleton: {
    firstAfterSec: 120,
    stunSec: 3,
    bones: 6,
    reformSec: 30,
    spawnEverySec: 45,
    maxAlive: 4,
  },

  evolve: { afterSec: 300 },
};
