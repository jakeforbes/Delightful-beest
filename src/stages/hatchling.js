// Stage 4: the hatchling. See 5.4 and 5.5 in docs/design.md.
//
// The beest's look and behaviour come from its traits, worked out from the egg
// (src/sim/traits.js). A beest too weak to walk, or a stillbirth, ends the run.
// Hunger, feeding, skeletons and evolution; after the first evolution the merchant
// comes (src/stages/merchant.js).

import { TRAIT_PRESETS, describeTraits } from '../sim/traits.js';
import { tuning } from '../tuning.js';
import { pickiness, GROUP_NAME, STAPLES } from '../sim/diet.js';

/** For the debug panel: its food groups, and how picky it has grown (src/sim/diet.js). */
function dietMeters(b) {
  const d = pickiness(b.belly.eaten);
  if (!d.meals) return {};
  const shares = STAPLES.map((g) => `${GROUP_NAME[g]} ${Math.round(d.shares[g] * 100)}%`).join(', ');
  const picky = d.level ? `${d.level === 2 ? 'devoted to' : 'picky, loves'} ${GROUP_NAME[d.favourite]}; refuses ${[...d.refuses].map((g) => GROUP_NAME[g]).join(', ')}` : `not picky yet (${d.meals}/${tuning.diet.pickyAfterMeals} meals)`;
  return { 'food groups': shares, picky };
}

export const hatchling = {
  enter(game, opts = {}) {
    if (!opts.keepSession) {
      const preset = new URLSearchParams(location.search).get('traits');
      const traits = opts.traits ?? TRAIT_PRESETS[preset] ?? TRAIT_PRESETS.healthy;
      game.newSession('opened');
      game.session.hatchAtOnce(traits);
    }
    const s = game.session;
    s.bornAt ??= s.clock ?? 0; // (hatched: how long it lives is counted from here, 5.8)
    s.canPan = true; // (the view can be moved over the world: 5.5)
    const anyDown = Object.values(s.openSides).some(Boolean);
    s.setCamera(anyDown ? 'yard' : 'hatchling', opts.keepSession ? 2 : 0);
    s.yardView = anyDown; // the yard view follows the lit space out
    game.gestures.enabled = true;
    this.onDead = (ev) => game.goto('death', { how: ev.how });
    // Once a wall is down, pull back to show the dark around the box.
    this.onWall = () => {
      s.setCamera('yard', 2.5);
      s.yardView = true;
    };
    s.events.addEventListener('beestDead', this.onDead);
    s.events.addEventListener('wallFalling', this.onWall);
  },
  /** The merchant comes once, a little while after the beest first evolves (5.7b). */
  update(game, dt) {
    const s = game.session;
    const b = s.beest;
    // dead, and Bosch not come for it (its death fell while a visitor was here, say): he comes now
    if (b?.state === 'dead' && !s.endOfWorld && !s.visit && (s.clock ?? 0) - (s.diedAt ?? Infinity) > tuning.death.missedAfterSec) return game.goto('death', { how: s.deathHow });
    if (!b || b.state === 'evolving' || s.visit) return; // (looking down a hole, say)
    if (s.endgame?.active) return; // (the end of the world under way: no more visitors, 5.9)
    const calm = ['idle', 'wobble', 'fallen'].includes(b.state) && !b.grabbedBy.size && !b.eating && b.darkness === 0;
    // the altar's points (each skeleton praying there adds one a second): at pointsForSkin (or
    // skinFallbackSec after the altar rose) one is caught slipping into a skin (5c); the skin
    // refused, at pointsForBruegel (and the altar at bruegelTier) Bruegel comes to teach order (5f)
    const altar = s.shrine?.altar;
    const sh = tuning.shrine;
    const points = s.shrine?.points ?? 0;
    if (altar && !s.skinsAsked && (points >= sh.pointsForSkin || (s.shrine.altarSec ?? 0) >= sh.skinFallbackSec) && calm && !s.visit) return game.goto('skins');
    if (altar && !s.bruegelAsked && s.skinsAsked && !s.skinsAllowed && altar.size + 1 >= sh.bruegelTier && points >= sh.pointsForBruegel && calm && !s.visit) return game.goto('bruegel');
    // the fruit merchant (5.6e): within a while of the purse first holding coins enough; then every
    // so often while it does, a while after the last visitor
    const fc = tuning.fruiterer;
    if (s.fruitIn == null && (s.purse ?? 0) >= fc.coinsFrom) s.fruitIn = fc.firstWithinSec[0] + Math.random() * (fc.firstWithinSec[1] - fc.firstWithinSec[0]);
    if (s.fruitIn != null) {
      s.fruitIn -= dt;
      const settled = !s.fruitVisits || (s.clock ?? 0) - (s.visitorLeftAt ?? -Infinity) >= fc.afterVisitorSec;
      if (s.fruitIn <= 0 && (s.purse ?? 0) >= fc.coinsFrom && settled && calm) return game.goto('fruiterer');
    }
    // the merchant, first, right after it hatches (5.7b)
    if (!s.merchantCame) {
      s.sinceHatched = (s.sinceHatched ?? 0) + dt;
      if (s.sinceHatched >= tuning.merchant.afterHatchSec && calm && !s.visit) game.goto('merchant', { keepSession: true, round: 1 });
      return;
    }
    if (!b.evolved) return;
    // and again, about a minute after the second evolution
    if (b.evolved2 && !s.merchantCame2) {
      s.sinceEvolved2 = (s.sinceEvolved2 ?? 0) + dt;
      if (s.sinceEvolved2 >= tuning.merchant.secondAfterSec && calm) game.goto('merchant', { keepSession: true, round: 2 });
    }
    // and a third time, a while after it's grown up (its third evolution), once he's been twice
    // and a fourth and last time, after its fourth round: the end of the world (5.9)
    if (b.evolved4 && s.merchantCame3 && !s.merchantCame4) {
      s.sinceEvolved4 = (s.sinceEvolved4 ?? 0) + dt;
      if (s.sinceEvolved4 >= tuning.merchant.fourthAfterSec && calm && !s.visit) return game.goto('merchant', { keepSession: true, round: 4 });
    }
    if (b.evolved3 && s.merchantCame2 && !s.merchantCame3) {
      s.sinceEvolved3 = (s.sinceEvolved3 ?? 0) + dt;
      if (s.sinceEvolved3 >= tuning.merchant.thirdAfterSec && calm && !s.visit) return game.goto('merchant', { keepSession: true, round: 3 });
    }
    // after the second merchant, once a while's gone by with no skeleton dying: the minstrel (5d)
    // (and again, if he went for want of a penny, once there's a coin in the purse)
    if (s.merchantCame2 && (!s.minstrelAsked || (s.minstrelBroke && s.purse > 0))) {
      s.quietFor = (s.quietFor ?? 0) + dt;
      if (s.quietFor >= tuning.minstrel.quietSec && calm && !s.visit) {
        s.quietFor = 0;
        game.goto('minstrel');
      }
    }
  },
  exit(game) {
    game.session.yardView = false;
    game.session.canPan = false;
    game.session.events.removeEventListener('beestDead', this.onDead);
    game.session.events.removeEventListener('wallFalling', this.onWall);
  },
  meters(game) {
    const s = game.session;
    const b = s.beest;
    return {
      beest: b ? (b.hop ? 'hopping' : b.state) : s.traits?.stillborn ? 'stillborn' : '-',
      ...(b?.evolved2 ? { 'form 2': `${b.evolved2.name} (${b.evolved2.path}, fights: ${b.evolved2.fights})` } : b?.evolved ? { 'meals to evolve again': Math.max(0, tuning.evolve.afterMeals + tuning.evolve.secondAfterMeals - b.belly.meals) } : {}),
      ...(b?.evolved ? { form: b.evolved.name, 'evo health': b.evolved.health.toFixed(2), ...(b.evolved.uneven.length ? { misgrowth: b.evolved.uneven.join(', ') } : {}) } : b ? { 'meals to evolve': Math.max(0, tuning.evolve.afterMeals - b.belly.meals) } : {}),
      'in the dark': b ? `${b.darkness.toFixed(1)}s` : '-',
      walls: Object.entries(s.walls)
        .map(([k, w]) => `${k[0]}${w.fallen ? '_' : w.taps}`)
        .join(' '),
      ...(b ? b.belly.meters() : {}),
      ...(b ? dietMeters(b) : {}),
      ...(b?.poison > 0 ? { poisoned: `${b.poison.toFixed(2)}${b.poisonDeadly > 0 ? `, dying in ${Math.ceil(tuning.poison.deadlySec - b.poisonDeadly)}s` : ''}` } : {}),
      ...s.closeup.meters(),
      ...(b?.eating ? { eating: b.eating.kind } : {}),
      ...(b?.poopsDue.length ? { 'poops due': b.poopsDue.length } : {}),
      flies: s.flies?.length ?? 0,
      ...(s.horde ? s.horde.meters() : {}),
      ...(b?.injury ? { injury: b.injury.toFixed(2) } : {}),
      ...(b && Math.abs(b.temper) > 0.02 ? { temper: `${b.temper < 0 ? 'content' : 'cross'} ${Math.abs(b.temper).toFixed(2)}` } : {}),
      ...s.lure.meters(),
      seed: s.secret.found ? (s.seed?.gone ? 'planted' : 'found') : s.flattened ? `hidden (${s.secret.rubs}/${tuning.seed.rubsToFind})` : 'hidden',
      ...([...(s.poops ?? [])].some((p) => p.planted) ? { plant: [...s.poops].filter((p) => p.planted).map((p) => p.planted.stage).join(', ') } : {}),
      ...(b?.welts ? { welts: b.welts } : {}),
      ...(b?.dirt ? { dirt: b.dirt.toFixed(2) } : {}),
      ...(s.bleeding ? { bleeding: `${(s.bleedUntil - s.time).toFixed(0)}s` } : {}),
      ...(s.fingerBlood ? { fingertip: 'a bead of blood' } : {}),
      merchant: s.merchantDeal ?? (b ? `in ${Math.max(0, tuning.merchant.afterHatchSec - (s.sinceHatched ?? 0)).toFixed(0)}s` : 'after hatching'),
      ...(s.fingersLost ? { 'fingers lost': s.fingersLost } : {}),
      ...(s.thimble ? { thimble: 'on' } : {}),
      ...((s.wares ?? []).some((w) => w.moth) ? { moth: 'at the candle' } : {}),
      ...s.fire.meters(),
      ...s.song.meters(),
      ...s.cherubs.meters(),
      ...s.decay.meters(),
      ...s.roaches.meters(),
      ...s.shrine.meters(),
      ...s.fealty.meters(),
      ...s.gems.meters(),
      ...s.sigils.meters(),
      ...(s.braziers?.meters() ?? {}),
      ...(s.fanFlowers?.meters() ?? {}),
      ...(s.pet ? s.pet.meters() : {}),
      ...(b?.reading ? { reading: `${b.reading.left.toFixed(0)}s more` } : {}),
      ...(b?.wisdom ? { 'wise (from reading)': `+${b.wisdom.toFixed(2)} wit` } : {}),
      ...(b?.traits?.shrewd || b?.traits?.piety ? { 'shrewd, pious': `${(b.traits.shrewd ?? 0).toFixed(2)}, ${(b.traits.piety ?? 0).toFixed(2)}${b.praying > 0 ? ' (praying)' : ''}` } : {}),
      ...(b?.melancholy > 0 ? { melancholy: `${b.melancholy.toFixed(0)}s` } : {}),
      ...(b?.traits.mammal ? { mammal: b.traits.mammal.toFixed(2) } : {}),
      ...s.boneAge.meters(),
      ...s.waters.meters(),
      ...s.adult.meters(),
      ...s.fourth.meters(),
      ...s.throne.meters(),
      ...s.peach.meters(),
      ...s.band.meters(),
      ...s.birds.meters(),
      ...s.offering.meters(),
      ...s.stain.meters(),
      ...s.hares.meters(),
      ...s.gardenAge.meters(),
      ...s.cats.meters(),
      ...s.minstrel.meters(),
      ...(s.beest?.traits.vanity ? { vanity: `${s.beest.traits.vanity.toFixed(2)}${s.beest.staring && s.beest.vain ? ` (${s.beest.vain.kind})` : ''}` } : {}),
      purse: `${s.purse ?? 0} gold (${s.coinsFound ?? 0} found, ${s.light?.coins?.filter((c) => c.hiddenNow).length ?? 0} still hidden)`,
      ...(s.fruitIn != null ? { 'fruit merchant': `${s.fruitVisits ?? 0} visit${s.fruitVisits === 1 ? '' : 's'}; next in ${Math.max(0, s.fruitIn).toFixed(0)}s${(s.purse ?? 0) < tuning.fruiterer.coinsFrom ? ' (wants coins)' : ''}` } : {}),
      ...s.torches.meters(),
      ...s.hounds.meters(),
      ...s.frogs.meters(),
      ...s.unicorns.meters(),
      ...s.fishFolk.meters(),
      ...s.orb.meters(),
      ...s.regalia.meters(),
      ...s.endgame.meters(),
      ...s.provision.meters(),
      ...s.heart.meters(),
      ...s.feeding.meters(),
      ...s.night.meters(),
      ...s.doom.meters(),
      ...s.fountain.meters(),
      ...s.bag.meters(),
      ...s.belfry.meters(),
      ...s.fungus.meters(),
      ...s.trapdoors.meters(),
      ...(s.wares2.holes.length ? { holes: s.wares2.holes.map((h) => (h.open ? 'open' : `${h.digs}/${tuning.shovel.digsToOpen}`)).join(', ') } : {}),
      ...(s.wares2.lizards.length ? { lizards: s.wares2.lizards.length } : {}),
      ...(s.wares2.trees.length ? { 'apple trees': s.wares2.trees.length } : {}),
      ...((s.wares ?? []).some((w) => w.kind === 'kettle') ? { kettle: (() => { const k = s.wares.find((w) => w.kind === 'kettle'); return `${k.raw.length} raw, ${k.stew} stew, heat ${k.heat.toFixed(1)}`; })() } : {}),
      ...(b?.growth ? { grown: `+${Math.round(b.growth * 100)}%${b.hat ? ', kettle hat' : ''}` } : {}),
      ...(b?.traits?.reptile ? { reptile: 'yes' } : {}),
      ...(s.light.extended > 0.01 ? { 'lit space': `+${(s.light.extended * 100).toFixed(0)}%` } : {}),
      mirror: s.light.mirror ? (s.light.mirror.hiddenNow ? 'hidden in the dark' : b?.staring ? 'stared into' : 'found') : '-',
      ...([...(s.poops ?? [])].some((p) => p.darkSec > 0 || p.sprout)
        ? { mushroom: [...s.poops].map((p) => (p.sprout ? (p.sprout.ripe ? 'ripe' : 'growing') : p.darkSec > 0 ? `${(tuning.mushroom.growSec - p.darkSec).toFixed(0)}s` : null)).filter(Boolean).join(', ') }
        : {}),
      ...(b?.scorch ? { scorch: b.scorch.toFixed(1) } : {}),
      ...(b?.ember ? { skin: `ember (belch in ${b.ember.belchIn.toFixed(0)}s)` } : {}),
      ...describeTraits(s.traits),
    };
  },
};
