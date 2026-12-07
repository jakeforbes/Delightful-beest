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

  // Mostly flies (and moths): something of a frog about it.
  const insects = (belly.eaten?.fly ?? 0) + (belly.eaten?.moth ?? 0);
  const insectShare = belly.meals ? insects / belly.meals : 0;
  const frog = insectShare > cfg.frogShare ? insectShare : 0;

  // Fish: scales, fins, gills (and less of a bird).
  const fishShare = belly.meals ? (belly.eaten?.fish ?? 0) / belly.meals : 0;
  const fish = fishShare >= cfg.fishShare ? Math.min(1, fishShare * 1.5) : 0;

  // Mushrooms: pale and spongy.
  const spongy = clamp((belly.eaten?.mushroom ?? 0) * cfg.spongyPerMushroom);

  // Staring into the mirror: it wants to stand up as its reflection does (and so is less of a bird).
  const biped = (traits.biped ?? 0) >= cfg.bipedFrom ? clamp(traits.biped) : 0;

  const evo = {
    health,
    share,
    biped, // upright on two longer legs, flat feet, small hands where its wings were
    spongy, // pale, puffy, pitted with pores, squashing like a sponge
    clockwork: (belly.eaten?.cog ?? 0) > 0, // a cog eaten: a wind-up key, gears turning, a tick
    bug: clamp((belly.eaten?.roach ?? 0) * cfg.bugPerRoach), // roaches eaten: shell plates, antennae, more legs
    frog, // frog traits: a throat sac, bulging eyes, warts, webbed toes, a sticky tongue
    fish, // fish traits: scales, a fin down its back, fins for wings, a tail fin, gills, staring eyes
    // straw keeps it a bird, and more so (less so the more of a frog it is)
    bird: share.plant >= 0.35 && share.plant * (1 - frog) * (1 - biped) * (1 - fish) >= 0.2 ? share.plant * (1 - frog) * (1 - biped) * (1 - fish) : 0,
    bestial: !frog && !fish && share.animal >= cfg.dietThreshold ? share.animal : 0, // blood makes it less of one (flies make a frog instead, fish a fish)
    rigid: share.calcium >= cfg.dietThreshold ? share.calcium : 0, // calcium stiffens it
    uneven,
    bloom: !!traits.bloom, // a flower eaten: something more dramatic
  };
  // What the new form can do.
  const beakless = uneven.includes('beak falls off');
  // healthy ones, birdier or blooming ones especially, sing
  evo.sings = !beakless && health >= 0.6 && (evo.bird > 0 || evo.bloom || random() < 0.3);
  // beastly or clever ones hunt flies
  evo.hunts = (!beakless && (evo.bestial > 0 || (traits.wit > 0.7 && health > 0.5))) || frog > 0;
  // a froggish one catches them with its sticky tongue, from further off, beak or no beak
  evo.tongue = frog > 0;
  // healthy ones find their legs: they walk, not only hop (a froggish one hops, further)
  evo.walks = (health >= cfg.walkHealth || biped > 0.4) && !uneven.includes('distended limb') && !frog;
  evo.name = describe(evo);
  return evo;
}

function describe(e) {
  const words = [];
  if (e.bloom) words.push('blooming');
  if (e.clockwork) words.push('clockwork');
  if (e.biped) words.push(e.biped > 0.6 ? 'upright' : 'half-upright');
  if (e.bug) words.push('buggy');
  if (e.fish) words.push(e.fish > 0.6 ? 'scaly, finned' : 'finned');
  if (e.spongy) words.push(e.spongy > 0.6 ? 'pale, spongy' : 'spongy');
  if (e.frog) words.push(e.frog > 0.75 ? 'warty, frog-tongued' : 'frog-tongued');
  if (e.rigid) words.push('bony');
  if (e.bestial) words.push(e.bestial > 0.6 ? 'beastly' : 'half-beastly');
  if (e.bird) words.push(e.bird > 0.6 ? 'feathered' : 'half-feathered');
  if (e.uneven.length) words.push('misgrown');
  return (words.join(', ') || 'plain') + ' beest';
}

// ------------------------------------------------------------------ round two

/** The second evolution's paths, what makes each, its name and how it fights skeletons. */
export const PATHS = {
  fire: { name: 'ember fiend', fights: 'burn' },
  ice: { name: 'frost beest', fights: 'peck' },
  flight: { name: 'high-flier', fights: 'peck' },
  flies: { name: 'toad-tongue', fights: 'tongue' },
  mushroom: { name: 'fungal beest', fights: 'grab' },
  blood: { name: 'gnasher', fights: 'peck' },
  music: { name: 'choir beest', fights: 'charm' },
  clockwork: { name: 'clockwork beest', fights: 'grab' },
  poop: { name: 'dung beest', fights: 'grab' },
};

/**
 * The second evolution (5.7, round two): the strongest thing in its life so far decides it.
 * Each path scores 0 … 1 from what it has eaten (all its meals since hatching), what it was
 * born with and what has happened to it.
 * @returns {{ path: string, name: string, fights: string, scores: object }}
 */
export function secondEvolutionFrom(traits, belly, beest, random = Math.random) {
  const eaten = belly.eaten ?? {};
  const meals = Math.max(1, belly.meals);
  const share = (...kinds) => kinds.reduce((n, k) => n + (eaten[k] ?? 0), 0) / meals;
  const first = beest.evolved ?? {};
  const scores = {
    fire: beest.ember ? 1 : traits.fireproof ? 0.55 : 0,
    ice: traits.cold ? 0.7 : 0,
    flight: (first.bird ?? 0) * 0.9 + share('straw') * 0.3,
    flies: (first.frog ?? 0) * 0.8 + share('fly', 'moth'),
    mushroom: Math.min(1, (eaten.mushroom ?? 0) * 0.45),
    blood: (first.bestial ?? 0) * 0.8 + share('blood'),
    music: traits.choir ? 1 : (traits.musical ?? 0) * 0.7,
    clockwork: (eaten.cog ?? 0) > 0 ? 0.95 : 0,
    poop: Math.min(1, share('poop') * 2),
  };
  let path = 'flight';
  let best = -1;
  for (const [k, v] of Object.entries(scores)) {
    const jittered = v + random() * 0.01; // ties go either way
    if (jittered > best) {
      best = jittered;
      path = k;
    }
  }
  return { path, ...PATHS[path], scores };
}
