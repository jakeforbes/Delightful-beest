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
    holdMs: 350, // press and hold still this long to pick something up (a quicker tap is a poke)
    pickBuzzMs: 8, // every pick-up ticks the phone this long (with a soft "tup")
  },

  render: {
    internalHeight: 480, // low internal resolution, scaled up with nearest-neighbour
    pointLights: 10, // point lights always counted in the scene (spares make up the rest), so shaders aren't rebuilt as lights come and go; and never more drawn at once (the nearest to where the view looks)
    spotLights: 2, // and spot lights
    batchParts: true, // creatures' (and things') little meshes that share a material drawn as one (src/render/batch.js)
    maxDetail: 2, // pinched out to the wide yard view, it renders up to this much finer (things keep about their pixels)
    detailStep: 40, // px: the internal height changes in steps this big
    minAspect: 0.45, // portrait game: wider screens get black bars
    maxAspect: 0.62,
    colorLevels: 32, // levels per colour channel (PS1 used 15-bit colour)
    contrast: 1.14, // final-pass contrast round the mid-tones
    saturation: 1.12,
    faceSnap: 4, // the beest's eyes and lids snap to a grid this many times finer (steadier: they're tiny)
  },

  death: {
    summaryHoldSec: 1, // game time the summary (how long it lived, what of) ignores taps, so it isn't tapped past
    fadeOutSec: 2, // game time: touched past the summary, the view fades to black
    fadeInSec: 1.5, // and the new run fades in
    missedAfterSec: 6, // game time: dead this long out in the world and Bosch not come (its death fell in a visit, say), he comes now
  },

  stranger: {
    walkSpeed: 1.1, // m/s, lurching from foot to foot
    introFromZ: -6.5, // m: where he starts the gift, out in the fog, before he walks up with the box
    giftStopZ: -0.78, // m: where he stops, the box held out before him, just short of where it'll stand
    setDownSec: 1.4, // real time: stooping to set the box down where it stands
    fadeSec: 2, // real time: fading away once he's let go of it
  },

  cutscene: {
    lineFadeSec: 0.8,
    lineHoldSec: 4.0, // a line moves on by itself after this long
  },

  lock: {
    tapsToBreak: 5,
    tapsToSharpen: 4, // taps on the fallen lock (milestone 4)
  },

  box: {
    wallTapsToFall: 6, // taps on a wall's inside face or top edge before it falls flat
    // The sides come down first. Then the back falls to taps too (taking the lid), and
    // the front is pulled down by dragging it toward you:
    frontPullDegPerScreen: 300, // wall tilt per screen height of drag
    frontFallsPastDeg: 40, // let go past this and it falls flat; short of it, it swings back
    // a tap that tells shows on the wall: a crack (each tap's longer), light through it from the
    // third, a nail working loose near the end, and the wall leaning out
    crackStep: 0.04, // m: each bit of a crack
    leanPerTapDeg: 1.2, // degrees the wall leans out, each tap that tells
    // shut in, walls all standing, a hatchling pecks at a side wall now and then
    peckAfterSec: 60, // game time shut in (from hatching, all walls standing) before it starts
    peckChance: 0.35, // each time it thinks what to do next, once it has
    pecksEach: 2, // pecks at the wall each time it goes there
    peckGapSec: 0.7, // game time between them
  },

  dark: {
    lightRadius: 1.0, // the pool of light around the box; beyond it is darkness
    graceSec: 3.2, // time in the dark before the hands close (real time)
    retreatPerSec: 2, // how fast the hands sink back if it returns to the light
    fleeAfterSec: 0.4, // in the dark this long, with the hands rising round it, it scrambles back toward the light
    snatchSec: 1.2, // the hands dragging it away
    warnDist: 0.12, // m: out of the box and this near the edge of the light (or hopping out past it), hands rise out on the margins, reaching
    lurkPastEdge: 0.3, // m: how far out past the edge they rise (the second a little further)
    lurkSize: 1.8, // how big they are (a shadow hand's size times this)
    lurkRestSec: 30, // game time: once they've sunk away, this long before they'll rise again (unless it's hopping out into the dark)
    growPerEvolution: 0.25, // each evolution spreads the light (and the play space) this much further out
    zoomPerEvolution: 0.2, // and the yard view pulls back this much further
    maxZoom: 1.3, // the yard view pulls back no further than this (times its first distance), for anything: past it, you move the view (or pinch out)
    wideMin: 1.5, // pinched all the way out, the wide view is at least this much further back than the close one (else as far as the whole lit space needs)
    pinchRate: 1, // how fast a pinch moves between the two (1: the world follows the fingers)
    growThird: 0.5, // the third evolution (the adult) opens it up by this much again (times what it was)
    growSec: 4, // real time the light takes to spread
  },

  lid: {
    openAngle: 100, // degrees; past this the lid stays open
    maxAngle: 110, // degrees; the hinge stops here
    lockedPlay: 2, // degrees the lid can rattle while locked
    dragDegPerScreen: 300, // lid degrees per full screen height of finger travel
  },

  egg: {
    // Physics feel (real time). A stroke drags the top of the egg along with the finger.
    follow: 0.9, // egg speed as a share of finger speed while stroking
    grip: 0.45, // how firmly the stroke takes hold each frame (lower = more resistance)
    maxSpeed: 1.6, // m/s
    density: 60,
    friction: 1.0,
    linearDamping: 1.0, // straw drag
    angularDamping: 1.5,
    tapLift: 0.25, // upward impulse per tap
    tapSpin: 0.005, // random spin per tap
    rubHoldSec: 0.35, // the egg is held still this long after each change of direction while rubbing
    stirEverySec: [4, 7], // care 1: the creature stirs this often (game time)
    shakeEverySec: [1.5, 3], // care 2: it shakes this often
    firstShakeSec: 20, // game time after it's revealed: a little shake by itself, once (not if it's already stirring)
    firstShakeRocks: 3, // rocks to and fro, that once
    firstShakeRockSec: 0.16, // real time between rocks
    standTilt: 0.42, // rad: within this of upright (either end up), the egg's standing on end
    standStill: 0.25, // m/s, rad/s: and nearly still
    feetShare: 0.4, // of all its time as an egg, stood on its big end: it hatches on human legs and feet
    armsShare: 0.4, // of all its time as an egg, balanced on its point: stubby human forearms for wings
    holdBigTilt: 0.5, // rad: tipped onto its big end within this of upright (and not rolling), the straw holds it up …
    holdPointTilt: 0.22, // rad: … onto its point, only within this (a balancing act)
    holdRate: 250, // 1/s²: how firmly the straw rights it (real time)
    holdSpin: 2.5, // rad/s: spinning faster than this, the straw can't catch it
  },

  shell: {
    // Loose pieces of eggshell.
    shrinkPerTap: 0.7, // each tap chips a piece this much smaller
    dustBelow: 0.3, // below this size it crumbles to dust (4 taps)
  },

  fetus: {
    // The dead creature from a broken egg (real time).
    density: 300,
    friction: 0.8,
    linearDamping: 1.5,
    angularDamping: 3,
    follow: 0.9, // speed as a share of finger speed while nudging
    grip: 0.6,
    maxSpeed: 1.2,
    pokeLift: 0.35, // upward jolt per poke, m/s
    pokePush: 0.25, // push away from the viewer per poke, m/s
    pokeSpin: 0.0006,
    squishPerPoke: 6, // how hard a poke flattens it
    squishSpring: 180,
    squishDamping: 9,
    pokesToPop: 4, // pokes before it bursts
  },

  fail: {
    // Presentation, in real time.
    breakToDeathSec: 8, // from the egg breaking to Bosch's return (time to poke what was inside)
    burnSpreadSec: 2.5, // flames spread across the straw
    burnCrackSec: 4.5, // the charred egg cracks open on its bones
    burnToDeathSec: 8.5, // from ignition to Bosch's return
  },

  warmth: {
    perReversal: 0.08,
    decayPerSec: 0.012,
    goodMin: 0.2,
    cookStart: 0.75,
    cookHard: 0.9,
    smoulder: 1.0, // the straw under the egg smoulders: thick smoke and sparks, a last warning
    fire: 1.25,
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

  hatch: {
    baseSec: 65, // it always hatches after about a minute, warmed or not
    secPerCare: 5,
    minSec: 55,
    // The hatching itself (real time, presentation):
    pauseSec: 4, // between the first little crack and the piece falling off
    tapsToOpen: 3, // taps on the holed egg to break the creature free
    selfOpenSec: 20, // if nobody taps, it breaks out by itself after this long
  },

  turns: { tooMany: 6 }, // half-turns

  traits: {
    // How the egg's meters become traits (5.4). Traits run 0–1.
    maniaPerCookSec: 0.08, // mania from time spent cooking
    maniaPerHotRub: 0.15, // mania from each rub that ended in the cooking range
    symmetryPerScramble: 0.2, // malformation from each point of scramble
    lopsidedSymmetry: 0.35, // symmetry if the egg was never turned
    balanceLossPerHalfTurn: 0.12, // balance lost per half-turn beyond turns.tooMany
    cookedPerCookSec: 0.07, // how brown the beest comes out
    colourPerScreen: 1, // screen heights of net rolling for the full colour shift (up/down, left/right)
    beakPerScreen: 6, // screen heights of rolling, every way added up, for the longest beak
    beakScale: [0.7, 1.9], // its beak's length, from never rolled to rolled that much (times the first beest's)
    beakDefault: 0.25, // (a beest from the debug presets: the first beest's beak)
    neckLong: 0.045, // m: the most a neck grows, turned over turns.tooMany times or more
    neckShort: 0.4, // never turned: its neck this much its length (the head down on its shoulders)
    neckDefault: 0, // (a beest from the debug presets: the first beest's neck)
    dabsForFullSpots: 6, // blood dabbed on the egg this many times gives the most spots
  },

  beest: {
    // The hatchling's idle behaviour (real time).
    size: 1.3, // scale of the model
    hopEverySec: [1.2, 3.5],
    hopDistance: [0.05, 0.16],
    hopHeight: 0.06,
    hopSec: 0.32,
    wobbleSec: 2.5, // newborn trembling after it breaks free
    weakDieSec: 12, // a beest too weak to walk dies this long after hatching
    coughEverySec: [4, 9], // sickly
    fallChance: 0.7, // chance of toppling on landing at balance 0
    fallSec: [0.8, 1.6], // time lying on its side before getting up
  },

  temper: {
    // How it takes to being handled, once hatched: -1 content and docile … +1 cross and fierce.
    perRub: 0.05, // each back-and-forth of a gentle rub soothes it this much
    roughSec: 0.09, // real time: rubbed back and forth faster than this, it's too rough
    perRough: 0.03, // and that annoys it a little instead
    perPoke: 0.18, // each poke (a tap on it) annoys it this much
    settleSec: 90, // game time for its temper to settle most of the way back to nothing
    calmSlows: 1.2, // content, it rests longer between hops: up to (1 + this) times as long
    calmStaysNear: 0.3, // and keeps nearer the middle of the light (up to this share nearer)
    fierceAbove: 0.4, // cross past this, it goes after cherubs (and lizards, roaches) even when fed
    docileBelow: -0.3, // content past this, it leaves them alone unless it's hungry
    huffAbove: 0.5, // cross past this, it huffs and snorts now and then, and nips at a poke
    huffEverySec: [3, 6], // real time
  },

  handle: {
    // Handling the hatched beest (4, 5.5): petting, swiping, picking up
    swipePxPerSec: 1500, // a stroke along it faster than this (CSS px/s)…
    swipeMinPx: 110, // …for this many CSS px of it is a swipe: it's knocked flat (anything less is petting)
    restPxPerSec: 70, // up close, a hand held still on it pets it as a stroke of this many px a second
    soothePerPx: 0.0003, // each px of a gentle stroke (petting) soothes it this much
    leanPerPx: 0.004, // and it leans into the finger
    purrEverySec: 1.3, // real time: petted, it purrs this often
    blissPerPx: 0.006, // happiness each px of a stroke (a rub: blissPerRub a turn); it sways with it
    blissPerRub: 0.25,
    blissSec: 3, // real time: full happiness fading away (so it sways on a little after the hand's gone)
    swayPerSec: 0.45, // sways a second, side to side
    swayRoll: 0.16, // radians it rolls each way, fully happy (its head tilting against it)
    perSwat: 0.25, // knocked flat, it's this much crosser
    swatShove: 0.05, // m it's shoved along the swipe
    swatFallTimes: 1.3, // it lies this many times as long as a fall from a bad landing
    liftHeight: 0.12, // m it's lifted, picked up
    wriggle: 0.28, // rad: held, it wriggles (twisting and rolling) this much, fully
    wriggleHeld: 0.35, // of that, just hanging there
    wriggleDragPx: 500, // CSS px/s carried about for the full wriggle
    wrigglePerSec: 2.6, // wriggles a second
    throwPerPx: 1 / 700, // flicked as it's let go: m/s per px/s of the flick
    throwMax: 1.4, // m/s at most
    throwUp: 1.0, // m/s up as it leaves the finger
    perThrow: 0.3, // thrown, it's this much crosser
  },

  hunger: {
    firstAfterSec: 60, // from hatching, or from a full belly, until it's hungry
    starveSec: 60, // hungry this long without food and it dies
    formSlower: [1, 1.75, 2.25, 2.5], // as a hatchling, then after each evolution (the adult last): how many times slower it gets hungry, and how much longer it lasts hungry before it starves
    fullBelow: 0.15, // it refuses food while hunger is below this
    whimperEverySec: [3, 6], // real time, while hungry and past half of starveSec
    begEverySec: [2.5, 5], // real time: begging cheeps while hungry, before it gets desperate
    eagerReach: 0.4, // food held this close to a hungry beest's beak makes it eager
    eagerBegEverySec: 0.8, // real time: cheeps while it's eager
    gapeSec: 1.8, // real time: a bout of gaping for food (each time it begs), head thrown back, beak flapping
    gapeFlaps: 7, // beak flaps a second while it gapes
    gapeFlapsTired: 3.5, // and once it's desperate (a tired gape, and a whimper)
    gapeTired: 0.55, // how big a tired gape is (a fresh one: 1)
  },

  food: {
    // What each food does. hunger: how much it fills; nutrients go into the diet tally.
    straw: { hunger: 0.4, plant: 1 },
    fly: { hunger: 0.05, animal: 0.2 }, // a dead fly
    flower: { hunger: 0.15, plant: 0.5 }, // and it gives the beest a new trait when it evolves
    bone: { hunger: 0.25, calcium: 1 }, // from a broken skeleton
    skull: { hunger: 0.3, calcium: 1.2 }, // a broken skeleton's skull
    moth: { hunger: 0.1, animal: 0.3 }, // a dead moth
    mushroom: { hunger: 0.25, plant: 0.3 },
    toadstool: { hunger: 0.2, plant: 0.2 }, // the poisonous mushroom: fills it, and poisons it (see poison)
    healcap: { hunger: 0.05 }, // the healing mushroom: medicine, not a meal (see healcap)
    cog: { hunger: 0.05, iron: 0.5 },
    sword: { hunger: 0.15, iron: 1 }, // a skeleton's sword, gulped down blade and all
    gem: { hunger: 0.1, calcium: 0.2 }, // dug up by the skeletons: crystals sprout on it (5.6, gems)
    page: { hunger: 0.05, plant: 0.3 }, // torn out of the merchant's book: sigils (5.7b, the book)
    wafer: { hunger: 0.35, plant: 0.5 }, // a holy wafer (5.7b, the wares): good food, and holy
    rat: { hunger: 0.5, animal: 1 }, // the pet, dead: mammal traits (5.7b, the ball)
    roach: { hunger: 0.15, animal: 0.3 }, // bug traits at the next evolution
    beetle: { hunger: 0.15 }, // the shiny beetle: its colour changes, and nothing more (no bug traits, no diet share)
    cherub: { hunger: 0.4, animal: 0.5 },
    // red fruit: treats (5.5), taken picky, devoted or full; no diet tally
    apple: { hunger: 0.6 }, // the whole apple, over its bites; leaves a core
    strawberry: { hunger: 0.3 }, // one of the Garden's giant strawberries
    cherries: { hunger: 0.15 }, // a pair
    stew: { hunger: 0.5, plant: 0.2, animal: 0.2 }, // from the kettle: it grows
    lizard: { hunger: 0.2, animal: 0.4 }, // reptile traits // caught and gulped down by the beest // from the lock broken with the thimble: clockwork at the next evolution // grown from a poop in the dark: makes the next evolution pale and spongy
    blood: { hunger: 0.3, animal: 1, iron: 1 },
    shell: { hunger: 0.2, calcium: 1 }, // scaled by the piece's size
    egg: { hunger: 0.3, animal: 0.6 }, // laid by the altar (eggshell focus): eaten, more of a reptile
    wheat: { hunger: 0.35, plant: 1 }, // a sheaf, cut by the reaper
    milk: { hunger: 0.3, animal: 0.3, calcium: 0.3 }, // the gaunt cow's thin milk
    bread: { hunger: 0.5, plant: 1 }, // a loaf from the skeletons' windmill
    flesh: { hunger: 0.5, animal: 1 }, // a naked soul, devoured by a tyrant
    fish: { hunger: 0.35, animal: 0.6 }, // from the water dug with the thimble: fish traits at the next evolution
    poop: { hunger: 0, gut: -0.2, vigour: -0.06 }, // no nourishment; makes it sicklier
    // (lying about, it eats food only once it's this far into its hunger toward starving: see diet)
    gutPerMeal: 0.02, // a real meal settles the gut a little
    reach: 0.12, // how close food must come to its beak to be eaten
    seekRange: 0.45, // a hungry beest goes after food on the ground this close
    chewSec: 1.6, // real time
    dropReach: 0.1, // m: food let go this near its beak, out in the world, it eats there and then if it will (more for a bigger form) (5.5c)
    dropReachScreen: 0.07, // screen heights: or the finger lets go this near its beak on the screen
    tossLandSec: 0.5, // real time a food tapped in the bag takes to land at its beak
    wantEverySec: 3, // real time: hungry, the shut bag twitches this often if there's food in it it wants
    burpChance: 0.35, // after a meal that leaves it content: a burp, otherwise a purr
    purrSec: 1.6, // real time
  },

  poop: {
    tapsToSquish: 3, // taps that squish a firm poop flat
    goneBeyond: 1.7, // a poop thrown further than this from the box is gone (times the light's spread)
    grabRadius: 0.085, // m: an invisible target round a firm poop, so a fingertip finds it
    fliesAfterSec: 30, // game time a poop lies before flies come
    fliesEverySec: 12, // then another fly this often
    maxFliesPerPoop: 2,
  },

  flies: {
    tooMany: 6, // with this many flies about, they start biting the beest
    dirtyBeestDraws: 0.3, // a beest this dirty draws flies to bite it even when there are few
    biteEverySec: [3, 6], // real time, per biting fly
    maxBiters: 3, // at most this many go for the beest at once; the rest stay on the poop
    maxSpeed: 1.1, // m/s
    tapRadius: 0.08, // m: the invisible target round a fly
    nearMiss: 0.045, // a tap this near a fly on screen (in screen heights) still swats it
    steer: 3.5, // how hard they head for where they want to be
    jitter: 1.4, // how erratic their flight is
    buzzVolume: 0.012, // per fly (it grows with the square root of the count)
    buzzMax: 0.035,
    vigourPerBite: 0.015,
    gutPerBite: 0.01,
    maxWelts: 20,
    scaredSec: 2.5, // a fly tapped once flies off this long, then comes back
    size: 1.6, // scale of the fly model
  },

  seed: {
    // The secret seed, under the straw once the box is flattened (all four walls down).
    findRadius: 0.16, // rubbing the bare floor this close to it counts
    hintRadius: 0.4, // closer than this, rubbing makes a faint glint
    clearRadius: 0.1, // no straw tuft may lie this close to the rub
    rubsToFind: 6, // changes of direction while rubbing on it
    plantReach: 0.09, // drop the seed this close to a poop to plant it
  },

  plant: {
    seedlingSec: 40, // game time from planting to a seedling
    flowerSec: 100, // game time from planting to a flower
  },

  merchant: {
    afterHatchSec: 120, // game time after the beest hatches that the merchant first comes (2 minutes)
    snipFinger: 2, // which finger the shears take: 0 index (never), 1 middle, 2 ring, 3 little
    secondAfterSec: 60, // game time after the second evolution that he comes again
    secondFinger: 3, // the finger he takes the second time
    thirdAfterSec: 60, // game time after the third evolution (once he's been twice) that he comes a third time
    thirdFinger: 1, // the finger he takes the third time
    fourthAfterSec: 90, // game time after round four (once he's been three times) that he comes a fourth and last time
    fourthFinger: 4, // the thumb
  },

  wafer: {
    // holy wafers: one of the merchant's first wares (5.7b)
    size: 2.8, // times the model (a wafer about 12 cm across, the parcel the same): big, it's for handling up close, not to scale
    pietyEach: 0.15, // each wafer eaten: this much more pious (5.7b, the book: inclined to holiness)
    forHalo: 4, // all four eaten: a halo
  },

  bell: {
    size: 2.55, // times the model: big, as it's for ringing up close, not to scale
    jiggleRing: 0.5, // finger speed (screen heights per second) that rings a held bell
    callSec: 5, // game time the beest keeps heading for where the bell rang
  },

  song: {
    // The bell's secret game (real time: it's a rhythm). See 5.7b.
    ringsToStart: 5, // rings it must hear before it starts the game
    musicalPerRing: 0.1, // each ring heard makes it this much more musical (to 1)
    shortSec: 0.18, // its short note
    longSec: 0.8, // its long note
    gapSec: 0.25, // between notes in a group
    pauseSec: 0.9, // between groups
    burstGapSec: 0.3, // the player's rings closer than this are one note
    longRingSec: 0.4, // a note rung (jiggled) this long or longer is a long one
    pauseHeardSec: 0.7, // quiet this long between the player's notes is a pause
    answerEndSec: 1.8, // quiet this long and the answer is over
    waitSec: 10, // no answer in this long: it gives up for now
    nextSec: 2.5, // before the next pattern (or another try)
    retrySec: 20, // after giving up, or three wrong answers in a row
    failsBeforeRest: 3,
  },

  shrine: {
    focusMemorySec: 300, // game time: what's given the altar wanes (the newest counts most)
    focusFrom: 1, // given (waned), for it to be the altar's focus
    mushroomEverySec: 30, // game time: poop focus, while there's muck: a mushroom comes up round it
    mushroomRing: 0.3, // m out from the altar's foot
    maxMushrooms: 5, // of its mushrooms lying about, at most
    flyEverySec: 20, // game time: poop focus, while there's muck: its sludge breeds a fly
    maxFlies: 6, // about it, at most
    eggEverySec: 45, // game time: eggshell focus: it lays an egg
    maxEggs: 4, // lying about, at most
    stackReach: 0.07, // m: a skull dropped this near another (or a stack) goes on top of it
    skullsForAltar: 3, // a stack this tall (or this many lying together) becomes a mausoleum altar
    clusterReach: 0.13, // m: skulls lying still this near one another count as together
    skullReach: 0.32, // m (times the altar's size): a skull lying this near the altar joins it
    growAt: [3, 5, 8, 13, 21, 34, 55, 89], // skulls in it at which the altar grows a size (Fibonacci)
    growPerSize: 0.22, // each size, it's this much bigger (of its first size)
    skullDropReach: 0.14, // m from the altar (or the windmill's pile) a skeleton tosses a skull it's brought
    skullBearChance: 0.2, // share of skeletons walking in, once there's an altar, that bring a skull dug up in the dark
    // altar points: every skeleton kneeling in prayer at the altar adds one a second (game time), all told
    pointsForJobs: 200, // the altar's work begins: they take up its jobs (its focus), idle ones still unruly
    pointsForSkin: 400, // a skeleton is caught slipping into a skin (5c), once the beest is calm
    skinFallbackSec: 600, // … or this long (game time) after the altar rose, whatever the points
    pointsForBruegel: 600, // the skin refused, Bruegel comes (5f) …
    bruegelTier: 2, // … once the altar's at this tier, too
    praySec: [20, 35], // game time a skeleton set down by the altar kneels there praying, before it wanders off
    placeReach: 0.35, // m beyond the ring they kneel in: a skeleton set down (or thrown) this near the altar prays
    unruly: {
      // before they're taught order (Bruegel), with nothing else to do they make mischief
      wanderSec: [2, 5], // a pause where it's wandered to
      bickerChance: 0.35, // picking what next, with another idle one near: they bicker …
      bickerRange: 1.2, // m
      bickerSec: [4, 7], // game time they wave their arms and chatter at each other …
      fightChance: 0.35, // … and then come to blows
      fightSec: [3, 5], // game time they fight
      blowEverySec: 0.7,
      killChance: 0.35, // a fight ends with one broken (its skull for the altar)
      stealChance: 0.2, // picking what next: it steals a loose thing lying about, off into the dark …
      stealEverySec: 45, // … no sooner than this (game time) after the last theft
    },
    gatherRadius: 0.24, // m: skeletons kneel round the altar this far out
    absorbReach: 0.16, // m: a poop lying (or dropped) this near the altar slides into it
    poopsForShrine: 2, // poops taken in before the altar becomes a sewage shrine
    pickReach: 0.06, // m: a skeleton this near a poop picks it up
    deliverReach: 0.18, // m: and this near the shrine tips it in
    workSpeed: 1.3, // times the skeletons' walk speed, fetching and carrying
    flagReach: 0.2, // m: the banner dropped this near the altar is planted on it
    crew: 3, // with the banner planted, at least this many skeletons keep the shrine
    recruitSec: 8, // game time between new skeletons rising to make up the crew
  },

  book: {
    size: 1.95, // times the model: big, as it's for reading up close, not to scale
    // The merchant's book (5.7b)
    pages: 5, // pages in it to tear out; torn bare, it's no use (but it burns, and it goes on a muck heap)
    tearPx: 70, // CSS px a page must be pulled over (a stroke across the open book) before it tears out
    burnSec: 2, // game time in flame (a blaze, the candle's) before it's burnt away
    viewHeight: 0.4, // up close (double-tap): m above it the view looks down from (nearly straight down, so nothing beside it comes between)…
    viewBack: 0.07, // …and m back toward you
    viewFov: 46,
    readReach: 0.7, // m: left open this near, the beest goes to it and reads (any beest, short of starving; not seen to up close)
    readChance: 0.7, // each time it thinks what to do next, with an open book near
    pageReach: 0.6, // m: a torn page lying this near, any beest goes and eats it (full or picky) …
    pageChance: 0.5, // … this often, each time it thinks what to do next
    readSec: [8, 16], // game time it reads at a go
    witPerSec: 0.004, // wisdom (wit) a second of reading
    turnEverySec: [3, 6], // game time between it turning a page as it reads
    shrewdPerSec: 0.004, // shrewdness a second of reading
    pietyPerSec: 0.003, // piety a second of reading
    giveReach: 0.22, // m: the book let go this near the beest is given to it
    givenReadSec: [20, 30], // game time it reads a book it's given
    givenMult: 2.5, // and it gets this much more from it
    wiseToToadstools: 0.3, // shrewdness from which it can tell a toadstool, and spurns it
    slipChance: 0.6, // for each of shrewdness: a skeleton reaching for it may grab at air
    slipEverySec: 3, // game time: (each skeleton gets one try in this long)
    prayFrom: 0.25, // piety from which it prays
    prayChance: 0.12, // each time it thinks what to do, for each of piety
    praySec: [3, 6], // game time it prays
  },

  sigil: {
    // Each page the beest eats is one sigil, spoken at a random moment soon after (5.7b, the book)
    withinSec: 120, // game time: within this long of eating the page
    reach: 0.6, // m: what it speaks one at (a thing, or skeletons) is this near
    lastsSec: 10, // game time a sigil that's no lasting change (the ball of light, the tone) goes on
    blastReach: 0.2, // m: an explosion breaks skeletons and throws loose things this near
    blastPush: 1.4, // m/s thrown
    poops: [3, 5], // a burst of poop: this many
    toneReach: 0.7, // m: the tone transfixes skeletons this near
  },

  ball: {
    // The merchant's ball (5.7b): a toy
    size: 1.8, // times its model (a 3 cm radius): a fist-sized ball
    playReach: 0.6, // m: lying this near, it goes and plays with it (not hungry, not seen to up close)
    playChance: 0.45, // each time it thinks what to do next, with the ball near
    push: 0.5, // m/s it knocks it on with its beak
    soothes: 0.08, // temper: each knock, a little more content
    burnSec: 1.5, // game time in flame (a blaze, the candle's flame) before it's burnt open: the rat inside
  },

  endgame: {
    // the end of the world, part one (5.9): the merchant's last choice
    workSec: 180, // game time the work goes on (the ark, the tower, the procession)
    builders: 7, // the dead at the work, at least (more come out of the dark)
    babelSize: 1.35, // times the tower's model (about 1.25 tall)
    beastSize: 1.25, // times the beasts' models
    beastSpeed: 0.16, // m/s (real time)
    flySec: 4, // real time the beest's flight to the top of the tower
    driftSec: 4, // real time a creature takes to drift away
    drumSize: 1.3, // times the drum's model
    hungerHold: 0.4, // from the fourth choice to the catastrophe its hunger stays below this: it doesn't starve in the middle of the end
    drumWaitSec: 40, // game time: the drum not struck, it sounds faintly from halfway, and strikes itself at this
    beatSec: 1.6, // game time between beats
    marchSpeed: 0.07, // m/s along the way
    spacing: 0.22, // m between marchers
    marchers: 22, // in the procession at once, at most
    riderChance: 0.15, // each one joining, a rider on a horse instead
    wheelEverySec: 30, // game time between breaking wheels raised by the way
    maxWheels: 8,
  },

  doom: {
    // the end of the world, part two (5.9): the catastrophe, and the closing of the wings
    calmSec: 12, // game time after the work's done (the beest in the ark, on top, or lit) before it comes
    floodRiseSec: 14, // real time the waters take to rise over everything
    floodHeight: 1.4, // m they rise to
    floodFlailSec: 5, // real time the beest flails on the waves before it goes limp
    floodFallSec: 6, // real time the waters take to go down
    quakeSec: 16, // real time the earthquake shakes before the world's rubble
    fireSec: 14, // real time the ring of fire takes to close in
    mournAfterSec: 3, // real time after it dies before Bosch comes
    wingsCloseSec: 3.5, // real time the wings take to swing shut
    tapsToBreak: 9, // taps on the globe before it breaks
    toBlackSec: 2.5, // real time the wings take to go dark, after
    blackHoldSec: 5, // real time black, before (for now) a new game
  },

  rebirth: {
    // the end of the world, part three (5.9): the last merchant, the egg, Eden (real time)
    fadeInSec: 4, // out of the black, the merchant coming
    voidLight: 0.25, // the light's size in the dark (times its first), round the egg
    voidGround: 0.25, // the ground's brightness in the dark (it comes back as the garden spreads)
    quiverAt: 15, // seconds after the egg's first glow: it quivers …
    shakeAt: 25, // … shakes …
    crackAt: 40, // … cracks …
    hatchAt: 45, // … hatches
    hopEverySec: 1.6, // the reborn beest hopping about, planting the garden
    sowEverySec: 1.5, // and the garden coming up of itself, out over the meadow, this often
    spreadSec: 100, // the light spreading to its full size
    edenLight: 2.0, // (times its first)
    edenAmbient: 1.8, // the day over Eden, at its full (times the usual ambient light)
    adamAt: 60, // seconds after hatching that Adam comes …
    eveAt: 70, // … and Eve …
    birdsAt: 76, // … birds …
    birds: 6,
    beastsAt: 82, // … the beasts, two by two …
    pairEverySec: 6,
    waterAt: 90, // … water
    ruleAt: 125, // the garden made: it rules over it
    againAfterSec: 20, // ruling this long, "begin again" is offered
  },

  scepter: {
    // The merchant's sceptre (5.7c, the third visit): held by the beest, its authority
    size: 1.2, // times its model (about 0.16 long), lying loose
    heldSize: 0.8, // times its model, in the beest's grip (the beest's own scale on top)
    grabReach: 0.2, // m: let go of this near the beest, it takes it
    authority: 0.3, // more fear of it, held (fealty.js): the dead serve it more readily
    everySec: [25, 45], // game time between its raisings of it (with a crowd about)
    mobFrom: 2, // of the dead within mobReach: a crowd, to bless or smite
    mobReach: 0.9, // m
    raiseSec: 1.4, // real time it's held up
  },

  dice: {
    // The merchant's pair of dice (5.7c, the third visit): a toy
    edge: 0.04, // m: each die
    playReach: 0.6, // m: lying this near, it goes and tosses them (not hungry)
    playChance: 0.4, // each time it thinks what to do next, with dice near
    toss: 0.9, // m/s up, tossed
    push: 0.12, // m/s along, tossed
    spin: 40, // how hard they spin
    soothes: 0.06, // temper: each toss, a little more content
    watchSec: 1.6, // game time it watches them tumble before it does anything else
  },

  pet: {
    // The rat that was in the ball: it follows the beest (5.7b, the ball)
    speed: 0.35, // m/s, scurrying (real time)
    keep: [0.08, 0.16], // m: it stays this near the beest
    soothesPerSec: 0.006, // the beest's temper, while it has it (content)
    kindTimes: 2, // a kind beest (content) is soothed this many times more
    pokesToKill: 6, // taps within quickSec kill it
    quickSec: 4, // real time
    savageKillPerSec: 0.01, // a fierce beest: the chance a second it turns on it and kills it
    griefSec: 120, // game time the beest is melancholy when it dies
    mammalPerRat: 0.5, // eaten: mammal traits
  },

  fealty: {
    // How the dead (skeletons, and the naked folk) stand toward the beest, −1 … +1 (5.6, fealty)
    hostileBelow: -0.33, // under this they come for it
    serveFrom: 0.33, // from this they serve it (between: their own masters, at their altar)
    fearOfTemper: 1.5, // fear: its crossness times this
    fearOfForm: 0.5, // and this for a fighting form (bestial, or one that burns, pecks, tongues or grabs)
    crueltyPerBroken: 0.08, // demand: its vanity, and this for each skeleton broken (once there's an altar)
    crueltyFadeSec: 90, // game time for that much cruelty to be forgotten
    margin: 0.15, // demanding more than this beyond its fear, they turn on it
    rebelGain: 2, // and how far, for how much more
    serveGain: 1.6, // otherwise they serve it as much as its vanity times this
    calmSec: 3, // game time: coming round to their altar (hostile toward their own)
    turnSec: 25, // game time: turning, either way, otherwise
  },

  gems: {
    // Once the dead serve it, and their altar's big enough: they dig gems for it (5.6, gems)
    // (once the dead serve it: fealty.serveFrom)
    altarTier: 3, // and the altar this big (the first tier is at 3 skulls; the third at 8)
    mineEverySec: [18, 35], // game time between one skeleton going off to dig and the next
    miners: 1, // at most this many at it at once
    edgeIn: 0.12, // m: they dig this far in from the edge of the light
    digSec: 6, // game time scratching at the earth
    findChance: 0.6, // and this often there's a gem in it
    giveReach: 0.2, // m: brought to the beest, it's set down this near it
    maxLying: 6, // no more go digging while this many lie about outside the hoard
    crystalPerGem: 0.25, // each one eaten: this much more crystalline (1: crystalline through)
    seekRange: 0.7, // m: a gem lying this near, the beest goes and gets it, for its hoard
    seekChance: 0.6, // each time it thinks what to do next (and isn't hungry): the chance it sees to its hoard
    pickReach: 0.09, // m: this near, it takes it up in its beak
    hoardReach: 0.08, // m: and this near its hoard, it sets it down there
    broodChance: 0.35, // with a hoard, each time it thinks what to do: the chance it goes and sits on it
    broodSec: 8, // game time it sits on it
    broodSoothes: 0.02, // temper a second, sitting on it (content)
  },

  water: {
    // Water dug with the thimble (5.5)
    radius: 0.1, // m: each scrape, and the water in it
    digsForWater: 10, // back-and-forths of the thimbled finger before water seeps up into a scrape
    digsToExtend: 5, // beside water: the stream runs on into it sooner
    firstFishSec: 20, // game time after water first fills before a fish comes up in it
    fishEverySec: 40, // game time between fish, in clear water
    fishPerSite: 1, // up to this many fish per scrape of water (rounded up)
    fishSize: 1.3, // its model's scale
    fishSpeed: 0.04, // m/s (real time)
    flopSec: 25, // game time a fish out of water flops before it dies
    clearsAfterSec: 240, // game time fetid water left with no more filth in it takes to clear
    fishLeaveSec: 180, // game time a fish lives in clear water before it leaves it (on legs, or in a garden on wings: fishfolk.js)
  },

  fishFolk: {
    // fish grown out of the water (5.5, water)
    wingsGreen: 0.5, // m²: green on the ground at least this much more than plague, and the world's a garden: fish grow wings
    walkerGrow: 2.0, // times a pond fish, stood up on its legs
    walkSpeed: 0.07, // m/s (real time)
    walkSec: 75, // game time it wanders the light before it walks off into the dark (± a fifth)
    flierGrow: 1.8, // times a pond fish, on the wing
    flySpeed: 0.3, // m/s (real time)
    flyHeight: [0.35, 0.8], // m
    flySec: 40, // game time it beats about the light before it flies off (± a fifth)
  },

  roach: {
    // Roaches in the straw, from the start, and more coming up out of it.
    beetleChance: 0.05, // of each one being a shiny beetle instead (eaten: the beest's colour changes at random)
    recolourSec: 1.5, // real time its colour takes to shimmer over
    recolourAtLeast: 0.6, // the new colour is at least this far from the old (hue and lightness, each −1 … 1)
    count: 2,
    size: 1.95, // its model's scale
    disturbReach: 0.2, // m: straw stirred this near one sends it scurrying (till then it's out of sight)
    stirSpeed: 0.05, // m/s: the egg rolling faster than this through the straw stirs it
    speed: 0.4, // m/s (real time)
    tapsToPlayDead: 2, // taps within quickSec: it flips over and plays dead
    playDeadSec: 15, // game time
    tapsToSquish: 5, // taps within quickSec squish it
    quickSec: 2.5, // real time: taps this close together count together
    fleeChance: 0.5, // with the lid open and a wall down, a disturbed roach runs off into the dark this often
    breedEverySec: [30, 90], // game time between new ones crawling up out of the straw (until the box's floor is gone)
    maxAlive: 6, // but no more than this about (not counting squished ones)
  },

  cherub: {
    // After the second evolution, cherubs. Game time, but for flight.
    firstAfterSec: 25, // after the second evolution
    everySec: 50,
    maxAlive: 1,
    size: 1.6, // its model's scale
    flySpeed: 0.5, // m/s (real time)
    tendHeight: 0.13, // m above the ground it hovers while tending its spot
    gardenStartSec: 4, // left alone this long over its spot, the ground starts to green
    gardenSec: 14, // and the garden is grown in this long; then it flies away
    gardenRadius: 0.2, // m
    gardenLight: 0.5, // m: a grown garden lights this much round it, and the dark hands can't reach in
    gardenGlow: 1.0, // its light's brightness
    gardenGrowSec: 300, // game time a grown garden takes to spread to its widest
    gardenMaxScale: 1.8, // its widest: this many times its first size
    tapsToKill: 3, // the first startles it off to another spot (its garden starts over)
    singerEvery: 0.4, // a beest that sings draws them this much more often (times everySec)
    singerMaxAlive: 3, // and more of them at once
    songDraws: 12, // game time each of its songs brings the next one sooner
    singerSpotNear: 0.45, // m: a cherub drawn by its singing tends a spot this near it
    huntRange: 0.7, // a hungry or fierce beest goes after one this near
    snapReach: 0.17, // and snaps it up this near its beak
    flowerAfterGardens: 1, // once this many gardens have grown, a poop lying about draws a swarm
    flowerSwarm: 3, // cherubs in the swarm, come one after another
    flowerRing: 0.07, // m: the ring they circle the poop in
    flowerHeight: 0.1, // m above it
    flowerBlessSec: 6, // game time circling it (with two or more of them) before it's turned to flowers
    flowerEverySec: 25, // game time after one blessing before the next swarm
  },

  grace: {
    // The Creator's aspects (5.7, round four): how much of the young Christ-like Creator of the Eden panel it carries
    perHoly: 0.025, // grace for each of the fountain's holiness (a stage is 4–7 of it)
    ofPiety: 0.5, // at its most pious (reading: 5.7b, the book)
    perBlessing: 0.06, // for each blessing it's given (a nurturer adult)
    pettedFor: 8000, // CSS px of petting for a whole grace
    ofContent: 0.15, // at its most content
    ofChoir: 0.15, // with the heavenly choir
    perFruit: 0.02, // for each red fruit eaten
    perFingerBlood: 0.12, // for each meal of the player's own blood drunk (a pricked finger)
    perCherubKilled: 0.15, // less, for each cherub killed
    perBroken: 0.015, // less, for each skeleton smashed
    perPoke: 0.004, // less, for each poke
    stigmata: 0.25, // grace from which its hands (sprouting, if need be) and feet are wounded
    robe: 0.5, // …it wears a rose robe
    blessing: 0.7, // …it raises its right hand in blessing now and then, looking out at you
    face: 0.9, // …(upright) its face is the Creator's
    blessEverySec: [18, 36], // game time between blessings
    blessSec: 3, // game time it holds the blessing
    dripEverySec: [5, 10], // game time between drops from its wounds
  },

  sprout: {
    // Sprouting (round four, the plan from the owl's red fruit and flesh): pale human limbs come out from under it
    perFruit: 0.12, // plan score for each red fruit eaten
    perFlesh: 0.2, // …each naked soul's flesh
    start: 2, // limbs it has at once (a leg, an arm)
    everyMeals: 2, // one more every this many meals after
    max: 8, // at most (legs and arms, in turn: two legs to each arm)
    growSec: 1.5, // real time a new one takes to come out
  },

  scarab: {
    // The scarab (round four, the insect from dung and beetles): it rolls dung
    rollEverySec: [25, 50], // game time between goes at a poop
    reach: 1.4, // m: poops it'll go to
    rollSec: 8, // game time it pushes a dung ball along
    pushSpeed: 0.07, // m/s, rolling it
    ballGrow: 1.4, // the poop, rolled into a ball, is this much bigger
  },

  moth4: {
    // The moth (round four, the insect from moths and the lights): drawn to the lights
    flyEverySec: [20, 45], // game time between goes to a light
    reach: 2.4, // m: lights it'll go to
    circleSec: 8, // game time it circles one
    circleRadius: 0.22, // m
    hopLift: 1.6, // its hops float: this much higher, and slower
  },

  fruiterer: {
    // The fruit merchant (5.6e): an owl on many legs, selling red fruit for coins
    coinsFrom: 3, // coins in the purse before he comes
    firstWithinSec: [20, 60], // game time after the purse first holds that many that he first comes
    everySec: 300, // game time from one visit to the next (if there are coins enough then)
    afterVisitorSec: 90, // and at least this long (game time) after the last visitor went
    oneFor: 1, // coins for one fruit
    manyFor: 3, // coins for a basket
    many: 5, // fruits in a basket
    handReach: 0.14, // a coin let go within this much of the screen's height of a hand pays toward it
    size: 0.7, // times his model (about 1 m tall), in the close-up
    at: [0, -0.44, -0.92], // where he stands in the close-up, in front of the camera
    walkInSec: 1.6, // real time he takes to shuffle in (and out)
  },

  fruit: {
    // Red fruit, the treats (5.5): the fruit merchant's (5.6e) and the orchard's
    strawberrySize: 1.5, // times its model (about 0.1 m tall)
    cherriesSize: 1.5, // times its model
  },

  apple: {
    size: 2.2, // scale of the apple: a big one, eaten in bites
    bites: 3, // the beest eats it in this many bites (each a share of it), leaving the core
    poopReach: 0.09, // m: a core lying (or dropped) this near a poop takes root in it at once
    saplingShare: 0.35, // the first part of its growing, it's a sapling
    rootSec: 20, // game time a core must lie in a cherub's garden to take root
    bareRootSec: 40, // game time a core must lie on bare earth (out of the box, clear of other trees) to take root
    bareApart: 0.28, // m: a core on bare earth roots only this far from another tree
    growSec: 60, // game time the tree takes to grow
    fruitEverySec: 45, // then an apple falls from it this often
  },

  kettle: {
    heatReach: 0.16, // m: a candle's flame (or a fiery beest) this near heats it
    cookSec: 8, // game time heated, and what's in it is stew
    mouthReach: 0.1, // m: dropped this near over its mouth, a thing goes in
    growPerStew: 0.08, // each stew eaten, the beest grows this much bigger
    maxGrowth: 0.4,
    hatAtGrowth: 0.16, // grown this much, it puts the kettle on its head
  },

  shovel: {
    digsToOpen: 4, // taps on the shovel, lying on bare ground, to dig through into the abyss
    holeRadius: 0.195, // m
    maxHoles: 2,
    brokenLingerSec: 8, // game time the broken shovel's pieces lie by the hole before they sink away
  },

  trapdoor: {
    // a trapdoor in the margins, for a world with no hole by the second evolution (5.7d)
    from: 0.2, // m out past the edge of the light, at least
    to: 0.45, // and at most
    pullReach: 0.07, // screen heights the ring must be pulled to tear it free of the earth
    size: 0.45, // m across the door (over a hole of shovel.holeRadius)
    openAngle: 1.0, // radians: lift the door past this and let go, and it falls open
    glow: 0.4, // m round an open trapdoor its red glow lights (so it stays in the play space)
  },

  diet: {
    // food groups and a picky beest (src/sim/diet.js)
    pickyAfterMeals: 6, // meals of plant, flesh and bone before it can grow picky
    pickyShare: 0.6, // its favourite group past this share of its meals: it refuses groups it has hardly eaten
    refuseBelow: 0.15, // (a group under this share of its meals)
    devotedShare: 0.85, // past this share it eats nothing but its favourite (and stew, and medicine)
    forageAfter: 0.5, // it eats food lying about by itself only once this far into its hunger toward starving
    desperateAt: 0.8, // this far, it takes anything
  },

  closeup: {
    // the close-up: double-tap the beest to see it up close (5.5, up close)
    doubleTapSec: 0.4, // real time between the two taps
    doubleTapReach: 0.08, // screen heights: the second tap counts this near it (it may have jumped at the first)
    distance: 4.6, // the camera's distance from its middle, in its own sizes (half its height): room round it
    lookBelow: 1.4, // the view aims this far (in the same sizes) below its middle: it sits high, clear of the bag
    mirrorGlanceSec: 2, // game time: the mirror propped up beside it, it turns to look at it (even hungry)
    pairLookBelow: 0.6, // with the mirror or a skeleton beside it: the view takes in both, aimed this far below their middle
    tipDown: 0.85, // the view comes in along the line the camera saw it along, this much less steeply
    fov: 42,
    mouthReach: 0.15, // screen heights from its beak a thing from the bag let go within is offered it …
    bodyPad: 0.06, // … or anywhere on it, or within this (screen heights) round it
    skullReach: 0.09, // screen heights: a skull only right at its beak (let go elsewhere, it's a skeleton to play with)
    ball: {
      // The ball tossed out up close (5.5, up close): a game
      toss: 0.12, // m/s it's set rolling across in front of it
      reach: 0.8, // m: rolled further off than this, the game's over (the ball stays where it is)
      actEverySec: [0.45, 1.0], // game time between its goes at it
      hop: 0.16, // m it hops after it at a go
      push: 0.45, // m/s it knocks it on with its beak, playing
      savage: 0.9, // m/s it's knocked flying, attacked
      bliss: 0.25, // happiness a knock, playing (it sways with it, as petted)
      blowsToBreak: 3, // blows from a full-grown beest (three times changed) that burst it: the rat inside, dead
    },
    play: {
      // a skull from the bag, let go of beside it up close, calls up a little skeleton for it to play with
      sec: 12, // game time they play before the skeleton falls to dust
      riseSec: 1.6, // real time it takes to claw up out of the ground
      size: 3, // its height, in the beest's own sizes (half its height); never bigger than a skeleton
      actEverySec: [0.7, 1.3], // game time between the beest's doings at play (a peck, a hop, a whimper…)
      beatsPerSec: 2, // real time: the beat it rattles out for a dancer
      blowsToBreak: 3, // a fighter's pecks that knock it to pieces
      soothes: 0.15, // temper: a game it liked leaves it this much more content (cowering: this much crosser)
      cowerInjury: 0.3, // hurt this badly (or cold, or poisoned), it cowers
      vainFrom: 0.3, // this vain, it ignores it
      teaseMania: 0.4, // this manic, it teases it
      teaseTemper: 0.1, // or this cross (short of fierce)
    },
  },

  poison: {
    perToadstool: 0.6, // poison from each toadstool eaten
    lastsSec: 120, // game time a dose of 1 takes to wear off
    vigourPerSec: 0.002, // game time: it sickens while poisoned
    deadlyAt: 1, // poisoned this much (two toadstools close together) and it dies deadlySec later, unless treated
    deadlySec: 60, // game time
    retchEverySec: [4, 8], // real time
  },

  healcap: {
    // the healing mushroom: medicine
    cures: 1, // poison taken away
    heals: 0.6, // injury healed
    gut: 0.25, // gut health given back
    vigour: 0.05,
  },

  sword: {
    chance: 0.2, // of a skeleton walking in out of the dark carrying a sword (not a torch)
    cutInjury: 0.12, // more injury when a swordsman yanks at the beest
  },

  bag: {
    capacity: 8, // things it holds
    reach: 0.08, // screen heights from the bag a carried thing must be let go within to go in
    ghostClamp: 0.04, // m a carried thing is held back at the light's edge (the finger gone on past) before a copy follows the finger instead
    ghostReach: 0.22, // screen heights from the bag the finger comes within, carrying, for the copy (to be seen going in)
    ghostSize: 1.35, // the copy's size, times a thing's size in the open bag
    sinkSec: 0.22, // real time the copy takes to drop into the bag's mouth
    fromBottom: 0.17, // screen heights from the bottom edge to the bag's middle (clear of the host's badge in the corner)
  },

  peer: {
    // looking down a hole (press and hold on it)
    fallSec: 3, // game time something dropped in takes to fall out of sight
    landSec: 4.5, // game time from the drop until it's heard landing, far below
    dropReach: 1.3, // let go within this many of the hole's radii (on the screen) to drop it in
  },

  bruegel: {
    // Bruegel's visit: sit for his portrait, for the skeletons' order (5.6f)
    size: 1, // his scale
    waitSec: 30, // real time he waits with his hand out before he takes it for a no
    cameraWaitSec: 20, // real time to wait on the camera (the permission asked) before he paints the beest instead
    sitSec: 3, // real time, the face in the frame, before the likeness is taken (the count)
    paintSec: 4, // real time he works at the easel
    paintW: 72, // the painting's own pixels, across (it's 4:5)
    paintH: 90,
    shownSec: 2.5, // real time the painting is held up before he speaks
  },

  offering: {
    // The offering altar the skeletons build the beest (5.6, the offering altar)
    size: 1.5, // its scale (the model's 0.17 m wide)
    buildSec: 30, // game time of work to build it (the builders' together)
    builders: 2, // skeletons at the building at once
    maxGoods: 6, // things it holds on its top
    layReach: 0.04, // m: how near its front a skeleton comes to lay a thing on it
    bowSec: 1.5, // s: how long it bows, having laid a thing on it
  },

  laidEgg: {
    // The altar's eggs (5.6, the altar's focus)
    hatchSec: 60, // game time lying before it hatches (not in the bag)
    reptileMost: 5, // eggs eaten, for the most reptile it gets
  },

  bird: {
    // The little birds hatched from them
    max: 8, // in the world at once
    hopSpeed: 0.12, // m/s, hopping about
    flySpeed: 0.6, // m/s, flying to another spot
    shyRadius: 0.25, // m: the beest this near, it flits off
  },

  spores: {
    // The capped fungal beest's spores (5.7, round two): they settle round it, and mushrooms come
    reach: 0.5, // m round it
    speed: 3, // a poop there grows its mushroom this much faster (and in the light)
    sproutEverySec: 25, // game time between a mushroom coming up by itself in reach
    maxSprouts: 6, // of those lying about, at most
  },

  fungus: {
    // mushrooms dropped down holes: the mushroom wood (src/world/fungus.js)
    perLevel: 3, // mushrooms down the holes for each level (the first three start it)
    giantsPerLevel: 3, // giant mushrooms that come up with each level
    maxGiants: 15,
    growSec: 40, // game time a giant takes to grow to its full height
    size: 0.8, // a giant's size: about 0.55 m tall at 1
    sizePerLevel: 0.15, // and each level after the first, the giants grow this much taller still
    sporesPerSec: 1.5, // spores drifting up off each giant, per level
    shedEverySec: 90, // game time between small ripe mushrooms coming up round each giant (shorter with each level)
    shedMax: 6, // small mushrooms come up only while there are fewer than this lying about
    glowFromLevel: 3, // from this level the giants' gills and flecks glow, pulsing
  },

  churchBell: {
    quakeAfterSec: 2.5, // game time from the hand bell landing below until the ground shakes
    quakeSec: 3, // game time the shaking lasts before the view pulls back
    riseSec: 4, // real time the church bell takes to rise out of the ground (an animation)
    ringEverySec: 3, // game time before it can be rung again
    peaceSec: 60, // game time no one fights after it rings
  },

  lizard: {
    firstAfterSec: 15, // game time after a hole opens
    everySec: 30, // then a chance of one crawling out this often
    chance: 0.6,
    maxOut: 2, // out of each hole at once (two holes, twice the lizards)
    outSec: 40, // game time one stays out before it goes back down
    speed: 0.35, // m/s
    range: 0.6, // m from its hole
  },

  decay: {
    // After the second evolution, what's left of the box goes to rot. Game time.
    startAfterSec: 20,
    sec: 150, // from the first moss to the last board rotted away
    fallAt: 0.45, // walls still standing start to fall at this much of the way
    rotAt: 0.8, // and the boards rot away from here
  },

  fight: {
    // A beest of the second evolution fights skeletons that come near. Game time.
    everySec: 2.2, // between blows
    reach: { burn: 0.35, peck: 0.17, tongue: 0.45, grab: 0.18, charm: 0.6 }, // m from the beest
    damage: { burn: 3, peck: 1, tongue: 2 }, // a grab flings it; a song charms it
    throwDamage: 4, // a bannerman flung (by the beest or the player) loses this much instead of breaking
    freezeSec: 5, // an icy peck freezes it this long
    charmSec: 4, // charmed, it dances this long before it wanders off
  },

  thimble: {
    size: 3.9, // times the model: big, as it's for tapping up close, not to scale
    tapsToSplinter: 3, // taps on a board of the box that break it into splinters
    tapsToBreakLock: 6, // taps on the fallen lock that burst it open, with a cog inside
  },

  candle: {
    radius: 0.55, // the circle of light round the candle; the hands can't reach into it
    lightIntensity: 1.6,
    sparkChancePerSec: 0.08, // game time: chance each second that a candle standing by straw drops a spark into it
    strawReach: 0.12, // m: how near straw the candle must stand
    mothAfterSec: 15, // game time a lit candle stands before a moth comes
    mothEverySec: 30, // and again after one is gone
  },

  hound: {
    cherubsPerHound: 3, // every third cherub killed (by a tap or the beest) summons a hound of Hell
    maxAlive: 2, // at most this many at once (more summonings wait their turn)
    summonDelaySec: 3, // game time from the killing to the ground splitting open
    size: 1.3,
    hp: 10, // a tap takes one (two with the thimble); the beest's blows as on skeletons
    prowlSpeed: 0.13, // m/s
    runSpeed: 0.6, // m/s, after prey
    stalkSpeed: 0.1, // m/s, creeping up on the beest
    lungeRange: 0.38, // m: this near the beest, it springs
    lungeSpeed: 1.3, // m/s
    biteReach: 0.11, // m
    biteEverySec: 4, // game time between springs at the beest
    biteInjury: 0.05, // on top of the yank's: the bite tears
    maxInjury: 0.9, // its bites maul the beest no further than this: they don't kill it
    bitesToSate: 3, // bites, and it's had enough: it slinks off into the dark (fleeSec)
    huntRange: 1.8, // m: prey this near, it gives chase (cherubs, its easy prey, always)
    otherPreyEverySec: 45, // game time: a skeleton or a lizard only now and then, no sooner than this after the last
    duelRange: 0.34, // m: this near the unicorn, the fight's on
    duelBlowSec: [1.0, 1.6], // game time between blows in a fight with the unicorn (one side's or the other's)
    duelDamage: [1.5, 3], // hp a blow takes, either way (the unicorn has unicorn.hp, as a hound has hp): about ten seconds, an even match
    killEverySec: 3, // game time it spends worrying a kill before it hunts again
    weakBelow: 0.35, // vigour under this, the beest is weak: the hound turns on it
    hurtAbove: 0.5, // injury over this, the beest is hurt: the hound turns on it
    tapsToDriveOff: 3, // quick taps (within tapWindowSec) that send it off yelping
    tapWindowSec: 3, // real time
    fleeSec: 8, // game time it keeps off before it comes back
    charmSec: 10, // game time a song keeps it calm
  },

  lure: {
    // A hand in the dark that rings a little bell to lure the beest out to it.
    firstAfterSec: 180, // game time from hatching before it first comes
    cooldownSec: [90, 180], // game time between one going and the next coming
    ringSec: 12, // game time it rings before it gives up and sinks away
    ringEverySec: 0.9, // real time between rings
    heedChance: 0.85, // chance a ring draws the beest (less for a content beest)
    contentResists: 0.75, // a fully content beest is this much less likely to heed it
    pastEdge: 0.22, // m: how far out past the edge of the light it rises (out on the margins)
    grabReach: 0.13, // m: the beest this near it, out in the dark, is taken
  },

  unicorn: {
    gardensToSummon: 3, // cherubs' gardens grown before a unicorn comes
    summonDelaySec: 4, // game time after the last of them
    size: 1.25,
    walkSpeed: 0.11, // m/s
    grazeSec: 7, // game time it grazes at each garden
    lightRadius: 0.45, // m: its horn's light (the hands keep out of it, as from a candle's)
    glow: 0.9, // that light's brightness
    shyRadius: 0.45, // m: skeletons and hounds keep this far from it
    calmRadius: 0.6, // m: the beest this near it grows content
    calms: 0.02, // per second (game time), toward content
    tapsToShoo: 5, // quick pokes (within tapWindowSec) that send it away for good
    tapWindowSec: 4, // real time
    patchEvery: 0.07, // m walked between the patches of garden springing up in its hoofprints
    patchRadius: 0.12, // m: each one
    patchSpacing: 0.12, // m: none springs up this near another (or a cherub's garden)
    patchLight: 0.18, // m: each lights this much round it (the hands keep out)
    wanderChance: 0.6, // chance its next walk is out over fresh ground, not to a garden
    hp: 10, // a hound's blows in a fight take hound.duelDamage
    deadSec: 15, // game time it lies dead before it melts away into light
    healPerSec: 0.25, // hp a second (game time) its wounds heal, out of a fight
  },

  stain: {
    // The ground's stain: green against plague (5.6, pits and water)
    size: 7.2, // m across: the grid laid over the ground
    cells: 320, // pixels a side (about 2.25 cm each: as fine as the ground's other textures)
    tickSec: 0.25, // game time between spreads (and repaints)
    growPerSec: 0.006, // m a second (game time) each source's reach grows, to its most
    density: 240, // pixels pushed a second, per m² of a source's reach (more pixels, finer: as many as fill the same ground)
    step: 0.34, // how far each push takes a pixel (−1 plague … 1 green)
    pitReach: 1.1, // m: a pit into the abyss spreads plague this far, at most
    pondReach: 0.45, // m: water (green if clear, plague if fetid)
    fountainReach: 1.0, // m from the box's middle: the Fountain of Life's green
    fountainPerStage: 0.15, // m more for each stage it's grown
    gardenReach: 0.3, // m: a cherub's garden
    sickensPerSec: 0.003, // vigour lost a second, the beest standing in plague
    crossesPerSec: 0.01, // and crosser
    healsPerSec: 0.01, // injury healed a second, standing in green
    calmsPerSec: 0.01, // and calmer
    fliesFromArea: 0.15, // m² of plague before it breeds flies
    flyEverySec: 20, // game time between them
    maxFlies: 10, // not while there are this many about
  },

  garden: {
    bathChance: 0.35, // chance, picking its next job, a naked soul goes to bathe in clear water (if there's a free one)
    bathSec: [20, 35], // game time it lies back in the water
    bathEverySec: 60, // game time after a bath before it'll bathe again
    // The garden age: the skin given, the naked folk tend the land (5.6)
    treeSpacing: 0.28, // m between the orchard's tree spots (a grid of nine)
    firstTrees: 3, // spots open to be planted at first
    growEveryApples: 4, // another opens with every this many apples picked
    plantSec: 4, // game time kneeling to plant a tree
    pickSec: 2.5, // game time reaching up to pick an apple
    offerReach: 0.14, // m from the beest an apple is laid
    maxOffered: 2, // they don't pick more while this many lie by the beest
    tendSec: 8, // game time kneeling in a garden
    tendGrows: 4, // the garden spreads this many times as fast while they kneel in it
    tendStain: 0.6, // and the green round it, pixel by pixel
  },

  cats: {
    // The great cats: the orchard's guardians (5.6)
    atTrees: [2, 5], // trees bearing in the orchard for the first cat, and the second
    arriveDelaySec: 6, // game time
    size: 1.4,
    walkSpeed: 0.08, // m/s
    runSpeed: 0.5, // m/s
    prowlRadius: 0.5, // m round the orchard
    restSec: 8, // game time lying in the shade
    guardRange: 0.7, // m: a skeleton of bone (or a hound) this near the orchard or the beest is set on
    pounceFrom: 0.16, // m
    pounceSec: 0.35, // real time
    clawEverySec: 1, // game time between blows landed on a hound
    clawDamage: 1,
  },

  minstrel: {
    // The minstrel (5d)
    quietSec: 60, // game time after the second merchant with no skeleton dying before he comes
    palmReach: 0.16, // a coin let go this near his palm on screen (fraction of the screen's height) is paid
    brokeWaitSec: 8, // real time he waits, hand out, when there's nothing in the purse
    size: 1.0,
    walkSpeed: 0.1, // m/s
    firstPlaySec: 4, // game time after he's taken his place before he first plays
    restSec: 14, // game time between tunes (more or less)
    tempo: 3.2, // eighths a second, the first time through
    speedUp: 1.12, // each time a little faster
    maxTempo: 7, // and past this, back to slow
    danceRange: 0.9, // m: skeletons this near him may be moved to dance
    danceChance: 0.4, // each, each tune
    learnRange: 0.45, // m: the beest this near him while he plays learns to dance
    learnPerSec: 0.025, // game time: so a few tunes' worth
    dancesFrom: 0.3, // once it's this good it dances whenever he plays
    calms: 0.01, // his music calms the beest this much a second
  },

  band: {
    // The band (5d): the minstrel, the pipes, the harpist, and those who join them
    joinAfterSongs: 3, // tunes the band has played before anyone joins
    joinEverySec: 30, // game time between one joining and the next, while a tune plays
    spacing: 0.26, // m between players' places round the front of the box
    walkSpeed: 0.1, // m/s, coming in out of the dark
  },

  pipes: {
    // The pipes: the bagpipe off the Tree-Man's hat, come alive
    offHatAfterSec: 30, // game time after the Tree-Man's grown before it hops down
    afterMinstrelPlays: 4, // or: the minstrel's tunes before it comes by itself
    firstPlaySec: 6, // game time after it's taken its place before it first leads
    restSec: 18, // game time between its tunes (more or less)
    tempo: 9, // sixteenths a second: Night on Bald Mountain
    size: 1,
  },

  harpist: {
    // The harpist: down out of heaven, when the world's holy enough
    // it comes once `milestones` of these holy things have come about (any of them):
    milestones: 3,
    graceFrom: 0.5, // the beest's grace (round four): graceful
    pietyFrom: 0.9, // its piety (the wafers' 0.6, and reading more besides): devout
    altarTier: 2, // a mausoleum altar of this tier or more (not the sewage shrine)
    checkEverySec: 5, // game time
    descendSec: 6, // real time it takes to come down
    firstPlaySec: 8, // game time after it's come down before it first leads
    restSec: 22, // game time between its tunes (more or less)
    tempo: 7, // sixteenths a second: the Hallelujah
    size: 0.72,
    // come down, in its glory: it fans its wings, light bursting off it, feathers drifting down
    glorySec: 2.4, // real time it fans its wings before it settles to play
    feathers: 16, // shed as it fans them …
    featherSec: 6, // … lying a while (real time, more or less) before they're gone
    cherubs: 5, // springing out of the light round it …
    cherubRing: 0.4, // m: … each to a spot about this far from it
    houndBurnSec: 1.2, // real time a hound of Hell about burns before it dies
  },

  ears: {
    // The ears with the knife: rolling in once two or more players are about
    musicians: 2, // players about for them to come
    afterSec: 20, // game time after there are that many
    leaveAfterSec: 30, // game time with fewer before they roll away
    size: 1,
    rollSpeed: 0.16, // m/s
    circleRadius: 0.8, // m out from the band
    crushReach: 0.12, // m from the blade's tip: a skeleton or soul this near is cut down
    knock: 0.5, // m/s: the beest, bowled aside
  },

  hare: {
    // The hell-hare: the unicorn's opposite (5.6)
    plagueToSummon: 0.5, // m² of plague before it comes
    summonDelaySec: 4,
    size: 1.3,
    walkSpeed: 0.12, // m/s
    sniffSec: 6, // game time it sniffs at each spot
    trailRadius: 0.1, // m: plague spreads in its tracks this wide
    trailAmount: 0.35, // how much
    hornEverySec: 30, // game time between blowing its horn (and a skeleton clawing up out of the plague)
    shyRadius: 0.4, // m: cherubs this near it flee
    crossRadius: 0.6, // m: the beest this near it grows cross
    crosses: 0.02, // per second (game time)
    tapsToShoo: 5, // quick pokes (within tapWindowSec) that send it away for good
    tapWindowSec: 4, // real time
  },

  fountain: {
    gardenArea: 0.9, // m² of garden grown (cherubs' and the unicorn's), with a unicorn about,
    // and the floor of the box becomes the Fountain of Life
    riseSec: 5, // real time it takes to rise
    scale: 3, // the spire, its rock and its globe, full grown (the pool fills the box floor whatever)
    // It comes up simple and grows more elaborate as holy things happen (the garden's things:
    // cherubs, the unicorn, chimes, fruit; never skeletons): at each of these holiness totals,
    // a stage: 0 a plain stump on its rock; 1 a second tier, ringed; 2 a third, the owl in its
    // globe and four spouts; 3 a fourth, spiny crockets; 4 a fifth, curling budding branches
    // from its top; 5 the crescent moon. Its size at each stage (of scale):
    stageAt: [0, 3, 7, 12, 18, 25],
    stageSize: [0.4, 0.52, 0.64, 0.76, 0.9, 1],
    stageTiers: [1, 2, 3, 4, 5, 5],
    holyCherub: 1, // a cherub comes
    holyGarden: 2, // a cherub's garden grown
    holyUnicorn: 0.5, // the unicorn settles to graze
    holyPatch: 0.3, // a patch of garden in the unicorn's hoofprints
    holyChime: 0.5, // the bell rung
    holyFruit: 1, // an apple eaten to the core, or falling from a tree
    holyTree: 2, // an apple tree sprouting
    holyFlower: 1, // a poop turned to flowers by the cherubs
    holySong: 1, // the beest singing
    holyWadeSec: 0.1, // each second (game time) the beest wades in its pool
    holyChoir: 3, // the beest gaining the heavenly choir
    heals: 0.03, // injury healed a second (game time), standing in its pool
    calms: 0.02, // and toward content
  },

  adult: {
    // The adult's ways, by its personality (5.7, round three)
    courtEverySec: 60, // royalty: game time between holding court
    courtSec: 15, // game time a court lasts: its subjects kneel round it
    courtRing: 0.3, // m: the ring they kneel in
    tendEverySec: 12, // nurturer: game time between tasks (blessing a soul, tending the land)
    tendSec: 10, // game time it tends a spot
    tendReach: 0.25, // m: wheat this near it grows the faster
    tendBoost: 3, // times as fast
    blessReach: 0.14, // m: near enough to bless a skeleton or soul
    eatEverySec: 35, // tyrant: game time between hunts (sooner if it's hungry)
    devourReach: 0.14, // m
    fearRange: 0.3, // m: skeletons and souls this near a tyrant scatter
    soulChance: 0.35, // chance a tyrant's dropping comes out a little naked soul instead
  },

  throne: {
    // The throne (5.7): any adult vain or despotic enough. Its claim, and what it does there
    checkEverySec: 2, // game time between checks of its claim
    ofVanity: 0.7, // claim at its vainest
    ofRoyalty: 0.3, // …for each of its royalty score (round three)
    ofTyrant: 0.35, // …for each of its tyrant score
    ofServed: 0.3, // …with the dead serving it fully (fealty 1)
    ofCruelty: 0.4, // …at its cruellest lately (fealty's cruelty)
    perDevoured: 0.04, // …for each one it's devoured as an adult
    ofKettle: 0.2, // …wearing the kettle as a hat
    ofUpright: 0.1, // …standing upright (round four)
    claimAt: 0.6, // claim from which a throne rises
    claimSec: 20, // game time the claim must hold first
    riseSec: 4, // real time it takes to grind up out of the earth
    pitReach: 1.2, // m: an open hole this near (that it can get to): the throne goes over it
    appetiteOfTyrant: 0.35, // appetite for each of its tyrant score
    appetiteOfCruelty: 0.5, // …at its cruellest
    appetiteOfMeat: 0.3, // …on an all-meat diet
    appetiteOfHunger: 0.25, // …hungry
    appetiteOfBeast: 0.15, // …a beastly form
    appetiteLessGrace: 0.6, // less, at full grace
    blessOfNurturer: 0.3, // benevolence for each of its nurturer score, besides its grace
    blessOfPiety: 0.4, // …and at its most pious
    appetiteLessPiety: 0.3, // appetite less, at its most pious
    foulFrom: 0.35, // appetite from which its throne is a latrine
    spikesFrom: 0.6, // tyrant score from which it's spiked with iron
    mirrorFrom: 0.5, // vanity from which a mirror is set in its back
    gildFrom: 0.3, // benevolence from which it's gilded, with rose cloth
    canopyFrom: 0.65, // …and from which it has a canopy and a sunburst
    skullsAfter: 4, // devoured, for skulls on its arms
    sitSec: [40, 80], // game time it sits
    offSec: [15, 30], // game time it's down, before going back
    audienceEverySec: [6, 12], // game time between audiences, while it sits
    kneelSec: 2.5, // game time the one called up kneels before it's judged
    passSec: 3, // game time before the one swallowed drops out below
    againSec: 60, // game time before the same one can be called up again
    footOut: 0.18, // m in front of the throne, where they kneel
    offerReach: 0.22, // m from the foot: a skeleton or soul set down this near is an offering
    toppleSec: 3, // game time the rebels rock it before it topples
    sinkSec: 20, // game time the broken throne takes to sink away
    againAfterSec: 120, // game time its claim must hold before another rises
  },

  peach: {
    // The giant peach (5.7d): the merchant's apple down a hole, and what comes of it
    arriveAfterSec: 8, // game time after the apple lands, far below
    arriveOut: 0.25, // m past the light's edge, where it comes to rest
    radius: 0.2, // m
    maxSpeed: 0.9, // m/s: the fastest a swipe rolls it
    follow: 0.9, // how much of the swipe's speed it takes
    friction: 1.6, // how fast it slows (a share of its speed a second)
    lightIn: 0.15, // m inside the light's edge (at least), for a tap to count
    tapsToOpen: 8, // taps to burst it
    emergeSec: 1.5, // game time between the two climbing out
    growAfterSec: 2, // game time after the second's out, the tree or windmill begins
    witherSec: 40, // game time the peach takes to shrivel and sink away round its foot
    spreadStart: 0.3, // m: the gardeners' first patches, this far from the tree at most
    spreadPer: 0.04, // m further for every patch
    spreadMax: 1.0, // m at most
    gardenSec: 6, // game time a gardener kneels for a patch
    maxPlots: 10, // the farmers' plots, at most
    cutSec: 3, // game time a farmer takes to cut a ripe plot into a sheaf
    bakeSec: 6, // game time a sheaf's in the Tree-Man's tavern before a loaf comes out
    treeManSize: 1.25, // the Tree-Man, grown: times its model (about 0.6 m tall)
    perPoop: 0.08, // its growth (0 … 1) for each poop fed to it
    perCorpse: 0.15, // …for each corpse
    feedReach: 0.25, // m from its foot: a poop or corpse set down this near is drawn in
    openAt: 0.75, // growth at which its back cracks open, and the ladder comes down
    folkEverySec: 40, // game time between one coming out and the next
    maxFolk: 4, // of its own about, at most
    folkSooner: 0.1, // a share sooner for each meal fed past the full (at most 0.7)
    lookEverySec: [15, 30], // game time between its looks out at you
    lookSec: 4, // game time it holds the look
  },

  bone: {
    // The age of bone: the skin refused, the skeletons farm (5.6 in the design doc)
    plots: 10, // the wheat field: two rows of plots beside the altar
    plotSpacing: 0.11, // m between plots
    fieldOut: 0.32, // m from the altar, out away from the box, to the field's middle
    tillSec: 2.5, // game time a skeleton kneels at a bare plot, tilling and sowing it
    growSec: 40, // game time a sown plot takes to ripen
    stubbleSec: 12, // game time cut stubble lies before the plot can be sown again
    reaperAt: 6, // ripe plots that summon the reaper
    reaperEverySec: 45, // game time before it can come again, after it leaves or falls
    reaperSize: 1.9, // times an ordinary skeleton
    reaperRiseIn: 0.2, // m in from the field's middle, toward the box, that it rises
    reaperSpeed: 0.09, // m/s (real time)
    reaperReach: 0.22, // m: the sweep of its scythe
    reaperSwingSec: 1.4, // real time
    reaperHurt: 0.35, // injury to the beest caught in the sweep
    reaperHp: 10, // taps to bring it down (a thimbled finger counts double)
    reaperTapsToDriveOff: 4, // taps within tapWindowSec drive it back into the earth
    tapWindowSec: 2.5, // real time
    sheafFireReach: 0.07, // m: a sheaf this close to fire catches
    sheafBurnSec: 4, // game time a sheaf burns before it's ash
    cowAt: 6, // sheaves cut, all told, before the cow comes
    cowSize: 1.0,
    cowSpeed: 0.05, // m/s (real time)
    cowGrazeSec: 4, // game time it grazes a plot or a sheaf
    milkReach: 0.12, // m from its udder for a hungry beest to drink
    milkEverySec: 20, // game time between drinks
    guardChance: 0.3, // share of ordinary skeletons walking in that come as guards (helmet and sword)
    guardSpeed: 1.6, // times an ordinary skeleton's walk
    guardPatrol: 0.22, // m: the ring they walk round the beest
    guardRange: 0.4, // m: a cherub this near the beest is cut down
    swingSec: 0.6, // real time
    growEverySheaves: 6, // the field grows a column of two plots with every this many sheaves cut
    maxPlots: 24,
    pileSkulls: 12, // skulls heaped by the field that raise the windmill
    pileReach: 0.14, // m: a skull lying still this near the heap rolls onto it
    millFromAltar: 0.45, // m: the windmill goes at least this far from the altar, if there's room
    millSize: 1.0,
    millRiseSec: 2.5, // real time
    millReach: 0.2, // m: a sheaf lying this near it is taken in
    grindSec: 8, // game time to grind a sheaf into a loaf
    sailSpeed: 0.4, // rad/s, turning idle in the wind
    grindSailSpeed: 2.5, // and grinding
  },

  frog: {
    summonAt: 5, // with this many flies about, a small frog hops in out of the dark to eat them
    smallSize: 0.9, // it comes small
    size: 1.6, // grown, after grownAtFlies flies
    nunSize: 1.85, // and in its habit, after evolveAfterCherubs cherubs
    growEveryFlies: 3, // it grows a little every this many flies eaten, from smallSize toward size …
    grownAtFlies: 100, // … till it's eaten this many: full grown, it stands up with a blunderbuss (only grown can it reach for cherubs)
    gun: {
      reach: 1.3, // m from the frog: a fly this near and low enough, it shoots (grown size; scales with it)
      height: 1.1, // m: flies higher than this are out of its shot (scales too)
      everySec: 2.2, // game time between shots
      aimSec: 0.45, // game time drawing a bead before it fires
      coins: 1, // gold coins into the purse for every fly it shoots (quietly)
      niceCoins: 3, // a nice shot instead ("NICE SHOT!"): a bonus, now and then, like a critical hit
      niceChance: 0.25, // the chance a shot's a nice one, once it may be …
      niceGapSec: [20, 30], // … game time after the last nice shot (so no more than two or three a minute)
    },
    evolveAfterCherubs: 3, // cherubs eaten before it takes the veil
    tongueReach: 0.45, // m from its mouth (grown; it scales with its size)
    reachHeight: 0.6, // m: flies and cherubs higher than this are out of its reach (grown; scales too)
    catchEverySec: 1.1, // game time between snatches
    cherubChance: 0.5, // chance its tongue gets a cherub (a miss sends it flitting off)
    nunCherubChance: 0.8, // in its habit, it seldom misses
    hopEverySec: 1.6, // game time between hops after flies out of reach
    hopDistance: 0.16, // m
    hopSec: 0.35, // real time in the air
    tapsToShoo: 4, // quick pokes (within tapWindowSec) that send it off
    tapWindowSec: 3, // real time
    leaveAfterSec: 90, // game time with no flies about before it leaves
    fountainHopEverySec: 0.5, // game time between hops on its way over to the Fountain of Life's pool
    fountainPaddleSec: 7, // and, living in it, between hops about the pool
    fountainSink: 0.02, // m it sits down in the water (grown; scales with it)
  },

  torch: {
    burnSec: 30, // game time a dropped torch burns before it gutters out
    sparkChancePerSec: 0.6, // game time: chance each second that a burning torch lying by straw drops a spark into it
    strawReach: 0.1, // m: how near straw its burning head must lie
    radius: 0.4, // the circle of light round a dropped torch (keeps the hands off, like a candle's)
    lightIntensity: 1.3,
    lights: 2, // real lights shared among the torches nearest the beest (made once, up front)
    charredSec: 12, // game time the burnt-out stick lies before it crumbles
  },

  patch: {
    // food that takes root (5.5c): red fruit (or a mushroom) left lying out in the light
    rootSec: 60, // game time lying still and untouched before it takes root
    growSec: 6, // real time the bush takes to grow
    size: 1, // the bush's size (times a young tree of Eden's)
    bearEverySec: 60, // game time between fruits coming on …
    maxFruit: 3, // … up to this many hanging
    maxBushes: 3, // bushes at most
    maxRings: 2, // mushroom rings at most …
    ringOf: 5, // … of this many
  },

  humours: {
    // the beest's humour (5.5b, its heart), set at hatching: how it feels things, not how it looks
    //   bliss: petting's happiness, times; nipAfterSec: petted this long at a go, it nips (0: never);
    //   shy: below this trust it flinches from petting; temperGain: a poke's temper, times;
    //   grudge: its temper settles this many times slower; hurt: trust lost to ill use, times;
    //   curious: how far it strays toward the dark, times; lure: how readily it heeds the lure's
    //   bell, times; beg: how it begs ('cheer', 'scream', 'whimper', 'stare'); begTimes: time
    //   between bouts, times; tantrumAfter: teased this often, a tantrum; grief: grieving, times;
    //   habit: what it does with itself, idle ('sing', 'kick', 'sulk', 'nap')
    sanguine: { bliss: 1.6, nipAfterSec: 0, shy: 0, temperGain: 0.8, grudge: 0.4, hurt: 0.7, curious: 1.15, lure: 1.2, beg: 'cheer', begTimes: 1, tantrumAfter: 4, grief: 0.6, habit: 'sing' },
    choleric: { bliss: 0.8, nipAfterSec: 2.5, shy: 0, temperGain: 1.6, grudge: 3, hurt: 1.2, curious: 1.2, lure: 1, beg: 'scream', begTimes: 0.8, tantrumAfter: 1, grief: 0.8, habit: 'kick' },
    melancholic: { bliss: 1.1, nipAfterSec: 0, shy: 0.45, temperGain: 1, grudge: 1.5, hurt: 1.2, curious: 0.7, lure: 0.6, beg: 'whimper', begTimes: 1.3, tantrumAfter: 3, grief: 1.8, habit: 'sulk' },
    phlegmatic: { bliss: 0.5, nipAfterSec: 0, shy: 0, temperGain: 0.5, grudge: 1, hurt: 0.6, curious: 0.9, lure: 0.9, beg: 'stare', begTimes: 2.2, tantrumAfter: 5, grief: 0.7, habit: 'nap' },
  },

  trust: {
    // its trust in you (5.5b, its heart), 0 … 1
    start: 0.35, // at hatching …
    fromVigour: 0.2, // … and this much more, times its vigour (a warm egg)
    perHandMeal: 0.06, // a meal from your hand, up close
    perPetPx: 0.00004, // a px of petting stroke
    perRescue: 0.12, // carried out of the dark with the hands rising
    perPoke: -0.012, // a poke (times its humour's hurt)
    perThrow: -0.08, // thrown
    perSwat: -0.05, // swiped
    perTantrum: -0.03, // a tantrum (teased with food)
    perNeglectSec: -0.003, // game time hungry past half its starving time
    mendPerSec: 0.002, // game time: below where it began, it forgets this much a second, back toward it
    waryBelow: 0.2, // below this it won't eat from your hand
    flinchBelow: 0.15, // below this it flinches from petting, whatever its humour
    greetAbove: 0.65, // above this it greets you when a visitor's gone
    comeAbove: 0.4, // above this it comes when you tap the bare ground (5.5d)
    jealousAbove: 0.5, // above this it's jealous of a creature you touch …
    jealousReach: 1.2, // … within this many m of it …
    jealousEverySec: 20, // … no oftener than this (real time)
    griefSec: 18, // game time it grieves one that fed it (times its humour's grief)
    tantrumSec: 2.5, // a tantrum, on its back, kicking
    habitEverySec: [22, 45], // game time between its idle habits
    habitSec: { sing: 4, kick: 3, sulk: 9, nap: 12 }, // how long each lasts (game time)
  },

  provision: {
    // food brought to the grown beest (5.6, provisioning): once it's an adult, its world feeds it
    firstAfterSec: 5, // game time after it's grown (and in) before the first might come
    everySec: 25, // game time between bringers, give or take a quarter (sooner, while it's hungry and none is coming)
    fromHunger: 0.25, // its hunger (0 … 1) from which they bring (or once it's hungry)
    maxLying: 2, // not while this much it'd eat lies within `near` of it
    near: 1.2, // m
    maxAtOnce: 2, // bringers on the way at once
    walkSpeed: 1.8, // times a skeleton's walk
    layAt: 0.16, // m in front of it (toward the view) that the food's laid
    bowSec: 1.2, // game time it bows before going
    tossAfterSec: 2, // game time getting no nearer it (a box wall between, a crowd) before it tosses the food over to it
    seekTimes: 2.5, // grown, it goes after food lying this many times further (food.seekRange), as soon as it's hungry
  },

  sites: {
    // room for the big things (5.0): a new throne, the ark, the tower stand clear of the rest
    tallFrom: 0.3, // m: what stands this tall …
    broadFrom: 0.12, // … and this broad (radius, m; not past broadTo: the ground, the dark) counts as a big thing
    broadTo: 3,
    gap: 0.25, // m kept clear between big things …
    gapPerThing: 0.03, // … and this much more for each one already standing (the world spreads as it fills)
    overlapCost: 4, // how much worse (in m) a spot is for crowding one …
    hideCost: 3, // … and for standing in front of or behind one, as the view looks
    ringStep: 0.15, // m: the rings of spots tried round the one wanted …
    rings: 12, // … this many out
  },

  visitor: {
    turnMax: 0, // rad: how far round him the view may swing (either way) to see a visitor clear of what stands between (0: always head on; what's between fades)
    turnStep: 0.17, // rad: the steps it tries, nearest first
    face: 0.7, // how much of the way round he turns to face the view, once he's stopped
    fadeTo: 0.15, // what stands between the view and him fades to this (of its opacity) …
    fadeSec: 0.6, // … over this (real time), and back as long once he's gone
    fadeCheckSec: 0.2, // real time between looks at what stands in the way
  },

  light: {
    maxReach: 3.3, // m: how far out a candle can push the edges of the play space (out to the world's edge)
    frameReach: 1.9, // m: the yard view pulls back to take in a candle's light only this far out (past it, you move the view)
  },

  brazier: {
    // Three iron braziers out in the dark, lit with a burning torch, burning on for good (5.5)
    count: 3,
    from: 1.7, // m from the box, at least
    to: 2.9, // and at most
    lightReach: 0.15, // m: a torch's burning head brought this near its coals (from above or beside) lights it
    radius: 0.6, // the circle of light round a lit one (keeps the hands off, opens the dark to the view)
    lightIntensity: 1.6,
  },

  moth: {
    // The moth-winged demon, drawn by lights (5.5): only to be looked at
    lightsFrom: 3, // lights burning (candles, lit braziers, gardens, the unicorn's glow) before it comes
    everySec: [50, 100], // game time between its visits, while there are
    staySec: [25, 40], // game time it stays, fluttering from light to light
    perLightSec: [4, 8], // game time it circles each
    speed: 0.6, // m/s (real time), flying
    beatsPerSec: 7, // wingbeats a second
    size: 1.6, // times its model (a wingspan of about 0.45 m)
  },

  fanFlower: {
    // Peacock fan flowers, coming up in the dark past the lights (5.5): only to be looked at, for now
    lightsFrom: 2, // lights burning (candles, lit braziers, gardens, the unicorn's glow) before they come up, and grow
    everySec: [35, 70], // game time between one coming up and the next, while there are
    max: 5, // at most this many
    growSec: 45, // game time from a shoot to full-grown, its spines open
    pastEdge: [0.05, 0.4], // m past the edge of a light's circle, out in the dark
    apart: 0.35, // m, at least, from another
    size: [0.85, 1.25], // times its model (about 0.5 m tall)
    glow: 0.5, // how brightly its fan's speckles and its head glimmer in the dark
    sway: 0.05, // rad, swaying on its stalk
    swayHz: 0.3, // sways a second (real time)
  },

  world: {
    // The world: three times the lit space, to explore (5.5, moving the view)
    radius: 3.6, // m from the box: the view (where it's looking) goes no further
    peer: 0.5, // m: the view can look this far past the edge of any light, into the dark, no further
    edgeAt: 0.78, // carrying something, the finger this far out toward the screen's edge (of 1) moves the view
    edgeSpeed: 1.2, // m/s (real time) it moves then, at the very edge
    callEverySec: 2.5, // real time: off the screen and in danger, the beest calls out this often
  },

  night: {
    // the dark, felt again (5.5e)
    firstAfterSec: 120, // game time, once the box is open, before the first dark hour …
    everySec: [150, 240], // … and between them after
    warnSec: 4, // game time the light gutters first (a flicker, a stir)
    closeSec: 3, // game time it takes to draw in (and to come back)
    shrink: 0.6, // the light's reach, at its least (times what it was)
    hourSec: 30, // game time it stays drawn in
    hands: 7, // great hands round its edge …
    handSize: 2.2, // … this big (a shadow hand's size times this) …
    ringPast: 0.12, // … this far (m) past the edge
    snatchEverySec: [16, 30], // game time between hands taking a loose thing near the edge …
    snatchInHour: 3, // … this many times oftener in the dark hour
    snatchFrom: 0.88, // … from this share of the light's reach …
    snatchPast: 0.7, // … out to this many m past it (not in a candle's light, not in the box)
    takeSize: 1.4, // a taking hand's size
    signEverySec: [55, 110], // game time between signs: drumming on the box, a beckoning hand, scraping nails
    beckonPast: 0.75, // m past the edge a hand beckons from
  },

  way: {
    // getting about the tiny world (5.5d)
    followFrom: 0.35, // m from the middle before the yard view drifts after the beest …
    followShare: 0.6, // … taking this share of how far past that it is …
    followRate: 0.8, // … this briskly (real time)
    arrowInset: 0.09, // the arrow to it, out of sight, this far in from the screen's edge (of 1)
    callFrom: 0.08, // m: a tap on the ground nearer it than this doesn't call it
    callSec: 4, // game time it heads for where you tapped
    nearMiss: 0.035, // screen heights: a tap this near a small loose thing takes it (half as much again in the yard view)
  },

  mirror: {
    hiddenAt: 2.6, // m from the box, far out in the dark, until a candle lights it
    size: 2, // times its first size (a big hand mirror, glass about 12 cm across)
    reflectionPixels: 96, // the reflection's resolution (blocky, like the rest of the world)
    stareReach: 0.36, // m: the beest this near the mirror stares into it
    bipedPerSec: 0.012, // game time: each second it stares builds its urge to stand upright (to 1)
    // vanity (a trait, 0 … 1): it grows as the beest stares into the mirror
    vanityPerSec: 0.008, // game time
    poseSec: [2, 5], // game time it holds each pose before the next
    preenCleans: 0.04, // dirt it preens off a second (game time)
    sulkDirt: 0.25, // dirtier than this, a vain beest sulks at what it sees first
    sulkCrosses: 0.03, // and grows cross, a second, sulking
    seekFrom: 0.15, // vanity from which it goes looking for the mirror
    seekChance: 0.6, // times its vanity: the chance, each time it would hop, that it hops to the mirror
    mindsDirt: 0.02, // times its vanity: crossness a second at being dirty, anywhere
  },

  coins: {
    // Gold (5.5): coins hidden in the dark, for a candle or a torch to find
    hidden: 5, // coins out in the dark at the start
    hiddenFrom: 1.2, // m from the box's middle, at least
    hiddenTo: 3.2, // and at most (out over the whole world)
  },

  abyss: {
    // what lives down there (5.7d): gold wakes it
    eyesAt: 3, // coins down the holes (all told) before its eyes look up out of the dark
    eyeDepth: 1.45, // m down the shaft (it's 1.8 to the glow)
    eyeSize: 0.16, // an eye's half-height, times the hole's radius (at the mouth)
    eyeGap: 0.3, // from the middle to each eye, times the hole's radius
    openSec: 2.5, // real time, the first time, to open and look up
    blinkEverySec: [2.5, 6], // game time
    humFirstSec: 3, // game time looking down before it starts to hum
    humGapSec: [5, 10], // game time of silence between lines
    humBeatSec: 0.62, // a note of the chant (real time)
    humGain: 0.012, // very faint
    peekEverySec: [12, 25], // game time: from above, its eyes show in a hole's mouth now and then …
    peekSec: 4, // … for this long
  },

  orb: {
    // the black orb (5.7d): the whole parcel of wafers down a hole
    radius: 0.2, // m
    riseSec: 8, // real time up out of the hole and over the world
    hoverHeight: 1.0, // m it hangs at
    hoverSec: 25, // game time it hangs there before it first decides what to do …
    checkEverySec: 6, // … and then how often it looks again (water? the naked folk?)
    eyeEverySec: [6, 14], // game time between its eye opening
    eyeSec: [2.5, 5], // game time its eye stays open
    towerHeight: 0.75, // m: the black tower, grown, its orb on top
    towerWidth: 1.15, // times the tower model's width
    towerSec: 8, // real time it takes to grow
    rollEverySec: [10, 20], // game time between its rolls after a living thing (spiked)
    rollSec: 8, // game time it rolls before it gives up on one
    rollSpeed: 0.35, // m/s (real time)
    maxImpaled: 8, // likenesses left on its thorns, at most
  },

  purse: {
    // the gold, counted in the top right corner (5.5, gold); a coin dragged out of it is loose in the world
    size: 3.6, // times a coin, in the corner (a rig unit is half the screen's height)
    fromRight: 0.1, // rig units in from the right edge
    fromTop: 0.2, // rig units down from the top (clear of the debug button)
    tapRadius: 0.045, // m: a loose coin's target, for a fingertip
    // paying the minstrel or the fruit merchant (5.6d, 5.6e): a tapped coin (or hand) flies over
    flySec: 0.45, // real time a tapped coin takes to fly into the hand
    hintAfterSec: 3, // real time with nothing paid before a ghost coin shows the way, purse to hand …
    hintEverySec: 4, // … and again this often
  },

  mushroom: {
    growSec: 40, // game time a poop must lie untouched in the dark before a mushroom comes up
    strawReach: 0.1, // m: a tuft of straw lying (or dropped) this near a poop out on the dirt is worked into it
    strawSpeed: 3, // times as fast, strawed (and on the dirt), its mushroom comes up and grows
    sproutSec: 12, // game time it takes to grow
    toadstoolChance: 0.2, // of a mushroom coming up being a toadstool (poisonous: red, white-flecked)
    healcapChance: 0.15, // of it being a healcap (medicine: pale blue, slender, glimmering)
  },

  fire: {
    // Fire in the straw, after hatching (from a candle's spark or a belched ember). Game time.
    smoulderSec: 5, // a smouldering spot can be tapped out this long; then it bursts into flame
    spreadPerSec: 0.12, // m/s the flames spread across the straw
    maxRadius: 0.9,
    burnSec: 14, // a blaze burns this long before it has died down
    tuftBurnSec: 1.5, // a loose tuft in the flames shrivels away in this long
    burnBeestSec: 1.5, // in the flames this long, the beest burns (dies, or, if fireproof, turns to embers)
  },

  ember: {
    // A fireproof beest that has burned: its skin smoulders and it belches embers.
    belchEverySec: [10, 20], // real time
    igniteChance: 0.3, // a belched ember landing in straw sets it smouldering
  },

  sponge: {
    // a secret: plucked mushrooms lying together in a heap squash into a sponge
    mushrooms: 2, // how many it takes
    size: 3, // its size (times the first sponge: about 0.21 across), big: it's for using up close, not to scale
    heapReach: 0.09, // m: each this near the middle of them
    stillBelow: 0.05, // m/s: and lying still
    squashSec: 1.5, // game time they must lie so before they squash together
    // up close, rubbed over the beest from the bag, it washes it
    cleansPerPx: 0.0015, // dirt off it for every CSS px of rubbing
    pxPerSmear: 40, // a smear of blood off it every this many px
    sudsPerPx: 0.08, // chance of a sud rising, per px
    soothesVainPerPx: 0.0006, // a vain one: soothed this much a px (like a stroke)
    soundEverySec: 0.35, // real time between squelches as it's rubbed
  },

  dirt: {
    perRoll: 0.35, // dirt from toppling into runny poop
    vigourPerRoll: 0.05,
    gutPerRoll: 0.05,
    rollReach: 0.08, // landing this close to runny poop rolls it in the mess
  },

  gut: {
    digestSec: 25, // game time from a meal to the poop it becomes
    poopsPerMeal: [1, 0.5, 0.34], // before evolving, after the first, after the second: bigger guts, fewer droppings
    gurgleEverySec: [3, 7], // real time, while digesting
    sicklyBelow: 0.5, // gut health under this gives runny, greenish poop
  },

  straw: {
    tufts: 10, // loose tufts in the box; each is one meal later
    tuftDensity: 25, // light, so the egg can shove them about
  },

  blood: {
    cooldownSec: 5,
    bleedSec: 25, // after a prick the finger bleeds this long (real time), smearing what it touches
    poolGrowSec: 1.5, // real time: held down while bleeding, a pool of blood spreads to full size
    poolRadius: 0.07, // m, a full pool
    poolAmount: 1, // a full pool is this much of a blood meal (a smaller one, less)
    poolStanchSec: 6, // a full pool uses up this much of the bleeding
    maxPools: 4, // the oldest pool soaks away beyond this
    maxSmears: 60, // oldest smears vanish beyond this
    fingerAmount: 1, // a prick on the lock in the bag beads the fingertip with this much of a blood meal
    lickEverySec: 0.5, // real time: up close, a bleeding finger held on the beest, it licks at it this often
    lickAmount: 0.25, // of a blood meal, each lick (four licks make a meal)
    lickStanchSec: 1.2, // each lick uses up this much of the bleeding
  },

  skeleton: {
    firstAfterSec: 120, // game time after hatching, at the latest
    firstAfterMeals: 2, // or sooner: this soon after the hatchling's second meal
    firstAfterMealSec: 8, // game time after that meal
    torchChance: 0.33, // share of (ordinary) skeletons that come carrying a burning torch
    stunSec: 3, // real time
    bones: 6,
    reformSec: 30, // game time a heap of 3+ bones lies before it stands up again
    spawnEverySec: 45, // game time
    maxAlive: 4,
    walkSpeed: 0.16, // m/s
    grabReach: 0.12,
    yankEverySec: 2.5, // real time
    yankInjury: 0.12,
    hp: 3, // blows from a fighting beest it can take (see fight)
    banner: {
      // The bannerman: a skeleton with a helmet and a banner. Hard to break; rallies the others.
      chance: 0.3, // chance that a spawn is a bannerman, once afterSpawns have come and none is about
      afterSpawns: 3,
      hp: 12,
      tapsToStun: 4,
      tapsToBreak: 8,
      standOff: 0.5, // m: he stops this far from the beest and rallies, waving the banner
      rallyRate: 0.45, // while he stands, skeletons come this many times as often
      rallyExtra: 2, // and this many more at once
    },
    tapsToStun: 2, // taps that stun a skeleton (with the thimble on: half, rounded up)
    tapsToBreak: 3, // more taps on a stunned skeleton that scatter it (with the thimble: half, rounded up)
    dragSpeed: 0.12, // two or more holding the beest drag it off this fast
    climbSpeed: 0.3, // m/s (real time): up the face of one of the box's standing walls (they can't go through them); hoisting the beest over one, 0.7 of this
    dragAwayAt: 1.6, // dragged this far from the box, it's gone
    riseChance: 0.5, // after the first, a skeleton may climb out of the ground instead of walking in
    healPerSec: 0.01, // injury heals slowly (game time)
    fleeSec: [2.5, 4], // after a poke wears off, it sneaks away this long before creeping back
    fleeSpeed: 1.8, // times walkSpeed
  },

  evolve: {
    afterMeals: 5, // it evolves once it has eaten this many times
    scale: 1.35, // how much bigger the evolved form is
    changeSec: 3.5, // real time the transformation takes
    poorHealthBelow: 0.55, // below this its growth goes uneven
    dietThreshold: 0.25, // share of the diet that starts to shape it (blood, calcium; straw at 0.35)
    walkHealth: 0.5, // healthier than this, the evolved beest walks instead of only hopping
    walkSpeed: 0.14, // m/s
    songEverySec: [8, 16], // real time, for beests that sing
    huntRange: 0.7, // flies this close draw a hunter
    snapReach: 0.13, // a fly this close to its beak is snapped up
    secondAfterMeals: 6, // meals after the first evolution before the second
    scale2: 1.2, // how much bigger again the second form is
    thirdAfterMeals: 8, // meals after the second evolution before the third (the adult)
    scale3: 1.2, // how much bigger again the adult is
    fourthAfterMeals: 8, // meals after the third before the fourth (the turn: its plan)
    scale4: 1.15, // how much bigger again
    uprightBase: 0.5, // every adult leans upright this much, to start with (the other plans must outscore it)
    neglectedBelow: 0.45, // health below this: the adult stays lumpen and derpy
    adultBalance: 0.85, // otherwise it grows steady on its feet (at least this),
    adultCalms: 0.3, // its mania falls to this share,
    adultWit: 0.55, // and it's at least this sharp
    nurturerOfPiety: 0.4, // round three: its piety leans it toward the nurturer
    spongyPerMushroom: 0.5,
    mushroomCapShare: 0.5, // of all it's eaten, mushrooms: the fungal beest grows a cap, and spores
    bugPerRoach: 0.5,
    bipedFrom: 0.15, // a bipedal urge below this leaves no mark on its evolution // each roach eaten: this much more of a bug at the next evolution (to 1) // each mushroom eaten: this much paler and spongier when it evolves (to 1)
    frogShare: 0.5, // more than this share of its meals flies (and moths): it grows froggish
    fishShare: 0.25, // this share of its meals fish or more: scales, fins and gills
    tongueReach: 0.42, // a froggish beest's sticky tongue catches flies, and dead ones, this far off
    tongueFlickEverySec: [6, 12], // real time: an idle frog-tongued beest flicks its tongue
    croakEverySec: [7, 14], // real time: and swells its throat sac and croaks
  },
  julafton: {
    // A Delightful Julafton (5.J): the Christmas gift. All game time unless it says real time
    echoSec: 2.6, // after the bell first rings: its echo, then the walls go
    wallGapSec: 0.4, // between one wall falling and the next
    crumbleAfterSec: 1.2, // after the last wall lands, they crumble
    crumbleSec: 2.5, // real time the walls take to crumble away into the ground
    skeletonsAfterSec: 2, // after the walls crumble, the first skeleton in its hat
    skeletons: 8, // how many come
    skeletonEverySec: 1.4, // one after another
    walkSpeed: 0.3, // m/s, real time
    ringFrom: 1.15, // m from the middle: where they stand about (a ring, out to ringTo)
    ringTo: 1.75,
    wanderEverySec: [6, 14], // each now and then ambles to another spot
    snowAfterSec: 6, // after the first skeleton, the snow begins
    flakes: 600, // snowflakes falling at once
    snowFallSpeed: 0.35, // m/s, real time
    whitenSec: 14, // for the ground to whiten under it
    firsAfterSec: 8, // after the snow begins, the first fir grows
    firs: 10, // how many
    firEverySec: 1.1, // one after another
    firGrowSec: 3, // real time each takes to grow
    firRing: [1.5, 2.6], // m from the middle
    minstrelAfterSec: 8, // after the first fir, the minstrel comes, playing
    staffanTempo: 4.4, // the Staffan tune on his tuba: eighths a second (the recording's about 4.7)
    tuneGapSec: 9, // a rest between one tune and the next
    danceChance: 0.6, // share of the skeletons that dance to a tune
    snowballEverySec: [2.5, 6], // a skeleton throws a snowball at another, now and then
    snowballSec: 0.8, // real time a snowball's in the air
    throwBackChance: 0.5, // one hit throws one back
    tapThrowChance: 0.35, // one jostled with a tap throws one
    luciaAfterSec: 40, // after the minstrel first plays, the fruit seller comes, crowned with candles
    owlSize: 0.45, // times the owl's model (about 1 m tall), out in the world
    owlWalkSpeed: 0.22, // m/s, real time: he strolls about
    owlWanderEverySec: [5, 11], // game time he stands before strolling on
    owlRing: [0.9, 1.6], // m from the middle: where he strolls
    castAfterSec: 15, // after the fruit seller's said his piece, the rest of the cast, one by one:
    castEverySec: 12, // the pet mouse, the hellhound, the unicorn, Adam, the garden cat, Eve, the frog, the cow
    beastRing: [1.0, 2.0], // m from the middle: where the beasts wander
    beastWaitSec: [5, 12], // game time a beast stands about before wandering on
    cherubs: 6, // after he's said his piece, cherubs come…
    cherubEverySec: 1.2,
    angelAfterSec: 6, // …and the angel comes down after the first cherub
    luciaTempo: 2.4, // the Lucia song, at a procession's pace: eighths a second
    midnattTempo: 4.8, // Midnatt råder, after it (everyone dances): sixteenths a second (the recording's 5)
    lightGoal: 1.7, // the pool of light round the box, grown this much (times its size)
  },
};
