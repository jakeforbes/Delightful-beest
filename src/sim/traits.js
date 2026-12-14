// Turning the egg's hidden meters into the beest's traits. See 5.4 in docs/design.md.
// Every trait runs from 0 to 1; the flags mark hatchings that end the run.

import { tuning } from '../tuning.js';

const clamp = (v) => Math.max(0, Math.min(1, v));

/**
 * @param {import('./egg.js').EggSim} sim
 * @returns {{ vigour:number, mania:number, wit:number, symmetry:number, balance:number,
 *             cooked:number, care:number, stillborn:boolean, weak:boolean, sickly:boolean }}
 */
export function traitsFromEgg(sim) {
  const t = tuning.traits;
  const care = sim.care;
  const lopsided = sim.halfTurns < 1;
  const overTurned = Math.max(0, sim.halfTurns - tuning.turns.tooMany);
  return {
    care,
    vigour: care === 0 ? 0.4 : care === 1 ? 0.5 : 1,
    mania: clamp(sim.cookSec * t.maniaPerCookSec + sim.overWarmRubs * t.maniaPerHotRub),
    wit: clamp(sim.wit),
    symmetry: clamp((lopsided ? t.lopsidedSymmetry : 1) - sim.scramble * t.symmetryPerScramble),
    balance: clamp(1 - overTurned * t.balanceLossPerHalfTurn),
    cooked: clamp(sim.cookSec * t.cookedPerCookSec),
    // Rolling up lightens it, down darkens it; right turns it blue, left red.
    lightness: Math.max(-1, Math.min(1, sim.rolledUp / t.colourPerScreen)),
    hue: Math.max(-1, Math.min(1, sim.rolledRight / t.colourPerScreen)),
    // Rolled about a lot (any way): a long beak. Turned over a lot: a long neck; never: a stubby one.
    beak: clamp(sim.rolledFar / t.beakPerScreen),
    neck: sim.halfTurns < 1 ? sim.halfTurns - 1 : clamp((sim.halfTurns - 1) / (tuning.turns.tooMany - 1)),
    // Blood dabbed on the shell comes out as spots on its skin.
    spots: clamp(sim.bloodDabs / t.dabsForFullSpots),
    stillborn: sim.scramble >= tuning.scramble.stillborn,
    // Heated in the egg until it smouldered (and not burned): fire won't kill it.
    fireproof: sim.peakWarmth >= tuning.warmth.smoulder,
    // never warmed: it comes out cold, pale and sickly, shivering
    cold: care === 0,
    // stood on its big end long enough (of all the time it was an egg): human legs and feet;
    // balanced on its point long enough: stubby human forearms where its wings would be
    humanLegs: sim.time > 0 && sim.bigDownSec >= tuning.egg.feetShare * sim.time,
    humanArms: sim.time > 0 && sim.pointDownSec >= tuning.egg.armsShare * sim.time,
    weak: false, // (only from the debug preset now: the egg always hatches something that lives)
    sickly: care <= 1,
  };
}

const healthy = {
  care: 2,
  vigour: 1,
  mania: 0.1,
  wit: 0.6,
  symmetry: 1,
  balance: 1,
  cooked: 0,
  lightness: 0,
  hue: 0,
  beak: tuning.traits.beakDefault,
  neck: tuning.traits.neckDefault,
  spots: 0,
  stillborn: false,
  fireproof: false,
  cold: false,
  weak: false,
  sickly: false,
};

/** Ready-made trait sets for the debug panel. */
export const TRAIT_PRESETS = {
  healthy,
  sickly: { ...healthy, care: 1, vigour: 0.5, sickly: true },
  weak: { ...healthy, care: 0, vigour: 0.1, weak: true },
  manic: { ...healthy, mania: 1, cooked: 0.6 },
  derpy: { ...healthy, wit: 0.05 },
  clever: { ...healthy, wit: 1 },
  lopsided: { ...healthy, symmetry: 0.25 },
  stumbling: { ...healthy, balance: 0.1 },
  wretched: { ...healthy, care: 1, vigour: 0.5, sickly: true, mania: 0.8, wit: 0.1, symmetry: 0.2, balance: 0.2, cooked: 0.5 },
  'pale blue': { ...healthy, lightness: 1, hue: 1 },
  spotted: { ...healthy, spots: 1 },
  fireproof: { ...healthy, fireproof: true, mania: 0.5, cooked: 0.5 },
  cold: { ...healthy, care: 0, vigour: 0.4, sickly: true, cold: true },
  'dark red': { ...healthy, lightness: -1, hue: -1 },
  white: { ...healthy, lightness: 1 },
  jet: { ...healthy, lightness: -1 },
  aquarium: { ...healthy, hue: 1 },
  crimson: { ...healthy, hue: -1 },
  'long beak': { ...healthy, beak: 1 },
  'long neck': { ...healthy, neck: 1, beak: 0.6 },
  stubby: { ...healthy, neck: -1, beak: 0 },
  'human legs': { ...healthy, humanLegs: true },
  'human arms': { ...healthy, humanArms: true },
  stillborn: { ...healthy, symmetry: 0, stillborn: true },
};

export function describeTraits(t) {
  if (!t) return {};
  const f = (v) => v.toFixed(2);
  return {
    vigour: f(t.vigour) + (t.weak ? ' (weak)' : t.sickly ? ' (sickly)' : ''),
    mania: f(t.mania),
    wit: f(t.wit),
    symmetry: f(t.symmetry),
    balance: f(t.balance),
    cooked: f(t.cooked),
    lightness: f(t.lightness ?? 0),
    ...(t.spots ? { spots: f(t.spots) } : {}),
    'hue (red−, blue+)': f(t.hue ?? 0),
    beak: f(t.beak ?? tuning.traits.beakDefault),
    'neck (stubby−, long+)': f(t.neck ?? tuning.traits.neckDefault),
    ...(t.stillborn ? { stillborn: 'yes' } : {}),
    ...(t.fireproof ? { fireproof: 'yes' } : {}),
    ...(t.cold ? { cold: 'yes' } : {}),
    ...(t.humanLegs ? { 'human legs': 'yes' } : {}),
    ...(t.humanArms ? { 'human arms': 'yes' } : {}),
    ...(t.musical ? { musical: f(t.musical) } : {}),
    ...(t.choir ? { 'heavenly choir': 'yes' } : {}),
    ...(t.biped ? { 'upright urge': t.biped.toFixed(2) } : {}),
  };
}
