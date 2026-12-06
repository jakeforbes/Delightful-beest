// How the beest evolves (5.7 in docs/design.md): its diet and its health decide the
// new form. Pure logic: returns a description that the model and behaviour follow.

import { tuning } from '../tuning.js';

const clamp = (v) => Math.max(0, Math.min(1, v));

const UNEVEN = ['distended limb', 'weak long neck', 'beak falls off'];

/**
 * @param {object} traits   the beest's traits (vigour, bloom…)
 * @param {import('./belly.js').Belly} belly
 * @param {{ welts:number, dirt:number, injury:number }} marks  what life has done to it
 * @param {() => number} random
 */
export function evolutionFrom(traits, belly, marks, random = Math.random) {
  const cfg = tuning.evolve;
  const d = belly.diet;
  const plant = d.plant;
  const animal = d.animal + d.iron * 0.5;
  const calcium = d.calcium;
  const total = plant + animal + calcium || 1;
  const share = { plant: plant / total, animal: animal / total, calcium: calcium / total };

  // Overall health: vigour and gut, less whatever has been done to it.
  const health = clamp((traits.vigour + belly.gut) / 2 - marks.welts * 0.01 - marks.dirt * 0.25 - marks.injury * 0.2 - d.poop * 0.05);

  // Poor health: growth goes uneven, one to three things going wrong.
  const uneven = [];
  if (health < cfg.poorHealthBelow) {
    const n = Math.min(UNEVEN.length, 1 + Math.floor((cfg.poorHealthBelow - health) / 0.18));
    const pool = [...UNEVEN];
    while (uneven.length < n) uneven.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }

  const evo = {
    health,
    share,
    bird: share.plant >= 0.35 ? share.plant : 0, // straw keeps it a bird, and more so
    bestial: share.animal >= cfg.dietThreshold ? share.animal : 0, // blood makes it less of one
    rigid: share.calcium >= cfg.dietThreshold ? share.calcium : 0, // calcium stiffens it
    uneven,
    bloom: !!traits.bloom, // a flower eaten: something more dramatic
  };
  // What the new form can do.
  const beakless = uneven.includes('beak falls off');
  // healthy ones, birdier or blooming ones especially, sing
  evo.sings = !beakless && health >= 0.6 && (evo.bird > 0 || evo.bloom || random() < 0.3);
  // beastly or clever ones hunt flies
  evo.hunts = !beakless && (evo.bestial > 0 || (traits.wit > 0.7 && health > 0.5));
  // healthy ones find their legs: they walk, not only hop
  evo.walks = health >= cfg.walkHealth && !uneven.includes('distended limb');
  evo.name = describe(evo);
  return evo;
}

function describe(e) {
  const words = [];
  if (e.bloom) words.push('blooming');
  if (e.rigid) words.push('bony');
  if (e.bestial) words.push(e.bestial > 0.6 ? 'beastly' : 'half-beastly');
  if (e.bird) words.push(e.bird > 0.6 ? 'feathered' : 'half-feathered');
  if (e.uneven.length) words.push('misgrown');
  return (words.join(', ') || 'plain') + ' beest';
}
