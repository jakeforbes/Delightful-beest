// What the beest will eat: its foods in groups, and how picky it has grown. See 5.5 (food groups
// and a picky beest) in docs/design.md.
//
// Every food belongs to a group. Once it has eaten enough meals (`diet.pickyAfterMeals`), the
// group it has eaten most of becomes its favourite: past `diet.pickyShare` of its meals it turns up
// its beak at groups it has hardly touched (under `diet.refuseBelow`) and at muck; past
// `diet.devotedShare` it'll eat nothing but its favourite. Stew (everything at once) and medicine
// it always takes, and near starving (`diet.desperateAt` of the way to it) it takes anything. Red
// fruit is a treat: it takes it always (picky, devoted or full), and it counts toward no group.

import { tuning } from '../tuning.js';

/** Which group each food is in. */
export const GROUP = {
  straw: 'plant',
  flower: 'plant',
  mushroom: 'plant',
  toadstool: 'plant', // (it can't tell)
  apple: 'treat', // red fruit: a treat (5.5)
  strawberry: 'treat',
  cherries: 'treat',
  wheat: 'plant',
  bread: 'plant',
  blood: 'flesh',
  fly: 'flesh',
  moth: 'flesh',
  beetle: 'flesh',
  roach: 'flesh',
  lizard: 'flesh',
  egg: 'flesh',
  fish: 'flesh',
  cherub: 'flesh',
  flesh: 'flesh',
  milk: 'flesh',
  shell: 'mineral',
  bone: 'mineral',
  skull: 'mineral',
  cog: 'mineral',
  sword: 'mineral',
  gem: 'mineral',
  page: 'plant',
  rat: 'flesh',
  poop: 'muck',
  stew: 'stew',
  healcap: 'medicine',
};

/** The groups that count toward a favourite. */
export const STAPLES = ['plant', 'flesh', 'mineral'];

/** A group's name, as the debug panel shows it. */
export const GROUP_NAME = { plant: 'plant', flesh: 'flesh and blood', mineral: 'bone and iron', muck: 'muck', stew: 'stew', medicine: 'medicine', treat: 'treat' };

export const groupOf = (kind) => GROUP[kind] ?? 'plant';

/**
 * How picky a belly has made it: { shares: { plant, flesh, mineral }, meals (of staples),
 * favourite (a group, or null), level: 0 (eats anything) | 1 (picky) | 2 (devoted), refuses: Set }.
 */
export function pickiness(eaten) {
  const cfg = tuning.diet;
  const counts = { plant: 0, flesh: 0, mineral: 0 };
  for (const [kind, n] of Object.entries(eaten)) {
    const g = groupOf(kind);
    if (g in counts) counts[g] += n;
  }
  const meals = counts.plant + counts.flesh + counts.mineral;
  const shares = { plant: 0, flesh: 0, mineral: 0 };
  for (const g of STAPLES) shares[g] = meals ? counts[g] / meals : 0;
  let favourite = null;
  for (const g of STAPLES) if (!favourite || shares[g] > shares[favourite]) favourite = g;
  const refuses = new Set();
  let level = 0;
  if (meals >= cfg.pickyAfterMeals) {
    if (shares[favourite] >= cfg.devotedShare) {
      level = 2;
      for (const g of STAPLES) if (g !== favourite) refuses.add(g);
      refuses.add('muck');
    } else if (shares[favourite] >= cfg.pickyShare) {
      level = 1;
      for (const g of STAPLES) if (shares[g] < cfg.refuseBelow) refuses.add(g);
      refuses.add('muck');
    }
  }
  return { shares, meals, favourite: level ? favourite : null, level, refuses };
}
