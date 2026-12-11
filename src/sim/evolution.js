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

  // Mushrooms: pale, puffy and spongy (and less of a bird: they're plants, but not straw).
  const spongy = clamp((belly.eaten?.mushroom ?? 0) * cfg.spongyPerMushroom);
  const fungal = clamp(belly.meals ? ((belly.eaten?.mushroom ?? 0) / belly.meals) * 1.2 : 0);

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
    // straw keeps it a bird, and more so (less so the more of a frog it is, or of a mushroom)
    bird: share.plant >= 0.35 && share.plant * (1 - frog) * (1 - biped) * (1 - fish) * (1 - fungal) >= 0.2 ? share.plant * (1 - frog) * (1 - biped) * (1 - fish) * (1 - fungal) : 0,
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
  // a fungal beest on a mostly mushroom diet grows a cap of its own, and breathes spores
  const capped = path === 'mushroom' && share('mushroom') >= tuning.evolve.mushroomCapShare;
  return { path, ...PATHS[path], scores, capped };
}

// ------------------------------------------------------------------ round three: the adult

/**
 * The third evolution (5.7, round three): the adult. Its family comes from the side the world
 * has taken (bone: the skin refused, the altar, the farm; garden: the skin given, cherubs'
 * gardens, the fountain), and its personality from what the world has been like round it:
 *   royalty  - worship: a great altar, a banner, the choir, a windmill; a content, vain beest
 *   nurturer - growing things: gardens, the fountain, trees, the field; petting; a content beest
 *   tyrant   - violence: skeletons smashed, cherubs killed, pokes; a cross, meat-fed beest
 * Neglected (in poor health), it stays derpy; otherwise it comes out round and composed.
 * @param {object} w  what the world is like (Session.worldSummary)
 * @returns {{ family, personality, neglected, health, name, scores, familyScores }}
 */
export function thirdEvolutionFrom(w, traits, belly, beest, random = Math.random) {
  const cfg = tuning.evolve;
  const eaten = belly.eaten ?? {};
  const d = belly.diet;
  const total = d.plant + d.animal + d.calcium || 1;
  const animal = (d.animal + d.iron * 0.5) / total;
  const content = Math.max(0, -w.temper);
  const cross = Math.max(0, w.temper);
  const familyScores = {
    bone: (w.skinsAsked && !w.skinsAllowed ? 1 : 0) + 0.2 * w.altarTier + (w.windmill ? 0.5 : 0) + 0.02 * w.plots,
    garden: (w.skinsAllowed ? 1 : 0) + 0.2 * w.gardens + 0.01 * w.patches + 0.2 * w.fountainStage + 0.2 * w.trees,
  };
  const family = Math.max(familyScores.bone, familyScores.garden) < 0.2 ? 'plain' : familyScores.bone >= familyScores.garden ? 'bone' : 'garden';
  const scores = {
    royalty: 0.15 * w.altarTier + (w.bannered ? 0.3 : 0) + (traits.choir ? 0.5 : 0) + (beest.evolved?.sings ? 0.2 : 0) + 0.1 * w.fountainStage + (w.windmill ? 0.25 : 0) + 0.2 * content + 0.6 * (traits.vanity ?? 0),
    nurturer: 0.12 * w.gardens + 0.005 * w.patches + 0.12 * w.fountainStage + 0.15 * w.trees + 0.01 * w.plots + w.petted / 4000 + 0.5 * content + 0.1 * (eaten.flower ?? 0) + tuning.evolve.nurturerOfPiety * (traits.piety ?? 0),
    tyrant:
      0.08 * w.broken +
      0.15 * w.cherubsKilled +
      0.02 * w.poked +
      0.5 * cross +
      0.5 * animal +
      0.05 * ((eaten.skull ?? 0) + (eaten.bone ?? 0) + (eaten.cherub ?? 0)) +
      (['burn', 'peck', 'grab'].includes(beest.evolved2?.fights) ? 0.1 : 0),
  };
  let personality = 'nurturer';
  let best = -1;
  for (const [k, v] of Object.entries(scores)) {
    const jittered = v + random() * 0.01;
    if (jittered > best) {
      best = jittered;
      personality = k;
    }
  }
  const marks = { welts: beest.welts ?? 0, dirt: beest.dirt ?? 0, injury: beest.injury ?? 0 };
  const health = clamp((traits.vigour + belly.gut) / 2 - marks.welts * 0.01 - marks.dirt * 0.25 - marks.injury * 0.2 - d.poop * 0.03);
  const neglected = health < cfg.neglectedBelow;
  const titles = {
    royalty: { bone: 'bone monarch', garden: 'garden sovereign', plain: 'monarch' },
    nurturer: { bone: 'keeper of the field', garden: 'gardener', plain: 'nurse' },
    tyrant: { bone: 'ossuary tyrant', garden: 'garden tyrant', plain: 'tyrant' },
  };
  const name = (neglected ? 'lumpen ' : '') + titles[personality][family];
  return { family, personality, neglected, health, name, scores, familyScores };
}

/**
 * Round four: the turn (5.7). Its body takes one of three shapes, its plan (upright, beast or
 * insect, the insect a scarab or a moth), whichever its life has leaned toward most; and apart from
 * that, its grace (0 … 1): how much of the young Creator of the Eden panel it carries.
 *   w: the world (Session.worldSummary); x: the rest of its life, gathered by the session:
 *   { kettleHat, fealty (−1 … 1), lights (lasting lights burning), holy (the fountain's holiness),
 *     blessed (blessings it's given as a nurturer), fingerBlood (the player's blood drunk, meals) }
 */
export function fourthEvolutionFrom(w, traits, belly, beest, x = {}, random = Math.random) {
  const cfg = tuning.evolve;
  const g = tuning.grace;
  const eaten = belly.eaten ?? {};
  const meals = Math.max(1, belly.meals ?? 1);
  const path = beest.evolved2?.path;
  const content = Math.max(0, -w.temper);
  const scores = {
    upright:
      cfg.uprightBase +
      0.6 * (traits.biped ?? 0) +
      0.3 * Math.max(0, (traits.wit ?? 0.5) - 0.5) +
      0.4 * (traits.vanity ?? 0) +
      (x.kettleHat ? 0.4 : 0) +
      0.25 * Math.max(0, x.fealty ?? 0),
    beast:
      (['blood', 'flight', 'flies'].includes(path) ? 0.5 : 0) +
      (path === 'ice' || path === 'mushroom' ? 0.2 : 0) +
      0.5 * (beest.evolved?.bestial ?? 0) +
      0.6 * Math.min(1, (eaten.fish ?? 0) / meals / Math.max(0.01, cfg.fishShare)) * (eaten.fish ? 1 : 0) +
      0.08 * (eaten.mushroom ?? 0),
    // sprouting limbs, like the fruit-selling owl's: the owl's red fruit, and flesh
    limbs: tuning.sprout.perFruit * ((eaten.apple ?? 0) + (eaten.strawberry ?? 0) + (eaten.cherries ?? 0)) + tuning.sprout.perFlesh * (eaten.flesh ?? 0),
    insect:
      0.12 * ((eaten.roach ?? 0) + (eaten.beetle ?? 0)) +
      0.12 * (eaten.moth ?? 0) +
      (path === 'poop' ? 0.5 : 0) +
      0.04 * (eaten.poop ?? 0) +
      0.08 * (x.lights ?? 0) +
      (beest.bugged ? 0.15 : 0),
  };
  let plan = 'upright';
  let best = -Infinity;
  for (const [k, v] of Object.entries(scores)) {
    const jittered = v + random() * 0.01;
    if (jittered > best) {
      best = jittered;
      plan = k;
    }
  }
  // the insect: a scarab from dung and beetles, a moth from moths and the lights
  const scarab = (path === 'poop' ? 0.5 : 0) + 0.04 * (eaten.poop ?? 0) + 0.15 * (eaten.beetle ?? 0) + 0.05 * (eaten.roach ?? 0);
  const moth = 0.15 * (eaten.moth ?? 0) + 0.08 * (x.lights ?? 0);
  const insect = plan === 'insect' ? (scarab >= moth ? 'scarab' : 'moth') : null;
  // grace: the holy in its life, and the player's own blood drunk, less its cruelty
  const grace = clamp(
    g.perHoly * (x.holy ?? 0) +
      g.perBlessing * (x.blessed ?? 0) +
      (w.petted ?? 0) / g.pettedFor +
      g.ofContent * content +
      (traits.choir ? g.ofChoir : 0) +
      g.perFruit * ((eaten.apple ?? 0) + (eaten.strawberry ?? 0) + (eaten.cherries ?? 0)) +
      g.perFingerBlood * (x.fingerBlood ?? 0) +
      g.ofPiety * (traits.piety ?? 0) -
      g.perCherubKilled * (w.cherubsKilled ?? 0) -
      g.perBroken * (w.broken ?? 0) -
      g.perPoke * (w.poked ?? 0),
  );
  const aspects = {
    stigmata: grace >= g.stigmata,
    robe: grace >= g.robe,
    blessing: grace >= g.blessing,
    face: grace >= g.face && plan === 'upright',
  };
  const planName = { upright: 'upright', beast: 'four-footed', limbs: 'sprouting', insect: insect }[plan];
  const graceWord = aspects.face ? 'graced' : aspects.blessing ? 'blessing' : aspects.robe ? 'robed' : aspects.stigmata ? 'wounded' : '';
  const name = [graceWord, planName].filter(Boolean).join(' ');
  return { plan, insect, grace, aspects, name, scores };
}
