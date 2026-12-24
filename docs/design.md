# A Delightful Beest — Design

Working title. Browser game, touch first, built with JavaScript and WebGL.

**Status:** first prototype. This file is the source of truth for the game's rules. Numbers in the
Tuning section are starting values, and `src/tuning.js` must mirror them. Items marked
**(proposal)** are Claude's suggestions that haven't been confirmed yet; change them freely.

---

## 1. Premise

A virtual pet game that borrows from idle games, simulation, merge games, roguelikes and
deckbuilders. The player is raising a creature modelled on those in Hieronymus Bosch's paintings.
The rules are deliberately opaque. Players work them out by experimenting, and each session varies
a lot. Over time, skeletons from Bruegel's *The Triumph of Death* appear as an opposing force.

## 2. Pillars

1. **Learn by touching.** The game doesn't explain itself. Every hidden rule has something the
   player can sense: a sound, a shake, a glow or a change in how something moves.
2. **Everything is physical.** Objects react with physics. Nothing is a button.
3. **Every action leaves a trace.** How you treat the egg and the creature permanently shapes what
   it becomes, usually somewhere between "fine" and "dead".
4. **Lo-fi Bosch.** Public-domain Bosch and Bruegel imagery seen through a PS1-era renderer.

## 3. Look, sound and platform

- **Art:** textures and cut-outs taken from public-domain scans of *The Garden of Earthly Delights*
  (Bosch) and *The Triumph of Death* (Bruegel). Record every source in `ASSETS.md`.
- **Colour:** earthy and PS1-like, but with clear contrast: warm oak, cold blue-grey wrought
  iron with a dull glint, bright straw, dark glossy dung (chocolate when healthy, bilious olive
  when not). The final pass lifts contrast and saturation a little (`render.contrast`,
  `render.saturation`).
- **Renderer:** draw at a low internal resolution (480 pixels tall, about 220–300 wide in portrait) and scale up with
  nearest-neighbour filtering. Add vertex snapping, affine texture warping, dithering, distance fog
  and a limited colour palette. The beest's eyes, pupils and lids snap to a grid `render.faceSnap`
  times finer, so its small face stays steady and readable while the rest wobbles.
- **Busy worlds stay smooth** (a phone's GPU pays for every draw call and every shader built):
  - **The number of lights never changes:** spare lights, dark and far away, make up the count
    to `render.pointLights` point lights and `render.spotLights` spot lights (or to the most
    ever seen at once, if more), so a torch, a glow or a brazier coming and going never makes
    every lit material's shader rebuild (which hitches, and blinks things out while it does).
  - **No more than `render.pointLights` point lights are drawn at once** (every lit pixel pays
    for each one): with more in the world, only those nearest where the view looks (for how far
    each reaches) are drawn, and the rest wait till they're among the nearest again.
  - **Smoke and flames are drawn in one batch each** (points, sorted far to near), not one
    sprite a puff.
  - **Little meshes are drawn together** (`render.batchParts`): a while after something appears
    in the world (a creature, a tree, an altar; not the beest, which changes as it grows), the
    meshes under each of its joints that share a material are merged into one. The originals
    stay where they are, unseen, and are watched every frame: moved, hidden, given another
    material or taken away, the merge is undone and they're drawn as themselves again.
- **Objects:** the box, lid, lock and egg are low-poly meshes with painted textures. The creature
  and the skeletons are painted sprites that always face the camera **(proposal)**.
- **The stranger:** a sculpted low-poly head (long nose, heavy brow, deep-set eyes, hollow cheeks,
  narrow jaw) wearing the face from the Recueil d'Arras portrait of Bosch (c. 1550), projected
  flat onto the front so the drawing stays legible; the pale soft cap from that drawing, grey
  hair to his collar. A long dark wine-coloured coat buttoned down the front like the portrait's,
  with a high collar, full skirts, rounded shoulders, bent sleeves and turned-back cuffs; old,
  bony, jointed hands held out palm up, offering. In the gift scene he stands just behind the box, as if across
  a table, framed on his head and torso and lit by a warm lantern glow from the front.
- **Room for the big things:** a new big thing in the world (a throne, the ark, the tower of
  Babel) is set on the nearest ground to where it would go that's clear of the big things already
  standing (the box, the Fountain of Life, a throne, a bell, a tree…: anything `sites.tallFrom`
  tall and `sites.broadFrom` broad), `sites.gap` apart and `sites.gapPerThing` more for each one
  already there (the world spreads as it fills), and **not in front of one or behind one** as the
  view looks from the front, so nothing hides another. A throne that would rise in the box with
  the Fountain of Life filling it waits till the beest is out in the open.
- **Visitors in view:** a visitor who walks up to stand behind the box (the merchant, Bruegel)
  is centred in the view where he stops, as the stranger is at the start, wherever the player
  had moved the yard view to (that's let go: the view comes back home after), and nothing may
  stand between: the lid, the Fountain
  of Life, a throne, a church bell, giant mushrooms, a tree. The view looks at him **head on**,
  from straight in front (his waist behind the box, as ever), rising a little if that clears his
  head and chest (it could swing round him in steps of `visitor.turnStep`, up to
  `visitor.turnMax` either way, but that's 0: a view from a slant read badly); once he's stopped
  he turns `visitor.face` of the way to face it (Bruegel's easel set out beside him turned with him). Whatever still stands
  between the view and him, head to hips, as he comes and while he stays (the box's front and
  lid, the Fountain of Life, a throne, a bell, a tree; never the beest), fades almost away (to
  `visitor.fadeTo`, over `visitor.fadeSec`), and comes back once he's gone or it no longer
  stands in the way.
- **Cutscenes:** presented in the style of King's Field: a figure in the fog, seen first-person,
  with the words in a framed text box. Text is in Middle English, kept exactly as written. The
  title uses a blackletter font and the text box an old printed serif.
- **Orientation:** portrait, so the phone can be held in one hand **(proposal)**.
- **Input:** touch. On PC the mouse behaves exactly like one finger. It's a one-finger game: with several
  fingers on the glass, the newest is the finger. A second finger coming down ends the first
  one's gesture (whatever it held is let go, and it makes no tap), and leaving the page with a
  finger down lets go too, so input can never get stuck on a lost touch.
- **Audio:** browsers block audio until the first tap, so the game opens with "tap to begin".
- **Haptics:** use `navigator.vibrate` only as an extra. It works on Android but not on iPhones.

## 4. Gestures

One finger at a time. The game tells gestures apart by how the finger moves:

| Gesture | How the game recognises it | Used on |
|---|---|---|
| **Tap** | Down and up in under 200 ms, moving less than ~10 px | Lock, egg, creature, skeletons, bones, sharp edge |
| **Rub** | Finger stays down and changes direction at least twice over the object | Egg (warmth), creature (affection), beest up close (petting) |
| **Roll** | One-way stroke across the egg, then lift; each repeat is another stroke | Egg in the nest; nudging the dead creature; petting the beest up close |
| **Double-tap** | Two taps on the beest within `closeup.doubleTapSec` (the second within `closeup.doubleTapReach` of it, as the first poke makes it jump) | The beest: up close (5.5); the book: up close (5.7b; the first tap's flip undone); an open hole: looking down it (5.7d) |
| **Swipe** | A stroke moving faster than `handle.swipePxPerSec` for `handle.swipeMinPx` or more of it: deliberate. Anything gentler is a stroke (petting) | The beest: knocks it flat |
| **Drag** | Press on the lid (or the front wall, once it's loose) and move: it swings with the finger | Lid, front wall |
| **Pick up** | Press and hold still for `input.holdMs`, then move (a firm poop needs no hold: press on it and move): the object lifts and follows the finger (to the spot on the floor under it, passing over and through the box's walls and fallen flaps rather than snagging on them); let go to drop it, or flick to throw it (**the beest, though, can't be carried out through a standing wall of the box**: it's held against the wall, low, however far the finger goes on, and only carried out over a fallen one). A quicker tap is a poke. Every pick-up (and every thing drawn out of the bag) says so: a small soft "tup" and a tick of the phone (`input.pickBuzzMs`) | Straw tufts, shell pieces, the fallen lock, blood drops, poop, bones, the beest |
| **Hold down** | Press and hold still on something that can't be picked up | With a bleeding finger, on flat wood or the ground: a pool of blood (5.5); the beest up close: a hand resting on it (petting); an open hole: looking down it. Moved, a hold on the beest becomes a stroke |
| **Flick** | A fast drag released while the finger is still moving | Skeletons, bones |

- A roll stroke drags the top of the egg along with the finger, so the egg rolls and slides around
  the box in the direction of the stroke, shoving loose straw out of its way. The straw slows it
  down, with a rustle, so it comes to rest where it's left. Slow, careful strokes give the most
  control.
- A rub doesn't move the egg. The egg stays held in place while it is being rubbed.

## 5. Session flow

| # | Stage | Ends when |
|---|---|---|
| 0 | Tap to begin (starts audio; "(sound recommended)" under the prompt) | First tap |
| 1 | Bosch cutscene: the gift | Lines finish or the player skips |
| 2 | The box | Lid is open |
| 3 | The egg (incubation) | It hatches, breaks or burns |
| 4 | Hatchling | Death, or evolution at ~5 min |
| 5 | Evolution | Next prototype |
| 5b | The merchant (`merchant.afterHatchSec` after it hatches; again after its second evolution, 5.7c, and a third time after its third) | A finger and a ware taken (poked, he swears and waits: there's no sending him away); back to the hatchling |
| 5c | The skin (once, at `shrine.pointsForSkin` altar points, or `shrine.skinFallbackSec` after the altar rose, 5.6) | The player lets the skeleton have the skin or not; back to the hatchling |
| 5d | The minstrel (after the second merchant, when no skeleton has died for `minstrel.quietSec`, 5.6d) | The player pays him a coin (he stays) or not; back to the hatchling |
| 5e | The fruit merchant (within `fruiterer.firstWithinSec` of the purse first holding `fruiterer.coinsFrom` coins; again every `fruiterer.everySec` while it does, 5.6e) | The player buys red fruit, or not; back to the hatchling, with the fruit in the box |
| 5f | Bruegel (the skin refused, the altar at tier `shrine.bruegelTier` and `shrine.pointsForBruegel` points, 5.6) | The player sits for his portrait (the skeletons are taught order) or not; back to the hatchling |
| — | Death | Bosch's death lines, then how long it lived and what it died of; tap to restart (at the end of the world, 5.9: his last lines, the wings, the globe broken, then the merchant's last visit) |
| — | The rebirth (5.9) | The egg, the Garden of Eden, the beest's rule; "begin again" |

On a restart the cutscene can be skipped with a tap.

### 5.1 Cutscene: the gift

A mysterious stranger, modelled on Bosch, waddles up out of the fog toward the screen (an old man's
lurch, as when he returns at a death, from `stranger.introFromZ` to `stranger.giftStopZ`), bearing
the closed box before him in his hands; only when he gets there does he speak. When his lines are
done he stoops and sets the box down where it stands (over `stranger.setDownSec`), leaving it with
the player, and fades away into the dark, his lantern with him (over `stranger.fadeSec`, starting as
he lets go). On a restart the walk and the lines can be skipped: the box is set down at once and he
fades. He gives the player a box:

> Be nat aferd.
> This boxe conteyneth a thyng of greet merveille.
> ‘Tis a litel beest for thee to kepe.
> Cherisse it with love, and it wol love thee ayeyn.
> Wel mote thou be a bettre maister than I.

### 5.2 The box

- A closed wooden box with a rusty metal lock floats in an empty void.
- Tapping the lock rattles it. After `lock.tapsToBreak` taps it gives way with a dry mechanical
  click (no ringing) and falls to the ground, where it lies as a loose physics object.
- Dragging the lid swings it open on its hinge. Past `lid.openAngle` the lid stays open.
- Inside the box is a thin straw lining, shaped like a shallow bowl, with `straw.tufts` loose
  tufts of straw on it and an egg nestled in the middle.
- **The walls can come down,** in order:
  1. The side walls: tapping one's inside face, or its top edge, `box.wallTapsToFall` times makes
     it tip outward and land flat with a thud (it creaks on the last taps). **Each tap that
     tells shows:** a sharp crack (not the dull thunk of a tap that does nothing: the outside
     face, a wall not yet loose), splinters off the board, a jagged crack opening on the inside
     face where it struck (longer each time, `box.crackStep` a bit) and a split across the top
     edge; from the third, warm light shows through the cracks and the wood splits audibly; two
     taps from the end a nail starts out of it near the top; and the wall leans out a little more
     each time (`box.leanPerTapDeg`).
     **The hatchling pecks at them too:** shut in with every wall standing for
     `box.peckAfterSec` (game time, from hatching), now and then (`box.peckChance` each time it
     thinks what to do, not hungry, not up close) it hops to a side wall and pecks it
     `box.pecksEach` times (`box.peckGapSec` apart), each peck a tap that tells: the player sees
     how, and a beest left alone gets out in the end.
  2. Once both sides are down, the front is loose: drag it toward you to pull it down. Let go
     past `box.frontFallsPastDeg` and it falls flat; short of that, it swings back up.
  3. Also once both sides are down, the back wall falls to taps like the sides did. The lid's
     hinge tears free and the lid topples off behind the box.
  Once a wall is down, the egg, the straw and the beest can leave the box on that side, and the
  camera pulls back to the yard view, even before the egg hatches, so an egg rolled out of the
  box stays in sight.
- The tufts are physics objects: the egg pushes them about, and the player can tap them (they
  rustle and hop), drag them and fling them. Later they're food (5.5).
- **Roaches:** `roach.count` roaches hide under the straw, out of sight: none of them shows, and
  there's nothing there to tap, till the straw over one is stirred. Stirring the straw near one
  (within `roach.disturbReach`: tapping, dragging or rolling a tuft, rubbing the straw where the
  finger goes, the egg rolling through it faster than `roach.stirSpeed`, or the beest hopping
  about) sends it scurrying across the straw with a dry skitter to a new hiding place, where it's
  out of sight again.
  - **Tapped twice** (taps within `roach.quickSec` of each other) it **plays dead**: flips onto
    its back, legs twitching, for `roach.playDeadSec`, then rights itself and scurries off.
  - **Tapped `roach.tapsToSquish` times quickly** it's **squished** for good.
  - Lying still (playing dead or squished), it can be **picked up** (press and hold) and carried
    to the beest as food (`food.roach`). A hungry beest that is out hunting snaps up a roach
    running loose too.
  - Once the lid is open and a wall is down, a disturbed roach may instead (`roach.fleeChance`)
    **run away** out through a fallen wall into the dark, gone for good.
  - **More keep coming:** every `roach.breedEverySec` (30 to 90 s, game time), from the box's
    first moments until its floor is gone (the Fountain of Life rises through it), a new roach
    crawls up out of the straw and scurries across to a hiding place, so it's seen. No more come
    while `roach.maxAlive` are about (squished ones don't count).
  - **A shiny beetle:** each one that comes (at the start or later) is, one time in
    `roach.beetleChance`, a beetle instead: rounder, domed, two wing-cases meeting down its back,
    short clubbed feelers, and a shell whose colour slides round green, gold, blue and violet as
    it moves and as you look at it from this side or that. It does all a roach does (hides,
    scurries, plays dead, is squished, flees), and is picked up and fed the same. **Eaten**
    (`food.beetle`), it **changes the beest's colour** at random, shimmering over into it over
    `roach.recolourSec` with a glitter of coloured motes: to anywhere between the ends (pure
    white, jet, aquarium blue, crimson: as its rolling as an egg could have made it; at least
    `roach.recolourAtLeast` away from what it was). Nothing else: no bug traits, no diet share
    (flesh, only for what it's grown picky about).

### 5.3 The egg: hidden meters

The egg has four hidden meters. Nothing on screen shows the numbers (except the debug overlay).

| Meter | What raises it | What the player senses |
|---|---|---|
| **Warmth** | Rubbing. Fades over time. | Purr, a warm glow |
| **Scramble** | Tap streaks that go too far (see the tap rules) | Splurting sound, a sloshing wobble |
| **Turns** | Any turning of the egg, measured from its physics, in half-turns | Straw rustle, the egg settling |
| **Rolled up / right** | The net direction of roll strokes on screen, in screen heights: up minus down, right minus left | A faint tint creeping into the shell |
| **Rolled far** | All the roll strokes on screen, every way, added up, in screen heights | Nothing |
| **Care** | Each separate period of good warmth | The egg stirs, then shakes |

#### Warmth and rubbing

- Each change of direction while rubbing adds `warmth.perReversal`, so one typical rub adds about
  0.3. Warmth fades by `warmth.decayPerSec`.
- **Care:** a rub counts as a warm period if warmth ends up in the good range
  (`warmth.goodMin`–`warmth.cookStart`) and at least `care.minGapSec` has passed since the last
  counted warm period.
  - Before any care, once: `egg.firstShakeSec` after the egg is revealed, it gives a **little
    shake by itself**, rocking to and fro `egg.firstShakeRocks` times (`egg.firstShakeRockSec`
    apart) with a soft knock and a rustle of the straw; no crack. Something's in there. (Not if
    it's already stirring.)
  - Care 1: the egg starts to stir: a small jolt every `egg.stirEverySec`.
  - Care 2: the egg shakes as the creature inside moves, every `egg.shakeEverySec`.
- Care is checked when a rub ends, so one long rub that goes past `warmth.cookStart` doesn't count.
- **Cooking:** from `warmth.cookStart` there's a frying crackle, and the time spent cooking adds to
  Mania. From `warmth.cookHard` the crackle gets much louder.
- **Cooking shows:** smoke rises from the egg, and it browns. The browning stays: it's the tell
  that the creature will be more manic.
- **Smouldering (a last warning):** from `warmth.smoulder` the straw under the egg smoulders:
  thick dark smoke rolls up from round it, sparks fly, the shell glows red and ticks and pops
  in the heat. Leave it and it cools back down; rub on and it catches.
- **Fire (fail):** if warmth reaches `warmth.fire`, the straw catches fire. Flames spread outward
  from the egg across the straw over `fail.burnSpreadSec`, the tufts shrivel, the straw and the egg
  char black, the charred egg splits open on a few blackened little bones (a beaked skull and
  some long bones), and the fire dies down. Then Bosch returns (5.8).

In the intended rhythm (rub once, wait, rub again), warmth never reaches the cooking range. Rubbing
three or four times in a row starts cooking, rubbing on past that makes it smoulder, and one more
rub starts the fire.

#### Taps and the tap streak

Taps on the egg are grouped into streaks:

- Each tap resets a **10-second cooldown**. A streak ends when the cooldown runs out with no new
  tap, and the result depends on how many taps the streak had:

| Taps in streak | Result |
|---|---|
| 1 | Good for development: Wit +`tap.goodWit` **(proposal for what "good" means)** |
| 2–3 | Same as 1; the extra taps do no harm |
| 4–6 | Harmful: Scramble +1 (splurting sound) |
| 7–9 | Very harmful: Scramble +2 (louder splurt, the egg sloshes) |
| 10 | Fatal at the 10th tap: the egg breaks |

- Every tap makes a tapping sound and jostles the egg.
- **Pieces of shell** (from breaking, hatching or burning) are loose physics objects: strokes nudge
  them, and each tap chips one smaller (by `shell.shrinkPerTap`) until it crumbles to dust.
- At the 4th tap of a streak there's a splurting sound and the egg sloshes. At the 7th the splurt
  is louder, the shell cracks audibly and hairline cracks stay on it.
- **Breaking (fail):** at the 10th tap the shell splits into pieces. Inside is a dead, unborn
  creature lying in a spreading puddle of bloody yolk. The creature is a soft physics body: a
  poke squishes it and makes it jolt with a squelch, and strokes nudge it through the straw. After
  `fetus.pokesToPop` pokes it bursts, spraying red and white goo and leaving a deflated skin.
  After `fail.breakToDeathSec`, Bosch returns (5.8).
- **Scramble at hatching:** a little scramble gives a malformed, derpy creature. At
  `scramble.stillborn` or more, the egg hatches into a stillborn mess (fail).

#### Hatching

- Hatching time = `hatch.baseSec` − `hatch.secPerCare` × Care, but never below `hatch.minSec`.
  The timer starts when the lid opens. It always hatches after about a minute (55–65 s), warmed
  or not, unless it's overheated or tapped to pieces: warming is optional, but it shapes the
  beest (Vigour, 5.4).
- Ideal play: rub, roll, wait ~30 s, rub, wait ~30 s, and it hatches at about a minute.
- From the moment hatching starts, taps and rubs no longer shape the egg (a tap streak still
  running is counted as finished).
- **How it hatches:**
  1. A little crack, and the egg shakes. Hairline cracks appear.
  2. A pause of `hatch.pauseSec`.
  3. A louder crack, and a piece of shell falls off the top, leaving a jagged hole with something
     pale glinting inside. The egg twitches now and then.
  4. The player taps the egg `hatch.tapsToOpen` times to break it open: each tap cracks it
     further. If nobody taps, the creature breaks out by itself after `hatch.selfOpenSec`.
  5. The shell falls away in pieces and the beest stands in the straw.

### 5.4 Traits at hatching

Traits are numbers from 0 to 1. They decide how the creature looks and moves, and they stay with it
for the rest of the session, through evolution as well.

| Trait | Comes from | 0 → 1 |
|---|---|---|
| **Vigour** | Care | Care 0 (never warmed): **cold**: pale, grey-blue and bloodless, sickly, shivering, with thin cold peeps. Care 1: sickly, with a little cough. Care 2 or more: healthy. |
| **Mania** | Time spent cooking, rubs beyond the good range | Calm → self-destructively manic |
| **Wit** | Good tap streaks raise it; Scramble lowers it | No sense of self-preservation → clever |
| **Symmetry** | Turns ≥ 1 needed; Scramble lowers it | Lopsided and malformed → well formed |
| **Balance** | Too many Turns lowers it | Always stumbling → steady |
| **Fireproof** | The egg heated until it smouldered (`warmth.smoulder`), and not burned | Fire can't kill it (5.5, fire in the straw) |

- If the egg is never rolled (less than one half-turn), the creature comes out lopsided.
- If it is rolled too much (Turns over `turns.tooMany`), Balance drops in proportion to the excess.
- Mania comes from `traits.maniaPerCookSec` per second spent cooking, plus
  `traits.maniaPerHotRub` for each rub that ended in the cooking range.
- A cooked egg also gives a browner beest (`traits.cookedPerCookSec`).
- **Colour from rolling:** rolling the egg up makes the beest lighter, down darker; right makes
  it bluer, left redder. The full shift takes `traits.colourPerScreen` screen heights of net
  rolling in that direction. Rolling also counts toward Turns, so a strongly coloured beest
  risks poor balance. The colours are Bosch's (the Garden of Earthly Delights), each way through a
  middle colour (over the first half) to an extreme (at the full shift):
  - up: through a pale warm grey, to **ivory white**;
  - down: through a dark warm grey, to **jet black** (greys with a touch of yellow, a little
    cooler than they look, as the box's amber light warms them);
  - right: to **blue**, which blue by how light it is: a **robin's eggshell** rolled up, **lapis**
    (ultramarine) level, a **deep navy** rolled down; well on the way by halfway, not through a
    grey (the blues are a little purer and more violet than they look, against the box's amber
    light, which greys them);
  - left: through the Garden's rose flesh-pink, to **crimson** (madder).
  Both at once: the hue lightened or darkened to suit (a robin's egg, a navy, an oxblood; a dark
  red or blue is darker than its plain colour, never lighter).
- **Its two ends:** the egg is plainly egg-shaped, a round **big end** and a drawn-out **pointed
  end**, so they can be told apart.
- **Standing on end:** the egg stands on end when it's within `egg.standTilt` of upright and
  still (under `egg.standStill`). Tipped nearly onto an end, and not being rolled or spinning hard
  (under `egg.holdSpin`; a stroke's roll lets go of it as soon as the finger stops), the straw holds it up and rights it (`egg.holdRate`): onto its big end
  readily (within `egg.holdBigTilt`), onto its point only just (within `egg.holdPointTilt`: a
  balancing act). A stroke rolls it off again.
- **Human feet from its big end:** stood on its **big end** for `egg.feetShare` or more of all
  its time as an egg (all told, by the time it hatches), the beest hatches on **human legs**
  instead of a bird's: pale, plump-thighed, with knees, calves and flat feet with toes, whatever
  colour the rest of it is. They stay through its changes (only longer when it stands upright).
- **Human forearms from its point:** balanced on its **pointed end** for `egg.armsShare` or more
  of its time as an egg, it hatches with **stubby human forearms** where its wings would be:
  short, pale, pudgy arms bent at the elbow, with little five-fingered hands, fluttering as its
  wings would. Both can come together. They stay as long as the wing-stubs would: a later form
  that grows real wings, forelegs or arms in their place replaces them.
- **Beak from rolling about:** the more the egg is rolled, every way added up (Rolled far), the
  longer the beak: from `traits.beakScale` [0] never rolled to [1] at `traits.beakPerScreen` screen
  heights.
- **Neck from turning:** the more it's turned over, the longer its neck: never a half-turn, a
  stubby one (`traits.neckShort` its length, the head down on its shoulders); from one half-turn,
  growing, up to `traits.neckLong` longer at `turns.tooMany` half-turns (where its balance starts
  to suffer). The head rides up the neck.
- **Stillborn (fail):** Scramble at `scramble.stillborn` or more. The shell opens on a misshapen,
  unmoving creature in a puddle of yolk. Bosch returns after `fail.breakToDeathSec`.
- **Too weak (fail):** the beest can't stand: it lies on its side, trembling and peeping
  faintly, and dies after `beest.weakDieSec`. (The egg no longer makes one: a neglected egg
  hatches a cold beest instead. It's still in the debug presets.)

#### How traits show

| Trait | Look | Behaviour |
|---|---|---|
| **Vigour** low (sickly) | Pale, greenish skin | Head hangs; slower, lower, rarer hops; a small wet cough every `beest.coughEverySec` |
| **Mania** high | Flushed skin, wide eyes with pinprick pupils | Restless: quick, frequent, bigger hops, jittering, fast head movements. Very manic (over 0.75): throws itself at the walls and batters its head against them |
| **Wit** low (derpy) | Wandering, mismatched pupils, heavy lids, vacant head tilt | Hops in any direction, walls included, and bonks into them; slow blinks |
| **Wit** high (clever) | Steady eyes | Turns away from walls; often stops to look up at the player |
| **Symmetry** low (lopsided, malformed) | One bulging eye and one small one, a shrivelled wing stub, a crooked drooping beak, a skewed body, a twisted tail, one short leg | Leans to its short side and limps |
| **Balance** low | | Sways constantly; on landing it may topple onto its side (chance up to `beest.fallChance`), kick, and get up again |
| **Cooked** | Browned skin | |
| **Spots** (blood dabbed on the egg) | Dark red-brown spots over its body and head, more for more dabs (full at `traits.dabsForFullSpots`) | |
| **Lightness** (rolled up/down) | Paler or darker skin, out to pure white or jet black | |
| **Hue** (rolled right/left) | Bluer or redder skin, out to aquarium blue or crimson | |
| **Beak** (rolled far) | A shorter or longer beak | |
| **Neck** (half-turns) | A stubby neck, or a long one, the head held higher | |

### 5.5 The hatchling

**The first beest:** a small, naked, bird-headed imp, after the bird-headed hybrids in Bosch's
*Garden of Earthly Delights*. A long dark beak, round staring eyes, a plump bare pinkish body,
thin legs with bird feet, stubby featherless wings and a little pointed tail. It can grow into
something much larger; the bird-headed monster on the throne in the Hell panel is the obvious
direction for its evolutions.

**Its face** is what you read it by, so it's a little finer than the rest:
- The beak is broad at its root and grows out of the face. At the corners of its mouth are soft,
  pale gape flanges, like a nestling's, which stretch as it opens. Open, its mouth is a bright
  red gape (palate and tongue); shut, the beak's edges meet clean.
- Its eyes sit a little forward of sideways, so it can look at you. Each has a dark round pupil
  with a glint of light high on it, and an upper lid of skin.
- **Where it looks:** at you while you hold, rub or startle it, or while it whimpers; down at
  its food as it eats; where it's hopping. Otherwise it glances about, holding each look a
  moment (shorter when manic), now and then at you. The pupils turn smoothly, never darting
  every frame; a witless one's are slower.
- **Pupils:** wide when content or pleading (hungry, whimpering), pinpricks when startled.
- **Lids:** they blink, droop when it's rubbed, sit heavy on a witless one and pull back wide when
  startled. With its mood they slant: lower at the inner corner when angry (its temper, or a
  tyrant), at the outer corner when pleading.
- Teeth on a beastly snout sit just inside the beak's edges, the upper from the beak and the
  lower in the jaw, so they show when it opens and move with it. Tusks grow from the lower jaw,
  up beside the beak.

Its look and movement vary with its traits (see "How traits show" in 5.4).

- Just out of the egg it trembles for `beest.wobbleSec`, then hops and pecks about the nest like
  a newborn bird, shoving straw aside. How it hops, limps or stumbles depends on its traits.
- **Handling it:**
  - **Tap: a poke, a prod.** It startles (a squawk, wide eyes, a hop back), and it's crosser.
  - **Double-tap: up close** (below). The first tap of the two doesn't count as a poke.
  - **Stroke it gently: petting, up close only.** Up close, a slow stroke along it (one way, or
    back and forth) is petting, never a shove: it doesn't move it. It leans into the finger, eyes
    half shut, and purrs affectionately (every `handle.purrEverySec` while it's petted), with now
    and then a chirp. Every bit of the stroke soothes it (`handle.soothePerPx` a px); a gentle
    rub soothes it too. **Happy, it sways:** petting fills it with happiness
    (`handle.blissPerPx` a px of stroke, `handle.blissPerRub` a turn of a rub), and it sways
    slowly from side to side (`handle.swayPerSec` sways a second, rolling `handle.swayRoll` each
    way), its head tilting against the sway a beat behind, its tail wagging lazily; the
    happiness fades over `handle.blissSec`, so it sways on a little after the hand's gone. (A
    weak beest barely sways. A vain one washed with the sponge sways the same.) No hearts or
    other signs: only the animation and its purr. In the pulled-back view a slow stroke only
    makes it look round at you. **Up close, a hand held still on it** (press and hold) rests on
    it: that's petting too, steady (as a stroke of `handle.restPxPerSec` a second), for as long
    as it rests there; move the finger and it's a stroke from there. Touched up close, it leans
    into the finger at once. Up close it's never picked up.
  - **Gentle unless plainly not.** Any stroke along it is petting (or, out in the world, a
    look) unless it's deliberately violent: a quick little flick, or a brisk stroke, is still
    gentle.
  - **Swipe it swiftly: knocked down.** Only a stroke fast (`handle.swipePxPerSec`) for a good
    stretch of it (`handle.swipeMinPx`, a deliberate swipe right across it) bowls it
    over onto its side, away from the swipe, shoved `handle.swatShove` along it, with a squawk
    and a puff of dust. It lies kicking `handle.swatFallTimes` as long as after a bad landing,
    and it's crosser (`handle.perSwat`). The rest of that swipe does nothing more.
  - **Press and hold: picked up.** Held still for `input.holdMs`, it's lifted
    (`handle.liftHeight`) and follows the finger, over the walls if need be, legs dangling, with
    the pick-up's "tup". It **wriggles** in the hand, twisting and rolling (`handle.wriggle`,
    `handle.wrigglePerSec`): a little just hanging there (`handle.wriggleHeld`), more as it's
    carried about (fully at `handle.wriggleDragPx`), harder still if it's cross; a content one
    otherwise hangs quiet; a cross one kicks and squawks. Anything clinging to it lets go, and
    in your hand the dark can't take it. Let go, it drops to the ground on its feet. Flicked as
    it's let go, it's thrown (`handle.throwPerPx` m/s a px/s, up to `handle.throwMax`, up at
    `handle.throwUp`): it lands in a heap, knocked down, and it's crosser (`handle.perThrow`).
    It can't be picked up while it's weak, dying, changing, or in the dark's hands, nor up close.

#### Up close

- **Double-tap the beest** and the view comes down close to it, in along the line it was seen
  along (so the box's walls are never in the way), `closeup.distance` of its own half-height from
  its middle, a little less steeply (`closeup.tipDown`), at `closeup.fov`, aimed `closeup.lookBelow`
  below its middle so that it sits in the upper part of the view, with room round it, clear of
  the bag along the bottom. It stops what it's doing and stays put, facing you; the world goes on
  meanwhile.
- **Up close is where it's cared for:**
  - **Petting** (stroking and rubbing) works only here (handling, above).
  - **Feeding:** the bag comes up open (5.7d), its contents in a strip along the bottom. Drag a food
    out of it to the beest and let go: **anywhere on it, or a little round it**
    (`closeup.bodyPad`), or near its beak (`closeup.mouthReach`), is offering it (a skull only
    right at its beak, `closeup.skullReach`: let go elsewhere, it's a skeleton to play with). **As the food
    comes near, before it's let go, it shows what it'll do:** it'll eat it: it looks to it and
    gapes, begging, with a cheep; it won't: it turns its beak away (picky, with a sniff). Let go
    there: if it'll eat it, it does;
    if it's its favourite group (below), gladly, with a bounce and a chirp. If it won't, the food
    goes back into the bag and it shows why: **full** (it turns its beak away and shakes its head,
    with a closed-mouthed, falling "mm-mm"),
    **picky** (a sniff, a recoil, a spitting "pthh"), or **sick** (poisoned: a gurgle; it'll take
    only medicine). Something that isn't food (a bell, a shovel) gets a puzzled sniff. Still
    chewing the last, it gulps that down (a smack) and takes this one. Let go anywhere else, the
    food goes back into the bag.
  - **Feeding from a bleeding finger:** with the finger bleeding (pricked on the lock's spike,
    in the world or in the bag), press and hold on it: it licks the blood from your finger, a
    lick every `blood.lickEverySec`, each `blood.lickAmount` of a blood meal (and using up
    `blood.lickStanchSec` of the bleeding), until the finger is lifted or stops bleeding, or it's
    had its fill. Four licks count as a meal of blood. If it won't take blood (full, picky, sick)
    it turns away as from any food, and it isn't picked up either way.
  - **Seeing to it:** its scratches, the dirt on it and a poisoned green tinge are plain up close.
  - **Washing it:** with a sponge from the bag, rubbed over it (the sponge, below).
- **The mirror up close:** drag the mirror out of the bag and let go anywhere (or just tap it in
  the bag): it's propped up
  beside it (across the view from it, a little behind, on the side with more room and never past
  a wall), standing on its handle and leaning back a little, its glass turned toward it and a
  little toward you. It looks into it as into the mirror lying in the world (the mirror, 5.5):
  the same staring, posing, preening and growing vain, so long as it isn't hungry (hungry, it
  turns to look at it for `closeup.mirrorGlanceSec`, then goes back to begging). Tap the
  mirror and it goes back into the bag (as it does when you look up again). (The mirror goes into
  the bag like anything else that can be kept: press and hold it out in the world, carry it to
  the bag and let go.)
- **A skeleton to play with:** drag a skull out of the bag and let go anywhere but at its beak
  (there it's food): the skull is spent, and a little skeleton claws up out of the ground beside it
  (where the mirror would stand; the mirror goes back in the bag), `closeup.play.size` of its
  half-heights tall (no bigger than a skeleton), rising over `closeup.play.riseSec`. It plays
  with it for `closeup.play.sec`, then the skeleton falls to dust. How it plays is its own nature,
  the first of these that fits:

  | It plays | When | What happens |
  |---|---|---|
  | **Dancing** | It has learned to dance (the minstrel, 5d: `minstrel.dancesFrom`) | The skeleton rattles out a beat on its ribs (`closeup.play.beatsPerSec`) and the beest dances to it, turning this way and that |
  | **Singing** | It sings (evolved a singer, or has the heavenly choir) | It sings to the skeleton, which sways, rapt, arms raised |
  | **Fighting** | It's fierce (as when it goes after cherubs: `temper.fierceAbove`, or a bestial or fighting form not docile) | It goes for it: up to it, pecking and snapping, the skeleton reeling, till `closeup.play.blowsToBreak` blows knock it to pieces |
  | **Cowering** | It's cold, poisoned, or hurt `closeup.play.cowerInjury` or worse | It shrinks back from it, trembling and leaning away, whimpering, as the skeleton creeps nearer, claws up |
  | **Ignoring** | It's vain (`closeup.play.vainFrom`) | It turns its back and preens; the skeleton capers about for its notice, then droops |
  | **Teasing** | It's manic (`closeup.play.teaseMania`) or a little cross (`closeup.play.teaseTemper`) | In, a nip at its shins, and off again with a bounce; the skeleton gives chase, and gives up |
  | **Curious** | Otherwise | In for a closer look: it sniffs it over, tilts its head, gives it a little tap |

  Its doings at play come every `closeup.play.actEverySec`. A game it liked leaves it
  `closeup.play.soothes` more content; a fright (cowering), that much crosser; ignoring, nothing.
  Tap the skeleton and it jumps and rattles. Another skull, or the mirror, while it plays: a huff.
- **The ball up close:** drag the ball out of the bag and let go anywhere: it's tossed out beside
  it, rolling a little across in front of it (`closeup.ball.toss`), and the view draws back to
  take in both (as with the mirror). A game, while it's within `closeup.ball.reach` of it:
  **nudge** the ball (a stroke over it) and it rolls, **tap** it and it hops; press and hold to
  pick it up (it goes back in the bag like anything). Every `closeup.ball.actEverySec` the beest
  has a go, after its own state:
  - **Content** (not hungry, not sick, not vicious): it **chases** it, hopping after it
    (`closeup.ball.hop` at a go), and knocks it on with its beak (`closeup.ball.push`), chirping:
    each knock makes it more content (`ball.soothes`) and happier (`closeup.ball.bliss`: it sways,
    as when petted).
  - **Hungry, or sick** (poisoned): it **pays it no mind**.
  - **Vicious** (as when it would fight a skeleton: fierce, or a bestial form not docile): it
    **goes for it**, snapping, and knocks it flying (`closeup.ball.savage`). The ball's too tough
    for it, and it huffs, cross; but **full-grown** (its third change), `closeup.ball.blowsToBreak`
    blows **burst it**: the leather splits with a crack, and out falls the **rat** that was
    inside, dead, on its back: food (`food.rat`, mammal traits), as the pet's body is.
  Rolled off out of reach, the game's over: the ball lies where it is. Looking up leaves it there
  too.
- **With the mirror or a skeleton beside it,** the view draws back to take in both, as if the two
  of them were one thing as big as the span of them (across the view and up it), aimed
  `closeup.pairLookBelow` (rather than `closeup.lookBelow`) below their middle; if the box's walls
  would come between, it looks from higher up.
- **Out in the world, what comes after it holds still** while it's seen to up close: skeletons
  (their coming too), flies, cherubs, roaches, lizards, hares, cats, hounds, frogs, the unicorn,
  the bell-ringing hand, the reaper, the cow and the guards, and the naked folk. The rest of the
  world (fire, the light, water, the minstrel, growing things) goes on.
- **Tap anywhere** but on it or the bag to look up again. It also ends by itself if it's picked up,
  grabbed, taken, or starts to evolve. Poking it up close is still a poke; press and hold rests a
  hand on it (petting): it isn't picked up up close.

#### Food groups and a picky beest

Every food belongs to a group (`src/sim/diet.js`):

| Group | Foods |
|---|---|
| **Plant** | Straw, flower, mushroom, toadstool, wheat, bread |
| **Flesh and blood** | Blood, fly, moth, roach, beetle, lizard, fish, cherub, flesh, milk |
| **Bone and iron** | Shell, bone, skull, cog, sword |
| **Muck** | Poop |
| **Stew** | Stew (always taken) |
| **Medicine** | Healcap (always taken, full or not, sick or not) |
| **Treat** | Red fruit: apple, strawberry, cherries (always taken, full or not, picky or not; not sick) |

- Once it has eaten `diet.pickyAfterMeals` meals of plant, flesh and bone, the group it has
  eaten most of is its favourite. Past `diet.pickyShare` of those meals it's **picky**: it refuses
  any group it has hardly eaten (under `diet.refuseBelow` of its meals) and muck. Past
  `diet.devotedShare` it's **devoted**: nothing but its favourite (and stew, and medicine). So a
  beest raised on blood won't touch straw.
- Very nearly starving (`diet.desperateAt` of the way to `hunger.starveSec`) it takes anything.
- It eats its favourite gladly (a bounce and a chirp after).
- **Red fruit is a treat:** apples, the Garden's giant strawberries and pairs of cherries (5.6e).
  Any beest takes one gladly (a bounce and a chirp after), whatever it has grown picky or devoted
  to, and full or not: only a poisoned beest turns one down (it wants medicine). Held out to it
  out in the world, it takes it at once, hungry or not (other food only once it's very hungry).
  A treat fills it (`food.apple`, `food.strawberry`, `food.cherries`) and is a meal (a dropping),
  but counts toward no group (it makes no beest picky) and toward no diet it evolves by. An apple
  is eaten in bites and leaves a core (5.7c); a strawberry or cherries go down whole. Up close
  (from the bag) it's fed like any food.

#### The sponge (a secret)

- **Two plucked mushrooms** (`sponge.mushrooms`; any kind: mushroom, toadstool or healcap) left
  lying together in a heap, each within `sponge.heapReach` of the middle of them and lying still (under
  `sponge.stillBelow`), for `sponge.squashSec`, squash together into a **sponge**: a squelch, a
  puff of spores, and a lumpy, pale ochre pad, pocked with dark pores, bounces up where they lay.
  Nothing hints at it.
- The sponge is a loose thing (tap it: a squelch and a hop; drag it; nudge it) and **goes in the
  bag**. It isn't food.
- **Washing it, up close:** drag the sponge out of the bag and rub it over the beest. Each px of
  rubbing takes `sponge.cleansPerPx` of its dirt off (the muck spots going one by one, with a
  squelch), and every `sponge.pxPerSmear` px a smear of blood off it; suds rise as it's rubbed
  (`sponge.sudsPerPx` a px). Let go and the sponge goes back in the bag. Dirt counts against its
  health when it evolves, so this matters.
- A **vain** beest (`closeup.play.vainFrom`) loves it: it leans into it and purrs, soothed
  `sponge.soothesVainPerPx` a px. Any other squirms and peeps, but holds still for it.

#### The secret seed

- Once the box is flattened (all four walls down), a seed is hidden at a random spot on the
  floor of the box, under the straw.
- To find it: clear the straw tufts away (none within `seed.clearRadius`) and rub the bare floor.
  Within `seed.hintRadius` of the seed, rubbing makes a faint glint; right on it
  (`seed.findRadius`), `seed.rubsToFind` changes of direction turn it up. It pops out of the
  boards with a chime and a little burst of light.
- The seed can be nudged and picked up. Dropped (or nudged) onto a poop (within
  `seed.plantReach`), it takes root: the poop is stuck in place from then on and is no longer
  food.
- It grows in game time: a seedling with two leaves after `plant.seedlingSec`, and after
  `plant.flowerSec` a strange flower in the manner of the Garden of Earthly Delights: a swollen
  pink pod on a tall stem, split into spiky petals round a glossy red-black heart, slowly
  turning.
- Press and hold the flower to pluck it, and feed it to the beest (a hungry beest will also go
  after it on its own). A flower is a little food (plant), and the beest will gain a new trait
  when it evolves (5.7). For now the game records that it has eaten one.

#### The bleeding finger

- Pricking a finger on the lock's blade makes it bleed for up to `blood.bleedSec`. While it
  bleeds, everything you press on gets a little smear of blood where you touched it: straw, the
  box, the egg, the beest.
- **Pooling blood:** while the finger bleeds, press and hold it on wood lying flat (the box
  floor, a fallen wall, the lid lying down) or on the ground: drops fall and a pool of blood
  spreads under it, to full size (`blood.poolRadius`) after `blood.poolGrowSec`. It uses up the
  bleeding as it goes (a full pool, `blood.poolStanchSec` of it) and stops spreading when the
  bleeding stops. Lift the finger and the pool is left: `blood.poolAmount` of a blood meal at
  full size, less for a smaller one. A hungry beest within `food.seekRange` goes to it and laps
  it up, head down, slurping, as it shrinks away; one whose beak is already beside it drinks if
  it has room. Only `blood.maxPools` stay; the oldest soaks away. (A tap by its beak no longer
  feeds it: too little to see.)

#### Flies

- **Swatting:** a fly has a target of `flies.tapRadius` round it and wins over what's behind it;
  a tap within `flies.nearMiss` of one on screen still counts. The first tap scares it off; the
  second kills it (one is enough while it's biting the beest).
- A poop left lying for `poop.fliesAfterSec` draws flies out of the dark: one every
  `poop.fliesEverySec`, up to `poop.maxFliesPerPoop` each. They buzz round it, and the drone gets
  louder the more there are.
- With `flies.tooMany` or more about, or once the beest is dirty (`flies.dirtyBeestDraws`), up to
  `flies.maxBiters` of them go for the beest. Each bite (every `flies.biteEverySec`) makes it yelp
  and raises a red welt on its skin; it gets sicklier (`flies.vigourPerBite`, `flies.gutPerBite`),
  and its skin turns greener as its vigour drops.
- Tap a fly and it zips off for `flies.scaredSec`, then comes back. Tap it again and it drops
  dead, legs up: a dead fly can be picked up and fed to the beest.
- Flies whose poop is gone or eaten drift off into the dark.
- **The frog:** with `frog.summonAt` flies about, a small warty frog hops in out of the dark
  (toward the front or the sides) to eat them, after the toads Bosch sets squatting in his
  marshes and hells: squat and broad, mud-brown and olive, warts all over, a wide lipped gape,
  bulging gold eyes with black slits, folded hind legs, a pale throat that swells as it breathes
  and balloons as it croaks.
  - It sits and watches, and every `frog.catchEverySec` snatches a fly (lower than
    `frog.reachHeight`, within `frog.tongueReach` of its mouth) with a long pink tongue,
    stuck fast the moment it's aimed at, reeled in and gulped. Flies out of reach, it hops after
    (`frog.hopDistance` a hop, every `frog.hopEverySec`).
  - **It grows:** it comes small (`frog.smallSize`), its tongue's reach and its hops scaled to
    it. Every `frog.growEveryFlies` flies it eats, it swells a little bigger, croaking, a step
    of the way to its full size (`frog.size`), which it reaches at `frog.grownAtFlies` (a hundred:
    it's a long while coming).
  - **Full grown, it gets up on two legs** and out comes **a little blunderbuss** (a dark wooden
    stock, a brass barrel flaring to a bell mouth): it stands upright on its hind legs from then
    on (hopping on them), the gun shouldered, muzzle up by its head. It **shoots flies** now
    instead of using its tongue: one within `frog.gun.reach` and lower than `frog.gun.height`
    (scaled to its size), every `frog.gun.everySec`: a click as it brings the gun down, it turns
    and draws a bead on it for `frog.gun.aimSec`, then a bang, a flash and a cloud of smoke out
    of the bell, a kick, and the fly drops dead out of the air (to be picked up and eaten).
    Every fly it shoots puts **`frog.gun.coins` gold coin into the purse**, quietly (a clink, the
    counter springs). Now and then a shot is a **nice shot**, a bonus like a critical hit: once
    `frog.gun.niceGapSec` has gone by since the last one, each shot has `frog.gun.niceChance` of
    being one (so no more than two or three a minute). Then **"NICE SHOT!"** pops up where the fly
    was, a little arcade caption in a chunky pixel font (bright yellow, black outline, a smaller
    "+3 GOLD" under it) with a rising run of square-wave blips, and `frog.gun.niceCoins` gold
    coins go into the purse instead. It hops after flies only when they're out of its shot.
  - **Grown, it goes for cherubs too** (small, it can't), still with its tongue: a low cherub in reach gets the tongue,
    caught `frog.cherubChance` of the time (it bursts; the frog's kills don't count toward a
    hound of Hell), otherwise startled off. With no flies about, it hops after a low cherub now
    and then.
  - **It takes the veil:** after `frog.evolveAfterCherubs` cherubs, in a puff of dark smoke and
    two tolls of a little bell, it comes out in a nun's habit, after the pig in a nun's veil in
    the bottom right corner of the Hell panel of Bosch's Garden: a black veil over the back of
    its head and falling down its back, a white band across its brow, a stiff white wimple
    framing its wide face and gathered under its chin, wooden beads round its neck. It's bigger
    still (`frog.nunSize`) and seldom misses a cherub (`frog.nunCherubChance`). It keeps standing
    and keeps its blunderbuss.
  - Poked, it croaks and hops aside; `frog.tapsToShoo` quick pokes (within `frog.tapWindowSec`)
    and it hops off into the dark. With no flies about for `frog.leaveAfterSec`, it leaves. It
    comes back when the flies do, as it was (small and however far grown, grown and armed, or
    veiled).
  - **It moves into the fountain:** once the Fountain of Life has risen (5.6), the frog hops
    over to it (a hop every `frog.fountainHopEverySec`) and in with a splash, and lives in its
    pool, sat low in the water (`frog.fountainSink`), legs paddling, ripples spreading round it.
    Every `frog.fountainPaddleSec` or so it hops to another bit of the pool (toward a fly in it,
    if there is one); it never sits in the fountain's rock. It snatches flies and cherubs in
    reach as before, but doesn't leave for want of flies. Poked, it hops elsewhere in the pool;
    shooed off, it comes back with the flies and goes straight back in.

#### The dark

- Only a pool of warm light around the box (radius `dark.lightRadius`) is safe. Beyond it is
  darkness, lit only by faint cold moonlight.
- **The light spreads as the beest grows:** each evolution widens the pool of light (and the
  dusk past it, the shadow hands' edge, and the play space's invisible walls) by
  `dark.growPerEvolution` of its first size, spreading out over `dark.growSec`, and the yard view
  pulls back by `dark.zoomPerEvolution`. The third evolution (the adult) opens it all up by
  `dark.growThird` again (half as wide again as it was), the yard view pulling back to match,
  though never past `dark.maxZoom` of its first distance (for anything: evolutions, a candle
  out), so the low-res picture can still be made out; past that, the player moves the view or
  pinches out (5.5, moving the view).
  Anything hidden in the dark (the mirror) that the spreading light reaches comes to light, as
  under a candle.
- While the walls stand the beest can't get out. Once a wall is down it can wander off that side.
  A clever beest turns back before the dark; a witless or manic one doesn't.
- **The dark isn't quite black:** past the edge of the light the ground has a dim dusk of its
  own, so the shadow hands, which are pure black, show against it.
- **A warning at the edge:** the hands are menacing because they're seldom seen. Only when it's
  out of the box and right at the edge of the light (within `dark.warnDist`), or hopping out past
  it into the dark, does a big black hand (`dark.lurkSize`) rise slowly out of the ground where
  it's heading, well out on the margins (`dark.lurkPastEdge` past the edge, never in the light),
  fingers curling as if feeling for it; nearer still, a second, a little further out. There's a
  faint stir out in the dark, and the beest trembles. Back toward the box, they sink away, and
  then they rest `dark.lurkRestSec` before they'll rise for it again: only hopping out into the
  dark (death close) brings them back sooner.
- In the dark, shadowy hands rise from the ground around it, curling as they come. If it gets
  back to the light (on its own, or carried there) they sink away again.
- With the hands rising round it (after `dark.fleeAfterSec` in the dark), any beest, clever or
  not, scrambles back toward the light, squawking; the player can pick it up and carry it back.
- After `dark.graceSec` in the dark the hands close and drag it away into the darkness. Its cry
  is heard off screen, echoing, then a crunch (fail: taken by the dark).
- Once a wall is down the camera pulls back to show the dark around the box.
- **The lure:** `lure.firstAfterSec` after hatching, and then every `lure.cooldownSec` after
  the last one goes, a hand rises out of the dark `lure.pastEdge` past the edge of the light (in
  view, inside the play space, never behind the box), holding up a little bronze bell. Once a
  wall is down and the beest is idle, it rings it every `lure.ringEverySec`, the wrist shaking
  and the bell glinting, for `lure.ringSec`. Like the player's bell, it calls the beest: each
  ring draws it (chance `lure.heedChance`, up to `lure.contentResists` less for a content
  beest), and it heads out toward it, into the dark, entranced: it doesn't scramble back from
  the rising hands. Within `lure.grabReach` of the hand, out in the dark, it's taken (as by
  the dark). To save it:
  - **tap the hand**: it sinks away;
  - **ring your own bell**: the lure is drowned out, the hand sinks, and the beest comes to
    your bell instead;
  - **bring a candle** (or a torch): its light drives the hand off;
  - or pick the beest up and carry it back into the light.
- **Temper: rubbed and poked.** The hatched beest keeps a hidden temper, from −1 (content and
  docile) to +1 (cross and fierce), settling back toward nothing over `temper.settleSec`.
  - **Pet it** (stroke it gently, see "Handling it" above), and it's soothed. A gentle rub
    soothes it too: each back-and-forth (`temper.perRub`). Rubbed back and forth too fast
    (quicker than `temper.roughSec` a turn) it's rough handling: it squawks, and it annoys it a
    little (`temper.perRough`) instead.
  - **Swiped flat or thrown,** it's crosser still (`handle.perSwat`, `handle.perThrow`).
  - **Poke it** (a tap): a squawk and a startled hop, as before, and it annoys it
    (`temper.perPoke`). Cross past `temper.huffAbove`, it nips at the poking finger, and now and
    then snorts a puff of breath (embers, for an ember-skinned beest).
  - **Content:** it wanders less: it rests up to (1 + `temper.calmSlows`) times as long between
    hops, hops shorter, and keeps nearer the middle of the light (`temper.calmStaysNear`). It's
    docile: past `temper.docileBelow`, even a bestial or fighting beest leaves cherubs, lizards
    and roaches alone unless it's hungry, and a second-form beest is slower to strike at
    skeletons and hounds. It's harder to lure into the dark (5.5, the lure).
  - **Cross:** restless, hopping more often; past `temper.fierceAbove` it goes after cherubs,
    lizards and roaches even when fed, and a second-form beest strikes quicker.
- **Hunger:** hunger rises from nothing at hatching and it is hungry after `hunger.firstAfterSec`.
  A hungry beest begs like a nestling every `hunger.begEverySec`: a bout of gaping
  (`hunger.gapeSec`) with its head thrown right back and its body tipped back, its beak flapping
  open and shut (`hunger.gapeFlaps` a second), wings aflutter, a little bounce and two runs of
  quick, high cheeps. It gapes the same way when it's still hungry after a meal. Once it has been
  hungry for half of `hunger.starveSec` the begging turns to a tired gape (`hunger.gapeTired` as
  big, `hunger.gapeFlapsTired` flaps a second) and a small whimper every `hunger.whimperEverySec`. Food
  held out within `hunger.eagerReach` of its beak makes it eager: it turns to it, gapes and
  flutters, cheeps every `hunger.eagerBegEverySec` and hops after it, but it doesn't take it:
  it's fed up close (above). Only once it's **very hungry** (`diet.forageAfter` of the way to
  `hunger.starveSec`, when its begging has turned to whimpers) does it forage: it snatches food
  held to its beak, and goes after food lying within `food.seekRange`, pecking it up when it gets
  there, so long as it's food it'll eat (food groups, above). If it isn't fed within
  `hunger.starveSec` of getting hungry, it dies of starvation (fail: starved). Each meal brings
  hunger down by that food's `hunger` value.
- **Bigger forms last longer between meals:** after each evolution it gets hungry
  `hunger.formSlower` times more slowly, and lasts that many times longer hungry before it
  starves (both `hunger.firstAfterSec` and `hunger.starveSec`, and every share of the latter
  above: begging turning to whimpers, foraging, taking anything): 1× as a hatchling, then 1.75×,
  2.25×, and 2.5× grown, so there's time to explore and plan.
- **Starving, out of sight:** past half its starving time, the arrow to it at the screen's edge
  (5.5d) glows red and pulses.
- **Eating:** feed it up close from the bag (above), or leave it to forage once it's very hungry.
  If it's hungry enough (hunger at least `hunger.fullBelow`) and it'll eat that food, it takes it: what it eats is gone,
  drawn into its beak and gulped down. It chews for `food.chewSec`, with crunching, rustling or
  wet chewing sounds depending on the food, and a lip-smack at the end. Then, if it's no
  longer hungry, it's content: a burp (one time in `food.burpChance`) with its head tossed up,
  or a soft purr for `food.purrSec`, eyes half shut. Still hungry, it cheeps for more.
  Not hungry, it turns its head away and shakes it, with a closed-mouthed "mm-mm".
- **Digestion:** each meal takes `gut.digestSec` to pass through. Meanwhile its belly gurgles
  and jiggles every `gut.gurgleEverySec`. Then it squats, tail up, with a strained little grunt,
  breaks wind (a dry toot from a healthy gut, a wet sputter from a sick one) and leaves a
  dropping behind it, then gives a small sigh of relief (and a chirp, if it's healthy): a firm brown log from a healthy gut, slumping into a runny greenish-brown mess as gut
  health falls below `gut.sicklyBelow`.
- **An evolved gut is slower:** before it evolves every meal comes out as a dropping; after the
  first evolution only every other meal does, after the second about one meal in three
  (`gut.poopsPerMeal`).
- **Poop:** a firm log can be picked up and thrown away. It's easy to grab: it has a generous
  target round it (`poop.grabRadius`) that wins over the straw, and there's no need to hold
  still first: press on it and move. Thrown out past `poop.goneBeyond` (times the light's spread)
  it's gone, with a far-off plop. Tapping it `poop.tapsToSquish` times squishes
  it flat, and then it's stuck. A runny one is stuck from the start: taps only make a little
  splurt.
- **Rolling in it:** if the beest lands in a runny or squished poop it topples into the mess.
  It gets dirty (`dirt.perRoll`, shown as smears of dung on its body), and its vigour and gut
  health drop (`dirt.vigourPerRoll`, `dirt.gutPerRoll`).
- **Gut health and diet** are tracked from the first meal: gut health starts from vigour, each
  real meal settles it a little (`food.gutPerMeal`), and eating poop harms it. The diet tally
  (plant, animal, iron, calcium, and how much poop) will decide its evolution.

#### The dark, felt again (5.5e)

The hands are menacing because they're seldom seen; but the light keeps growing, and the dark
must push back, or it's forgotten:

- **The dark hour:** once the box is open, `night.firstAfterSec` and then every `night.everySec`
  (game time, never in a visit or at the end of the world), the light gutters for
  `night.warnSec` (a flicker, a stir out in the dark), then draws in over `night.closeSec` to
  `night.shrink` of its reach and stays so for `night.hourSec`. A ring of `night.hands` great
  hands (`night.handSize`) rises `night.ringPast` past its edge, fingers curling, creeping in with
  it. Past the drawn-in edge is dark like any dark: the hands rise for the beest, it scrambles
  back, and if it's out there too long it's taken. Keep it near the middle, in a candle's light,
  or in your hand. Then the light comes back as it drew in, and the hands sink. (The play space's
  edges don't move: only the light, and where the dark begins.)
- **Hands that take things:** every `night.snatchEverySec` (`night.snatchInHour` times as often in
  the dark hour), food lying loose (fruit, a mushroom, a bone…; not a ware or a tool) or one of
  the wandering dead, from
  `night.snatchFrom` of the light's reach out to `night.snatchPast` past it (in no candle's light,
  not in the box) is taken: a hand (`night.takeSize`) rises under it, closes on it and pulls it
  down, with a crunch. (Not one of the dead bringing food, nor one at work.)
- **Signs**, quietly, every `night.signEverySec`: **fingers drumming** on the outside of a standing
  wall of the box, fingertips over its rim, tapping; **a hand far out** (`night.beckonPast` past
  the edge, where it can be seen), rising and beckoning with its forefinger, then sinking;
  **nails scraping** along the ground at the edge of the light, a hand dragging its fingers there.

Debug: **dark hour**, **dark sign**, **dark takes**.

#### Light and dark: the candle's reach, and what lies in the dark

- **The play space grows with the light.** A candle set down out toward the edge of the light
  pushes the edges of the play space out round its own light (up to `light.maxReach` from the
  box): the invisible walls that keep loose things in view move out, things can be carried
  further, and the yard view pulls back to take it in (the fog pulls back with it), though only
  as far as `light.frameReach` (and `dark.maxZoom`): past that, it's for the player to move the
  view or pinch out (below). Carry
  the candle out step by step and the space follows. Taken back in, the edges close in again.
- **The world, and moving the view.** The world is three times the lit space: out to
  `world.radius` from the box, mostly dark, with things to find out in it (below). Once a wall of
  the box is down (not before: till the player has found out how to knock one down, the box is
  all there is, and the view stays on it), the view can be moved over it, but only within reach
  of the light:
  - **Drag on the bare ground** (or on anything that takes no drag) and the ground follows the
    finger: the view moves. (Wearing the thimble, a rub on the bare earth still digs for water.)
  - **Carrying something** (a loose thing, or the beest) toward the edge of the screen (past
    `world.edgeAt` of the way out), the view moves that way, faster the nearer the edge
    (`world.edgeSpeed` at it), and what's carried stays under the finger: carry a candle out
    into the dark and the view goes with it.
  - **Held to the light:** where the view looks can go no further than `world.peer` past the
    edge of the light round the box or of any other light (a candle, a dropped torch, a cherub
    garden, the unicorn's glow, an open trapdoor's red glow, a sigil's ball of light), nor past
    `world.radius`. With no light out, you can only peer a little way into the dark; as the
    lights spread, the world opens up. If the light it looked into goes, the view drifts back.
  - **A double tap on the bare ground** brings the view back home.
  - **Pinch** (two fingers; the mouse wheel on a PC) in the yard view: fingers together pull the
    view back, apart bring it in, anywhere between the **close view** (where it starts: as far
    back as the light needs, up to `dark.maxZoom`) and the **wide view**: the whole lit space (as
    far back as the light and a candle out would take it, unlimited), and at least
    `dark.wideMin` times the close view's distance. The world follows the fingers
    (`dark.pinchRate`). It stays where it's left (visits and close-ups come and go). Pulled back
    past the close view, the picture is **rendered finer** to match, up to `render.maxDetail`
    times the usual resolution (in steps of `render.detailStep` px), so things keep about the
    pixels they have close up. Not while a visitor is here or up close.
  - **The beest off the screen:** you can leave it, but in danger (seized by skeletons, in the
    dark, the hands rising for it, or nearly starving) it calls out, a shrill cry every
    `world.callEverySec`, heard from its side of the screen. Not up close, nor while the
    merchant's here: the view stays put then.
- **Braziers:** three wrought-iron fire baskets on splayed legs (`brazier.count`), full of black
  coals, stand out in the dark, spread round the box between `brazier.from` and `brazier.to`
  from it, hidden in shadow (below) till a light falls on them. Bring a **burning torch** (one a
  torchbearer dropped) to one, its head over or beside the coals (within `brazier.lightReach`),
  and it catches with a whoomp and a burst of sparks: the torch is spent, and the brazier burns
  on for good, a fixed light (`brazier.radius`, wider than a candle's) that keeps the hands off,
  pushes the play space out, lets the view go further into the dark, and finds hidden things
  round it. It crackles and spits a spark now and then.
- **The moth-winged demon:** with `moth.lightsFrom` lights or more burning (candles, lit
  braziers, the cherubs' gardens, the unicorn's glow: not a dropped torch, nor the abyss's glow),
  now and then (every `moth.everySec`) a little grotesque demon on broad, mottled moth wings
  (dusty brown, an eyespot on each forewing; a long-beaked bird's head, a pot belly, feathery
  antennae, spindly dangling limbs) comes fluttering out of the dark, drawn to them. For
  `moth.staySec` it flits from light to light, circling each (`moth.perLightSec`), wings beating
  (`moth.beatsPerSec`), shedding a fine dust, with a soft flutter; then it goes off into the
  dark again. It's only to be looked at: tapped, it starts and flutters away.
- **Peacock fan flowers:** with `fanFlower.lightsFrom` lights or more burning (the same lights as
  the moth's), now and then (every `fanFlower.everySec`, up to `fanFlower.max`) one of Bosch's
  peacock fan flowers, after the Garden of Earthly Delights, comes up out in the dark, just past the
  edge of one of those lights' circles (`fanFlower.pastEdge`), in no light, out past the box's,
  `fanFlower.apart` from another. It grows over `fanFlower.growSec`, and only while the lights
  hold: first a plume of feathery red-gold leaves like tongues of flame, then a pale stalk curving
  up out of them, then its head, a cream thistle in a tan calyx over a great dark teal fan speckled
  like a peacock's tail; last, the head's long spines open out like a sunburst (a soft shimmer).
  Once grown it stays, swaying a little on its stalk (`fanFlower.sway`, `fanFlower.swayHz`), its
  fan's speckles and its head glimmering faintly (`fanFlower.glow`), so it shows out in the dark.
  For now it's only to be looked at: nothing eats it, tends it or tramples it.
- **Hidden in shadow:** out in the dark lie things you can't see or touch until a candle's
  light (or a dropped torch's, or a cherub garden's, or the spreading light of an evolution)
  falls on them; then they appear with a soft chime. They're laid out at the start of every
  run:
  - **Gold coins** (`coins.hidden` of them, between `coins.hiddenFrom` and `coins.hiddenTo` from
    the box's middle, spread round it, clear of the mirror): thin old gold coins, a little bent,
    a cross stamped on them in a ring of dots, lying flat; they glint now and then. Tap one and it
    flips up into the air, spinning and glinting, with a clink and a chime, and is gone into the
    purse. **Gold** is the player's money. More ways to come by it are to come.
  - **The purse** is counted in the **top right corner**: a gold coin, face on, turning slowly in
    a little light of its own (`purse.size` times a coin, `purse.fromRight` in from the edge and
    `purse.fromTop` down, clear of the debug button), and to its left how many (×3), in gold. It
    shows only while there's gold in it, and springs a little when a coin comes in or goes out.
    It's put away in the merchant's, the minstrel's, the fruit merchant's and the skins' close-ups
    (they have purses of their own: 5d, 5e).
  - **Drag a coin out of it**, one at a time: touch the corner coin and drag, and a coin comes
    out into the world under the finger, carried, the count one less. It's a little loose thing
    like any other: set down, it drops and rolls; it can be picked up and carried again (press
    and hold); left over an open hole, it falls in; **tapped, it flips up and goes back into the
    purse**. Looking down a hole (5.7d), a coin dragged out of the corner and let go over the
    hole's mouth drops in (a far clink of metal), out of the purse; let go anywhere else, it goes
    back. Every coin that goes down a hole, either way, is counted (for what lives down there).
  - **A hand mirror** (`mirror.hiddenAt` from the box, in a random direction; `mirror.size`
    times a small one, its glass about 12 cm across): round glass in a dark bronze rim set with
    little bosses, a handle. It glints now and then in the light. It can be nudged, tapped,
    picked up and carried. **It reflects:** nothing looking in, the glass lies dark; when the
    beest looks into it, its face looks back up out of the glass, flipped as a mirror flips it,
    small and blocky (`mirror.reflectionPixels` across) like everything else. (Done the PS1 way:
    the glass has a little camera of its own, at the height of the face looking in.) Lying
    within `mirror.stareReach` of the beest (and the beest not hungry), the beest stares into
    it: facing it, with a soft chirp or peep now and then. (Up close, the mirror can be propped
    up beside it from the bag: 5.5, up close.)
    - **Vanity:** it doesn't only stare, it poses, a new pose every `mirror.poseSec`: **gazing**
      (head tilting slowly one way and the other), **turning** this way and that to see its
      profile, **fluffing itself up** (puffed out, wings out a little, a shiver, a chirp),
      **preening** (its head turned right round, pecking at its side), **striking a pose** (three
      quarters on, the near wing raised high, chin up, a chirp). The vainer it is, the more it
      poses and the less it merely gazes. **Dirty, it sulks:** with more than `mirror.sulkDirt`
      of dirt on it (and any vanity), it first turns away from what it sees, head hung, with a
      low peep, growing cross (`mirror.sulkCrosses` a second); then it preens, and preening
      pecks the muck off it (`mirror.preenCleans` a second), the dirt spots going one by one,
      till it's clean. Each second it stares builds its **vanity** (a trait, 0 … 1,
      `mirror.vanityPerSec`; shown in the debug meter). A vain beest: goes looking for the
      mirror (once its vanity's past `mirror.seekFrom`, each time it would hop, a chance of
      `mirror.seekChance` times its vanity that it hops off toward the mirror instead, if the
      mirror's in the light); minds being dirty anywhere (crosser by `mirror.mindsDirt` times its
      vanity a second); and leans toward royalty as an adult (5.7, round three). **It wants to stand as its reflection
    stands:** as it stares it rises up on its legs, body tipped up, and every second of staring
    builds a hidden bipedal urge (`mirror.bipedPerSec`, up to 1; shown in the debug meter as
    "upright urge"). At its next evolution (5.7) an urge of `evolve.bipedFrom` or more makes it
    less of a bird and more of an upright thing: its birdiness is cut by the urge (a straw-fed
    beest that stared long enough grows no feathers at all), and it stands up: legs up to
    0.7 longer on flat feet instead of bird's toes, its body tipped upright with its head held
    level on top, and (past 0.35) little bare arms with three-fingered hands in place of its
    wings. It walks rather than hops. Its name gains "half-upright" or "upright".
- **Mushrooms:** a poop left untouched in the dark (out past the light round the box, in no
  candle's light) for `mushroom.growSec` sprouts a mushroom, which grows over
  `mushroom.sproutSec`; the poop is rooted where it lies from then on. Tap the ripe mushroom to
  pluck it, or press and hold to pick it up. Three kinds come up:
  - **Straw on it:** a tuft of straw lying with a poop out on the **bare dirt** (dropped on it or
    within `mushroom.strawReach`, either way round) is worked into it, with a rustle and a
    squelch: the tuft is gone, and a little of it bristles out of the poop's top from then on.
    Strawed, and on the dirt, its mushroom comes up `mushroom.strawSpeed` times as fast (still
    only in the dark, left untouched), and grows that much faster. Not in the box: there the
    straw is the bedding, and nothing comes of it. A poop has to be carried out of the box onto
    the dirt first (and a tuft with it). Carried back in, or onto a fallen wall, it goes at the
    usual pace. A book torn bare (5.7b) goes on the heap the same (its boards and a stub of paper
    showing out of the top).
  - **Mushroom** (the rest): a thick cream stem with a skirt, a broad brown domed cap with pale
    flecks overhanging dark gills, and a faint cold glow. Food (`food.mushroom`); each one eaten
    makes the next evolution paler and spongier (5.7).
  - **Toadstool** (`mushroom.toadstoolChance`): a bright red cap thick with white warts over a
    white stem and pale gills. Food (`food.toadstool`, plant), and **poison** (below).
  - **Healcap** (`mushroom.healcapChance`): a slender pale stem under a small pale-blue bell of a
    cap that glimmers now and then. **Medicine** (below): no meal, and always taken.
- **Poison:** each toadstool eaten poisons it by `poison.perToadstool`, wearing off over
  `poison.lastsSec` (for a dose of 1). Poisoned, its skin turns a bilious green, it retches every
  `poison.retchEverySec` (a cough and a gurgle), it sickens (`poison.vigourPerSec`), and it won't
  eat (only medicine). Poisoned to `poison.deadlyAt` (two toadstools close together) it's doomed:
  it dies `poison.deadlySec` later (fail: poisoned) unless it's given medicine first.
- **Medicine:** a healcap fed to it takes away `healcap.cures` of its poison (and the doom),
  heals `healcap.heals` of its injury (its scratches close: one stays for each
  `skeleton.yankInjury` of injury left), gives back `healcap.gut` of gut health and
  `healcap.vigour` of vigour, with a shimmer and a purr.
- The shadowy hands keep away from a beest in a candle's light, and so does the warning at the
  edge.

#### The box decays

After the beest's second evolution (`decay.startAfterSec` later, over `decay.sec`), whatever of
the box the player hasn't smashed goes to rot: the boards darken and go damp and mossy, moss
patches spread over them, and the bedding greens over as grass comes up through it. From
`decay.fallAt` of the way, the walls still standing sag and fall flat one after another; from
`decay.rotAt`, the boards (fallen walls and the lid) rot away, each into a low mound under moss
and grass with a few rotten stubs in it: green space, where an apple core will take root as in a
cherub's garden.

#### Fire in the straw

- **The candle's flame** is a small live fire: a blue root, a white core, a yellow and orange
  teardrop and a halo of light, dancing and leaning, guttering when knocked, now and then
  sending up a spark.
- **Sparks:** a candle standing (not carried) within `candle.strawReach` of straw (the bedding
  in the box, or a loose tuft) may drop a spark into it: a chance of
  `candle.sparkChancePerSec` each second. Where it lands the straw **smoulders**: a glowing
  coal, a thread of smoke, a quiet crackle, all growing. **Tap it** within `fire.smoulderSec`
  to smother it (a hiss and a puff of steam).
- **Fire:** left alone, it bursts into flame and spreads across the straw at
  `fire.spreadPerSec` (to `fire.maxRadius`), roaring and lighting the box orange, with black
  smoke. Loose tufts in it shrivel away in `fire.tuftBurnSec` (burnt straw is no food) and the
  bedding chars. After `fire.burnSec` it has burned itself out; burnt straw won't catch again.
- **The beest in the flames** panics, squawking, and leaps away from the fire's heart. In them
  for `fire.burnBeestSec`, it burns:
  - with no defence it dies (fail: burned);
  - **fireproof** (heated in the egg until it smouldered, 5.4), it doesn't die: its skin turns
    to charcoal, cracked all over with glowing seams that brighten and dim like a coal, and it
    crackles faintly. From then on fire can't hurt it, and every `ember.belchEverySec` it
    belches up an ember that arcs out of its beak; one that lands in straw sets it smouldering
    one time in `ember.igniteChance`.

#### Food

| Food | How to get it | Gives | Supply |
|---|---|---|---|
| **Straw** | Pick up one of the loose tufts in the box | Plant | Runs out: the box holds `straw.tufts` tufts. Burnt straw is no food |
| **Blood** | Tap the fallen lock `lock.tapsToSharpen` times: its shackle snaps off, leaving a long, thin, jagged iron blade standing up from it. Tap the blade to prick your finger: a drop of blood is left on the iron. Pick the drop up. Dropped anywhere else, it splashes and is gone. Or, while bleeding, press and hold on wood or the ground to leave a pool of blood for it to lap up. Or keep the lock in the bag, prick your finger on it there, and let it lick the blood from your finger up close (5.5) | Animal, iron | One drop at a time, one per `blood.cooldownSec`; a few pools per prick, each up to `blood.poolAmount` |
| **Shell** | Any piece of eggshell (5.3) | Calcium, scaled by the piece's size | What's left of the egg |
| **Poop** | Its own firm droppings (runny ones can't be moved, though a hungry beest may eat one where it lies) | Nothing: no nourishment, and it harms gut health (`food.poop.gut`) and makes it sicklier (`food.poop.vigour`) | As much as it makes |
| **Dead fly** | Tap a fly twice (5.5, flies) | A little animal | As many as you swat |
| **Mushroom** | Grown from a poop left in the dark (5.5, light and dark); pluck it | A little plant; makes the next evolution pale and spongy | Most of those grown from poop left in the dark |
| **Toadstool** | Grown as a mushroom is, now and then (`mushroom.toadstoolChance`) | A little plant, and poison | Now and then |
| **Healcap** | Grown as a mushroom is, rarely (`mushroom.healcapChance`) | Medicine: no meal; cures poison, heals injury, settles the gut | Rarely |
| **Sword** | Dropped by a smashed swordsman or skeleton guard (5.6) | Iron (bone and iron) | One per swordsman |
| **Dead moth** | Tap the moth that comes to the candle (5.7b) | A little more animal than a fly | One at a time, while there's a candle |
| **Flower** | Grown from the secret seed planted in poop (5.5, the secret seed) | A little plant, and a new trait at evolution | One per seed |
| **Bone** | Left behind when a skeleton breaks (see 5.6) | Calcium | Depends on skeletons |

The game records what the creature has eaten for its evolution, and for how picky it grows (food
groups and a picky beest, above).

#### Provisioning: its world feeds it

Once the beest is **grown** (its third evolution, 5.7), its world helps feed it, so the player
needn't carry every meal (they still can):

- While it's hungry (or its hunger is past `provision.fromHunger`), and less than
  `provision.maxLying` meals it'd eat lie within `provision.near` of it, every
  `provision.everySec` or so (the first `provision.firstAfterSec` after it's grown; within a
  couple of seconds while it's hungry and none is on the way) one of the
  dead (or the naked folk, once they come as folk, 5.6) walks in out of the dark, in a
  harvester's straw hat, **carrying food it'll eat**: the garden's red fruit in a garden world,
  the windmill's bread or a mushroom on the bone side (whatever it would spurn, they don't bring).
  No more than `provision.maxAtOnce` come at once.
- It lays the food at the beest's feet (`provision.layAt` in front), bows (`provision.bowSec`),
  and goes back into the dark. Held up by a wall of the box for `provision.tossAfterSec`, it
  tosses the food over, in beside it. Knocked about on the way, it drops it where it stands (for
  the altar's fetchers, or the beest, to find).
- **A grown beest forages as soon as it's hungry** (not only once very hungry), and goes after
  food lying up to `provision.seekTimes` times as far (`food.seekRange`).
- Not at the end of the world (5.9).

### 5.5b Its heart: humour, trust and moments

Every beest has a heart of its own, so no two runs feel alike. None of it shows as a number; it
shows in what it does.

#### Its humour

At hatching it gets one of the four humours, tilted by how the egg was kept and then left to
chance (a warm, well-kept egg leans **sanguine**; an overheated, prodded one **choleric**; a cold,
neglected one **melancholic**; one left still and steady **phlegmatic**). It keeps it for life,
through every change. It changes how it feels things (`humours.*`):

| | Petting | Begging | A poke | The dark | Left to itself |
|---|---|---|---|---|---|
| **Sanguine** | Melts (`bliss` 1.6) | Cheerful nestling cheeping | Soon forgiven | Curious, strays further; heeds the lure's bell more | Sings: a little song, beak opening on each note |
| **Choleric** | Bears it a moment, then nips the finger (`nipAfterSec`) | Screams for it, stamping | Bears a grudge (`grudge` 3) | Curious | Kicks at the straw, pecks the ground, huffing |
| **Melancholic** | Shy: flinches until it trusts you (`shy`) | Whimpers from the start | | Keeps near the middle; rarely heeds the lure | Sulks: its back to you, head hung, sighing |
| **Phlegmatic** | Hardly notices (`bliss` 0.5) | Sits and stares at you, one soft cheep, seldom (`begTimes`) | Hardly minds | | Dozes in the straw, eyes shut, snoring softly |

Its habit comes every `trust.habitEverySec` while it's idle, fed and left alone (now and then
another humour's instead), lasting `trust.habitSec`. A poke ends it; woken from a doze, it's cross.

#### Its trust in you

A hidden trust, 0 to 1, starting at `trust.start` (more from a warm egg, `trust.fromVigour`):

- **Up:** a meal from your hand up close (`trust.perHandMeal`), petting (`trust.perPetPx`), being
  carried out of the dark with the hands rising (`trust.perRescue`).
- **Down:** pokes, throws, swipes (`trust.perPoke`, `.perThrow`, `.perSwat`, times its humour's
  `hurt`), a tantrum, and going hungry past half its starving time (`trust.perNeglectSec`).
- **Trusting** (over `trust.greetAbove`), it greets you when a visitor has gone: hops toward you,
  chirping, wings aflutter.
- **Wary** (under `trust.waryBelow`), it won't eat from your hand unless it's hungry: it shrinks
  back, hissing. Hungry, it snatches the food all the same, hissing (so it can always be fed).
  Under `trust.flinchBelow` it flinches from petting.
- **It forgets, in time:** below where it began, its trust mends back toward it by
  `trust.mendPerSec`, so a bad start is never for good.

#### Moments

- **Jealous:** trusting (over `trust.jealousAbove`), when you tap another creature within
  `trust.jealousReach` of it, it pushes in between, squawking, crosser (no oftener than
  `trust.jealousEverySec`).
- **Grieving:** when one of the dead who brought it food (provisioning, 5.6) is broken near it, it
  whimpers and grieves for `trust.griefSec` (times its humour's `grief`): head hung, sighing.
- **A tantrum:** hungry, food held out to it and taken away uneaten, `tantrumAfter` times (a
  choleric one: once), and it throws itself on its back, kicking and squawking
  (`trust.tantrumSec`), crosser and a little less trusting.

Debug: the humour picker, **trust −** / **trust +** and **habit**; `?humour=sanguine|choleric|melancholic|phlegmatic`.

### 5.5c Feeding, made plain

- **What it wants:** hungry, it looks to you as it begs, and the food in the bag it would most like
  (its favourite, a treat, else anything it'll eat) jiggles there, swelling a little; the shut bag
  twitches every `food.wantEverySec` while there's food in it it wants.
- **Its favourite:** every beest has one food of its own it loves above all (one of a dozen staples:
  a mushroom, a flower, bread, wheat, a fly, a beetle, a roach, a fish, an egg, milk, a bone, a
  shell), a secret till it's fed it. It relishes it whenever it wants food, picky or not, and eats
  it with a little dance of joy: three hops, turning, chirping higher each time, happy; the first
  time, a burst of golden light (`?favourite=` for the debug).
- **Fed out in the world, not only up close:** carry a food to it and let go at its beak (within
  `food.dropReach` of it, more for a bigger form, or with the finger within
  `food.dropReachScreen` of its beak on the screen), or tap a food in the open bag (it's tossed to
  it, landing at its beak after `food.tossLandSec`): it eats it there and then if it will, as from
  your hand (trust, 5.5b), hungry or not so long as it isn't full.
- **Refusals read for what they are:** full, it pats its belly (a jiggle, two soft pats) and shakes
  its head, "mm-mm"; picky, it sniffs, recoils and spits (what's at its beak knocked away); wary of
  you, it shrinks back, hissing (5.5b).
- **Food that takes root:** red fruit left lying out in the light (out of the box), still and
  untouched for `patch.rootSec`, takes root: a little bush grows up there (`patch.growSec`) and
  bears that fruit, one every `patch.bearEverySec`, up to `patch.maxFruit` hanging. Tap the bush:
  it shakes, and the ripest drops. Up to `patch.maxBushes` bushes. A mushroom left so becomes a
  ring of `patch.ringOf` (up to `patch.maxRings` rings).

### 5.5d Getting about the tiny world

- **The view follows it:** in the yard view, while the player hasn't moved the view themselves (and
  no visitor's here), the view drifts after the beest once it's more than `way.followFrom` from the
  middle, taking `way.followShare` of how far past that it is (`way.followRate`), so it doesn't
  wander off the screen. Moved by the player, the view stays where they put it.
- **An arrow to it:** out of sight (the view moved away from it), a small round arrow sits at the
  edge of the screen (`way.arrowInset` in), pointing to it. Tap it: the view comes back home, and
  the beest with it.
- **Calling it with a tap:** a tap on the bare ground (or the box's floor, or a fallen wall) in the
  light, more than `way.callFrom` from it, is a soft snap of the fingers: trusting you (from
  `trust.comeAbove`, 5.5b), it comes, heading there for `way.callSec` as to the bell; not trusting
  you, it only turns to look. (A double tap on the ground still brings a moved view home.)
- **Near misses:** a tap that lands on nothing, or only on the ground, within `way.nearMiss` of a
  small loose thing (half as much again in the yard view) takes that thing.

### 5.6 Skeletons

Small skeleton pests (about 0.42 tall), after the hordes in Bruegel's *The Triumph of Death*: a
grinning skull with a chattering jaw, a bent spine, a cage of ribs, long bony arms reaching out.

- **Arrival:** the first comes `skeleton.firstAfterMealSec` after the hatchling's
  `skeleton.firstAfterMeals`th meal (its second), or `skeleton.firstAfterSec` after hatching if
  that comes sooner, walking in out of the dark. Later ones come every `skeleton.spawnEverySec`, up to `skeleton.maxAlive` at once, and
  some (`skeleton.riseChance`) claw their way up out of the ground near the box instead.
- **Sneaky:** they move like cartoon sneaks: crouched low on bent knees, hunched forward, bony
  claws held up in front, tiptoeing with high careful steps and a springy bounce. They come on in
  short creeps, stopping between them to peer about, then close the last bit in a rush. **The box's
  standing walls are solid to them:** coming up against one, they climb it, hand over hand up its
  face (`skeleton.climbSpeed`), up onto the top, over, and drop down the other side; they never
  pass through it. Clinging to the beest, one never stands inside a wall (it takes the other side).
- **Grab:** within `skeleton.grabReach` one seizes the beest and clings to its side, yanking at
  it every `skeleton.yankEverySec`: each yank adds `skeleton.yankInjury` injury (shown as dark
  red scratches) and makes it a little sicklier. One skeleton alone can't kill it (injury stops
  at 0.9), and injury heals slowly (`skeleton.healPerSec`). While held it can't hop, eat, or be
  taken by the dark.
- **Dragged away (fail):** with two or more holding it, they drag it toward the dark at
  `skeleton.dragSpeed`. A standing wall in the way, they hoist it up and over (0.7 of
  `skeleton.climbSpeed`), not through. Past `skeleton.dragAwayAt` from the box it's gone: a cry
  off in the dark, then a crunch.
- **Fighting back:**
  - It takes `skeleton.tapsToStun` taps to stun one (a poke short of that only rattles it: it
    jolts and keeps on), or a flick (a quick stroke). Stunned for `skeleton.stunSec`, it's
    knocked back from the beest, swaying. When it comes round it sneaks away, glancing back over
    its shoulder, for `skeleton.fleeSec`, then creeps back again.
  - Tap a stunned one `skeleton.tapsToBreak` more times, or press and hold to pick
    one up and fling it, and it falls apart into `skeleton.bones` loose bones and its **skull**.
    Dropped without a flick, it's just dazed.
- **The bannerman:** once `skeleton.banner.afterSpawns` skeletons have come, any new one may
  (`skeleton.banner.chance`, one at a time) be a bannerman, as in Bruegel's Triumph of Death: a
  skeleton in a dented iron kettle-hat, holding up a tattered dark red banner on a long pole.
  He doesn't grab the beest; he comes to within `skeleton.banner.standOff` of it and plants
  himself there, holding the banner high and beckoning, and while he stands the others come
  `skeleton.banner.rallyRate` as often, `skeleton.banner.rallyExtra` more at once, gathering to
  him out of the dark. He takes `skeleton.banner.tapsToStun` taps to stun and
  `skeleton.banner.tapsToBreak` more to scatter (halved with the thimble), `skeleton.banner.hp`
  of the beest's blows, more than one fall, and won't be charmed (a song only makes him reel).
  **Tap his banner** (the cloth or the pole, not him) and it's torn from his grip with a snap of
  old cloth: he's stunned, and just a skeleton now (no more rallying), and the banner falls
  loose. It can be picked up and carried (see the shrine, below).
- **Cherubs** (after the beest's second evolution, 5.7): `cherub.firstAfterSec` after it, and
  then every `cherub.everySec` (`cherub.maxAlive` at a time), a cherub flutters down out of the
  dark: a plump, pink, curly-haired infant with small white wings and a white sash, cooing. It
  means the beest no harm. It picks a spot in the light, or out at its edge, and hovers low over it; left alone for
  `cherub.gardenStartSec`, the ground under it starts to turn into a little green garden (turf in
  a ragged, lumpy patch, never a neat round, two greens mottled over it, a few stray clumps past
  its edge; grass, a few flowers), grown in `cherub.gardenSec`; then it coos and flies away, and the
  garden stays. A grown garden gives a soft green-gold light: within `cherub.gardenLight` of it
  the dark can't take the beest, and, like a candle's, its light pushes the play space out.
  A grown garden keeps spreading, slowly, to `cherub.gardenMaxScale` of its first size over
  `cherub.gardenGrowSec` (and counts for that much more garden, for the fountain).
  - **Tap it:** the first tap startles it with a squeak: it flits off to another spot, and its
    half-grown garden withers. `cherub.tapsToKill` taps in all kill it: it bursts into a puff of
    white feathers and pink petals.
  - **The beest:** a hungry one, or a fierce one (beastly, a hunter, or a second form that
    burns, pecks, lashes or grabs), goes after a cherub within `cherub.huntRange`, hops at it,
    and snaps it up within `cherub.snapReach`: a squeak and a burst of feathers, and it's gone
    (food, `food.cherub`, if the beest has room). Hunters and the tongue take them like flies.
- **Cherubs turn poop to flowers:** once `cherub.flowerAfterGardens` gardens have grown, a poop
  lying loose in the light (not rooted, carried off or floating in the fountain) draws a swarm:
  `cherub.flowerSwarm` cherubs come down one after another and circle it (`cherub.flowerRing`
  round, `cherub.flowerHeight` up), sprinkling it with gold, with a soft shimmering of bells.
  After `cherub.flowerBlessSec` of it (counted at full rate with two or more circling), with a
  bright shimmer and a chime it's turned to flowers: a little round of turf and blossoms, and a
  flower, already open, out of the dung (to pluck and feed the beest, as from the secret seed),
  while the dung sinks away and draws no more flies. They fly off; the next swarm comes no
  sooner than `cherub.flowerEverySec` after. Picked up, eaten or carried off first, the swarm
  scatters back to gardening. They're cherubs all the same: taps, the beest, the frog and the
  guards take them as ever. It's holy (`fountain.holyFlower`).
- **A singing beest draws cherubs:** a beest that sings (an evolved singer, one with the
  heavenly choir, or the choir beest of the second evolution) draws them: they come every
  `cherub.everySec` × `cherub.singerEvery`, up to `cherub.singerMaxAlive` at once, and each of
  its songs brings the next one `cherub.songDraws` sooner. A cherub drawn by its singing tends a
  spot within `cherub.singerSpotNear` of it.
- **The unicorn:** when cherubs have grown `unicorn.gardensToSummon` gardens, a unicorn walks in
  out of the dark `unicorn.summonDelaySec` later, with a chime and a thin whinny, after the pale
  beast drinking at the pool in the Paradise panel of Bosch's Garden: slender and milk-white,
  more goat than horse in the face, a goat's beard, cloven hooves, a lion's tufted tail, a
  short pale mane and one long straight ivory horn, ringed in a spiral. Once a run.
  - It goes from garden to garden (`unicorn.walkSpeed`), grazing at each for about
    `unicorn.grazeSec`, its head down in the green, its tail swishing; a pale shimmer drifts
    about it. Between gardens it often walks out over fresh ground instead
    (`unicorn.wanderChance`), and **garden springs up in its hoofprints**: every
    `unicorn.patchEvery` it walks, a patch of grass and flowers (`unicorn.patchRadius`) grows in
    where it's stepped, unless there's garden there already (`unicorn.patchSpacing`). Each patch
    lights a little round it (`unicorn.patchLight`): the hands keep out.
  - **The Fountain of Life:** with the unicorn about and `fountain.gardenArea` of garden grown
    (the cherubs' and the unicorn's together), the floor of the box gives way, over
    `fountain.riseSec`: the straw sinks away (loose tufts in the box with it), water wells up to
    fill the box, and out of it rises the Fountain of Life of Bosch's Paradise panel.
  - **It grows with holiness.** It comes up simple, a plain rose stump on its dark rock with a
    smooth globe at its foot and a little water trickling over its top, and grows more
    elaborate as holy things happen: the garden's things (cherubs, the unicorn, chimes, fruit;
    never skeletons). Each adds holiness: a cherub coming (`fountain.holyCherub`), a cherub's
    garden grown (`.holyGarden`), the unicorn settling to graze (`.holyUnicorn`), each patch in
    its hoofprints (`.holyPatch`), the bell rung (`.holyChime`), an apple eaten to the core or
    falling from a tree (`.holyFruit`), an apple tree sprouting (`.holyTree`), a poop turned to
    flowers (`.holyFlower`), the beest singing
    (`.holySong`), wading in the pool (`.holyWadeSec` a second), gaining the heavenly choir
    (`.holyChoir`). (Not once the black tower stands, 5.7d: then it grows no more.) At each total in `fountain.stageAt` it grows a stage, with two chimes and a
    shimmer of pale light (and the choir, at the last), swelling to `fountain.stageSize` of
    its full size (`fountain.scale` times its first model; the yard view doesn't pull back for
    it: pinch out to take in its top), its shaft `fountain.stageTiers`
    tiers high:
    0. a plain stump on its rock, water trickling over its top;
    1. a second tier, and carved rings round them;
    2. a third, the dark round hole in its globe with the owl looking out, and four spouts;
    3. a fourth, and spiny crockets up the shaft;
    4. a fifth, and curling budding branches from its top;
    5. the crescent moon among them.
  - Full grown, it's a slender rose-pink spire, Gothic and half grown, in tiers ringed and set with spiny crockets, on a
    dark blue rock; at its foot a hollow pink globe with a dark round hole, an owl looking out
    of it (it blinks, and turns its head); from its top, curling budding branches round a
    crescent moon. Water jets from four spouts and arcs into the pool, which ripples, with a
    soft trickle and plink; a pale pink stone rim runs round it. The unicorn's garden in the box
    floats up on the water as little green islands. A beest standing in the pool wades; it's
    healed (`fountain.heals` of its injury a second) and grows content (`fountain.calms`). It
    can't stand in the fountain itself. Once a run.
  - Its horn sheds a soft light (`unicorn.lightRadius`): like a candle's, the hands keep out of
    it, it widens the play space and brings hidden things to light.
  - Skeletons keep clear of it (`unicorn.shyRadius`), and so do hounds of Hell, but for one
    going for it (a hound and the unicorn are an even match: 5.6, hounds of Hell); any skeleton clinging
    to the beest that comes too near lets go.
  - The beest grows content near it (`unicorn.calmRadius`; `unicorn.calms` a second).
  - Poked, it tosses its head and whinnies; `unicorn.tapsToShoo` pokes within
    `unicorn.tapWindowSec` and it walks off into the dark for good.
- **Pits and water: heaven's green against hell's plague.** The ground round the box keeps a
  stain, laid over it in coarse pixels (a grid `stain.cells` across `stain.size` m), each
  somewhere between plague (brown, flecked with sickly yellow) and garden (shades of grass green),
  with a faint glow of its own in the dark; now and then one glints brighter. A quarter of the
  pixels only ever take a stain faintly, so it lies speckled, never flat. The box's own floor is
  never stained.
  - **What spreads it:** each spreads outward a pixel at a time, its reach growing by
    `stain.growPerSec` up to its most, pushing `stain.density` pixels a second per m² of its
    reach `stain.step` its way, thickest near it:
    - plague: an open **pit** into the abyss (to `stain.pitReach`), **fetid water** (to
      `stain.pondReach`), and the **hell-hare's** tracks;
    - green: **clear water** (to `stain.pondReach`), the **Fountain of Life** (from the box's edge
      out to `stain.fountainReach`, and `stain.fountainPerStage` more for each stage it's grown),
      and each **cherub's garden** (to `stain.gardenReach`).
  - **Where they meet** they eat into each other, pixel by pixel: the line between them shifts as
    one side or the other is stronger.
  - **What it does:** the beest standing in plague grows sickly (`stain.sickensPerSec` of its
    vigour a second) and cross (`stain.crossesPerSec`), coughing now and then; standing in green,
    it heals (`stain.healsPerSec`) and calms (`stain.calmsPerSec`). With `stain.fliesFromArea`
    of plague, a fly comes up out of it every `stain.flyEverySec` (while there are fewer than
    `stain.maxFlies`).
- **The minstrel (5d):** once the second merchant has been and gone, and no skeleton has died
  (smashed, burned, pounced on or eaten) for `minstrel.quietSec` of game time, once the beest is
  calm, the scene cuts away to a close-up, as for the merchant: a musician out of the Hell panel
  of Bosch's Garden, where the damned are played on their own monstrous instruments, lit warm
  from below against black. He's squat and pot-bellied, grey-green, on bandy clawed legs, with a
  fat head, a long drooping nose, small sly yellow eyes under heavy brows, a wide red-lipped
  mouth, stubby horns and an upturned funnel for a hat; a huge brass horn is coiled round his
  belly, its mouthpiece at his lips and its great flared bell rearing up behind his shoulder. He
  honks, rocks merrily from foot to foot, and says (exactly):
  > Lo, what a joyeful place han ye maad!
  >
  > If it yow plese, lat me make it murier yet with a joly song.
  >
  > Al that I axe is but o peny.

  At "o peny" he grins (a wide grin, all pointed teeth) and holds out his hand, empty, palm up;
  the line stays on screen. **The purse** appears (only now, when there's paying to do): a little
  open leather pouch down at the bottom left, above the words, with the player's coins (5.5,
  gold) lying on it, tipped up to be seen.
  - **Drag a coin into his palm** (let go within `minstrel.palmReach` of it), **or just tap a
    coin, or his palm** (a coin flies from the purse into it, over `purse.flySec`): his fingers
    close on it, he grins and honks: "Lat us make murye and do honour to youre beest!" He stays,
    and the coin is spent. A coin let go anywhere else slides back into the purse. With nothing
    in the purse, tapping his empty palm gets a nod. **The way is shown:** `purse.hintAfterSec`
    after the purse appears, and every `purse.hintEverySec` after till you touch a coin, a ghost
    of a coin glides from the purse into his palm and fades.
  - **Poke him in the face, or tap anywhere but the purse and his hand:** his brows come down, his
    teeth bare, he shakes his fist: "Yvel mote thou dye!" He goes, and doesn't come back.
  - **With nothing in the purse,** he waits `minstrel.brokeWaitSec`, hand out, then shrugs (both
    hands up), sighs through his horn, and goes, saying nothing. He may come again: once there's
    a coin in the purse, after another quiet spell of `minstrel.quietSec`.
  - **Staying,** he waddles in out of the dark (`minstrel.walkSpeed`) to a front corner of the box
    and plants himself there, facing the beest. `minstrel.firstPlaySec` later, and every
    `minstrel.restSec` or so after, he strikes up his tune on the horn: low, blatting,
    tuba-like, the creeping theme of Grieg's "In the Hall of the Mountain King" (1875), at
    `minstrel.tempo` eighths a second, each time `minstrel.speedUp` faster than the last (and
    back to slow once it passes `minstrel.maxTempo`). As he plays he bounces on the beat, his
    cheeks puffed out, and little dark notes rise out of the horn's bell. Tapped, he bows and
    honks.
  - **Skeletons dance:** each time he strikes up, each skeleton (or naked soul) within
    `minstrel.danceRange` of him, `minstrel.danceChance` of the time, is moved to dance for the
    rest of the tune: it stops what it's doing (one clinging to the beest lets go), throws its
    arms up and turns round and round, bobbing. Bannermen don't dance.
  - **The beest learns to dance:** kept within `minstrel.learnRange` of him while he plays, it
    learns (`minstrel.learnPerSec`). Once it's `minstrel.dancesFrom` good, it dances whenever he
    plays, wherever it is (if it's free: not eating, hopping, squatting or held): a bounce on the
    beat, a sway, its head bobbing; out of time at first, and the better it's learned, the more
    in time and the bigger; good at it, it twirls at the end of each phrase. His music calms it
    (`minstrel.calms` a second).
- **The band (5d, after the minstrel):** more players out of the musical Hell of the right panel
  can come, and once two or more are about they play together: one leads its own tune and the
  rest join in, each adding its own part. (All three tunes are long out of copyright; the band
  plays its own rough arrangements.)
  - **The pipes:** the pink bagpipe off the Tree-Man's hat (5.7d), come alive. A bloated pink bag
    on two thin bird legs, with three drone pipes sticking up out of its back (red cords and
    tassels on them), the chanter hanging down in front like a long nose, and two small dark
    eyes. It comes in one of two ways:
    - Once the Tree-Man is fully grown, `pipes.offHatAfterSec` later the bagpipe on his hat
      wheezes, hops down off his disc, and waddles off to the band. His hat is bare after.
    - Failing that, once the minstrel has played `pipes.afterMinstrelPlays` times, it comes
      waddling in out of the dark by itself.
    It plays a bagpipe version of Mussorgsky's **Night on Bald Mountain** (1867), in D minor:
    the whirling figure climbing, the plunge, the brass call, over a drone on D and A, its
    chanter flicking grace notes. Its bag swells and squeezes as it plays.
  - **The harpist:** a being out of heaven. Tall and slender in a pale robe, pale and calm,
    golden-haired with a faint gold halo, great wings of blue, green and gold, a gold harp in
    its arms. It never touches the ground: it hangs a little above it, bobbing. It comes down
    out of the dark above, slowly, in a shaft of light with a soft chord (`harpist.descendSec`),
    once the world is holy enough: `harpist.milestones` or more of these holy things have come
    about, in any order (checked every `harpist.checkEverySec`):
    - **the halo:** the beest's eaten all four holy wafers (5.7b);
    - **devout:** its piety is `harpist.pietyFrom` or more (more than the wafers give: it has
      read besides);
    - **graceful:** its grace (round four) is `harpist.graceFrom` or more;
    - **the choir:** it went the choir's way in round two, or has the heavenly choir (5.7b, the
      bell's song);
    - **a gilded throne;**
    - **the Fountain of Life** has risen (and no black tower stands, 5.7d);
    - **a mausoleum altar** of tier `harpist.altarTier` or more (not the sewage shrine).
    The debug overlay shows which have come about.
    **Come down, in its glory,** it fans its great wings wide a few times (`harpist.glorySec`):
    a burst of soft light swells off it and fades, gold motes fly out, and feathers (white,
    blue and gold; `harpist.feathers`) shed from its wings drift slowly down and lie a while
    (`harpist.featherSec`). Out of the light spring **`harpist.cherubs` cherubs**, each flying
    off to its own spot round it (about `harpist.cherubRing` away), to garden as cherubs do (5.7).
    **Any hound of Hell about catches fire:** it yelps and bolts, burning and blackening, and
    after `harpist.houndBurnSec` it dies (sinking back into Hell). Then the harpist settles to
    play.
    It plays the opening of Handel's **"Hallelujah" chorus** from *Messiah* (1741), in D major,
    plucked on the harp, with a rolled chord at the start of each bar.
  - **Who joins in:** once two or more players are about, the band has played
    `band.joinAfterSongs` tunes, and a tune is playing, every `band.joinEverySec` (game time) one
    more of Hell's musicians comes in out of the dark to join, each only once, in any order:
    - **The hurdy-gurdy man:** a pale, naked, pot-bellied man with a hurdy-gurdy on a strap,
      turning its crank. He drones under and doubles the tune an octave up, buzzing, on the two
      Hell tunes. He sits out the Hallelujah.
    - **The drummer:** a squat grey-green demon with little horns and a great drum on his belly,
      beating it. He keeps the beat for every tune, a heavy stroke at each bar.
    - **The singing backside:** a naked man on all fours with a score written across his
      backside, and two little singers walking behind him reading it, mouths open. They sing
      under the tune (a third below) on the Hallelujah and on Bald Mountain; Mountain King is
      not on his backside.
  - **Playing together:** each of the three leaders (the minstrel, the pipes, the harpist) keeps
    its own rest between tunes (`minstrel.restSec`, `pipes.restSec`, `harpist.restSec`). When
    one's rest runs out and nothing's playing, it strikes up its tune. Every other player about
    joins with its part:
    - the minstrel's horn on the bass (the first note of each bar, low)
    - the pipes' drone, on the tune's home note and its fifth
    - the harp's plucked harmony (a third below)
    - the hurdy-gurdy, the drum and the singing backside as above
    The Mountain King goes at the minstrel's tempo (faster each time); Bald Mountain and the
    Hallelujah at their own (`pipes.tempo`, `harpist.tempo`, sixteenths a second). Every player
    bounces to the beat while it plays. Skeletons near any of them may dance, and the beest dances
    to any tune once it's learned to (`minstrel.danceRange`, `.danceChance`, `.learnRange`…). Each
    takes its place round the front of the box, in the light, `band.spacing` apart; tapped, each
    gives a little note of its own.
  - **The ears with the knife:** once there are `ears.musicians` or more players about,
    `ears.afterSec` later the ears come rolling in out of the dark, after the great pair in the
    Hell panel: two huge pale ears, an arrow run through both, a long knife blade jutting out
    between them. The ears turn as wheels on the arrow, the blade held steady, pointing ahead.
    - **Rolling:** they roll slowly (`ears.rollSpeed`) round and round the band
      (`ears.circleRadius` out from it).
    - **Listening:** while a tune plays they stop, turn toward the players, and rock to it, the
      blade quivering on the beat.
    - **In their way:** a skeleton or soul within `ears.crushReach` of the blade as they roll is
      cut down and crushed, breaking to bones. The beest is only bowled aside (`ears.knock`) and
      startled, never cut.
    - **Leaving:** once fewer than `ears.musicians` players are about for `ears.leaveAfterSec`,
      they roll away into the dark (and may come again).
    - **Tapped,** they flinch, with a ringing whine.
  - Debug: the panel's **band** row brings in **pipes**, **harpist**, a **joiner** (the next one)
    or the **ears** at once, and **play** starts the next tune now (led by whichever leader is
    about).
- **The fruit merchant (5e):** the first time the purse holds `fruiterer.coinsFrom` coins, some
  time within `fruiterer.firstWithinSec` after (not at once: let it be a surprise), once the beest
  is calm and nothing else is on, we cut to a close-up like the minstrel's, against the dark: an
  owl out of the Garden of Earthly Delights, a great brown owl, mottled and barred, its breast
  pale and streaked, round orange eyes heavy-lidded in pale facial discs, ear tufts, a hooked
  beak, sitting on a nest of six or seven pale human legs that splay down to the ground, with more
  arms coming out from under him. He comes shuffling in from the side on his legs, with a soft
  hoot, and cries his wares (a hoot with each line, his side arms waving):

  *Fruyt! Fruyt! Fresshe fruyt to selle!*
  *Swete wisdom and delit for men and beestes.*
  *Ye wol bye, yis?*

  At the last line two hands come out from under him, palms up: in one, a **single red fruit**
  (an apple, a strawberry or a pair of cherries); in the other, a **wicker basket of
  `fruiterer.many`** (a mix, at least one of each). From each wrist hangs a little wooden board
  with round hollows in it: one on the single fruit's (`fruiterer.oneFor` coin), three on the
  basket's (`fruiterer.manyFor` coins). That's the price; nothing says so. The line stays on
  screen, and the purse appears, low in the middle, between his hands.
  - **Drag a coin into a hand** (let go within `fruiterer.handReach` of it), **or tap a hand (the
    fruit in it)**, a coin flying from the purse into it, **or tap a coin** (it flies into the
    single fruit's hand): it drops into the next hollow on that hand's board, with a clink, and he
    nods. Till something's paid, a ghost coin shows the way now and then (as the minstrel's). Fill a board's hollows and it's
    sold: quick, glad hoots, a chime, the coins are swept off, and the hand fills again with
    another fruit (or basket). Buy as much as the purse allows. A coin let go anywhere else slides
    back into the purse. Tapping a hand, he holds it up a little, with a hoot (and it's paid into).
  - **Tap anywhere else, or his face,** and that's all: coins paid toward a sale not made come
    back to the purse; he hoots (twice, glad, if you bought anything), turns his head right round,
    owl-like, and shuffles off. **With the purse empty** (and nothing half paid for) he goes by
    himself.
  - What was bought is **set down in the box**, in a row before the beest, a moment after.
  - He comes **again** every `fruiterer.everySec` after, whenever the purse holds
    `fruiterer.coinsFrom` coins then, and at least `fruiterer.afterVisitorSec` after the last
    visitor (the merchant, the skin's scene, the minstrel, or he himself) went. If it doesn't, he
    waits till it does.
  - He blinks, slow; while you choose, his head tilts this way and that, and turns toward the
    coin you're carrying. Poked in the face, he ruffles up (and goes).
- **Bruegel: sit for a portrait (5f):** once the skin has been refused (5c), the altar is at
  tier `shrine.bruegelTier` or more and has `shrine.pointsForBruegel` points (5.6, the altar's
  order), once the beest is calm, a
  stranger walks up out of the dark behind the box and stops there, as the merchant does: Pieter
  Bruegel the Elder, as he drew himself in *The Painter and the Buyer*, and made as the Bosch
  stranger is at the start (the sculpted head wearing the drawing's face, the coat turned on a
  lathe). A broad, fleshy, frowning face with a big nose and deep-set eyes, a full beard, wild
  greying hair flaring out from under a close pale cap with a rolled edge; a plain smock of undyed
  wool with a stand-up collar, buttoned down the front; a brush held up in his right hand. He
  looks at the skeletons and shakes his head, and says (one line at a time):
  - "Thise bony wightes ben an unruly route."
  - "Fy, for shame!"
  - "I knowe a litel sleighte to teche hem ordre."
  - "Ye may have it for but a smal prys."
  - "Sitte ye for me, that I may peynte youre visage."

  At the last line he holds out his left hand, palm up, **glimmering** (little gold stars wink on
  and off about it), and the last line stays at the bottom.
  - **Yes:** tap his open hand (take it). He nods; his easel unfolds beside him, its panel turned
    to him, and he turns to it. Then **the sitting:** the front camera's view shows in an oval
    gilt frame in the middle of the screen, mirrored, the rest dimmed (the phone asks first
    whether the game may use the camera). Once there's a picture, a count from `bruegel.sitSec`
    (3, 2, 1) and a flash, and the frame is taken; the camera is stopped at once. With no camera
    (none, refused, not allowed: the camera needs https, so not on the dev server over Wi-Fi), or
    nothing from it within `bruegel.cameraWaitSec`, he paints the beest instead, as seen from a
    little in front of it. He paints for `bruegel.paintSec`, dabbing at the panel. Then he holds
    the painting up before you in a dark frame with a gilt edge, and after `bruegel.shownSec`
    says (one line at a time):
    - "Lo, my beste werk!"
    - "The bargayn is seled."
    - "I shal brynge youre bones in good array."

    The painting goes back on the easel and he goes into the dark with it. The skeletons are
    taught order (5.6: the offering altar, their hats). **The photo goes nowhere:** it's taken,
    painted and shown on the phone, sent nowhere and kept nowhere; it's gone when he is.
  - **The painting** (`src/render/portrait.js`): a low-fi Bruegel. The likeness, cropped 4:5 about
    the face and smoothed down to `bruegel.paintW` × `bruegel.paintH` pixels; its levels stretched
    and warmed; each pixel matched to a small palette of his colours (bone black, umbers, raw
    sienna, yellow ochre, flesh, lead white, warm grey, greens, vermilion, madder, slate blue, a
    winter sky) through a 4 × 4 ordered dither; dark umber pen lines where the light changes
    sharply, as in his drawings; then blown up without smoothing, with a canvas weave, a few fine
    cracks, a yellowed varnish and a darkened edge.
  - **No:** tap anywhere but his hand, or poke his face, or leave his hand untaken for
    `bruegel.waitSec`. He scowls and says "Kepe thanne youre unruly bones.", and goes. He doesn't
    come again; the skeletons stay as they are.
- **The hell-hare** (the unicorn's opposite): when `hare.plagueToSummon` m² of the ground has gone
  to plague, `hare.summonDelaySec` later a monstrous hare comes lolloping in out of the dark with
  the call of a hunting horn, after the hare in the Hell panel of Bosch's Garden that goes hunting
  with a horn and a sinner trussed to a pole: a great gaunt hare, grey-brown, ribs showing, huge
  haunches and short forelegs, long ears, red eyes and buck teeth, a brass hunting horn slung at
  its chest, and over its back a pole with a small pale naked soul bound to it, hanging and
  swinging as it goes. Once a run.
  - It hops (`hare.walkSpeed`) to the edge of a pit, or out over fresh ground, and sniffs there
    for about `hare.sniffSec`; **plague spreads in its tracks** (`hare.trailRadius` wide) and
    where it sniffs.
  - Every `hare.hornEverySec` or so it stops, rears up and **blows its horn**: a long low call,
    and out of the plague near it a skeleton claws its way up.
  - Cherubs within `hare.shyRadius` of it startle and flee; the beest near it
    (`hare.crossRadius`) grows cross (`hare.crosses` a second).
  - Poked, it flinches and squeals; `hare.tapsToShoo` pokes within `hare.tapWindowSec` and it
    lollops off into the dark for good. The plague stays.
- **Hounds of Hell:** every `hound.cherubsPerHound`th cherub killed (by the player's taps, or
  the beest snapping one up; a hound's own kills don't count) summons one, `hound.summonDelaySec`
  later. The ground splits open at the edge of the light, toward the front or the sides, in a
  jagged crack glowing red-hot, with flame and red smoke and a crack like thunder; a howl; and a
  hound climbs up out of it. At most `hound.maxAlive` at once; a summoning owed waits for room.
  - **The look:** after the lean hunting dogs that turn on the damned in the Hell panel of
    Bosch's Garden of Earthly Delights. Gaunt and deep-chested with a waist tucked up high, ribs
    showing through a faintly mottled hide, long thin legs, a long narrow muzzle full of teeth,
    tall pointed ears, a whip of a tail, a spiked iron collar. The first is grey, the next green,
    and so on by turns. Content, its eyes are a dull yellow, its ears up, its tail wagging; when
    it turns, its eyes burn red, its ears go flat, its hackles bristle and its tail stiffens.
  - **Two moods:** while the beest is fed and well, it hunts. **Cherubs are its easy prey:** the
    nearest low cherub within `hound.huntRange`, run down at `hound.runSpeed`, bursts with a
    chomp and a growl, and is worried for `hound.killEverySec`. Failing a cherub, it goes for
    **the unicorn** (below). Only now and then, no sooner than `hound.otherPreyEverySec` after
    the last, does it run down a skeleton (it breaks apart, dropping its skull and any torch) or
    a lizard (left dead). With nothing to hunt it prowls the light, sniffing. **When the beest is
    hungry, weak (vigour under `hound.weakBelow`) or hurt (injury over `hound.hurtAbove`), it
    turns on it:** it creeps up, head low and growling, circles just out of reach, and every
    `hound.biteEverySec` springs from `hound.lungeRange` and bites: a scratch, a squawk, and the
    skeleton's yank injury plus `hound.biteInjury` more. Its bites maul but **don't kill**: they
    take the beest's injury no further than `hound.maxInjury`. After `hound.bitesToSate` bites
    it's had enough, and slinks off growling into the dark for `hound.fleeSec`.
  - **The unicorn: an even match.** Run up to within `hound.duelRange` of it, the hound and the
    unicorn fight, about ten seconds, and either may die. The hound circles it, darting in to
    bite (red spatters, the unicorn whinnies and tosses its head); the unicorn turns to face it,
    horn down, and rears, coming down on it with its hooves and horn (a pale shimmer, the hound
    yelps and is knocked back). Every `hound.duelBlowSec` one or the other lands a blow, even
    odds, taking `hound.duelDamage` from the other's hp (the hound's `hound.hp`, the unicorn's
    `unicorn.hp`). The hound fights it whatever the beest's state, but only one hound at a time.
    Taps on the hound still hurt it and drive it off (the fight's over, the unicorn walks on);
    the church bell's peace parts them. A unicorn that wins heals (`unicorn.healPerSec`). A hound
    that wins worries its kill a while; the unicorn falls on its side, its light goes out, and
    after `unicorn.deadSec` it melts away into light. Another unicorn comes when as many gardens
    again (`unicorn.gardensToSummon`) have grown.
  - **Fighting it:** each tap makes it yelp and flinch and takes one of its `hound.hp` (two with
    the thimble). `hound.tapsToDriveOff` taps within `hound.tapWindowSec` (half with the
    thimble) send it off yelping, tail tucked, into the dark for `hound.fleeSec`. A beest of the
    second evolution fights a hound that has turned on it as it fights skeletons: burning,
    pecking, tongue-lashing (blows from its hp), grabbing (it's thrown, hurt, and runs off), or
    singing (it's calmed for `hound.charmSec`, whatever the beest's state). Killed, it sinks back
    down through a new rift into the ground, in a gout of red smoke.
- **Swordsmen:** `sword.chance` of the ordinary skeletons that walk in out of the dark (never one
  clawing up out of the ground, nor a bannerman, nor a skeleton guard, which has its own) carry a
  short rusty sword in the right hand. Clinging to the beest and yanking at it, a swordsman cuts
  deeper (`sword.cutInjury` more injury, with a swish). Smashed, it drops its sword (so does a
  skeleton guard): a loose thing, iron to feed the beest (`food.sword`), or to carry, or to keep.
- **Torchbearers:** otherwise, `skeleton.torchChance` of the ordinary skeletons that walk in out of the dark
  (never one clawing up out of the ground, nor a bannerman) carry a burning torch, a crooked stick
  with a head of pitch-soaked rags, held up in the left hand and kept upright whatever the arm is
  doing; it flickers, spits sparks and throws a real warm light round it as they come. Smashed
  (tapped apart, flung, or broken by the beest), a torchbearer drops its torch, still burning:
  - **It can start a fire:** landing with its head by straw (the bedding, or a loose tuft within
    `torch.strawReach`), it sets the straw smouldering at once, and lying there it drops more
    sparks (`torch.sparkChancePerSec`). Each spark is one the player can tap out (5.5, fire in
    the straw); left, the fire spreads as from a candle's spark. On bare ground or wood it just
    burns.
  - It's a loose thing: tap it (it knocks about and showers sparks), roll it, or press and hold
    to carry it, burning, anywhere, into the straw too. Burning, it lights a circle of
    `torch.radius` like a candle's: the hands can't reach into it, it pushes the play space
    out, and it brings hidden things to light.
  - After `torch.burnSec` it dies down and goes out in a puff of smoke, leaving a charred stick
    that crumbles to ash after `torch.charredSec`.
  - (Only `torch.lights` real lights are shared among all the torches, carried and dropped: the
    ones nearest the beest shine.)
- **Skulls and the shrine:**
  - **Skulls:** every smashed skeleton leaves its skull, which pops off and rolls. It's a loose
    thing: tap it and it hops with a clack; press and hold to pick it up. The beest can eat it
    (`food.skull`, calcium, with a bony crunch).
  - **Stacking:** dropped within `shrine.stackReach` of another skull, or of a stack, a skull
    goes on top of it, grinning out at the viewer. Picking any skull off a stack brings it down.
    **Three lying still together** (all within `shrine.clusterReach` of one, or a stack of two
    and one beside it) hop into a stack by themselves, and a beat later the altar rises.
  - **The mausoleum altar:** a stack of `shrine.skullsForAltar` grinds up out of the ground,
    shuddering and raising dust, as a little stone mausoleum: a tomb chest on a plinth with a
    pitched-roofed tomb-house on top and a dark arched door, the three skulls set in a row on the
    ledge in front. It's solid. Only one can be raised. From then on the skeletons are drawn to
    it, not to the beest: any clinging to the beest let go, and they creep to it and kneel round
    it (`shrine.gatherRadius`), bowing with their arms raised; a bannerman stands by it holding
    his banner high.
  - **The altar's order:** the altar brings the skeletons some order. With an altar raised they
    **leave the beest alone** (whatever its fealty: they never turn on it again), but they're an
    unruly rabble, and with nothing better to do they make mischief:
    - **They wander** the light, pausing (`shrine.unruly.wanderSec`).
    - **They bicker:** two idle ones near each other (`shrine.unruly.bickerRange`;
      `shrine.unruly.bickerChance` of picking what next) face off, waving their arms and
      chattering, for `shrine.unruly.bickerSec`, and `shrine.unruly.fightChance` of the time
      **come to blows**: they flail at each other, clattering, jolted by turns, for
      `shrine.unruly.fightSec`, and `shrine.unruly.killChance` of the time one comes apart (its
      skull for the altar).
    - **They steal:** now and then (`shrine.unruly.stealChance` of picking what next, no sooner
      than `shrine.unruly.stealEverySec` after the last theft) one goes for a loose thing lying
      about in the light (not in the box, not a skull), snatches it up and makes off into the dark
      with it, holding it out before it. Out of the light, it's gone, and so is the thing. Tap it,
      grab it or knock it about and it drops it; or snatch the thing back out of its hands.
    - **They pray, if they're put there:** pick one up and set it down (or throw it) within
      `shrine.placeReach` of the ring round the altar, and it kneels in its place there and prays
      for `shrine.praySec`, then gets up and wanders off.
    - **Altar points** (invisible; the debug overlay shows them on the shrine line): every
      skeleton kneeling in prayer at the altar adds one a second (game time). At
      `shrine.pointsForJobs` they take up the altar's work (its focus, below; till then they do
      none of it), the idle ones still making mischief. At `shrine.pointsForSkin` (or
      `shrine.skinFallbackSec` after the altar rose, whatever the points) the skin (5c). The skin
      refused, at `shrine.pointsForBruegel` with the altar at tier `shrine.bruegelTier`, Bruegel
      (5f). Taught order (by Bruegel), they make no more mischief: idle, they kneel round the altar
      and pray of their own accord (and it counts).
  - **The sewage shrine:** a poop dropped, thrown or lying within `shrine.absorbReach` of the
    altar slides into it with a glug and is gone (no flies). After `shrine.poopsForShrine`, it
    becomes a sewage shrine: brown sludge brims out of the door and slops down over the skulls,
    green streaks run down the stone, which goes a sour green, and a brown pool spreads round
    its foot, bubbling and gurgling now and then. A poop taken in draws no flies.
  - **What the altar is for (its focus):** the player chooses by what they put on it. A poop, a
    tuft of straw or a piece of eggshell let go (or lying) within `shrine.absorbReach` of the
    altar slides into it, and counts toward its focus. Poops the skeletons bring count too, and so
    do shells they bring (below). What's been given wanes (`shrine.focusMemorySec`, so the newest
    offerings count most). Whichever of the three stands highest, at `shrine.focusFrom` or more,
    is its focus. Before anything's been given, a sewage shrine is for poop. The altar wears its
    focus on top: sludge for poop, a crown of wheat for straw, a nest with a speckled egg in it
    for eggshell. The skeletons serve whichever it is:
    - **Poop: sanitation, mushrooms and frogs.** They fetch every poop lying about and tip it in,
      as before, but they leave a poop that's growing a mushroom. Each poop taken in is muck in
      the altar:
      - Every `shrine.mushroomEverySec` a little muck brings up a ripe mushroom on the bare dirt
        round the altar's foot (`shrine.mushroomRing`; at most `shrine.maxMushrooms` lying
        about). So the mushrooms keep coming however tidy the skeletons are.
      - Its sludge breeds flies, one every `shrine.flyEverySec` while there's muck (up to
        `shrine.maxFlies` about it), and flies bring the frog (5.5, flies).
    - **Straw: agriculture.** They leave the poops be and farm: the field of wheat beside the
      altar, the reaper at harvest, the cow once enough is cut, the skull pile and the windmill,
      all as in the age of bone (5c). This is so even if the skin was never refused. (Guards
      still come only in the age of bone.)
    - **Eggshell: eggs, and birds.** They fetch loose pieces of eggshell lying in the light and
      tip them in. Every `shrine.eggEverySec` the altar lays an egg: a small speckled egg, pale
      green-blue, that rolls off its ledge onto the ground (at most `shrine.maxEggs` lying about).
      - **An egg** is a loose thing: carried, kept in the bag, thrown. Left lying, it wobbles,
        cracks and hatches after `laidEgg.hatchSec` (not in the bag). A little bird hops out, and
        the shell falls in pieces, more eggshell for the altar.
      - **Eaten** (food `food.egg`, flesh), an egg makes the beest more of a reptile. The first
        gives it reptile traits (as a lizard does: scales, a frill, slit pupils). Each one after
        adds more scales and turns its skin greener and duller, up to `laidEgg.reptileMost` eggs'
        worth.
      - **The birds** are Bosch's little birds of the Garden: a goldfinch, a hoopoe, a
        kingfisher, a robin. They hop about the light pecking at the ground, flutter up and fly
        to another spot now and then, and flit off from the beest when it comes close, or when
        tapped. Up to `bird.max` live in the world at once.
  - **The offering altar:** what the altar's work makes is for the beest: the mushrooms its muck
    brings up (not a toadstool: they know one), the eggs it lays, and the windmill's bread. But
    the skeletons are an unruly rabble: untaught, they leave it all lying about (eggs hatch where
    they lie, bread and mushrooms wait for the player), and make mischief (above). Once they've
    been **taught order** (Bruegel's bargain, 5f), as soon as there's any of it lying about (or
    the naked folk's orchard is bearing), they build the beest an altar of its own, one for all
    of it, in its box: against the long wall on the altar's side, toward the end away
    from it, facing into the box. (With the farm, there's nothing to bring till the windmill's
    up and baking, so the windmill's built first.) They climb into the box, and two of them at a
    time (`offering.builders`) kneel at its ends and work at it; its pieces go up one by one as
    they do, in `offering.buildSec` of their work: six rough blocks of grey stone, two skulls set
    grinning in its face, a slab, a white linen cloth with a red border and a little red cross
    hanging down its front, and a stub of tallow candle at each back corner, lit. It's
    `offering.size` times the model's size.
    - Built, they fetch the goods lying about in the light and carry them to it, climbing in, and
      lay each on its top and bow to it (`offering.bowSec`). It holds `offering.maxGoods`; while
      it's full, they leave the rest lying.
    - What's on it is the beest's: it goes to it and eats from it whenever it's hungry (not only
      when it's very hungry, as with food on the ground), and the player can take a thing off it
      to feed it by hand. An egg left on it still hatches, and the bird hops off.
    - The naked folk (the garden age) build it and stock it too, and lay the apples they pick on
      it, while there's room, rather than at the beest's feet.
    - **Their hats:** taught, the skeletons (and the naked folk) wear wide-brimmed hats of plaited
      straw with a dark band, tipped back and askew, like the harvesters in Bruegel's fields, as a
      sign that they're at work now. Not the guards, the bannermen, nor those with a sword or a
      torch (warriors may come to have their own gear).
    - Knocked about while carrying one, a skeleton drops it where it stands, to be fetched again.
  - **It grows with skulls, by the Fibonacci sequence:** a skull lying still within
    `shrine.skullReach` of the altar (times its size) rolls to it and is set in the ground round
    its foot, grinning outward: each one turned on from the last by the golden angle, out along a
    sunflower's spiral. When the skulls in it come to the next number of `shrine.growAt` (3, 5, 8,
    13, 21, 34, 55, 89) it grinds and grows a size: `shrine.growPerSize` bigger each time (and
    its reach, and the ring the skeletons kneel in, with it). Its **tier** is its size plus one:
    tier 1 at 3 skulls, 2 at 5, 3 at 8, 4 at 13, 5 at 21.
  - **The skin (5c):** once the altar has `shrine.pointsForSkin` points (below), or at the
    latest `shrine.skinFallbackSec` after it rose, as soon as the beest is calm, the scene cuts away, as for the
    merchant, to a close-up against black, lit low and warm and reddish from below with a cold
    edge of light behind: a skeleton caught slipping into a human skin, wriggling its hips as it
    works the skin up over them, head bent to it. The skin is cloth (a soft simulated hide:
    it hangs, crumples, folds and slithers over the bones, faintly moist and blotched with flush
    and the odd blue vein): its legs are on, and he holds the rest up in front of himself by its
    shoulders, limp, the empty face dangling. He's caught: a gasp, his jaw drops, he clutches the
    skin to his bare ribs and stares at you. The world is paused. He pleads (exact text):

    > Mercy! Spare me!
    > I felte shame under the beestes eyen.
    > Lat me covere thise unworthy bones.

    The last line stays up while he waits, head tilted, jaw a little open, hips swaying slowly,
    the skin trembling in his hands. The player answers:
    - **Yes:** pull the skin up (drag it upward), or tap away from it (anywhere but the skeleton
      or the skin). It slithers up over his hips and ribs, wetly, his hands drawing it up to his
      shoulders as he arches back; the sleeves take his arms, the face goes over his skull (his
      teeth and sockets showing through its holes), and he lets out a long, low sigh and
      shivers: *"Wel mote oure newe skyn plese the beest."*
    - **No:** pull the skin down (drag it downward), or poke the skeleton's head. He lets go and
      it slithers down off his hips into a heap round his ankles; he covers himself with his
      arms and hangs his head: *"Nakede bones. As yow list."*

    Then back to the hatchling. Once, per run. **Allowed, every ordinary skeleton that comes
    after (walking in, clawing up, or reforming from its bones) comes as one of the naked folk
    of Bosch's Garden**: pale and slender, smooth as mannequins, small heads with dark eyes and a
    cap of hair (brown, gold, black or red; long, sometimes). They behave as skeletons in
    everything (they creep, grab, kneel, work for the shrine, carry torches) and smashed they
    fall apart into bones and a skull all the same. Bannermen stay bone.
  - **The garden age (allowed):** the skin given, the naked folk are gentle things: they never
    lay hands on the beest (they carry no torches, nor come as guards or skull-bearers), and
    they tend the land. Each, with nothing better to do:
    - **picks apples for the beest:** when an orchard tree is bearing (its next apple due within
      `garden.pickSec`-ish: past 40% of `apple.fruitEverySec`) and fewer than `garden.maxOffered`
      apples lie by the beest, it goes and stands under the tree, reaching up into the branches
      for `garden.pickSec`, and picks one (the apple the tree would have dropped), carries it at
      arm's length to the beest and lays it at its feet (`garden.offerReach`), with a faint chime;
    - **plants the orchard:** an orchard of apple trees is laid out beside the box on bare earth
      in the light (a grid of nine spots `garden.treeSpacing` apart, near the cherubs' gardens if
      there are any, in front of the box if it can be; spots out in the dark come into use as the
      light widens). At first `garden.firstTrees` trees are wanted, and one more with every
      `garden.growEveryApples` apples picked. A soul kneels at a bare spot for `garden.plantSec`
      and a sapling springs up there, to grow into an apple tree as one grown from a core does;
    - **tends a garden:** it kneels in a cherub's garden (or a patch of the unicorn's) for
      `garden.tendSec`, and the garden spreads `garden.tendGrows` times as fast while it does,
      the green of the ground's stain spreading round it too;
    - **bathes:** now and then (`garden.bathChance` of picking its next job, and no sooner than
      `garden.bathEverySec` after its last bath), if there's clear water dug (5.5, water) with
      nobody in it, it goes to the nearest and gets in with a plop: it sits sunk up to its chest,
      leaning back, its arms out along the bank, turning lazily, for `garden.bathSec`, then gets
      out with a splash and goes back to work. **Never in foul water:** the naked folk won't step
      into fetid water at all, and a bather in water that turns gets straight out.
    Otherwise they gather round the beest. Knocked about while carrying an apple, one drops it.
  - **The great cats:** with `cats.atTrees` trees of the orchard bearing (2, then 5), a great cat
    comes slinking in out of the dark, `cats.arriveDelaySec` later, after the lean spotted cat in
    the Paradise panel of Bosch's Garden that slinks off with a rat in its jaws: long and low,
    tawny with dark spots, a small round head with tall ears and pale slit-pupilled eyes, a
    long ringed tail; sometimes it has the rat. They prowl round the orchard (`cats.prowlRadius`)
    and lie in the shade for about `cats.restSec`. A **skeleton of bone** (never the naked folk)
    within `cats.guardRange` of the orchard or the beest, they stalk, low and slow, then rush and
    **pounce** from `cats.pounceFrom` (over `cats.pounceSec`): it comes apart under them. A
    **hound of Hell** there, they fly at, hissing and clawing (`cats.clawDamage` every
    `cats.clawEverySec`; two at most on one hound). Stroked, a cat purrs; poked, it flattens its
    ears and hisses.
  - **The age of bone (refused):** the skin refused, the skeletons organize.
    - **Wheat:** skeletons with nothing better to do (no poop to fetch) farm. A field of
      `bone.plots` plots, `bone.plotSpacing` apart in two rows, is laid out beside the altar
      (to one side of it, or out beyond it: wherever it's in the light, off the box's floor and
      clear of the altar). A skeleton kneels at a bare plot for `bone.tillSec`, scratching at the
      earth, and sows it. Sown, it greens and grows over `bone.growSec`, ripening to gold, ears
      nodding. Cut or grazed, it's stubble for `bone.stubbleSec`, then bare again, to be sown.
    - **The reaper:** with `bone.reaperAt` plots ripe, the earth heaves at the field's inner edge
      and the reaper rises out of it: a giant skeleton (`bone.reaperSize` times one), in a ragged
      hooded robe, with a scythe, a long crooked snath and a great curved blade. It walks
      (`bone.reaperSpeed`) to the nearest ripe wheat, draws the scythe back and sweeps it round
      low (`bone.reaperSwingSec`): everything ripe within `bone.reaperReach` is cut into sheaves,
      and so is anything living in the sweep: a low cherub bursts (no hound for it), and the
      beest, if it's wandered into the wheat, is cut (`bone.reaperHurt` injury; enough of it
      kills: *cut down by the reaper*). With nothing left ripe, it goes back down into the earth
      at the edge of the light. Tapping it: `bone.reaperTapsToDriveOff` taps within
      `bone.tapWindowSec` drive it back into the earth; `bone.reaperHp` in all (a thimbled finger
      counts double) bring it down in a clatter of bones and grave-dust, and its skull rolls free.
      It comes again no sooner than `bone.reaperEverySec` after.
    - **Sheaves:** loose golden bundles of wheat, to pick up, roll or throw. The beest eats them
      (`food.wheat`). Near fire (a blaze in the straw, a candle's flame, a burning torch, within
      `bone.sheafFireReach`) a sheaf catches and burns for `bone.sheafBurnSec`, shrinking to ash,
      and may set the straw alight.
    - **The cow:** with `bone.cowAt` sheaves cut, all told, an emaciated cow wanders in out of the
      dark: ribs and hip bones showing through a hide of dirty white and brown, a sagging spine,
      a bony head with curving horns, a slack pink udder. It wanders (`bone.cowSpeed`) to a sheaf
      lying about, or the wheat, growing or ripe, and grazes it (`bone.cowGrazeSec`), taking it to
      stubble; it fills out a little with every meal (never fat). Tapped, it moos. A hungry
      beest near its udder (`bone.milkReach`) drinks its thin milk (`food.milk`), no oftener than
      every `bone.milkEverySec`; the cow often wanders over to a hungry beest. Once a run.
    - **Guards:** `bone.guardChance` of ordinary skeletons walking in come armed, in dented iron
      helmets with nose-guards, with short swords. They don't grab the beest: they walk a ring
      (`bone.guardPatrol`) round it, faster than the others (`bone.guardSpeed`), and go for any
      cherub that comes within `bone.guardRange` of it: the first stroke (`bone.swingSec`)
      startles it, the second cuts it down (no hound for it). They can be tapped, flung and
      smashed like any skeleton.
    - **The field grows:** with every `bone.growEverySheaves` sheaves cut, the skeletons break a
      new column of two plots at one end of the field (whichever end has room in the light,
      clear of the box, the altar and the windmill), up to `bone.maxPlots`. As the light widens
      with each evolution, there's more room for it.
    - **The windmill:** as soon as the farm's begun, a ring of flat stones is laid by the field,
      at least `bone.millFromAltar` from the altar (in the light, off the box's floor, as near an
      end of the field as it can be), and the skulls go there instead of to the altar: a heap of
      them, six round the bottom, four on those, two on top. Skulls the player drops there, or
      that come to lie still within `bone.pileReach`, roll on too. At `bone.pileSkulls` (12) the
      heap sinks into the earth and a windmill grinds up out of it over `bone.millRiseSec`: a
      squat round tower of grey fieldstone with twelve skulls mortared into its wall, grinning out,
      a cap of black boards, four lattice sails hung with rags of sailcloth, a low dark door.
      Its sails turn slowly in the wind (`bone.sailSpeed`).
    - **Bread:** skeletons carry sheaves lying about to the windmill's door; any sheaf lying (or
      dropped) within `bone.millReach` of it is taken in too. While it has sheaves in, it grinds:
      the sails turn hard (`bone.grindSailSpeed`), the stones rumble, and every `bone.grindSec`
      a round loaf of coarse dark bread tumbles out of the door in a puff of flour. The beest
      eats loaves (`food.bread`); they can be picked up, rolled and thrown. The skeletons take
      the loaves to the beest's offering altar (5.6, the offering altar), building it first if
      there isn't one.
  - **Sanitation duty:** the skeletons now work for it. Each picks the nearest poop nobody else
    is fetching (not one the hidden seed is planted in), creeps to it at `shrine.workSpeed` times
    its pace, scoops it up and carries it at arm's length to the shrine, and tips it in. With
    nothing to fetch they kneel round the shrine. Knocked about while carrying (stunned, picked
    up, flung, smashed), a skeleton drops the poop where it stands.
  - **The banner:** dropped (or thrown) within `shrine.flagReach` of the altar or shrine, the
    torn banner is planted on its roof, stirring in the wind. Once it's a sewage shrine with the
    banner planted, it always has a crew: while fewer than `shrine.crew` skeletons are about, a
    new one claws up out of the ground beside it every `shrine.recruitSec`.
  - **Gathering skulls:** once there's an altar, a skeleton with nothing more pressing (no poop to
    fetch) goes after a skull lying loose in the light that nobody else is after (not one in a
    stack the player is building, nor one by the altar already), scoops it up and carries it at
    arm's length to the altar (or, in the age of bone, to the windmill's heap while there's one),
    and tosses it on from `shrine.skullDropReach`; it rolls in and is set in the spiral. And
    `shrine.skullBearChance` of the ordinary skeletons walking in out of the dark come carrying a
    skull they've dug up out there, for the altar. Knocked about while carrying one, it drops it.
  - Skeletons kneeling or at work can still be tapped, flung and smashed by the player, and
    fought by the beest, as before.
- **Fealty: how the dead stand toward the beest.** One hidden meter, shared by the skeletons and
  the naked folk who come after them, from −1 to +1 (debug: the meter, and a slider to hold it):
  - **Hostile** (under `fealty.hostileBelow`): they come for it, as at the start. They **start
    hostile**.
  - **Their own masters** (between): the **mausoleum altar** makes them so (quickly, over
    `fealty.calmSec`). They kneel at their altar and go about their own work (sanitation, skulls,
    the orchard, the age of bone), as above.
  - **Its servants** (from `fealty.serveFrom`): they dig gems for it (below), as well as their own
    work.
  - **What moves it:** with no altar, hostile. With one, the beest's **demand** (its vanity, from
    the mirror, plus its **cruelty**: `fealty.crueltyPerBroken` for each skeleton broken while
    there's an altar, forgotten over `fealty.crueltyFadeSec`) against its **fear** (its
    crossness times `fealty.fearOfTemper`, plus `fealty.fearOfForm` for a fighting form: beastly,
    or a second form that burns, pecks, tongues or grabs). Demanding more than `fealty.margin`
    beyond its fear, the meter falls: −(demand − fear) × `fealty.rebelGain`, but **with an
    altar they never turn on it** (the altar's order, above): the meter's lower end only means
    they don't serve. Otherwise they serve it as much as it's vain: its vanity ×
    `fealty.serveGain`. They turn (either way) over `fealty.turnSec`. So a vain beest is served
    only if it's feared.
- **Gems:** while they serve it and the altar is at tier `gems.altarTier` or more (8 skulls),
  now and then (every `gems.mineEverySec`, `gems.miners` at a time, and not while
  `gems.maxLying` lie about) a skeleton (or one of the naked folk) goes off to the edge of the
  light (`gems.edgeIn` in from it), scratches at the earth there for `gems.digSec`, raising dust,
  and `gems.findChance` of the time comes back with a **gem** held out before it, which it sets
  down before the beest (`gems.giveReach`) with a bow. Knocked about, it drops it.
  - **A gem** is a cut stone, glassy, glinting now and then: Bosch's crimson, his aquamarine, a
    green or a violet. It's food (`food.gem`, mineral), and goes in the bag.
  - **Eaten,** it crunches glassily and chimes, and **crystals sprout** on the beest in the gem's
    colour, a cluster of glassy shards on its back or its crown, more with each one
    (`gems.crystalPerGem` each); at 1 it's **crystalline** through, and chimes faintly each time
    it lands.
  - **Left lying, it hoards them.** When it thinks what to do (not hungry, not up close), it goes
    after a gem lying within `gems.seekRange` (`gems.seekChance` of the time), takes it up in its
    beak (`gems.pickReach`) and carries it to its **hoard**, where it set the first one down,
    setting it there with a chirp (`gems.hoardReach`). It won't cross the box's standing walls for
    one. A gem taken off the hoard, it goes and gets back. Now and then (`gems.broodChance`) it
    goes and **sits on its hoard** for `gems.broodSec`, settled low, purring, growing content
    (`gems.broodSoothes` of temper a second).
- **Bones:** tap one to crumble it to dust. Pick one up and feed it to the beest (calcium). A
  heap of three or more of one skeleton's bones left lying for `skeleton.reformSec` pulls
  itself together and stands up again.

### 5.7 Evolution

- When it has eaten `evolve.afterMeals` times, the beest evolves (once, for now): it stops,
  curls up, trembles and glows for `evolve.changeSec` while a low drone rises, then comes out
  `evolve.scale` times bigger with a deeper cry.
- Everything it was born with (5.4) carries over. What changes comes from its **diet** (shares
  of plant, animal and calcium; iron counts half as animal) and its **health**:
  - **Straw (plant ≥ 0.35):** it stays a bird, and more so: a crest of quills, feathered wings
    (a fan of separate tapering flight feathers, folded along its sides, spreading as it hops),
    a fanned tail, a longer beak.
  - **Blood (animal ≥ `evolve.dietThreshold`):** less of a bird: the beak shrinks back to a
    toothy snout, ears grow, the wings wither, the tail grows long and bare, the skin reddens.
  - **Calcium (≥ `evolve.dietThreshold`):** rigid: bony spines down its back, knobbly joints, a
    hard angular hide; it hardly sways or squashes and hops lower.
  - **Poor health** (vigour and gut, less welts, dirt, injury and poop eaten, below
    `evolve.poorHealthBelow`): growth goes uneven, one to three of these: a distended limb (one
    swollen, overlong leg, or one huge useless wing); a long neck too weak to lift its head,
    which hangs nearly to the ground; or its beak falls off (and lies in the straw).
  - **Fish** (`evolve.fishShare` of its meals or more): fish traits, as flies give frog ones,
    and it's less of a bird (and not beastly, whatever else it ate): grey-green scales over its
    body, a ragged fin down its back, its wings flattened into fins, a forked tail fin, gill
    slits at its throat, round staring eyes. Its name gains "finned" (or "scaly, finned").
  - **Mostly flies** (more than `evolve.frogShare` of its meals flies or moths): frog traits on
    the same odd little demon, not a frog. Its beak stays, but a pale throat sac hangs under it,
    breathing in and out and swelling for a rattling croak every `evolve.croakEverySec`; its
    eyes bulge up out of its skull, one higher than the other; warts come up across its back in
    a sickly olive, and its skin takes a sallow tinge; its thighs thicken and its toes grow long
    and webbed; and it hops (further) rather than walks. It hunts with a **sticky tongue**: a
    fly or moth within `evolve.tongueReach` gets the tongue shot out at it with a wet thwip, and
    is reeled in stuck to the tip and eaten (or spat out if it isn't hungry). A hungry one
    tongues dead flies and moths lying about too, and an idle one flicks its tongue now and then
    (`evolve.tongueFlickEverySec`). Flies' nourishment is mostly animal, but a fly-eater grows
    frog traits instead of beastly ones, and fewer feathers.
  - **Mushrooms eaten** (each one `evolve.spongyPerMushroom`, up to 1): pale, puffy and spongy,
    and less of a bird:
    - Its skin blanches toward a mushroom's off-white, and its hide is pitted all over with pores.
    - Its body and head puff up round and soft, and its legs thicken like stalks.
    - Its beak shrinks to a short blunt nub, gone soft and pale.
    - Its wings and tail shrink to stubs.
    - It squashes like a sponge when it lands.
    - Mushrooms are plants, but they don't keep it a bird as straw does: the more of its meals
      were mushrooms, the less feathered it comes out.
  - **A cog eaten:** clockwork: a brass wind-up key in its back that turns as it goes, a cog
    turning in a dark window in each flank, brass rivets, and a dry tick, tick.
  - **Roaches eaten** (each one `evolve.bugPerRoach`, up to 1): bug traits: a dark glossy shell
    of plates down its back, long whipping antennae from its brow, and a pair of thin extra legs
    jutting from its flanks; more roaches, more of it. A roach first eaten after the first
    evolution brings these out at the second.
  - **A flower eaten:** it blooms: a great pink pod with spiky petals bursts from its back, a
    frill of petals rings its neck, its skin takes a lilac sheen, and pollen drifts from it.
- **What the new form can do:**
  - **Walk:** healthier than `evolve.walkHealth` (and without a distended limb), it walks with a
    proper alternating stride instead of only hopping.
  - **Sing:** healthy ones (vigour and gut at least 0.6), feathered or blooming ones especially,
    and not beakless, now and then lift their heads and warble a short trilled song (every
    `evolve.songEverySec`; a blooming one's song is higher and purer).
  - **Hunt flies:** beastly ones, and clever healthy ones, stalk flies within
    `evolve.huntRange`, leap at them and snap them out of the air (within `evolve.snapReach`),
    eating them if hungry.
- Every hop now has a crouch before take-off, legs kicking back in the air and reaching forward
  to land.
- The form gets a name for the debug panel, such as "bony, half-beastly, misgrown beest".
- **Round two:** after `evolve.secondAfterMeals` more meals, it evolves again, `evolve.scale2`
  bigger, and the strongest thing in its life so far shapes it, down one of nine paths. Each path
  scores from what it has eaten in all, what it was born with and what has happened to it:

  | Path | Comes from | The second form | Fights skeletons by |
  |---|---|---|---|
  | **Fire** | Ember skin (most), or fireproof | Ember fiend: black horns, a crest of living flame down its back, burning eyes, sparks | **Burning:** a gout of flame from its mouth; the skeleton comes apart in blackened bones (and the straw may catch) |
  | **Ice** | Cold at hatching | Frost beest: pale blue, a ridge and crown of icicles, an icy beak, frosty breath | **Pecking**, and the peck freezes it, rimed and glittering, for `fight.freezeSec` |
  | **Flight** | Feathered (straw) | High-flier: great wings of long separate flight feathers that fold at its sides and fan open and beat as it hops, a fanned tail | **Pecking** |
  | **Flies** | Frog traits, flies and moths eaten | Toad-tongue: crowded with warts, sallow green, the tongue (it gets one if it had none) | **Slapping with its tongue** |
  | **Mushroom** | Mushrooms eaten | Fungal beest: puffier still, the beak nearly gone, shelves of bracket fungus up its flanks. On a mostly mushroom diet, a mushroom cap and spores (below) | **Grabbing:** seized, shaken and flung |
  | **Blood** | Beastly, blood drunk | Gnasher: tusks, a hump of muscle, raw red skin, hooked claws | **Pecking** (biting) |
  | **Music** | The heavenly choir (most), or musical | Choir beest: a row of brass organ pipes up its back that thrum as it sings, a gold sheen | **Charming with song:** skeletons near it stop, sway with their arms up, and wander off into the dark |
  | **Clockwork** | A cog eaten | Clockwork beest: brass plates, gears turning on its back and flanks, ticking | **Grabbing** |
  | **Poop** | Poop eaten | Dung beest: crusted with dung, a stink rising, three flies circling it | **Grabbing** |

- **The fungal beest's cap and spores:** if, when it goes the mushroom way, at least
  `evolve.mushroomCapShare` of all it's eaten has been mushrooms, its own head grows into a
  mushroom.
  - **The cap:** a broad brown dome flecked with cream, pale gills under its brim. It grows out of
    the top of its skull and sits on it like a hat, overhanging its eyes. (It isn't a mushroom
    plant set on its head.)
  - **Spores:** it breathes out pale spores as it goes, and they settle round it, within
    `spores.reach`:
    - A poop there grows its mushroom `spores.speed` times as fast, in the light as well as the
      dark.
    - Every `spores.sproutEverySec` a ripe mushroom comes up by itself on bare dirt somewhere
      in reach (at most `spores.maxSprouts` of these lying about).
- **Fighting back:** a second-evolution beest strikes at a skeleton within its reach
  (`fight.reach`, by how it fights; one clinging to it first), every `fight.everySec`. Blows
  take `fight.damage` of a skeleton's hit points (`skeleton.hp`); one that's left standing is
  knocked back and stunned. Flung, a skeleton breaks where it lands (a bannerman instead loses
  `fight.throwDamage`). Charmed ones dance for `fight.charmSec`, then go.
- **Round three: the adult.** After `evolve.thirdAfterMeals` more meals it evolves a third time,
  `evolve.scale3` bigger again, into its adult form: rounder and fuller (a broad round body, a
  bigger head, thick legs). The world opens up round it (`dark.growThird`).
  - **Composed, unless neglected:** in good health it comes out steadier and calmer: its balance
    rises to at least `evolve.adultBalance`, its mania falls to `evolve.adultCalms` of what it
    was, its wit to at least `evolve.adultWit`, so it sways, jitters and stumbles far less. If
    it's been neglected (health, as in round one, below `evolve.neglectedBelow`) it stays derpy:
    lumpy, one leg short, one eye bigger than the other, its name "lumpen".
  - **Its family, from the side the world is on:** **bone** (the skin refused, the altar's
    tier, the windmill, the field): pale and bony, with a ridge of knuckled vertebrae down its
    back and plates at its shoulders; **garden** (the skin given, cherubs' gardens, the fountain's
    stage, apple trees): a mantle of moss and leaves over its back, with a few flowers in it; or,
    with neither, **plain**.
  - **Its personality, from what the world has been like round it:** each scores from the world,
    and the highest wins (the debug panel can choose one).
    | Personality | Scores from | Looks | Does |
    |---|---|---|---|
    | **Royalty** | The altar's tier, a banner on it, the windmill, the fountain's stage, the heavenly choir, a singer, a content beest, vanity | A crown (gold, or for the bone family set with finger bones) with a red jewel, a red mantle over its back trimmed with ermine | **Encourages worship.** Every `adult.courtEverySec` it **holds court**: a fanfare, its head held high, and for `adult.courtSec` every skeleton or naked soul not at work comes and kneels in a ring round it (`adult.courtRing`), bowing. Its subjects never lay hands on it. |
    | **Nurturer** | Gardens, the unicorn's patches, the fountain's stage, apple trees, the field, petting (`handle`), flowers eaten, a content beest | A wreath of leaves and little flowers round its neck, big soft eyes | **Tends the land and blesses the folk.** Every `adult.tendEverySec` it either goes to a skeleton or naked soul and **blesses** it (touching it with its beak, in a shimmer of gold: it glows faintly gold from then on and never grabs at the beest), or **tends the land** for `adult.tendSec`: on the garden side, garden springs up round it as it goes (as in the unicorn's hoofprints); on the bone side, it stands in the wheat and the growing wheat within `adult.tendReach` grows `adult.tendBoost` times as fast. |
    | **Tyrant** | Skeletons smashed, cherubs killed, pokes, a cross beest, a meaty diet, skulls, bones and cherubs eaten, a second form that burns, pecks or grabs | A black crown of iron spikes, a spiked iron collar, tusks, red eyes, darker skin | **Eats skeletons and fleshies.** Every `adult.eatEverySec` (sooner if hungry) it picks one out and runs it down; the one it's hunting cowers, shaking, when it comes near, and within `adult.devourReach` it's **devoured** whole, with a crunch (a naked soul in a spray of red): `food.bone`, or `food.flesh` for a soul. The rest are afraid: they scatter from it (`adult.fearRange`). And when it squats, `adult.soulChance` of the time what comes out is not a dropping but a **little naked soul**, small and squealing, which runs off into the dark. |
- **Round four: the turn.** After `evolve.fourthAfterMeals` more meals it changes a fourth time,
  `evolve.scale4` bigger, and its body takes one of four shapes, its **plan**: whichever its life
  has leaned toward most (the debug panel can choose). The aim isn't to remake the painting's
  figures one for one, but to let the simulation lead toward them: what it's lived through decides
  what it becomes.

  | Plan | Scores from | Looks | Does |
  |---|---|---|---|
  | **Upright** (the Garden's hybrids: a beast's head on a man's body) | A base for every adult (`evolve.uprightBase`); the mirror's upright urge; wit (reading); vanity; a kettle worn as a hat; the dead and the folk serving it (fealty) | It stands up: two long straight legs on flat feet, its body upright, bare arms with five-fingered hands where its wings were (its grown wings, if any, stay). Its own head (beak, snout, whatever it grew) stays, on top now | Walks upright, arms swinging; holds its arms out when cross, folds them when content |
  | **Beast** | A beastly second form (blood, flight, flies), fish eaten, bestial traits, mushrooms | Down on all fours: its wings grow into forelegs, its body heavier, its head low and forward | Trots, four legs in turn |
  | **Sprouting** (after the fruit-selling owl on his nest of human legs) | The owl's red fruit eaten (`sprout.perFruit` each), naked souls' flesh eaten (`sprout.perFlesh`) | Pale, raw-pink human limbs come out from under it: legs splayed down round it to the ground (plump thighs, knees up, flat feet), and arms reaching out from its sides with hands. It starts with `sprout.start` (a leg, an arm), and a new one squirms out, with a squelch and a jolt, every `sprout.everyMeals` meals, up to `sprout.max` (two legs to every arm); each takes `sprout.growSec` to come out | Walks on all of them, each leg shuffling in its own time; the arms grope slowly about, swinging as it goes |
  | **Insect** | Roaches and beetles eaten, moths eaten, poop eaten (the dung path), lights burning | One of two (below) | |

  - **Scarab** (the insect from poop and beetles, more Egyptian than Bosch): a domed shell of
    lapis and gold down its back, two more pairs of thin legs, short clubbed feelers, dark rims
    round its eyes, and a golden **sun disc** hanging above its head. It **rolls dung**: now and
    then (`scarab.rollEverySec`) it goes to a poop lying about within `scarab.reach`, gets behind
    it and rolls it along the ground (`scarab.pushSpeed`) to somewhere else in the light for a
    while (`scarab.rollSec`), the poop growing round into a ball (`scarab.ballGrow` times its
    size), then leaves it: a dung ball, which is still a poop (it rots, it can be eaten, carried,
    strawed).
  - **Moth** (the insect from moths and lights): broad mottled moth wings with an eyespot on
    each, feathery antennae, a ruff of pale fur at its neck. **Drawn to the lights:** now and then
    (`moth4.flyEverySec`) it goes to the nearest lasting light within `moth4.reach` (into the
    dark, if that's where it is) and circles it for `moth4.circleSec` (`moth4.circleRadius` out),
    wings beating, shedding dust. It doesn't walk: it flutters, its hops floating `moth4.hopLift`
    times higher.

- **Grace: the Creator's aspects.** Apart from its plan, it carries something of the young,
  Christ-like Creator in the Eden panel, from none to a lot: its **grace**, from the holy things in
  its life (the fountain's holiness `grace.perHoly`, the blessings it's given as a nurturer
  `grace.perBlessing`, petting `grace.pettedFor`, being content `grace.ofContent`, the heavenly
  choir `grace.ofChoir`, red fruit eaten `grace.perFruit`) and the player's own blood it has drunk
  (`grace.perFingerBlood` a meal: a pricked finger, offered), less its cruelty (cherubs killed
  `grace.perCherubKilled`, skeletons smashed `grace.perBroken`, pokes `grace.perPoke`). Each threshold passed adds an aspect, whatever its plan (a fish-beest can have
  stigmata hands as well as an upright one can have his face):
  - `grace.stigmata`: **wounded hands.** If it has no hands, small pale human hands sprout where
    its forelimbs are (forelegs, an insect's front legs, under a moth's wings); each palm has a
    red wound, and an upright one's feet too (a sprouting one's: every hand and foot it grows); now and then (`grace.dripEverySec`) a drop falls.
  - `grace.robe`: **a rose robe**, as the Creator's: upright, a long robe to its feet; otherwise
    a rose cloth over its back.
  - `grace.blessing`: now and then (`grace.blessEverySec`) it stops, **raises its right hand in
    blessing** (or right foreleg) for `grace.blessSec`, in a shimmer of gold, and **looks out at
    you**, turned to the view, while it does.
  - `grace.face` (upright only): its own face gives way to a man's, recognizably the Creator in
    the PS1 way: young, a short brown beard, long hair parted in the middle, calm dark eyes.
  The form's name says so: "wounded", "robed", "blessing", "graced". (The debug panel's "turn"
  row gives round four at once, choosing its plan and grace or leaving them to its life.)

- **The throne.** Not a round or a tier: any adult (from round three on) that grows vain or
  despotic enough comes to it, whatever its personality, plan or grace. What it does there, and
  what the throne looks like, comes out of the same few things in its life, so a Christ-faced
  vain beest blessing the naked folk from a rose throne and a blue bird-headed tyrant swallowing
  them off a latrine are two ends of one system, with every mix between.
  - **Its claim**, a score checked as it lives (`throne.checkEverySec`): its vanity
    (`throne.ofVanity`), its royalty and tyrant scores from round three (`throne.ofRoyalty`,
    `throne.ofTyrant`), how much the dead serve it (fealty above 0, `throne.ofServed`), its
    cruelty lately (fealty's, `throne.ofCruelty`), the folk it's devoured as an adult
    (`throne.perDevoured` each), the kettle worn as a hat (`throne.ofKettle`) and standing
    upright (`throne.ofUpright`). Held at `throne.claimAt` or more for `throne.claimSec`, while
    it's idle, **a throne rises**: the ground shakes and it grinds up out of the earth over
    `throne.riseSec`, in a cloud of dust.
  - **Where:** over an open hole into the abyss, if there's one it can get to within
    `throne.pitReach` (the Prince's latrine over the pit). Otherwise wherever it is: against the
    back wall if it's in the box, out in the light if the walls are down. It always faces you.
  - **Its two leanings**, both 0 … 1 and worked out afresh at every audience:
    - **Appetite:** its tyrant score (`throne.appetiteOfTyrant`), its cruelty
      (`throne.appetiteOfCruelty`), a meaty diet (`throne.appetiteOfMeat`), being hungry
      (`throne.appetiteOfHunger`) and a beastly form (`throne.appetiteOfBeast`), less its grace
      (`throne.appetiteLessGrace`).
    - **Benevolence:** its grace (round four), and its nurturer score (`throne.blessOfNurturer`).
  - **What the throne looks like** is fixed as it rises, from those leanings, its vanity and its
    family; any mix of them shows at once:
    - Plain oak, high-backed, with arms. **Foul** (appetite `throne.foulFrom` or more): the
      seat is a latrine, a round hole in it, and its legs stand in clay jugs; over the pit it's
      open beneath, otherwise a great clay pot sits under it. **Spiked** (tyrant score
      `throne.spikesFrom` or more): iron bands and a row of iron spikes along its back and arms.
      **Vain** (vanity `throne.mirrorFrom` or more): a round mirror set in the top of its back.
      **Bony** (the bone family, or `throne.skullsAfter` devoured): skulls on the ends of its
      arms. **Gilded** (benevolence `throne.gildFrom` or more): the oak turns to gold, with a
      rose cushion and a rose cloth over its back; past `throne.canopyFrom`, a rose canopy on
      two gold posts, and a gold sunburst at the top of its back.
    - **The holy tyrant's throne** (gilded, and foul or spiked as well): a reliquary. Everything
      is gold, the spikes too and the skulls gilded, the sunburst's rays are spikes, and under
      the latrine's hole, in place of the clay pot, a great gold chalice.
    - Its name says which: "latrine-throne", "throne over the pit", "spiked throne", "vain
      throne", "throne of grace", "reliquary throne", or plain "throne".
  - **Sitting:** it goes to the throne, climbs up and sits, facing you, its legs out over the
    seat's edge, for `throne.sitSec`; then it gets down and goes about its life for
    `throne.offSec`, and goes back. It gets down sooner if it's very hungry, picked up, grabbed
    or knocked over. While it sits, its own adult ways (court, tending, hunting) wait, and the
    folk never lay hands on it.
  - **Audiences:** every `throne.audienceEverySec` while it sits, the nearest skeleton or naked
    soul about (not one heard in the last `throne.againSec`) is called up: it walks to the foot
    of the throne (`throne.footOut` in front) and kneels for `throne.kneelSec`. Then two rolls:
    - Its benevolence: it **blesses** the one kneeling. It raises its right hand (if it has the
      blessing, else it bows its head over it), and the one kneeling glows gold from then on and
      never grabs at it.
    - Its appetite: it **swallows** it. It leans down, seizes it, lifts it to its mouth and gulps
      it down whole (`food.bone`, or `food.flesh` for a soul, as the tyrant's devouring). After
      `throne.passSec` it strains, and the one swallowed drops out beneath the seat: over the
      pit, down into the abyss, gone; in the pot or the chalice, a skeleton comes out as a
      clatter of bones that sink away, and a soul as a little naked soul, squealing, that runs
      off into the dark.
    - Both: blessed first, and then swallowed (the holy tyrant's way, but any mix can do it);
      what comes out of a blessed one still glows gold. Neither: it nods, and the one kneeling
      backs away and goes about its business.
  - **Offerings:** a skeleton or soul you carry and set down near the foot of the throne
    (`throne.offerReach`) while it sits is called up at once, and judged the same way. Food set
    down there it leans down and eats.
  - **Overthrown:** if the dead turn on it (fealty going hostile because it demands more than
    it's feared for, 5.6) while it sits, they rock the throne for `throne.toppleSec`, and it
    topples: the beest is thrown down, and the throne lies broken on its side and sinks away
    into the earth over `throne.sinkSec`. Its claim has to hold for `throne.againAfterSec`
    before another rises.
  - Debug: the panel's **throne** button raises one at once (an adult first, if need be), with
    the leanings its life gives it or as chosen: **vain**, **foul**, **holy** or **holy
    tyrant**; **audience** calls the next one up now.

- **Round five: the figure** (to come, the next to build): what the fourth plan was heading for.
  - **The Prince of Hell:** an upright tyrant wearing the kettle. Blue-skinned, the kettle become
    a cauldron on its head, its feet in jugs. Its throne (above) is the foul one over the pit.
  - **The Eden Lord:** an upright nurturer at the top of its grace: the Creator himself, his
    right hand raised; he brings the folk together, and gardens come up where he walks.
  - Later: the Tree-Man as a figure the beest becomes (bone, eggshell, calcium; the world's own
    Tree-Man grows out of the giant peach, 5.7d), the sow-nun (royalty and greed: coins, the
    bargain), the merman (fish), the great bird the folk ride (flight); the scarab and the moth as
    insect figures; the sprouting one as the owl itself, squatting on its nest of legs and selling
    the fruit it grew from.

#### The Garden's characters (a catalogue, for where the beest can go)

- **Eden (left panel):** the young, Christ-like Creator, his right hand raised in blessing, his left
  holding Eve's wrist, no crown or halo, looking out at the viewer (grace, the Eden Lord); the
  Fountain of Life with its owl (the fountain); the unicorn (the unicorn); a three-headed lizard
  and a three-headed bird, a sea-unicorn, a spoonbill-fish (still to come).
- **The Garden (centre):** a man embracing a giant owl (the fruit merchant); couples in bubbles;
  figures riding giant birds (the great bird); a fish walking on land, mermaids (the merman, fish
  traits); giant strawberries and cherries (red fruit); riders on unicorns and beasts; the naked
  folk (the naked folk).
- **Hell (right panel):** the bird-headed Prince on his latrine-throne, swallowing and excreting
  the damned, a cauldron on his head (the kettle hat, the Prince); the drunkard vomiting into the
  pit, the miser excreting coins; the sow in a nun's veil pressing a quill and a contract on a
  man (the sow-nun); the hare carrying a man (the hell-hare); knives between giant ears; a man
  crucified on a harp, a lute, a hurdy-gurdy, pink bagpipes, a choir singing from a score on a
  backside (the minstrel, the choir); the Tree-Man, his eggshell body on tree-trunk legs in boats
  (the Tree-Man); the burning city; the hounds.

### 5.7b The merchant

`merchant.afterHatchSec` (game time) after the beest hatches, once it is calm (not eating,
held, or in the dark), a merchant shuffles out of the dark
behind the box: a red devil wound in dirty bandages. His sharp teeth, red lips, burning eyes and
horns show through the wrappings, and here and there a glimpse of red skin; the rest is
covered. While he's here only he, his shears and his wares take touches, and **the game pauses**:
from his arrival until he turns to leave, nothing else moves and no timer runs (hunger,
digestion, flies, skeletons, fire, growth), so there's time to read and choose.

He says, a line at a time:

> Is that a beest that ye han?
> I can selle yow thynges to make it thryve.
> I axe but a smal prys...
> A fynger.
> Ye nede but oon. So manye ye han to spare.

Then he holds his shears out toward the player, snicking them open and shut, and asks
(the text stays up, but taps go through it):

> Be we acorded?

- **Tap the shears:** the view closes in on the shears and the player's own hand, alone against
  the dark (his hand isn't seen). The hand reaches out toward him, trembling; the shears turn and
  come down over a finger (the ring finger, `merchant.snipFinger`; never the pointer), and snip:
  a grinding scrape, a crunch and a wet click. The end of the finger drops away with a few drops;
  no more than that. The stump bleeds for `blood.bleedSec`, like a pricked finger (5.5). He
  chuckles:

  > The bargayn is maad.
  > Chees what yow liketh of my ware.

  Three wares are laid out on a scrap of cloth, drawn at random from five: a **bell**, a
  **thimble**, a **candle**, a **ball** and **holy wafers** (so not every run sees each). (The
  **book** is his second visit's, 5.7c.) Tap one to
  take it; the others go back under his wrappings. He says:

  > God yeve yow good day.

  and walks back into the dark. The ware is dropped into the box.
- **Tap his face instead:** he flinches back with a hiss and swears, one of these at random (not
  the same twice running):

  > Lat be!
  > Stynt, I seye!
  > Thou horeson!
  > The devel fecche thy beest!
  > Thou lurkynge horeson!

  but **he doesn't go**: there's no sending him away. He holds the shears out again (*Be we
  acorded?*) and waits; poke him as often as you like, sooner or later it's the shears (touch
  them, or anywhere near them). Every visit he takes a finger.

#### The wares

The things that are for using up close, tapping and handling (the bell, the thimble, the book, and
the sponge), are drawn bigger than life (`bell.size`, `thimble.size`, `book.size`, `sponge.size`):
they needn't be to scale as other things are.


- **Bell:** a loose thing. A tap knocks it about and rings it; press and hold to pick it up,
  and jiggle the finger (faster than `bell.jiggleRing` screen heights a second) to ring it. It
  also rings when it lands hard. Wherever it rings, the beest heads there for `bell.callSec`
  (it can be lured toward the walls, or into the dark).
- **Thimble:** a tap, or press and hold, puts it on (a small thimble shows in the top corner).
  With it on:
  - skeletons take half the taps, rounded up: one to stun, two more to scatter;
  - `thimble.tapsToBreakLock` taps on the fallen lock burst it open, with a clatter of iron, and
    inside is a brass **cog**: a loose thing, and food. Eaten, it makes the next evolution
    clockwork;
  - the finger can't be pricked on the broken lock (and the bleeding stops);
  - `thimble.tapsToSplinter` taps on any board of the box (a wall, standing or fallen, or the
    lid) break it into splinters, which can be nudged and picked up. A wall broken away leaves
    that side open, as a fallen one does; breaking the back wall drops the lid.
  - **Digging water:** rubbing the bare earth back and forth (out in the light, not the box's
    floor, a fallen wall, a hole, the field or by the altar) scratches it up: a dark scrape
    `water.radius` across appears under the finger and darkens as it deepens. After
    `water.digsForWater` changes of direction, water seeps up into it with a glug and a trickle:
    a little pond, dark blue and glinting. Scratch beside it (within two of its widths) and the
    new scrape fills sooner (`water.digsToExtend`), and joins it: ponds dug touching run
    together into one water, a stream. A bare finger's strokes on the earth do nothing.
    - **Clear water breeds fish:** `water.firstFishSec` after it fills, and then every
      `water.fishEverySec`, a little carp (dull bronze-olive, a ragged fin, a round staring eye)
      comes up out of the mud, up to `water.fishPerSite` for each scrape of the water. They
      swim slowly about (`water.fishSpeed`), tails waggling, keeping to their water. Tapped, one
      darts off with a plop. **Press and hold to catch one:** it comes out of the water, a
      loose thing to carry; on the ground it flops about for `water.flopSec`, then dies. Put
      back in clear water, it swims off again. The beest eats them (`food.fish`; see 5.7 for
      what a diet of fish does), and a hunting beest snaps them up out of the water.
    - **Fish out of the water:** a fish that's lived `water.fishLeaveSec` in clear water leaves
      it, with a splash. **In a garden** (green on the ground's stain at least `fishFolk.wingsGreen`
      m² more than plague) it grows wings, pale feathered ones edged in blue, and beats up out of
      the pond (`fishFolk.flierGrow` times its size), and swoops and bobs about the light
      (`fishFolk.flySpeed`, `fishFolk.flyHeight` up) for about `fishFolk.flySec`, then flies off
      into the dark. **Otherwise it grows legs**, a pale man's, plump-thighed, and stands up out of
      the water on them (`fishFolk.walkerGrow` times its size), a fish on top, its face up and
      forward, as a mermaid turned about (after the fish walking on land in Bosch's Garden). It
      wanders the light high-stepping (`fishFolk.walkSpeed`), pausing to look about, round water
      and not through it, for about `fishFolk.walkSec`, then walks off into the dark. Tapped, a
      walker hops and scurries off; a flier darts. (Debug: **fish out** sends the oldest fish
      out now.)
    - **Skeletons won't go into water:** a skeleton's way to wherever it's going goes round water,
      never through it (the naked folk don't mind clear water; foul, they keep out of too).
    - **Poop turns it fetid:** a poop that comes to lie in the water sinks with a plop, and the
      whole water turns: green and scummed, bubbling. Any fish in it die and float, belly up.
      Lizards crawl up out of fetid water as out of the hole into the abyss (5.7c: every
      `lizard.everySec`, chance `lizard.chance`, up to `lizard.maxOut`), and go back down into
      it. Left alone for `water.clearsAfterSec` with no more filth in it, it clears.
- **Candle:** a loose thing that stays upright; press and hold to carry it. Its flame flickers
  (and gutters when it's knocked or carried) and lights the ground round it. Within
  `candle.radius` of it the grasping hands can't reach the beest, even out in the dark. After
  `candle.mothAfterSec` a pale moth comes and spirals round the flame (another
  `candle.mothEverySec` after each one is gone). A tap kills it and it drops: a dead moth is
  food (`food.moth`), picked up and fed like a dead fly. A hunting beest catches it out of the
  air like a fly. More on light later.
- **Book** (offered on his second visit, 5.7c): a little book bound in red leather, with brass clasps, lying flat. Tap it to flip it
  open (the cover swings over on the spine) or shut. Press and hold to carry it; it goes in the
  bag.
  - **Up close:** double-tap it (the first tap's flip is undone) and the view comes down over it,
    looking (nearly) straight down on it from your side (`book.viewHeight`, `book.viewBack`,
    `book.viewFov`), so it fills the view, the bag open along the bottom. Tap it to open or shut
    it; pull pages out (below): up close a torn page goes **straight into the bag** (if there's
    room; else it flutters down beside it). What comes after the beest out in the world holds
    still, as when it's seen to up close. Tap anywhere else to look up again; picked up, taken
    or burnt, the view pulls back by itself.
  - **Tearing out pages:** open, pull a page across: a stroke over it lifts the right-hand page
    off, hinged at the spine, further the further the finger goes, with a papery rustle, and at
    `book.tearPx` it tears out (one a stroke; lift the finger before the next). There are
    `book.pages` in all; the page block thins as they go. Out in the world it flutters down
    beside it: a leaf of blackletter with a red initial. A page is food (`food.page`, paper: plant),
    and **any beest eats one**, full or picky (only poisoned, it won't): held out to it, or lying
    within `book.pageReach` (it goes and eats it, `book.pageChance` each time it thinks what to do).
  - **Torn bare** (no pages left): only the boards and a stub of paper. It's no use: nothing to
    tear, and the beest won't read it. But it **burns**, and it goes on a **muck heap**: left with
    a poop out on the bare dirt, it's worked in as a tuft of straw is (5.5, mushrooms: its
    mushroom comes up the faster).
  - **Burnt:** any book in flame for `book.burnSec` (a blaze in the straw, or held in the
    candle's flame) chars black, smoking, and burns away in a puff of ash, pages and all.
  - **Reading:** left open within `book.readReach` of the beest (in the light), **any beest**,
    short of starving (hungry is fine), goes to it (`book.readChance` each time it thinks what to
    do) and reads, for
    `book.readSec` (not one torn bare): standing at its side, head down over it, bobbing along the lines, a page
    turning over now and then (`book.turnEverySec`). Each second it reads it grows wiser
    (`book.witPerSec` of wit: steadier, cleverer, 5.4), shrewder (`book.shrewdPerSec`) and more
    pious (`book.pietyPerSec`). Shut it, take it, or let it starve, and it stops.
  - **Given to it:** carry the book (out of the bag, or picked up) and let it go within
    `book.giveReach` of the beest, and it's a gift. The book falls open at its feet. The beest
    looks up at you with a pleased chirp, bends over it and reads, longer than when it finds a
    book (`book.givenReadSec`), and everything it gets from it comes `book.givenMult` times as
    fast. When it's done it looks up at you again. Starving, it won't (a shake of the head), and
    torn bare there's nothing to read.
  - **Wise, shrewd and holy:** what reading gives it stays.
    - **Wise:** its wit (5.4): steadier, cleverer.
    - **Shrewd** (a trait, 0 … 1):
      - It can tell a toadstool now (`book.wiseToToadstools` shrewd or more), and spurns one
        offered, as a picky beest spurns food.
      - Each time a skeleton reaches for it (at most once in `book.slipEverySec` for each), it
        may (`book.slipChance` for each of shrewdness) sidestep with a hop. The skeleton grabs
        at air and stumbles.
      - Its lids sit a little lower, knowing (5.5, its face), and it glances up at you more
        often.
    - **Inclined to holiness** (piety, a trait, 0 … 1):
      - It grows its grace in round four (`grace.ofPiety` at its most) and leans it toward the
        nurturer in round three (`evolve.nurturerOfPiety`).
      - On a throne, it's kinder: more benevolent (`throne.blessOfPiety`) and less hungry for
        its subjects (`throne.appetiteLessPiety`).
      - At `harpist.pietyFrom` it's devout: one of the holy things that bring the harpist down
        (5d, the band).
      - From `book.prayFrom`, when it's calm, fed and has nothing else to do, now and then
        (`book.prayChance` for each of piety) it **prays** for `book.praySec`: head bowed, eyes
        shut, still, a soft chord and gold motes rising off it.
  - **Sigils:** each page the beest eats is **one sigil**: at a random moment within
    `sigil.withinSec` of eating it (held back while it's seized, held or eating), it opens its
    beak wide, head up, and speaks it: a many-voiced intoning, and a glowing glyph (new each
    time, coloured by what it does) hangs turning in the air before it. A moment later, one of
    these, at random:
    - **Transform:** the nearest loose thing within `sigil.reach` becomes another of the same
      rarity, in a glitter of motes: common (an apple, a skull, a page; and anything else) or
      rare (a gem, a sword, a sponge). Lasting.
    - **Explode:** the nearest skeleton (or else the nearest loose thing, not right by it) bursts
      in fire and dust with a crack and a thump, the ground jolting: skeletons within
      `sigil.blastReach` break apart, loose things there are thrown (`sigil.blastPush`), a thing
      that burst is gone. The beest startles.
    - **Light:** a ball of light floats up and drifts round it, glowing, for `sigil.lastsSec`.
    - **Poop:** a burst of poop all round it (`sigil.poops`). Lasting.
    - **Tone:** a sustained, beating tone for `sigil.lastsSec`: skeletons (and naked folk)
      within `sigil.toneReach` stand transfixed, swaying, letting go of it; its pet stops still.
    What isn't a lasting change goes on for `sigil.lastsSec`, its glyph hanging there as long;
    the others' glyphs fade after a moment.
- **Holy wafers:** a parcel of four holy wafers, thin pale hosts each pressed with a cross,
  stacked and tied about with a red ribbon in a cross, a bow on top (`wafer.size` times its
  model). A loose thing: press and hold to carry it. **A tap unties the ribbon** (out in the
  world or in the bag; a rustle, the ribbon's gone), and the four wafers slide apart into a
  **stepped stack**, each to be seen (in the bag, the ones left show face on in a row, like
  spread coins). Untied, the parcel deals out **one wafer at a time**, the top one first:
  - **lying in the world,** a drag (no press-and-hold) takes the top wafer off the stack, under
    the finger;
  - **in the bag,** each drag out takes one wafer out, under the finger;
  - **up close** (5.0, the close-up), a drag from the bag to its beak feeds it one;
  the rest stay put, one fewer each time; the last one taken, the parcel's gone. Still tied, a
  tap knocks it about and it comes out of the bag whole.
  - **A wafer** is food (`food.wafer`: good food), and **any beest takes it gladly** (relishes
    it), full or picky (only poisoned, it won't): **held out to its beak it's taken at once**, as
    a treat is, hungry or not, and fed to it up close. Eaten, gold motes rise off it with a chime, and
    it's more inclined to holiness: `wafer.pietyEach` more piety (5.7b, the book: inclined to
    holiness). It blesses the fountain as fruit does.
  - **All four fed to the beest** (`wafer.forHalo`): it's crowned with a **halo**, a pale gold
    ring over its head (as the heavenly choir gives, 5.7b, the bell's song). A wafer lost (down a
    hole, stolen, eaten by something else) and there's no halo from them.
- **Ball:** a leather ball, red and cream in bands, stitched, fist-sized (`ball.size` times its
  model's 3 cm radius). A loose thing: it bounces and rolls;
  a tap pops it up; press and hold to carry it; it goes in the bag.
  - **A toy:** lying within `ball.playReach`, a beest that isn't hungry goes to it
    (`ball.playChance` each time it thinks what to do) and knocks it on with its beak
    (`ball.push`), chirping and bouncing after it: each knock makes it a little more content
    (`ball.soothes` of temper).
  - **Burnt:** in flame for `ball.burnSec` (a blaze in the straw, or held in the candle's flame)
    it scorches, smokes, and splits open with a crack: inside is a **rat**.
  - **The rat** (its pet): grey-brown, pink-eared, with a long pink tail. It follows the beest
    about, scurrying up when it falls behind (`pet.keep`), sniffing about by it, squeaking now
    and then, and scrambling over the box's walls as the skeletons do. While the beest has it,
    it's content (`pet.soothesPerSec` of temper; a kind beest, one already content,
    `pet.kindTimes` as much).
  - **It dies** if the player pokes it `pet.pokesToKill` times within `pet.quickSec` (each poke a
    squeak and a jump), or if the beest is savage (fierce, as when it goes after cherubs) and,
    near it (`pet.savageKillPerSec` a second), turns on it and snaps it up. Dead, it lies on its
    back: food (`food.rat`, flesh). Eaten, it gives the beest **mammal traits** at once: tufts of
    brown fur over its back, round pink-lined ears, whiskers, a warmer brown skin (a second rat:
    shaggier).
  - **Melancholy:** its pet dead, the beest is melancholy for `pet.griefSec`: its head hangs, it
    hops listlessly (less often), and now and then it sighs.

#### The merchant again (5.7c)

`merchant.secondAfterSec` (game time) after the beest's second evolution, once it's calm, the
merchant comes back, with another bargain:

> Ywis, the beest wexeth wel and faire.
> Peraventure ye wolde chaffare with me?
> A yifte of greet merveille, in eschaunge for but oon fynger that ye nede nat.

then *Be we acorded?*, and so on as before (the same lines for the deal, the farewell and the
curse). If the player agrees, the shears take another
finger (`merchant.secondFinger`, the little finger); the hand shows the stump of the one he took
before. Poked in the face, he swears and waits on the shears, as before. His wares this time, all three laid out
on the cloth: the apple and the shovel (below), and the **book** (its ways are told with the
wares, 5.7b). (The kettle, below, is his third visit's.)

- **Apple:** a big red apple (`apple.size`, bigger than the hatchling's head), food
  (`food.apple`). The beest eats it in `apple.bites` bites, each a share of it: a pale scoop of
  flesh, flecked with a pip, out of the side turned toward it, with a crunch. The apple stays
  where it lies between bites (the beest comes back to it while it's hungry); only the last bite
  counts as a meal (one dropping, not three). The last bite leaves the **core**: a pale waist of
  flesh with the red skin at either end, the stalk, and pips showing. It's a loose thing to
  carry.
  - **Core and poop:** a core lying with a poop (dropped on it or within `apple.poopReach`,
    either way round) takes root in it there and then, with a squelch: both sink into a little
    mound of dark earth and a **sapling** springs up, a thin green stem with a few bright
    leaves. Over `apple.growSec` it grows (a sapling for the first `apple.saplingShare` of
    that) into a small apple tree.
  - A core left lying for `apple.rootSec` in a cherub's garden (or the green over a rotted
    board) takes root the same way.
  - A core left lying still on **bare earth**, out of the box (not on a fallen wall), at least
    `apple.bareApart` from any other tree, takes root too, more slowly: after `apple.bareRootSec`.
    So an apple bought from the merchant can start an orchard.
  - Grown, the tree lets an apple fall every `apple.fruitEverySec`, and each apple leaves a core
    of its own.
  - The apple is red fruit, a treat (5.5): any beest takes it, picky or full.
- **Kettle** (offered on his third visit, below): an iron kettle on three legs. Drop things into its mouth (anything carried, let go
  over it) and they go in. Heated (a candle's flame within `kettle.heatReach`, a fire in the
  straw or a smouldering spot under it, or a fiery beest sitting by it) for `kettle.cookSec`,
  what's in it cooks into stew, one portion for each thing: it steams and bubbles. Press and hold
  on it with stew in it and a portion is pulled out on your finger; feed it to the beest
  (`food.stew`) and it grows `kettle.growPerStew` bigger (up to `kettle.maxGrowth`). Grown
  `kettle.hatAtGrowth`, it takes the kettle and wears it upside down on its head, as a hat. With
  no stew in it, press and hold picks the kettle up.
- **Shovel:** carry it and let go over bare ground (not the box, not a fallen wall), or tap it
  lying on bare ground, and it's driven in upright, blade down: the first spadeful, in a spray of
  earth. Standing there, each tap on it digs again (it heaves up and bites back in), and the pit
  of turned earth spreads. After `shovel.digsToOpen` it breaks through into the **abyss**: a
  pitch-black mouth in a spill of fresh earth, red only in accents (a thin dim ring of it far
  down, a few glints of it on the lip), a dark red breath rising from far below, and a hollow
  exhale. As it breaks through, the shovel's worn handle **snaps**, with a crack and a
  spray of splinters: its two pieces fall by the hole, lie there `shovel.brokenLingerSec`, and
  sink away into the earth. One shovel, one hole. (Up to `shovel.maxHoles` dug holes, besides a
  trapdoor (5.7d); press and hold pulls a standing shovel up.)
  - **Press and hold on an open hole** to look down it (5.7d).
  - Anything loose left lying over the hole falls in, tumbling and shrinking away, with a long
    fading whistle and, long after, a faint thud: gone for good. A skeleton that walks onto it,
    too.
  - **The beest** falls in if it steps on it (fail: fell into the abyss). A clever one sees it
    and turns away.
  - **Lizards:** `lizard.firstAfterSec` after it opens, and then every `lizard.everySec`
    (`lizard.chance`, up to `lizard.maxOut` out of each hole at once, so two holes make twice
    the lizards), a lizard crawls out: it scuttles about near the
    hole in darts and stops, and after `lizard.outSec` goes back down. A tap kills it, belly up,
    and it's food (`food.lizard`); a hungry or fierce beest catches it like a cherub. Eaten, a
    lizard gives the beest **reptile traits** at once: overlapping scales down its back, a frill
    of skin round its neck, slit pupils, an olive tinge.

#### The merchant a third time (5.7c)

`merchant.thirdAfterSec` (game time) after the beest's third evolution (it's grown up), once
he's been twice and it's calm, the merchant comes a third time:

> Lo, how youre beest is wexen!
> A trewe preef of youre gydynge hond.
> And how muche yet that hond may yeve!
> My profre stant yet.
> A fynger for a tresor.

then *Be we acorded?*, and so on as before, but agreed, he says:

> The bargayn is maad, my leeve freend.

(then *Chees what yow liketh of my ware.*, as before). Poked in the face, he swears and waits on
the shears, as ever.

If the player agrees, the shears take another finger (`merchant.thirdFinger`, the middle
finger); the hand shows the stumps of the two he took before. His wares this time, all three
laid out on the cloth:

- **A royal sceptre:** a gold rod, ringed and knopped, a red jewel in its grip, pearls round its
  top, crowned with a gold orb and a little cross (`scepter.size`). A loose thing: carry it, or
  keep it in the bag.
  - **Given to the beest:** carry it to the beest and let it go within `scepter.grabReach` of
    it (or, up close, drag it from the bag to its beak): it **takes it in its hand** (an arm, if
    it has arms: the mirror's, or its human forearms; else at its side, by its wing), held
    upright, the orb above (`scepter.heldSize`), and keeps it for good, whatever it grows into.
  - **Its authority:** held, the dead fear it more (`scepter.authority` added to its fear, 5.6,
    fealty), so they serve it more readily.
  - **Smiting and blessing:** every `scepter.everySec` (game time), when there's a crowd of the
    dead about it (`scepter.mobFrom` or more skeletons and naked folk within
    `scepter.mobReach`, in the light), it turns to one and **raises the sceptre** (for
    `scepter.raiseSec`), gold sparks off the orb, with a bellow:
    - **The world leaning to flesh** (the garden side, 5.6, the skin: the skin given, or the
      green outweighing the bone): it **blesses** the nearest bare skeleton, which is clothed in
      flesh where it stands, a naked soul now, in a rising shimmer of gold and a choir.
    - **The world leaning to bone** (the bone side): it **smites** the nearest of the naked
      folk, which bursts into flame and is burnt to its bones (it falls apart, charred).
    - With no one of that sort in the crowd, it doesn't raise it (it waits a little and looks
      again).
- **A pair of dice:** two bone dice (`dice.edge` across), pipped as dice are (the one in red),
  opposite faces adding to seven. Loose things, each its own: tap one to toss it, nudge it,
  carry it, keep it in the bag. **A toy, as the ball is:** lying within `dice.playReach`, a beest
  that isn't hungry (or busy with its sceptre) now and then (`dice.playChance` each time it
  thinks what to do) goes to the nearer die and **tosses** it with its beak (both, if they lie
  together): up they go (`dice.toss`, `dice.push`), spinning, and tumble down; it watches them
  (`dice.watchSec`), a little more content each time (`dice.soothes`), chirping. Each die knows
  which face lies up once it's still (nothing comes of it yet: more later).
- **The kettle** (above, 5.7c).

#### The bell's song (a secret)

- Every ring of the bell the beest hears makes it a little more **musical** (trait, by
  `song.musicalPerRing`, up to 1); once it's a little musical, it sings a note back after a
  ring.
- After `song.ringsToStart` rings, when it's idle and not hungry, it starts a game of copying:
  it faces you and sings a pattern of short and long notes (golden motes rising from its beak),
  then looks up at you, waiting. Answer with the bell:
  - a **short ring** is one strike (a tap on the bell);
  - a **long ring** is the held bell jiggled for at least `song.longRingSec` (strikes closer
    than `song.burstGapSec` run together into one note);
  - a **pause** is the bell quiet for `song.pauseHeardSec` or more between notes; and when it's
    been quiet for `song.answerEndSec`, the answer is over.
- The three patterns, in order:
  1. short
  2. long, pause, short
  3. long, pause, short short, pause, long
- Right: a happy double chirp and a bounce, and after `song.nextSec` the next pattern. Wrong: a
  puzzled squawk and a shake of the head, and it sings the same one again; after
  `song.failsBeforeRest` wrong answers in a row, or no answer within `song.waitSec`, it rests
  for `song.retrySec`.
- All three answered: it gains the **heavenly choir**. A pale gold halo floats over its head,
  shimmering, and from then on, every `evolve.songEverySec`, it lifts its head and a choir of
  voices sings through it, swelling into a chord. Its game notes are sung by the choir too.
- The beest doesn't wander off, or come to the bell's ring, while it's playing.

### 5.7d The bag, looking down holes, the church bell and the mushroom wood

#### The bag

- Some things can be kept: **the shovel, the hand bell, the mirror, the broken lock, the sponge and any food
  that can be carried** (not a drop of blood, nor a mushroom still rooted). Press
  and hold one to pick it up and use it as ever; then either let go over the ground to set it
  down, or carry it to **the bag** and let go over it.
- The bag is a fat, sagging leather sack with a drawstring, down in the **bottom right corner** (raised `bag.fromBottom` off the bottom edge, clear of the host's badge there; its open contents beside it),
  in front of everything (close in front of the camera, so nothing in the world comes between). It shows only when there's something in it, or while something it
  would take is being carried (it comes up out of the bottom of the screen). Carried near it, it
  gapes, the frill of its mouth spreading, and swells a little; let go within `bag.reach` of it
  and the thing is stowed (a soft leathery flump): gone from the world, kept just as it was. It
  holds `bag.capacity` things; full, it won't take more (a huff), and the thing drops where it is.
- **Carried all the way:** a carried thing can only go where it can in the world (within the
  light), so whenever it's held back at the light's edge (by more than `bag.ghostClamp`, the
  finger gone on past it toward the bag), or the finger comes within `bag.ghostReach` of the bag,
  a copy of it (as it would look in the bag, `bag.ghostSize`, a little smaller the nearer the
  mouth) follows the finger on the screen instead, just above the fingertip, the thing itself out
  of sight meanwhile. Let go over the bag and the copy drops down into its mouth, shrinking, over
  `bag.sinkSec`. Let go anywhere else (or bring it back within reach) and the thing's itself again,
  where it was in the world.
- **Tap the bag** to open it: what's in it comes up and lies on a dark leather flap beside it, in
  a strip along the bottom of the screen (a row of four, and a second row above if need be),
  little and turning slowly. **Drag a thing out** of it and it's back in the
  world, in the finger, carried, to be set down or used. Tap the bag again, or anywhere else, to
  shut it. Tapped, a thing in the open bag only wiggles.
- Nothing in it changes while it's in the bag: a mushroom doesn't rot, the mirror doesn't glint.
- **The lock in the bag:** blood left on its iron is wiped off as it goes in. Tapped in the open
  bag, it pricks the finger (its spike breaking out first, in the same tap, if it isn't out yet):
  the finger bleeds (`blood.bleedSec`), and **a bead of blood sits on the fingertip** (one per
  `blood.cooldownSec`). The next thing the finger touches gets it: **the beest** (in the
  pulled-back view or up close), and it licks it off, `blood.fingerAmount` of a blood meal,
  instead of being poked; if it won't take blood (full, picky, sick) it turns it down (5.5, up
  close) and the bead stays on the finger. **Anything else** touched keeps it, a smear of blood,
  and the touch does what it always would. (The bag, and the lock itself, don't take it.)
- A bleeding finger leaves no smear on the bag.
- It's put away while the merchant, the minstrel or the skins scene has the screen.

#### The trapdoor

- A world can have more than one hole, and every hole is the same: a trapdoor's is like a dug one
  (lizards, looking down it, anything dropped down it, the church bell, the mushroom wood).
- **If the beest comes to its second evolution with no open hole in the world,** one is laid
  for the player to find: out in the dark margins in front of the box, `trapdoor.from` to
  `trapdoor.to` past the edge of the light, an **iron ring** on a staple lies half buried in a
  patch of earth and dead leaves. It's hidden in the dark, and **only a flame finds it**: a
  candle's or a torch's light (not the gardens' or the unicorn's), or the light round the box if
  it ever spreads that far. Found, it glints now and then.
- **Pull on it** (drag away from it, `trapdoor.pullReach` of the screen's height): it strains up
  out of the earth, and tears free; the earth and leaves scatter off, and under them is a
  **trapdoor**: a square door of planks with two iron straps, `trapdoor.size` across, hinged on
  its far side in a frame of rough boards, its ring near the edge toward you.
- **First person:** the world holds still and the view goes down into your own eyes, standing over
  the door, looking down at it, and your own hand reaches in for its ring (missing whatever the
  merchant has had of it). **Drag up** to haul the door open: the hand grips the ring and the
  heavy door comes up after the finger, slower, creaking. Let go with it lifted past
  `trapdoor.openAngle` and it goes over and falls open with a thud, and under it is a hole into
  the abyss (the red glow, the dark breath, the hollow exhale); a moment later the view pulls
  back. Let go short of that and it falls back shut, heavily: try again. **Tap away** to look up
  with it still shut; tap (or press and hold) the door to go back down to it.
- An open trapdoor's red glow lights `trapdoor.glow` round it, so it stays in the play space
  (and in the picture) out there in the margins.

#### Looking down a hole

- **Press and hold on an open hole, or double-tap it** (5.7b, the shovel): the world holds still, and the view goes
  down over it, looking straight down into it: a shaft of earth, layer below layer, soon pitch
  black and narrower, down to the abyss: black, but for a dim ring of red light far down (the shaft shifts as the view does, as a real one would).
  The bag comes up, open.
- **Drag a thing out of the bag** and let go over the hole's mouth (within `peer.dropReach` of
  its radius, on the screen): it drops in, tumbling, falling away down the shaft and out of
  sight over `peer.fallSec`, with a thin fading whistle. Then a long pause, and at `peer.landSec`
  it's heard landing, far below: faint, and echoing back up the shaft (a clink for the mirror, a
  wooden clatter for the shovel, a soft thump for a mushroom). It's gone for good. Let go
  anywhere else and it goes back into the bag.
- **Tap anywhere** but the bag to look up again (not while something's falling).

#### What lives down there

- Every hole goes down to the same dark, and something lives in it. **Gold wakes it:** once
  `abyss.eyesAt` coins have gone down the holes, all told (dropped in looking down one, or left
  over an open one to fall in: 5.5, the purse), it's awake.
- **Looking down a hole**, awake: deep in the shaft (`abyss.eyeDepth` down, short of the glow), the
  dark of a head shows against the red ring, and in it **two goat's eyes** look up at you
  (almond-shaped, amber, a little slanted, each with a black bar of a pupil lying across it; the
  first time, opening slowly over `abyss.openSec`, with a stir far below, as the coin that wakes it
  lands). No face yet. They blink now and then (every `abyss.blinkEverySec`, twice sometimes),
  look up at you mostly, glance aside now and then, and follow whatever falls past them.
- **It hums**, very faintly (`abyss.humGain`), far down and echoing up the shaft: after
  `abyss.humFirstSec` looking down, a line of the **Dies Irae** (the old chant for the dead, as a
  monk would sing it, the first two lines turn about), hummed low and closed-mouthed, gliding
  note to note (`abyss.humBeatSec` a note); then a silence (`abyss.humGapSec`), and the next line.
- **From above**, awake, its eyes show now and then in an open hole's black mouth (every
  `abyss.peekEverySec`, for `abyss.peekSec`), tiny and amber, and sink away again.
- Debug: **+3 coins down** counts three more coins as gone down the holes.

#### The black orb (a secret)

- **The whole parcel of holy wafers down a hole** (all four still in it, tied or untied: left
  over an open hole to fall in, or dropped in looking down one) summons it, once a game. A parcel
  with any wafer dealt out of it does nothing but fall.
- **Out of the hole comes a great black orb** (after the dark globes in the middle panel of
  Bosch's Garden of Earthly Delights; `orb.radius`), slowly, over `orb.riseSec`, a dark breath
  rising round it (if it was dropped in looking down, it comes once you look up again). It hangs
  over the world, `orb.hoverHeight` up, bobbing and turning slowly.
- **Now and then an eye opens in it** (every `orb.eyeEverySec`, for `orb.eyeSec`): a goat's eye,
  as down the hole, on the side of it turned to you, and blinks. Tapping it opens the eye on you.
- **It decides** after `orb.hoverSec`, and looks again every `orb.checkEverySec`:
  - **Water:** if there's a pond dug (clear or foul) or the Fountain of Life has risen, it comes
    down into it (the pond nearest the middle, else the fountain's pool) and a **black tower**
    grows up out of the water under it over `orb.towerSec`, `orb.towerHeight` tall, the orb on
    top, its eye still opening now and then. From then on the **Fountain of Life grows no more**
    (holiness adds nothing) and, if it hasn't risen, never rises.
  - **Failing water, the naked folk** (skinned skeletons, 5.7): if any are about, it comes down
    onto the ground beside the box and **grows thorns all over**. Every `orb.rollEverySec` it rolls
    (`orb.rollSpeed`) after the nearest living thing outside the box, for up to `orb.rollSec`, and
    **impales** it: the naked folk, cherubs, lizards, hell-hounds, cats, the hare, the frog, the
    fish-folk on legs, the unicorn. Never the beest, nor anything in the box, nor bare skeletons
    (not living). A likeness of each is left stuck on a thorn (`orb.maxImpaled` at most).
  - **Neither:** it hangs there, watching, till there is.
- Debug: **black orb** brings it up out of the open hole (or before the box).

#### The church bell

- **Drop the hand bell down a hole:** when it lands, far below, it rings, and the ringing comes
  back up the shaft and doesn't die away but swells, deeper and deeper, as if the earth had taken
  up the note; the glow at the bottom turns gold. After `churchBell.quakeAfterSec` the ground
  **shakes**: a grinding rumble, the view jolting, earth crumbling off the shaft's walls. After
  `churchBell.quakeSec` the view pulls back, and where the hole was, a **church bell** in its
  frame grinds up out of the ground over `churchBell.riseSec` (real time), still shaking, dust
  everywhere: a great bronze bell hung from a beam between two braced posts, a little iron cross
  on top, on a heap of earth. The hole's gone (and its lizards).
- **Tap the church bell:** it swings on its beam and tolls, one deep stroke, the hum and the
  strike note and the bell's minor third, ringing long; a ring of gold goes out over the ground
  from it. **Whatever is fighting stops:** skeletons let go of the beest, hounds of Hell stop
  hunting and calm, cats stop stalking and fighting, the adult tyrant stops hunting. For
  `churchBell.peaceSec` after, **no one starts a fight**: skeletons only stand and look at the
  beest (they still work at their duties), hounds and cats leave off, the beest doesn't strike at
  skeletons or hunt for the fun of it (only when hungry), the tyrant doesn't hunt. It can't be
  rung again for `churchBell.ringEverySec` (a tap before then only knocks).
- It stands in the way of loose things.

#### The mushroom wood

- Mushrooms dropped down holes feed something down there. **The third** (counting every hole):
  as it lands, spores well up the shaft out of the dark, and when the view pulls back, **giant
  mushrooms** come up out of the ground round about (`fungus.giantsPerLevel`, one every second or
  two, on bare ground in the light, clear of each other, of holes, bells and trees, and not
  between the camera and the box), growing to their height over `fungus.growSec`: tall as
  saplings, a long pale stem with a ragged skirt, a broad flecked cap, its gills a faint
  green-grey. Grown, they stand in the way of loose things.
- **Every third after that, it spreads** (a level for every `fungus.perLevel`): another
  `fungus.giantsPerLevel` come up (up to `fungus.maxGiants`), and all of them grow taller
  (`fungus.sizePerLevel` more for each level after the first).
- **Spores** drift up off their caps, more with each level (`fungus.sporesPerSec` per level).
- Every `fungus.shedEverySec` (divided by the level) a small **ripe mushroom** comes up at each
  grown one's foot, rooted, to be plucked as one from a poop is (while fewer than
  `fungus.shedMax` lie about): food for a pale, spongy evolution (5.5), or more for the holes.
- From level `fungus.glowFromLevel` their gills and flecks **glow**, pulsing slowly, pale green.

#### The giant peach

- **The merchant's apple down a hole** (the one he sold, not one off a tree: let go over an open
  hole, or dropped in looking down it), once a run: `peach.arriveAfterSec` after it lands, far
  below, the ground gives a soft shudder and **a giant peach** rolls in out of the dark and comes
  to rest at the outskirts, just past the edge of the light (`peach.arriveOut` beyond it), on
  whichever side of the box can be seen best. It's huge (`peach.radius` round its middle: taller
  than any hatchling, as tall as a grown beest): round, with a cleft down one side, a short stem
  and a leaf, its skin yellow flushed rose, glowing a little in the dark.
- **Swipe across it** (a stroke) and it rolls the way you swiped, turning over as it goes, and
  slows to a stop (`peach.friction`); faster swipes roll it faster (up to `peach.maxSpeed`). It
  can't roll up onto the box, or off into the dark further than it came in; it shoves loose things
  aside.
- **Tap it** to burst it open. Only in the light (its middle `peach.lightIn` or more inside the
  light's edge): out in the margins a tap only rocks it, with a dull thump. In the light each tap is a soft thud and
  a wobble; it bruises, darker with each, and after half of `peach.tapsToOpen` a split runs down
  its cleft. At `peach.tapsToOpen` it bursts: a wet tearing, a spray of juice, and a ragged hole
  opens in its side, the stone dark and wrinkled inside. So where you roll it to is where what
  comes out of it will grow.
- **A pair climbs out**, one after the other (`peach.emergeSec` apart): which pair depends on the side the world has taken
  (5.6, the skin). On the **garden side** (the skin given, or the world greener than it is bony:
  gardens, trees, the fountain) two naked souls, **gardeners**; on the **bone side** (the skin
  refused, or the altar, the field or the windmill outweighing the green) two skeletons,
  **farmers**. Neither side yet: gardeners. They never lay hands on the beest.
- **And out of the hole it grows**, `peach.growAfterSec` after the second's out:
  - On the garden side, **an apple tree** (a sapling first, as from a core: 5.7c), bearing
    apples in time, the peach shrivelling round its foot (darker, smaller, sinking into the
    earth over `peach.witherSec`).
  - On the bone side, **the Tree-Man** of the Hell panel. It starts as **a white seedling**, pale
    as bone, in the split peach, and grows only as it's **fed**: a poop (`peach.perPoop`) or a
    corpse (`peach.perCorpse`: bones or a skull, a dead cherub, lizard, fish or rat, flesh) set
    down within `peach.feedReach` of it is drawn down into the earth at its foot, with a wet
    gulp. As it grows (0 … 1): the peach splits in two, and two gnarled white trunks grow up out
    of it for legs, each standing in a half of the peach (as his stand in boats); between them a
    great eggshell swells for a body, branches poking out through it; then a pale man's face at
    its front end, turned to look back over its shoulder, and a broad pink disc on its head with
    a bagpipe on it. At `peach.openAt` **its back cracks open**: a dark tavern inside glowing
    warm, and a ladder let down from it to the ground.
  - Open, every `peach.folkEverySec` (while fewer than `peach.maxFolk` of its own are about) one
    **comes out and climbs down the ladder**: a skeleton, or one of the naked folk if the skin's
    been given. Down, it joins the farmers. Fed past the full, it grows no more, but sends them
    sooner (`peach.folkSooner` for each meal since it was grown).
  - Now and then (`peach.lookEverySec`) the face turns slowly to look out at you, holds it for
    `peach.lookSec`, and turns back.
- **The gardeners spread garden:** they go out from the tree to a spot on bare ground in the
  light (at first within `peach.spreadStart` of it, `peach.spreadPer` further with every patch,
  up to `peach.spreadMax`), kneel there for `peach.gardenSec`, and a patch of garden comes up, as in
  the unicorn's hoofprints, the ground greening round it.
- **The farmers spread farm:** they break plots of wheat in rings round the Tree-Man (up to
  `peach.maxPlots`, a new one as soon as the last is sown), kneel at a bare one for
  `bone.tillSec` and sow it; it grows and ripens as the bone field's does (`bone.growSec`). A
  ripe one they cut (`peach.cutSec`) into a sheaf, and carry it to the farm's windmill if
  there's one (5.6), to be ground; otherwise, once its back is open, to the foot of the
  Tree-Man's ladder, and it's taken up into the tavern: after `peach.bakeSec` a loaf of coarse
  bread is tossed out of the hole in its back. (Before that, they lay the sheaves at its feet.)
  The plot lies stubble a while (`bone.stubbleSec`), then bare again for sowing.
- Debug: the panel's **peach** button rolls it in at once (with **garden** or **farm** to choose
  the pair); **burst** bursts it where it lies; **feed** grows the Tree-Man a quarter.

### 5.9 The end of the world

The game's closing: an Old Testament end of the world, then a rebirth (after Bosch and Bruegel).
Built in three parts: the last choice; the catastrophe and the closing; the last merchant and the rebirth.

#### The merchant a fourth and last time

`merchant.fourthAfterSec` (game time) after the beest's fourth round, once he's been three times,
and it's calm, the merchant comes a fourth time:

> The beest thryveth!
> But youre fyngres wexen fewe, freend.
> Peraventure the thombe this tyme.
> Lat this chois be wel biset.

then *Be we acorded?* as before; poked in the face he swears (as ever, 5.7b) and holds
his shears out again, waiting, as ever; touch the shears (or anywhere near them) and they take
**the thumb** (`merchant.fourthFinger`), the stumps of the other
three showing. *The bargayn is maad. Chees what yow liketh of my ware.* His last three wares, all
laid out: **an ark** (a little boxy boat with a house on its deck), **a mason's trowel** (the
"spade") and **a drum**. Whichever is chosen sets the end going, and **no more visitors come**
from then on (the merchant, the fruiterer, Bruegel, the minstrel…).

#### The ark

- The dead (skeletons and naked folk alike; `endgame.builders` of them at least, more coming out of
  the dark if there are fewer) **leave all else and build an ark** beside the box, behind it to the
  left: a long hull on a keel, ribs, two strakes of planking, a deck, a long house with a pitched
  roof, a door and a ramp, each part rising into place in turn with scaffolding round it, over
  `endgame.workSec` (game time). They walk to their places round it and hammer.
- As it rises **the beasts come out of the dark two by two**: giraffes, elephants, camels, goats,
  lions (after those of the left panel of Bosch's Garden), a pair every fifth of the work. They keep
  to gentle ways: they **drink** at a pond (dug, clear or foul), **eat fruit** lying about (red
  fruit: apples, strawberries, cherries), **graze** where there's green, or wander about in the
  light, clear of the box.
- **Built,** the scaffolding comes down and the beasts **go up its ramp two by two** and in at the
  door; then **the beest goes after them**, hop by hop to the ramp's foot, up it and in (its own wits
  set aside: it's led).

#### The Tower of Babel

- The dead **leave all else and build a Tower of Babel** behind the box to the right (after
  Bruegel): a great round tower of narrowing tiers on a rock, each ringed with dark arches and a
  ramp winding up it, the newest stone pale and reddish at the top, scaffolding round the newest
  tier, tier by tier over `endgame.workSec` (`endgame.babelSize`).
- **The creatures of the realm drift away**: the cherubs, the unicorn, the hounds, the cats, the
  hare, the frog, the fish-folk, the band (the harpist too), the black orb: each rises a little and
  fades out into the dark (`endgame.driftSec`), and any that come after go the same way, till
  there's only the dead, their tower and the beest.
- **Built,** the beest **flies to its top**, in a long arc (`endgame.flySec`), and perches there.

#### The procession

- The drum is dropped into the box, a loose thing. **Tap it to strike it**: a deep, slow,
  mournful beat, and from the first stroke it beats on by itself (every `endgame.beatSec`). Left
  unstruck, it beats faintly of itself from halfway to `endgame.drumWaitSec`, and at that strikes
  itself (so the end never waits on a tap the player didn't think to make).
- **The dead form a procession** (after Bruegel's *Procession to Calvary*): each walks to the
  way and joins it; it goes along the front, off to the right into the dark, back further off
  (higher up the view) and winding away to the left into the dark. More keep coming to keep it
  going (`endgame.marchers` at once, `endgame.spacing` apart, at `endgame.marchSpeed`), and now
  and then (`endgame.riderChance`) a rider on a gaunt horse.
- **The creatures drift away**, as for the tower.
- Every `endgame.wheelEverySec` someone **raises a breaking wheel** on a pole by the way (a pole
  with a cartwheel laid on its top, swung up from the ground; `endgame.maxWheels` at most).
- After `endgame.workSec` (from the first stroke), **the procession halts** where it is, the drum
  falls silent, and **a holy light shines down on the beest**: a soft shaft of gold-white light
  from above, a pool of it round the beest, motes drifting down in it, a choir.

From the fourth choice on, **it hungers no more** (its hunger held under `endgame.hungerHold`): the
end of the world isn't the time to starve.

#### The catastrophe

`doom.calmSec` (game time) after the work's done and the beest's in its place (in the ark, on the
tower's top, or in the holy light), the catastrophe comes, tied to the choice. The view pulls back
to take it in. While it lasts the beest is not the player's (it's led).

- **The ark: the flood.** Rain comes slanting down in streaks, with thunder; the waters rise,
  dark and rolling, over everything (`doom.floodHeight`, over `doom.floodRiseSec`), drowning the
  world (gone, under it). The ark floats up on them, rocking; then it founders, creaking and
  cracking, heels over and goes down. The beest comes up out of it and **flails on the waves**
  (beating its wings, rolling, squawking, splashing) for `doom.floodFlailSec`, then **goes limp**,
  on its side; the waters go down (`doom.floodFallSec`), carrying it to lie where the box was, on
  bare mud. Drowned.
- **The trowel: the earthquake.** The ground shakes, harder and harder (the view jolting, deep
  rumbles), everything standing shivering where it stands; **the tower comes down** tier by tier
  from the top, each tumbling off and crashing to a heap of rubble, the beest falling with the
  topmost to land where the box was; then **the world crumbles** in a great cloud of dust (gone),
  leaving rubble everywhere, and the beest **broken** upon a heap of it (`doom.quakeSec`).
- **The drum: the fire.** A wall of fire comes in out of the dark from all round (`doom.fireSec`),
  a glowing, roaring ring closing on the beest; all it passes **burns**: the dead burnt to their
  bones, everything else blackened and gone, leaving ash behind it; the holy light goes out; it
  reaches the beest, which shrieks and is **charred**. Embers glow in the ash after.

Then it's dead (`doom.mournAfterSec` after): drowned in the flood, broken in the earthquake, or
burned in the fire, and nothing of the world is left but the mud, the rubble or the ash.

#### Bosch, and the closing of the wings

Bosch comes out of the fog as after any death (5.8), but to where the beest lies, and says, instead
of his usual words:

> Allas, now is the beest falle.
> Was it a worthy lyf?
> A lyf nat spent in veyn?
> I shal leve thee to moorne in pees.

(no summary, no beginning again). Then **he closes the world up like the wings of his Garden**:
two great panels swing in from the sides of the world and shut over the view with a thud
(`doom.wingsCloseSec`), painted in greys as the outer wings of the Garden of Earthly Delights are:
the globe of creation across them (a glass sphere, the flat disc of the world inside it, dark
waters under it, hills and the first strange plants along its rim, clouds above, light falling
in rays), a small figure throned in the clouds at the top left, and at their heads *Ipse dixit, et
facta sunt* / *Ipse mandavit, et creata sunt* (Psalm 33:9, as on the painting). All painted in
code, after the painting.

**Tap the globe** and it cracks from where it's struck, a spreading web of dark cracks with light
catching their edges, a little more each time, a tinkle and a crack; after `doom.tapsToBreak` it
**breaks**: its pieces fall away and tumble off into the dark behind it, leaving a black hole in
the wings; the wings go dark (`doom.toBlackSec`); black.

#### The merchant, the last time

After `doom.blackHoldSec` of black, the world is gone (nothing of it is left, and nothing of it
runs again) and **the merchant comes out of the dark one last time** (fading in over
`rebirth.fadeInSec`):

> Where is your beest old friend?
> Do you miss it?
> I can help with the pain.
> My price has not changed.
> Just one last finger.

No wares: only the shears, and only the player's **pointer finger** left (every other finger a
stump already). Tapping his face, he swears as on every visit (5.7b); tapping the shears (or near
them), the pointer goes, leaving a bloody stump of a hand, and **an echoing thud of finality**
sounds. Then:

> The price is paid.
> Since you cannot choose, I will chose for you.
> Fare thee well. I do not think we will meet again.

and he goes back into the dark.

#### The egg

As he goes, **a light glows up round an egg** in the dark (the light pooled small,
`rebirth.voidLight`; the ground all but black, `rebirth.voidGround`). From here **the player can
touch nothing**: no bag, no purse, no taps (only the debug panel, and at the very end "begin
again"). Counted (game time) from the glow: it **quivers** at `rebirth.quiverAt`, **shakes** at
`rebirth.shakeAt`, **cracks** at `rebirth.crackAt` and **hatches** at `rebirth.hatchAt`, its shell
flying apart in a burst of light.

#### The Garden of Eden

Out of it comes **the beest again**: as it was when it died (its form, its evolutions, its nature),
but whole (burned, its own colours are back) and free of hunger and sickness for good. It **hops
about** (`rebirth.hopEverySec`), and where it lands **the garden comes up**: grass, flowers, now
and then a young tree, some with fruit; the light spreads out round it (to `rebirth.edenLight`,
over `rebirth.spreadSec`), a green meadow spreading with it, the ground and the day coming back up
(`rebirth.edenAmbient`), and the garden coming up of itself all over the meadow
(`rebirth.sowEverySec`). Counted from the hatching:

- `rebirth.adamAt`: **Adam** walks in out of the dark, naked; at `rebirth.eveAt`, **Eve** (her hair
  long down her back). They wander the garden, stopping to tend it.
- `rebirth.birdsAt`: **birds** (`rebirth.birds`), wheeling over the beest.
- `rebirth.beastsAt`: **the beasts, two by two** (a pair every `rebirth.pairEverySec`: goats,
  camels, giraffes, elephants, lions), grazing, drinking and wandering in peace.
- `rebirth.waterAt`: **water**, two pools welling up.

At `rebirth.ruleAt` the garden is made, and **the beest rules over it, after the nature the player
gave it** (its adult personality, 5.7; a beest that never grew up rules as a nurturer):

- **Royalty** holds court: it sits up on a mound of turf at the garden's heart, looking about it;
  the beasts gather in a ring round it and stay, Adam and Eve kneel before it, and light sifts down
  on its court.
- **A nurturer** tends it: it hops on about the garden, planting as it goes, and Adam, Eve and the
  beasts follow it about.
- **A tyrant** lords it: every few seconds it stamps and growls (the view jolts) and the beasts
  scatter from it; Adam and Eve keep their distance, cowering.

After `rebirth.againAfterSec` of its rule, **"begin again"** shows at the foot of the screen: the
one thing left to touch, it starts a new game (the gift, as after a death).

### 5.8 Death

On any fail state, Bosch walks back out of the fog, an old man's lurch from foot to foot
(rocking, bobbing and stooping into each step at `stranger.walkSpeed`, slowing as he comes
near), and stands beside the box, looking down into it, and says:

> The beest is deed by thyn hond.
> Bettre mote it fare in that other world.
> God yeve thee good day.

Then a summary over the dimmed view: **how long the beest lived** (game time, from hatching to its
death: "Your beest lived 4 minutes 12 seconds.", or "Your beest never hatched." for an egg that
died) and **the cause of death**, said plainly (starvation, burned, poison, taken by the dark,
dragged away by skeletons…), and "touch to begin again" (taps are ignored for its first
`death.summaryHoldSec`, so tapping through his lines doesn't skip it). Touch, and the view fades to black over
`death.fadeOutSec`, and the new run fades in from black over `death.fadeInSec`. (Should its death
fall where Bosch misses it, during a visitor's call, say, he comes `death.missedAfterSec` after.)

Fail states: egg broken by taps, burned, stillborn, too weak to walk, tapped to death as a
hatchling, taken by the dark, starved, poisoned, dragged away by skeletons, burned in the straw, fell
into the abyss.

### 5.J A Delightful Julafton (the Christmas gift)

A variation on the start of the game, made as a Christmas present, on its own branch
(`a-delightful-julafton`) and published at its own address (`/julafton/` beside the main game). It is
a festive toy: no fail state, no conflict, nothing to keep alive. The title reads "A Delightful
Julafton".

1. **The gift.** Bosch brings the box as ever, and says:
   - "The nyght is long and the dayes ben dank."
   - "Lat it nat fille thyn herte with sorwe."
   - "I have broght thee a yifte of joye."
   - "Handle it softe, my love."
2. **The bell.** The lock and lid work as ever; in the straw lies a bell, not an egg.
3. **Rung**, the bell echoes (`julafton.echoSec`), and the box's walls fall one after another and
   crumble away into the ground (and the lid with them), leaving the floor and its straw. The light
   spreads wider (`julafton.lightGoal`).
4. **Skeletons in Santa hats** walk in out of the dark (`julafton.skeletons`) and stand about round
   the box, ambling now and then to another spot. They can't be harmed: a tap only jostles one (it
   hops and rattles), and now and then it throws a snowball for it.
5. **Snow** begins to fall and the ground whitens under it (`julafton.whitenSec`).
6. **Fir trees** grow up out of the snow round the edge of the light, never between the view and
   the box. A tap shakes snow off one.
7. **The minstrel** comes and plays "Staffan var en stalledräng" (the minor tune sung at Lucia) on
   his tuba, again and again with a rest between (`julafton.tuneGapSec`). While he plays, most of
   the skeletons dance. Between tunes they throw snowballs at each other (one hit may throw one back).
8. **The fruit seller**, a while after the first tune (`julafton.luciaAfterSec`), comes up close,
   crowned with a Lucia crown of lit candles, and says:
   - "We wisshe yow a murye Cristemasse,"
   - "and muche love and prosperitee in the newe yeer."
   - "And God sende yow a murye Cristemasse as well."
   - "Have a lovely julafton!"
9. Then **he stays** out in the world, crowned, strolling about from spot to spot round the box and
   stopping a while at each (`julafton.owlWanderEverySec`). **Cherubs** flutter in one by one to circle overhead
   (a tap: a loop), and **the angel** (the harpist) comes down in its shaft of light. From then on
   the tunes take turns: "Sankta Lucia" as the Lucia procession sings it (the verse once through, a
   choir leading, the harp under it, at a procession's pace), and Staffan on the tuba.

10. **The rest of the cast** comes after the fruit seller's said his piece, slowly, one by one
   (`julafton.castEverySec`): the beest's pet mouse (the rat from the ball) in a Santa hat, a
   hellhound (calm-eyed, in a Santa hat), the unicorn, Adam, a garden cat (no rat in its jaws), Eve,
   the frog and the cow (well fed). None of them is aggressive. The beasts wander from spot to spot
   round the box and dance to the tunes; the frog hops about and croaks; Adam and Eve go about with
   the skeletons and throw snowballs with them (a tap jostles them too). A tap on a beast gets its
   voice and a happy wriggle. Snowballs now and then land on a beast; it only shakes it off.
11. **Midnatt råder** ("Tomtarnas julnatt") follows Sankta Lucia: the tuba and the choir together,
   the tune taken down by ear from a recording. While it plays, everyone dances: every skeleton
   (and Adam and Eve), every beast, the fruit seller hops, the firs sway and the cherubs loop; no
   snowballs fly and no one wanders off. Then Staffan, then Sankta Lucia again, and round.

None of the main game's troubles come: there's no beest, so no dark hour, hands, hunger or hounds;
the angel's burst plants no cherub gardens, no band joiners come and the great ears never roll in.
The bell can still be rung, picked up and jiggled at any time. The gift shows no "dbg" button: the
debug tools open with `?debug=1`.

## 6. Debug tools

Turn them on with `?debug=1` or by tapping a small corner button **(proposal)**.

- An overlay showing every hidden meter, trait, timer and the tap streak, updating live.
- A time-speed control: 1×, 5×, 20×. Every timer in the game follows it. Physics and animation
  stay at normal speed, so objects still behave properly.
- The end of the world (5.9): the ware picker gives **ark**, **trowel** or **drum** to begin it;
  **end: hurry** finishes the work now (striking the drum first) and brings the catastrophe a
  second later. **rebirth** ends the world at once and goes to the egg (with the beest as it is);
  **eden: hurry** skips on to the next thing in the egg and the garden (the next crack, the next
  to come, its rule). `?start=rebirth` goes straight to the egg with a healthy grown beest, and
  `&rule=royalty|nurturer|tyrant` sets how it'll rule.
- Reset: back to the start of the box. Restart: a whole new run, fading to black and back to
  the stranger's gift, as after a death.
- Jump to a stage: `?start=title|cutscene|box|egg|hatchling|merchant|skins|minstrel|fruiterer|death|rebirth` so far (`merchant`
  starts with a healthy beest evolving on straw); `skeletons` and
  `evolve` come with their milestones. `?speed=5` starts at that speed.
- **Crash and freeze reports** (`src/debug/crash.js`): an error anywhere in the game no longer
  stops it (the frame loop asks for the next frame first, and goes on); it's written up instead,
  with the error and its stack, the build (its commit), the stage, its meters, the game clock and
  speed, the device, the last goings-on (touches, stage changes, console warnings) and the last
  frame times. So are a stall (a frame seconds late, the page in view: the game hung) and the
  browser dropping the game's drawing (WebGL context lost, usually memory on a phone). The first
  time each kind turns up, a notice comes up at the top: **Share report** (the phone's share
  sheet, or a copy) and **Report on GitHub** (a new issue, filled in); errors every frame mean
  it's stuck, and it offers a reload. The last 5 reports are kept in the browser: the debug
  panel's **crash reports** shows the newest again; **test crash** throws one, to try it. A
  report's stack is in the built code: `npm run crash-stack report.txt` (with the build's source
  maps, made but not served to players) turns it back into source files and lines.
- A new run (reset, restart, a stage jump) lets go of anything a finger was still holding in the
  old one first.
- **Evolve on**, in the debug panel: give the hatchling a diet (straw, blood, calcium, sickly,
  flower, flies or fish), five meals, and let it evolve at once.
- **Evolve again** (with a path, or "its life") gives a beest its second evolution at once
  (first evolving it on straw if it hasn't yet); **bannerman** brings one out of the dark; **cherub** brings a cherub down; **skulls** drops three skulls in front of the box, to stack; **torch** sends in a torchbearer; **hound** summons a hound of Hell at once; **unicorn** brings the unicorn at once; **fountain** raises the Fountain of Life at once; **bless** gives it the holiness for its next stage; **lure** brings the bell-ringing hand as soon as the beest is out of the box and idle; **skin now** plays the skin scene (5c) at once, as if the altar had its points; **+100 altar points** adds a hundred altar points (jobs at 200, the skin at 400, Bruegel at 600); **bone side** refuses the skin (as if the scene had been played and refused), raising an altar in front of the box if there isn't one, and brings three skeletons in; **ripen** sows the whole field and ripens it; **reaper** brings the reaper at once; **cow** brings the cow at once; **windmill** raises the windmill at once (laying the field first if need be); **adult** gives it its third evolution at once (with its first two first, if need be), as whatever its world makes it or as the personality chosen beside it; **mirror here** brings the mirror into the light, beside the beest; **vain** gives the beest half its vanity at once; **minstrel** plays the minstrel's scene at once; **minstrel stays** skips it, as if he'd been paid; **+coin** puts a gold coin in the purse; **play** has him strike up his tune now; **garden side** gives the skin (as if the scene had been played and allowed) and brings three of the naked folk in; **orchard** plants the orchard's open spots and grows them at once; **cat** brings a great cat; **plague** and **green** blot a patch of plague or green on the ground beside the box; **hare** brings the hell-hare at once; **pond** digs a pond at once on the bare earth near the box; **fish** brings a fish up in clear water; **fish out** sends the oldest fish out of clear water now (on legs, or in a garden on wings); **foul** turns the water fetid; **fill bag** puts a bell, a shovel, three mushrooms and the mirror straight in the bag; **open hole** digs a hole through at once on bare ground in front of the box; **look in** looks down the first open hole; **church bell** raises a church bell in front of the box at once; **ring** rings it; **+3 shrooms down** counts three more mushrooms as dropped down the holes (the mushroom wood comes up, or spreads); **+3 coins down** counts three more coins as gone down the holes (what lives down there wakes); **trapdoor** lays the trapdoor's ring at the edge of the light in front of the box, already found; **up close** brings the view up close to the beest (as a double-tap does); **pantry** puts a tuft of straw, a mushroom, a toadstool, a healcap and a sword in the bag; **swordsman** brings a skeleton with a sword in out of the dark; **poison** poisons the beest as a toadstool would; **playthings** puts the mirror (wherever it is) and two skulls in the bag, to use up close; **sponge** puts a sponge in the bag (as two mushrooms heaped together make one); **brazier here** brings a brazier (unlit, found) beside the beest; **burning torch** drops a burning torch by it; **moth demon** calls the moth-winged demon now; **fan flower** brings up a full-grown peacock fan flower beside the beest; **fruit merchant** brings the fruit merchant now (with `fruiterer.coinsFrom` coins in the purse, if there aren't); **fruit** drops an apple, a strawberry and cherries by the beest; **straw on poop** puts a poop out on the dirt in the dark in front of the box and drops a tuft of straw from the box on it; **flies** puts a poop out in front of the box with six flies round it already (bringing the frog); **frog +20 flies** counts twenty more flies eaten by the frog (it grows, or stands up armed); **book** and **ball** drop the merchant's book or ball into the box at once; **book up close** brings the view down over the book (dropping it in first if there isn't one out); **beetle** brings a shiny beetle up out of the straw now; **rat** burns the ball (dropping one first if need be) open beside the beest: its pet rat; **sigil:** makes the beest speak a sigil now (as if a page's had come due), each press the next kind (transform, explode, light, poop, tone); **dig gems** raises an altar big enough for gems (tier `gems.altarTier`), holds fealty at serving, and brings a skeleton in to dig at once; **gems here** puts three gems before the beest; the **fealty** slider holds the dead's fealty where it's set, and **fealty: free** lets it go; **muddy** muddies the beest all over (as a roll in runny poop does, without the fall), to wash; **plays:** steps through the ways it can play with a skeleton (its own way, then each of the seven in turn), so that the next one called up is played with that way.
- **Merchant now** brings the merchant to the current hatchling at once; **give** drops a bell,
  thimble, candle, apple, kettle or shovel into the box. After the second evolution, **merchant
  now** brings his second visit.
- **Altar** row: **poop**, **straw** or **eggshell** gives the altar that (raising one first if
  there isn't one), so it takes that focus at once; **egg** lays an egg at the beest's feet;
  **hatch** hatches every egg about now (5.6, the altar's focus); **offering altar** builds the
  beest's offering altar at once (raising the altar first if need be, and teaching the skeletons
  order) and lays a loaf, an egg and a mushroom by the altar for the skeletons
  to bring to it; **bruegel** brings Bruegel now (raising the altar first if need be); **taught**
  makes his bargain at once (the skeletons are taught order, with no sitting). `?start=bruegel` jumps straight to his visit.
- **Peach** (with **its world**, **garden** or **farm**) rolls the giant peach in at once;
  **burst** bursts it open where it lies; **feed** grows the Tree-Man a quarter at once (5.7d).
- **Throne** (with **its life**, **vain**, **foul**, **holy** or **holy tyrant**) raises a throne
  for the beest at once, making it an adult first if it isn't; **audience** calls the next
  skeleton or soul up to it now.
- Trait presets for testing the hatchling: **hatch as** in the debug panel, or
  `?start=hatchling&traits=` with `healthy`, `sickly`, `weak`, `manic`, `derpy`, `clever`,
  `lopsided`, `stumbling`, `wretched` (a bit of everything) or `stillborn`; for its looks,
  `white`, `jet`, `aquarium`, `crimson`, `pale blue`, `dark red`, `long beak`, `long neck`
  or `stubby`.

## 7. Tuning (starting values)

All times are in seconds of game time, so they speed up with the debug time-speed control, except
those marked "real time" (presentation). Physics feel (how the egg and straw move) is also tuned
in `src/tuning.js`.

| Key | Value | Note |
|---|---|---|
| `lock.tapsToBreak` | 5 | |
| `lock.tapsToSharpen` | 4 | Taps on the fallen lock |
| `box.wallTapsToFall` | 6 | Inside face or top edge; not the back wall |
| `box.crackStep` / `.leanPerTapDeg` | 0.04 m / 1.2° | Each tap that tells |
| `box.peckAfterSec` / `.peckChance` / `.pecksEach` / `.peckGapSec` | 60 / 0.35 / 2 / 0.7 | Shut in: the hatchling pecks at a side wall (game time) |
| `dark.lightRadius` | 1.0 | Metres from the box's centre, before evolving |
| `dark.growPerEvolution` / `.zoomPerEvolution` | 0.25 / 0.2 | Share of the first size, per evolution |
| `dark.maxZoom` / `.wideMin` | 1.3 / 1.5 | Times the yard view's first distance / times the close view's |
| `dark.pinchRate` | 1 | 1: the world follows the fingers |
| `render.maxDetail` / `.detailStep` | 2 / 40 | Times the internal resolution, pulled back / px |
| `render.pointLights` / `.spotLights` | 10 / 2 | Lights always counted (spares make up the rest); point lights drawn at most |
| `render.batchParts` | true | Merge little meshes that share a material |
| `visitor.turnMax` / `.turnStep` / `.face` | 0 / 0.17 / 0.7 | rad / rad / of the way round |
| `sites.tallFrom` / `.broadFrom` / `.broadTo` | 0.3 / 0.12 / 3 | m: what counts as a big thing (height; radius) |
| `sites.gap` / `.gapPerThing` | 0.25 / 0.03 | m kept clear between big things, and more for each one standing |
| `sites.overlapCost` / `.hideCost` / `.ringStep` / `.rings` | 4 / 3 / 0.15 / 12 | How much worse crowding or hiding one is (in m); the rings of spots tried |
| `night.firstAfterSec` / `.everySec` / `.warnSec` / `.closeSec` | 120 / 150–240 / 4 / 3 | Game time |
| `night.shrink` / `.hourSec` / `.hands` / `.handSize` / `.ringPast` | 0.6 / 30 / 7 / 2.2 / 0.12 | Times its reach; game time; hands; times a shadow hand; m |
| `night.snatchEverySec` / `.snatchInHour` / `.snatchFrom` / `.snatchPast` / `.takeSize` | 16–30 / 3 / 0.88 / 0.7 / 1.4 | Game time; times as often; share of the reach; m; size |
| `night.signEverySec` / `.beckonPast` | 55–110 / 0.75 | Game time; m |
| `way.followFrom` / `.followShare` / `.followRate` | 0.35 / 0.6 / 0.8 | m; share; real time |
| `way.arrowInset` / `.callFrom` / `.callSec` / `.nearMiss` | 0.09 / 0.08 / 4 / 0.035 | Of the screen; m; game time; screen heights |
| `trust.comeAbove` | 0.4 | It comes when you tap the ground |
| `food.dropReach` / `.dropReachScreen` / `.tossLandSec` / `.wantEverySec` | 0.1 / 0.07 / 0.5 / 3 | m; screen heights; real time; real time |
| `patch.rootSec` / `.growSec` / `.size` | 60 / 6 / 1 | Game time; real time; times a young tree of Eden's |
| `patch.bearEverySec` / `.maxFruit` / `.maxBushes` / `.maxRings` / `.ringOf` | 60 / 3 / 3 / 2 / 5 | Game time; fruit; bushes; rings; mushrooms |
| `humours.*` | see 5.5b | Each humour's ways: `bliss`, `nipAfterSec`, `shy`, `temperGain`, `grudge`, `hurt`, `curious`, `lure`, `beg`, `begTimes`, `tantrumAfter`, `grief`, `habit` |
| `trust.start` / `.fromVigour` | 0.35 / 0.2 | 0 … 1 |
| `trust.perHandMeal` / `.perPetPx` / `.perRescue` | 0.06 / 0.00004 / 0.12 | Trust up |
| `trust.perPoke` / `.perThrow` / `.perSwat` / `.perTantrum` / `.perNeglectSec` | −0.012 / −0.08 / −0.05 / −0.03 / −0.003 | Trust down (game time for neglect) |
| `trust.mendPerSec` | 0.002 | Game time: back toward where it began |
| `trust.waryBelow` / `.flinchBelow` / `.greetAbove` / `.jealousAbove` | 0.2 / 0.15 / 0.65 / 0.5 | Thresholds |
| `trust.jealousReach` / `.jealousEverySec` / `.griefSec` / `.tantrumSec` | 1.2 / 20 / 18 / 2.5 | m; real time; game time; real time |
| `trust.habitEverySec` / `.habitSec` | 22–45 / sing 4, kick 3, sulk 9, nap 12 | Game time |
| `provision.firstAfterSec` / `.everySec` / `.fromHunger` | 5 / 25 / 0.25 | Game time; its hunger (0 … 1) |
| `provision.maxLying` / `.near` / `.maxAtOnce` | 2 / 1.2 / 2 | Meals; m; bringers |
| `provision.walkSpeed` / `.layAt` / `.bowSec` / `.tossAfterSec` / `.seekTimes` | 1.8 / 0.16 / 1.2 / 2 / 2.5 | Times a skeleton's walk; m; game time; game time; times `food.seekRange` |
| `purse.flySec` / `.hintAfterSec` / `.hintEverySec` | 0.45 / 3 / 4 | Real time: a tapped coin flying to a hand; the ghost coin showing the way |
| `visitor.fadeTo` / `.fadeSec` / `.fadeCheckSec` | 0.15 / 0.6 / 0.2 | Of its opacity / real time / real time |
| `dark.growThird` | 0.5 | The adult: times what it was, again |
| `dark.growSec` | 4 | Real time |
| `dark.graceSec` | 3.2 | Real time |
| `lure.firstAfterSec` | 180 | Game time from hatching |
| `lure.cooldownSec` | 90–180 | Game time |
| `lure.ringSec` / `.ringEverySec` | 12 / 0.9 | Game time / real time |
| `lure.heedChance` / `.contentResists` | 0.85 / 0.75 | |
| `lure.pastEdge` / `.grabReach` | 0.22 / 0.13 | m |
| `handle.swipePxPerSec` / `.swipeMinPx` | 1500 / 110 | CSS px/s, for CSS px of the stroke: a swipe (anything less is gentle) |
| `handle.restPxPerSec` | 70 | Up close, a hand held on it pets it as a stroke this fast |
| `handle.wriggle` / `.wriggleHeld` / `.wriggleDragPx` / `.wrigglePerSec` | 0.28 rad / 0.35 / 500 px/s / 2.6 | Held, it wriggles |
| `handle.soothePerPx` / `.leanPerPx` | 0.0003 / 0.004 | Per px of a gentle stroke |
| `handle.purrEverySec` | 1.3 | Real time |
| `handle.blissPerPx` / `.blissPerRub` / `.blissSec` | 0.006 / 0.25 / 3 | Happiness a px, a rub turn / real time to fade |
| `handle.swayPerSec` / `.swayRoll` | 0.45 / 0.16 | Sways a second / radians each way |
| `handle.perSwat` / `.perThrow` | 0.25 / 0.3 | Temper |
| `handle.swatShove` / `.swatFallTimes` | 0.05 m / 1.3 | |
| `handle.liftHeight` | 0.12 | m |
| `handle.throwPerPx` / `.throwMax` / `.throwUp` | 1/700 / 1.4 / 1.0 | m/s per px/s / m/s / m/s |
| `temper.perRub` / `.perRough` / `.perPoke` | 0.05 / 0.03 / 0.18 | |
| `temper.roughSec` | 0.09 | Real time |
| `temper.settleSec` | 90 | Game time |
| `temper.calmSlows` / `.calmStaysNear` | 1.2 / 0.3 | |
| `temper.fierceAbove` / `.docileBelow` / `.huffAbove` | 0.4 / −0.3 / 0.5 | |
| `temper.huffEverySec` | 3–6 | Real time |
| `dark.fleeAfterSec` | 0.4 | Real time |
| `dark.snatchSec` | 1.2 | Real time |
| `lid.openAngle` | 100° | |
| `warmth.perReversal` | 0.08 | |
| `warmth.decayPerSec` | 0.012 | |
| `warmth.goodMin` | 0.2 | |
| `warmth.cookStart` | 0.75 | |
| `warmth.cookHard` | 0.9 | |
| `warmth.smoulder` | 1.0 | A last warning |
| `warmth.fire` | 1.25 | About one more rub past smouldering |
| `care.minGapSec` | 15 | |
| `tap.cooldownSec` | 10 | |
| `tap.goodWit` | 0.05 | |
| `tap.harmfulMin` | 4 | |
| `tap.veryHarmfulMin` | 7 | |
| `tap.fatal` | 10 | |
| `scramble.stillborn` | 4 | |
| `hatch.baseSec` | 65 | |
| `hatch.secPerCare` | 5 | |
| `hatch.minSec` | 55 | |
| `hatch.pauseSec` | 4 | Real time; between the first crack and the hole |
| `hatch.tapsToOpen` | 3 | |
| `hatch.selfOpenSec` | 20 | Real time |
| `fetus.pokesToPop` | 4 | |
| `turns.tooMany` | 6 | Counted in half-turns |
| `traits.maniaPerCookSec` | 0.08 | |
| `traits.maniaPerHotRub` | 0.15 | |
| `traits.symmetryPerScramble` | 0.2 | |
| `traits.lopsidedSymmetry` | 0.35 | Symmetry if the egg was never turned |
| `traits.balanceLossPerHalfTurn` | 0.12 | Beyond `turns.tooMany` |
| `traits.cookedPerCookSec` | 0.07 | |
| `traits.colourPerScreen` | 1 | Screen heights of net rolling for the full colour shift |
| `traits.beakPerScreen` / `.beakScale` | 6 / 0.7–1.9 | Screen heights of rolling, every way / times the first beest's beak |
| `traits.neckLong` / `.neckShort` | 0.045 / 0.4 | m longer at `turns.tooMany` half-turns / its length never turned |
| `traits.beakDefault` / `.neckDefault` | 0.25 / 0 | (debug presets) |
| `shell.shrinkPerTap` | 0.7 | |
| `shell.dustBelow` | 0.3 | Size at which a piece crumbles (4 taps) |
| `beest.weakDieSec` | 12 | Real time |
| `beest.coughEverySec` | 4–9 | Real time |
| `beest.fallChance` | 0.7 | At balance 0 |
| `hunger.firstAfterSec` | 60 | |
| `hunger.starveSec` | 60 | (times `hunger.formSlower`) |
| `hunger.formSlower` | 1 / 1.75 / 2.25 / 2.5 | Hatchling, then after each evolution (the adult last): times slower to hunger and longer to starve |
| `straw.tufts` | 10 | |
| `input.holdMs` | 350 | Press-and-hold to pick up |
| `input.pickBuzzMs` | 8 | A pick-up ticks the phone this long (with its "tup") |
| `box.frontFallsPastDeg` | 40 | |
| `hunger.fullBelow` | 0.15 | |
| `hunger.whimperEverySec` | 3–6 | Real time; once hungry for half of `hunger.starveSec` |
| `hunger.begEverySec` | 2.5–5 | Real time; before that |
| `hunger.gapeSec` / `.gapeFlaps` / `.gapeFlapsTired` / `.gapeTired` | 1.8 / 7 / 3.5 / 0.55 | Real time / flaps a second / its size |
| `hunger.eagerReach` | 0.4 | m from the beak to food held out |
| `hunger.eagerBegEverySec` | 0.8 | Real time |
| `food.burpChance` | 0.35 | Otherwise a purr |
| `food.purrSec` | 1.6 | Real time |
| `stranger.walkSpeed` | 1.1 | m/s, at the quick part of each step |
| `stranger.introFromZ` / `.giftStopZ` | −6.5 / −0.78 | m: where he starts the gift, out in the fog / where he stops, the box held out |
| `stranger.setDownSec` / `.fadeSec` | 1.4 / 2 | Real time |
| `death.fadeOutSec` / `.fadeInSec` | 2 / 1.5 | Game time |
| `death.missedAfterSec` | 6 | Game time: dead this long and Bosch not come (its death fell during a visit, say), he comes now |
| `death.summaryHoldSec` | 1 | Game time |
| `food.straw.hunger` | 0.4 | |
| `food.blood.hunger` | 0.3 | |
| `food.shell.hunger` | 0.2 | Per whole piece |
| `food.poop.gut` / `.vigour` | −0.2 / −0.06 | |
| `food.roach.hunger` / `.animal` | 0.15 / 0.3 | |
| `food.beetle.hunger` | 0.15 | No diet share |
| `garden.bathChance` / `.bathSec` / `.bathEverySec` | 0.35 / 20–35 / 60 | Game time |
| `garden.treeSpacing` / `.firstTrees` / `.growEveryApples` | 0.28 m / 3 / 4 | |
| `garden.plantSec` / `.pickSec` / `.tendSec` | 4 / 2.5 / 8 | Game time |
| `garden.offerReach` / `.maxOffered` | 0.14 m / 2 | |
| `garden.tendGrows` / `.tendStain` | 4 / 0.6 | |
| `cats.atTrees` / `.arriveDelaySec` / `.size` | 2, 5 / 6 / 1.4 | |
| `cats.walkSpeed` / `.runSpeed` | 0.08 / 0.5 | m/s |
| `cats.prowlRadius` / `.guardRange` / `.pounceFrom` | 0.5 / 0.7 / 0.16 | m |
| `cats.restSec` / `.pounceSec` / `.clawEverySec` / `.clawDamage` | 8 / 0.35 / 1 / 1 | |
| `stain.size` / `.cells` / `.tickSec` | 7.2 m / 320 (2.25 cm pixels) / 0.25 | Game time |
| `stain.growPerSec` / `.density` / `.step` | 0.006 m / 240 / 0.34 | |
| `stain.pitReach` / `.pondReach` / `.gardenReach` | 1.1 / 0.45 / 0.3 | m |
| `stain.fountainReach` / `.fountainPerStage` | 1.0 / 0.15 | m |
| `stain.sickensPerSec` / `.crossesPerSec` / `.healsPerSec` / `.calmsPerSec` | 0.003 / 0.01 / 0.01 / 0.01 | Game time |
| `stain.fliesFromArea` / `.flyEverySec` / `.maxFlies` | 0.15 m² / 20 / 10 | |
| `minstrel.quietSec` / `.firstPlaySec` / `.restSec` | 60 / 4 / 14 | Game time |
| `minstrel.palmReach` / `.brokeWaitSec` | 0.16 of the screen's height / 8 real s | |
| `minstrel.size` / `.walkSpeed` | 1.0 / 0.1 m/s | |
| `minstrel.tempo` / `.speedUp` / `.maxTempo` | 3.2 / 1.12 / 7 | Eighths a second |
| `minstrel.danceRange` / `.danceChance` | 0.9 m / 0.4 | |
| `minstrel.learnRange` / `.learnPerSec` / `.dancesFrom` / `.calms` | 0.45 m / 0.025 / 0.3 / 0.01 | |
| `band.joinAfterSongs` / `.joinEverySec` / `.spacing` / `.walkSpeed` | 3 / 30 / 0.26 m / 0.1 m/s | / game time / / |
| `pipes.offHatAfterSec` / `.afterMinstrelPlays` / `.firstPlaySec` / `.restSec` / `.tempo` | 30 / 4 / 6 / 18 / 9 | Game time / / game time / game time / sixteenths a second |
| `pipes.size` / `harpist.size` | 1 / 0.72 | Times their models (about 0.3 m and 0.6 m tall) |
| `harpist.glorySec` / `.feathers` / `.featherSec` | 2.4 / 16 / 6 | Real time / feathers shed / real time they lie |
| `harpist.cherubs` / `.cherubRing` / `.houndBurnSec` | 5 / 0.4 m / 1.2 | Cherubs round it / how far / real time a hound burns before it dies |
| `harpist.milestones` / `.altarTier` | 3 / 2 | Holy things come about that bring it / a mausoleum altar's tier that counts |
| `harpist.graceFrom` / `.checkEverySec` / `.descendSec` / `.firstPlaySec` / `.restSec` / `.tempo` | 0.5 / 5 / 6 / 8 / 22 / 7 | / game time / real time / game time / game time / sixteenths a second |
| `ears.musicians` / `.afterSec` / `.leaveAfterSec` | 2 / 20 / 30 | Players / game time / game time |
| `ears.size` / `.rollSpeed` / `.circleRadius` / `.crushReach` / `.knock` | 1 / 0.16 m/s / 0.8 m / 0.12 m / 0.5 m/s | Times its model (about 0.4 m tall) / / out from the band / from the blade's tip / |
| `hare.plagueToSummon` / `.summonDelaySec` | 0.5 m² / 4 | |
| `hare.size` / `.walkSpeed` / `.sniffSec` / `.hornEverySec` | 1.3 / 0.12 / 6 / 30 | m/s; game time |
| `hare.trailRadius` / `.trailAmount` | 0.1 / 0.35 | |
| `hare.shyRadius` / `.crossRadius` / `.crosses` | 0.4 / 0.6 / 0.02 | m |
| `hare.tapsToShoo` / `.tapWindowSec` | 5 / 4 | |
| `water.radius` | 0.1 | m |
| `water.digsForWater` / `.digsToExtend` | 10 / 5 | Changes of direction |
| `water.firstFishSec` / `.fishEverySec` / `.flopSec` / `.clearsAfterSec` | 20 / 40 / 25 / 240 | Game time |
| `water.fishLeaveSec` | 180 | Game time in clear water before a fish leaves it |
| `fishFolk.wingsGreen` | 0.5 m² | Green over plague, for wings |
| `fishFolk.walkerGrow` / `.walkSpeed` / `.walkSec` | 2 / 0.07 m/s / 75 | |
| `fishFolk.flierGrow` / `.flySpeed` / `.flyHeight` / `.flySec` | 1.8 / 0.3 m/s / 0.35–0.8 m / 40 | |
| `water.fishPerSite` / `.fishSize` / `.fishSpeed` | 1 / 1.3 / 0.04 | / / m/s |
| `food.fish` | hunger 0.35, animal 0.6 | |
| `evolve.fishShare` | 0.25 | Share of meals that are fish |
| `evolve.thirdAfterMeals` / `.scale3` | 8 / 1.2 | |
| `evolve.fourthAfterMeals` / `.scale4` / `.uprightBase` | 8 / 1.15 / 0.5 | / / plan score every adult starts upright with |
| `grace.perHoly` / `.perBlessing` / `.pettedFor` | 0.025 / 0.06 / 8000 px | Grace per point of holiness / blessing given / for a whole grace of petting |
| `grace.ofContent` / `.ofChoir` / `.perFruit` / `.perFingerBlood` | 0.15 / 0.15 / 0.02 / 0.12 | At its most content / with the choir / per red fruit / per meal of the player's blood |
| `grace.perCherubKilled` / `.perBroken` / `.perPoke` | 0.15 / 0.015 / 0.004 | Grace lost for each |
| `grace.stigmata` / `.robe` / `.blessing` / `.face` | 0.25 / 0.5 / 0.7 / 0.9 | Grace for each aspect |
| `grace.blessEverySec` / `.blessSec` / `.dripEverySec` | 18–36 / 3 / 5–10 | Game time |
| `sprout.perFruit` / `.perFlesh` | 0.12 / 0.2 | Plan score each |
| `sprout.start` / `.everyMeals` / `.max` / `.growSec` | 2 / 2 / 8 / 1.5 | / meals / / real time |
| `scarab.rollEverySec` / `.reach` / `.rollSec` | 25–50 / 1.4 m / 8 | Game time |
| `scarab.pushSpeed` / `.ballGrow` | 0.07 m/s / 1.4 | |
| `moth4.flyEverySec` / `.reach` / `.circleSec` | 20–45 / 2.4 m / 8 | Game time |
| `moth4.circleRadius` / `.hopLift` | 0.22 m / 1.6 | |
| `evolve.neglectedBelow` | 0.45 | Health |
| `evolve.adultBalance` / `.adultCalms` / `.adultWit` | 0.85 / 0.3 / 0.55 | |
| `adult.courtEverySec` / `.courtSec` / `.courtRing` | 60 / 15 / 0.3 m | Game time |
| `adult.tendEverySec` / `.tendSec` / `.tendReach` / `.tendBoost` | 12 / 10 / 0.25 m / 3 | Game time |
| `adult.blessReach` / `.devourReach` / `.fearRange` | 0.14 / 0.14 / 0.3 | m |
| `adult.eatEverySec` / `.soulChance` | 35 / 0.35 | Game time / |
| `throne.checkEverySec` / `.claimAt` / `.claimSec` / `.riseSec` | 2 / 0.6 / 20 / 4 | Game time / claim / game time / real time |
| `throne.ofVanity` / `.ofRoyalty` / `.ofTyrant` / `.ofServed` / `.ofCruelty` | 0.7 / 0.3 / 0.35 / 0.3 / 0.4 | Claim, at the most of each |
| `throne.perDevoured` / `.ofKettle` / `.ofUpright` | 0.04 / 0.2 / 0.1 | Claim |
| `throne.pitReach` | 1.2 m | A hole this near that it can get to: the throne goes over it |
| `throne.appetiteOfTyrant` / `.appetiteOfCruelty` / `.appetiteOfMeat` / `.appetiteOfHunger` / `.appetiteOfBeast` / `.appetiteLessGrace` | 0.35 / 0.5 / 0.3 / 0.25 / 0.15 / 0.6 | Appetite |
| `throne.blessOfNurturer` | 0.3 | Benevolence, besides its grace |
| `throne.foulFrom` / `.spikesFrom` / `.mirrorFrom` / `.gildFrom` / `.canopyFrom` | 0.35 / 0.6 / 0.5 / 0.3 / 0.65 | Appetite / tyrant score / vanity / benevolence / benevolence |
| `throne.skullsAfter` | 4 | Devoured |
| `throne.sitSec` / `.offSec` | 40–80 / 15–30 | Game time |
| `throne.audienceEverySec` / `.kneelSec` / `.passSec` / `.againSec` | 6–12 / 2.5 / 3 / 60 | Game time |
| `throne.footOut` / `.offerReach` | 0.18 / 0.22 | m |
| `throne.toppleSec` / `.sinkSec` / `.againAfterSec` | 3 / 20 / 120 | Game time |
| `peach.arriveAfterSec` / `.arriveOut` / `.radius` | 8 / 0.25 m / 0.2 m | Game time after the apple lands / past the light's edge / |
| `peach.maxSpeed` / `.follow` / `.friction` | 0.9 m/s / 0.9 / 1.6 | Rolling: its top speed, how much of the swipe it takes, slowing (per second) |
| `peach.lightIn` / `.tapsToOpen` | 0.15 m / 8 | Inside the light's edge, to tap it open |
| `peach.emergeSec` / `.growAfterSec` / `.witherSec` | 1.5 / 2 / 40 | Game time |
| `peach.spreadStart` / `.spreadPer` / `.spreadMax` / `.gardenSec` | 0.3 / 0.04 / 1.0 m / 6 | m / m a patch / m / game time |
| `peach.maxPlots` / `.cutSec` / `.bakeSec` | 10 / 3 / 6 | / game time / game time |
| `peach.treeManSize` / `.lookEverySec` / `.lookSec` | 1.25 / 15–30 / 4 | Times its model (about 0.6 m tall) / game time / game time |
| `peach.perPoop` / `.perCorpse` / `.feedReach` / `.openAt` | 0.08 / 0.15 / 0.25 m / 0.75 | Growth |
| `peach.folkEverySec` / `.maxFolk` / `.folkSooner` | 40 / 4 / 0.1 | Game time / / a share sooner for each meal past the full (at most 0.7) |
| `food.flesh` | hunger 0.5, animal 1 | |
| `cherub.gardenGrowSec` / `.gardenMaxScale` | 300 / 1.8 | Game time / |
| `roach.breedEverySec` / `.maxAlive` | 30–90 / 6 | Game time between new ones, until the box's floor is gone |
| `roach.count` / `.size` | 2 / 1.95 | |
| `roach.disturbReach` / `.stirSpeed` | 0.2 m / 0.05 m/s | Straw stirred this near sends one scurrying; the egg rolling this fast stirs it |
| `roach.speed` | 0.4 | m/s |
| `roach.tapsToPlayDead` / `.tapsToSquish` | 2 / 5 | |
| `roach.quickSec` | 2.5 | Real time between taps |
| `roach.playDeadSec` | 15 | Game time |
| `roach.fleeChance` | 0.5 | Per scurry, once it can get out |
| `roach.beetleChance` / `.recolourSec` / `.recolourAtLeast` | 0.05 / 1.5 (real time) / 0.6 | The shiny beetle |
| `food.reach` | 0.12 | |
| `food.seekRange` | 0.45 | |
| `gut.digestSec` | 25 | |
| `gut.poopsPerMeal` | 1 / 0.5 / 0.34 | Before evolving / after the first / after the second |
| `gut.gurgleEverySec` | 3–7 | Real time |
| `gut.sicklyBelow` | 0.5 | Also: below this a dropping is runny |
| `blood.bleedSec` | 25 | Real time |
| `blood.poolGrowSec` | 1.5 | Real time, held down |
| `blood.poolRadius` | 0.07 | m, full size |
| `blood.poolAmount` | 1 | Of a blood meal, full size |
| `blood.poolStanchSec` | 6 | Of the bleeding, per full pool |
| `blood.maxPools` | 4 | |
| `poop.tapsToSquish` | 3 | |
| `poop.goneBeyond` | 1.7 | Metres from the box, times the light's spread |
| `poop.grabRadius` | 0.085 | m |
| `poop.fliesAfterSec` | 30 | |
| `poop.fliesEverySec` | 12 | |
| `poop.maxFliesPerPoop` | 2 | |
| `flies.tooMany` | 6 | |
| `flies.dirtyBeestDraws` | 0.3 | |
| `flies.maxBiters` | 3 | |
| `flies.biteEverySec` | 3–6 | Real time |
| `flies.vigourPerBite` / `.gutPerBite` | 0.015 / 0.01 | |
| `flies.scaredSec` | 2.5 | Real time |
| `food.fly.hunger` | 0.05 | |
| `dirt.perRoll` | 0.35 | |
| `book.pages` / `.readReach` / `.readChance` | 5 / 0.4 m / 0.5 | |
| `book.tearPx` / `.burnSec` | 70 CSS px / 2 (game time) | |
| `book.viewHeight` / `.viewBack` / `.viewFov` | 0.4 m / 0.07 m / 46 | Up close |
| `book.readSec` / `.turnEverySec` / `.witPerSec` | 8–16 / 3–6 / 0.004 | Game time / wit a second |
| `book.shrewdPerSec` / `.pietyPerSec` | 0.004 / 0.003 | A second of reading |
| `book.giveReach` / `.givenReadSec` / `.givenMult` | 0.22 m / 20–30 / 2.5 | / game time / |
| `book.wiseToToadstools` / `.slipChance` / `.slipEverySec` | 0.3 / 0.6 / 3 | Shrewdness / for each of shrewdness / game time |
| `book.prayFrom` / `.prayChance` / `.praySec` | 0.25 / 0.12 / 3–6 | Piety / each time it thinks what to do, for each of piety / game time |
| `grace.ofPiety` / `evolve.nurturerOfPiety` / `throne.blessOfPiety` / `throne.appetiteLessPiety` / `harpist.pietyFrom` | 0.5 / 0.4 / 0.4 / 0.3 / 0.9 | |
| `sigil.withinSec` / `.lastsSec` | 120 / 10 | Game time |
| `sigil.reach` / `.blastReach` / `.toneReach` | 0.6 / 0.2 / 0.7 | m |
| `sigil.blastPush` / `.poops` | 1.4 m/s / 3–5 | |
| `ball.size` | 1.8 | Times its model |
| `ball.playReach` / `.playChance` / `.push` / `.soothes` / `.burnSec` | 0.6 m / 0.45 / 0.5 m/s / 0.08 / 1.5 | |
| `pet.speed` / `.keep` | 0.35 m/s / 0.08–0.16 m | Real time |
| `pet.soothesPerSec` / `.kindTimes` | 0.006 / 2 | |
| `pet.pokesToKill` / `.quickSec` / `.savageKillPerSec` | 6 / 4 / 0.01 | / real time / a second |
| `pet.griefSec` / `.mammalPerRat` | 120 / 0.5 | Game time / |
| `food.page` / `food.rat` | hunger 0.05, plant 0.3 / hunger 0.5, animal 1 | |
| `food.wafer` | hunger 0.35, plant 0.5 | A holy wafer |
| `wafer.size` / `.pietyEach` / `.forHalo` | 2.8 / 0.15 / 4 | Times the model (big: it's for handling up close, not to scale) / piety a wafer / wafers for the halo |
| `fealty.hostileBelow` / `.serveFrom` | −0.33 / 0.33 | |
| `fealty.fearOfTemper` / `.fearOfForm` | 1.5 / 0.5 | |
| `fealty.crueltyPerBroken` / `.crueltyFadeSec` | 0.08 / 90 | Per skeleton broken / game time |
| `fealty.margin` / `.rebelGain` / `.serveGain` | 0.15 / 2 / 1.6 | |
| `fealty.calmSec` / `.turnSec` | 3 / 25 | Game time |
| `gems.altarTier` / `.miners` / `.maxLying` | 3 / 1 / 6 | |
| `gems.mineEverySec` / `.digSec` | 18–35 / 6 | Game time |
| `gems.edgeIn` / `.giveReach` | 0.12 / 0.2 | m |
| `gems.findChance` / `.crystalPerGem` | 0.6 / 0.25 | |
| `gems.seekRange` / `.seekChance` / `.pickReach` / `.hoardReach` | 0.7 m / 0.6 / 0.09 m / 0.08 m | |
| `gems.broodChance` / `.broodSec` / `.broodSoothes` | 0.35 / 8 / 0.02 | Game time / temper a second |
| `food.gem` | hunger 0.1, calcium 0.2 | |
| `sponge.mushrooms` | 2 | Plucked mushrooms heaped together that make a sponge |
| `sponge.size` | 3 | Times the first sponge (about 0.21 m across): big, it's for using up close, not to scale |
| `sponge.heapReach` / `.stillBelow` / `.squashSec` | 0.09 m / 0.05 m/s / 1.5 | Game time |
| `sponge.cleansPerPx` / `.pxPerSmear` / `.sudsPerPx` | 0.0015 / 40 / 0.08 | Per CSS px of rubbing |
| `sponge.soothesVainPerPx` / `.soundEverySec` | 0.0006 / 0.35 | Temper a px / real time |
| `seed.findRadius` | 0.16 | |
| `seed.hintRadius` | 0.4 | |
| `seed.clearRadius` | 0.1 | |
| `seed.rubsToFind` | 6 | |
| `seed.plantReach` | 0.09 | |
| `plant.seedlingSec` | 40 | |
| `plant.flowerSec` | 100 | |
| `food.flower.hunger` | 0.15 | |
| `dirt.vigourPerRoll` / `.gutPerRoll` | 0.05 / 0.05 | |
| `egg.stirEverySec` | 4–7 | Care 1 |
| `egg.shakeEverySec` | 1.5–3 | Care 2 |
| `egg.firstShakeSec` / `.firstShakeRocks` / `.firstShakeRockSec` | 20 / 3 / 0.16 | The first little shake, before any care (game time / / real time) |
| `egg.standTilt` / `.standStill` | 0.42 rad / 0.25 | Standing on end (m/s, rad/s) |
| `egg.feetShare` / `.armsShare` | 0.4 / 0.4 | Of all its time as an egg: on its big end (human feet) / on its point (human forearms) |
| `egg.holdBigTilt` / `.holdPointTilt` | 0.5 / 0.22 rad | The straw holds it up, tipped this near its big end / its point |
| `egg.holdRate` / `.holdSpin` | 250 /s² / 2.5 rad/s | How firmly it rights it / spinning faster, it can't |
| `fail.breakToDeathSec` | 8 | Real time; long enough to poke what was inside |
| `fail.burnSpreadSec` | 2.5 | Real time |
| `fail.burnCrackSec` | 4.5 | Real time; the charred egg splits open |
| `fail.burnToDeathSec` | 8.5 | Real time |
| `blood.cooldownSec` | 5 | |
| `skeleton.firstAfterSec` | 120 | Game time after hatching, at the latest |
| `skeleton.firstAfterMeals` / `.firstAfterMealSec` | 2 / 8 | Or this soon (game time) after its second meal |
| `skeleton.walkSpeed` | 0.16 | m/s |
| `skeleton.torchChance` | 0.33 | Of ordinary skeletons walking in |
| `hound.cherubsPerHound` / `.maxAlive` | 3 / 2 | |
| `hound.summonDelaySec` | 3 | |
| `hound.size` / `.hp` | 1.3 / 10 | |
| `hound.prowlSpeed` / `.runSpeed` / `.stalkSpeed` / `.lungeSpeed` | 0.13 / 0.6 / 0.1 / 1.3 | m/s |
| `hound.lungeRange` / `.biteReach` / `.huntRange` | 0.38 / 0.11 / 1.8 | m |
| `hound.biteEverySec` / `.biteInjury` | 4 / 0.05 | |
| `hound.maxInjury` / `.bitesToSate` | 0.9 / 3 | Its bites don't kill / bites before it slinks off |
| `hound.otherPreyEverySec` | 45 | Game time between skeletons or lizards hunted |
| `hound.duelRange` / `.duelBlowSec` / `.duelDamage` | 0.34 m / 1–1.6 / 1.5–3 | The unicorn fight: about 10 s, even odds |
| `hound.killEverySec` | 3 | |
| `hound.weakBelow` / `.hurtAbove` | 0.35 / 0.5 | Vigour / injury that turn it on the beest |
| `hound.tapsToDriveOff` / `.tapWindowSec` | 3 / 3 | Window in real time |
| `hound.fleeSec` / `.charmSec` | 8 / 10 | |
| `torch.burnSec` / `.charredSec` | 30 / 12 | |
| `torch.sparkChancePerSec` | 0.6 | Per second, lying by straw |
| `torch.strawReach` | 0.1 | m |
| `torch.radius` | 0.4 | m |
| `torch.lightIntensity` / `.lights` | 1.3 / 2 | |
| `skeleton.grabReach` | 0.12 | |
| `skeleton.yankEverySec` | 2.5 | Real time |
| `skeleton.yankInjury` | 0.12 | |
| `skeleton.tapsToStun` | 2 | Half, rounded up, with the thimble |
| `skeleton.hp` | 3 | Against the beest's blows |
| `skeleton.banner.*` | chance 0.3 after 3 spawns; hp 12; taps 4 + 8; stand-off 0.5 m; rally ×0.45 time, +2 | |
| `thimble.tapsToBreakLock` | 6 | |
| `food.cog` | hunger 0.05, iron 0.5 | |
| `evolve.secondAfterMeals` / `.scale2` | 6 / 1.2 | |
| `cherub.firstAfterSec` / `.everySec` / `.maxAlive` | 25 / 50 / 1 | Game time, after the second evolution |
| `cherub.gardenStartSec` / `.gardenSec` / `.gardenRadius` | 4 / 14 / 0.2 | |
| `cherub.tapsToKill` / `.huntRange` / `.snapReach` | 3 / 0.7 / 0.17 | |
| `cherub.gardenLight` / `.gardenGlow` | 0.5 m / 1.0 | |
| `decay.startAfterSec` / `.sec` / `.fallAt` / `.rotAt` | 20 / 150 / 0.45 / 0.8 | Game time |
| `flies.tapRadius` / `.nearMiss` | 0.08 m / 0.045 screen heights | |
| `food.cherub` | hunger 0.4, animal 0.5 | |
| `merchant.secondAfterSec` / `.secondFinger` | 60 / 3 (little) | |
| `merchant.thirdAfterSec` / `.thirdFinger` | 60 / 1 (middle) | Game time after the third evolution |
| `merchant.fourthAfterSec` / `.fourthFinger` | 90 / 4 (the thumb) | Game time after round four |
| `endgame.workSec` / `.builders` | 180 / 7 | Game time the ark, the tower or the procession goes on / the dead at the work, at least |
| `endgame.babelSize` / `.beastSize` / `.beastSpeed` | 1.35 / 1.25 / 0.16 m/s | |
| `endgame.flySec` / `.driftSec` | 4 / 4 | Real time |
| `endgame.hungerHold` | 0.4 | Its hunger held under this from the fourth choice to the catastrophe |
| `endgame.drumSize` / `.beatSec` / `.drumWaitSec` | 1.3 / 1.6 / 40 | `beatSec`, `drumWaitSec`: game time |
| `endgame.marchSpeed` / `.spacing` / `.marchers` / `.riderChance` | 0.07 m/s / 0.22 m / 22 / 0.15 | |
| `endgame.wheelEverySec` / `.maxWheels` | 30 / 8 | Game time |
| `doom.calmSec` | 12 | Game time after the work's done before the catastrophe |
| `doom.floodRiseSec` / `.floodHeight` / `.floodFlailSec` / `.floodFallSec` | 14 / 1.4 m / 5 / 6 | Real time |
| `doom.quakeSec` / `.fireSec` / `.mournAfterSec` | 16 / 14 / 3 | Real time |
| `doom.wingsCloseSec` / `.tapsToBreak` / `.toBlackSec` / `.blackHoldSec` | 3.5 / 9 / 2.5 / 5 | Real time; taps |
| `rebirth.fadeInSec` / `.voidLight` / `.voidGround` | 4 / 0.25 / 0.25 | Game time; times the first light; times the ground's and the day's brightness |
| `rebirth.quiverAt` / `.shakeAt` / `.crackAt` / `.hatchAt` | 15 / 25 / 40 / 45 | Game time, from the egg's glow |
| `rebirth.hopEverySec` / `.sowEverySec` / `.spreadSec` / `.edenLight` / `.edenAmbient` | 1.6 / 1.5 / 100 / 2.0 / 1.8 | The garden spreading (game time, from the hatching) |
| `rebirth.adamAt` / `.eveAt` / `.birdsAt` / `.birds` / `.beastsAt` / `.pairEverySec` / `.waterAt` | 60 / 70 / 76 / 6 / 82 / 6 / 90 | Game time, from the hatching |
| `rebirth.ruleAt` / `.againAfterSec` | 125 / 20 | The garden made; "begin again" after ruling this long |
| `scepter.size` / `.heldSize` / `.grabReach` | 1.2 / 0.8 / 0.2 m | Loose / in its grip (times its model) / let go this near the beest |
| `scepter.authority` | 0.3 | Added to its fear, held |
| `scepter.everySec` / `.mobFrom` / `.mobReach` / `.raiseSec` | 25–45 / 2 / 0.9 m / 1.4 | Game time / a crowd / real time |
| `dice.edge` / `.playReach` / `.playChance` | 0.04 m / 0.6 m / 0.4 | |
| `dice.toss` / `.push` / `.spin` / `.soothes` / `.watchSec` | 0.9 m/s / 0.12 m/s / 40 / 0.06 / 1.6 | `soothes`: temper a toss; `watchSec`: game time |
| `food.apple` / `.strawberry` / `.cherries` | hunger 0.6 (the whole apple) / 0.3 / 0.15; treats: no diet | |
| `food.stew` / `.lizard` | hunger 0.5, plant 0.2, animal 0.2 / hunger 0.2, animal 0.4 | |
| `apple.size` / `.bites` | 2.2 / 3 | |
| `apple.poopReach` | 0.09 | m |
| `apple.saplingShare` | 0.35 | Of `apple.growSec` |
| `apple.rootSec` / `.growSec` / `.fruitEverySec` | 20 / 60 / 45 | Game time |
| `apple.bareRootSec` / `.bareApart` | 40 (game time) / 0.28 m | |
| `fruit.strawberrySize` / `.cherriesSize` | 1.5 / 1.5 | Times the models |
| `fruiterer.coinsFrom` / `.oneFor` / `.manyFor` / `.many` | 3 / 1 / 3 / 5 | Coins, coins, coins, fruits |
| `fruiterer.firstWithinSec` / `.everySec` / `.afterVisitorSec` | 20–60 / 300 / 90 | Game time |
| `fruiterer.handReach` | 0.14 of the screen's height | |
| `fruiterer.size` / `.at` / `.walkInSec` | 0.7 / (0, −0.44, −0.92) / 1.6 real s | The close-up |
| `kettle.heatReach` / `.cookSec` / `.mouthReach` | 0.16 m / 8 / 0.1 m | |
| `kettle.growPerStew` / `.maxGrowth` / `.hatAtGrowth` | 0.08 / 0.4 / 0.16 | |
| `shovel.digsToOpen` / `.holeRadius` / `.maxHoles` | 4 / 0.195 m / 2 | |
| `shovel.brokenLingerSec` | 8 | Game time the broken pieces lie before they sink away |
| `trapdoor.from` / `.to` | 0.2 / 0.45 | m past the edge of the light |
| `trapdoor.pullReach` | 0.07 | Screen heights |
| `trapdoor.size` / `.openAngle` / `.glow` | 0.45 m / 1.0 rad / 0.4 m | Across: covers a hole of `shovel.holeRadius` |
| `bag.capacity` / `.reach` | 8 / 0.08 | Things / screen heights |
| `bag.fromBottom` | 0.17 | Screen heights from the bottom edge to the bag's middle |
| `bag.ghostClamp` / `.ghostReach` / `.ghostSize` / `.sinkSec` | 0.04 m / 0.22 screen heights / 1.35 / 0.22 (real time) | A thing carried to the bag: its copy under the finger |
| `closeup.doubleTapSec` / `.doubleTapReach` | 0.4 / 0.08 | Real time / screen heights |
| `closeup.distance` / `.tipDown` / `.fov` | 4.6 / 0.85 / 42 | Its half-heights / steepness kept / degrees |
| `closeup.lookBelow` / `.pairLookBelow` | 1.4 / 0.6 | Its half-heights below its middle / the pair's sizes below their middle |
| `closeup.mouthReach` / `.bodyPad` / `.skullReach` | 0.15 / 0.06 / 0.09 | Screen heights: from its beak / round its outline / a skull, from its beak |
| `closeup.mirrorGlanceSec` | 2 | Game time |
| `closeup.play.sec` / `.riseSec` | 12 / 1.6 | Game time / real time |
| `closeup.play.size` | 3 | Its half-heights tall (never more than a skeleton) |
| `closeup.play.actEverySec` / `.beatsPerSec` | 0.7–1.3 / 2 | Game time / real time |
| `closeup.play.blowsToBreak` / `.soothes` | 3 / 0.15 | Pecks / temper |
| `closeup.play.cowerInjury` / `.vainFrom` / `.teaseMania` / `.teaseTemper` | 0.3 / 0.3 / 0.4 / 0.1 | |
| `closeup.ball.toss` / `.reach` / `.actEverySec` / `.hop` | 0.12 m/s / 0.8 m / 0.45–1.0 (game time) / 0.16 m | The ball up close |
| `closeup.ball.push` / `.savage` / `.bliss` / `.blowsToBreak` | 0.45 m/s / 0.9 m/s / 0.25 / 3 | |
| `blood.fingerAmount` | 1 | Of a blood meal: the bead on the fingertip |
| `blood.lickEverySec` / `.lickAmount` / `.lickStanchSec` | 0.5 / 0.25 / 1.2 | Real time / of a blood meal / of the bleeding |
| `diet.pickyAfterMeals` | 6 | Meals of plant, flesh and bone |
| `diet.pickyShare` / `.refuseBelow` / `.devotedShare` | 0.6 / 0.15 / 0.85 | Shares of those meals |
| `diet.forageAfter` / `.desperateAt` | 0.5 / 0.8 | Of the way to `hunger.starveSec` |
| `poison.perToadstool` / `.lastsSec` | 0.6 / 120 | Game time (for a dose of 1) |
| `poison.vigourPerSec` | 0.002 | Game time |
| `poison.deadlyAt` / `.deadlySec` | 1 / 60 | Game time |
| `poison.retchEverySec` | 4–8 | Real time |
| `healcap.cures` / `.heals` / `.gut` / `.vigour` | 1 / 0.6 / 0.25 / 0.05 | |
| `sword.chance` / `.cutInjury` | 0.2 / 0.12 | |
| `peer.fallSec` / `.landSec` | 3 / 4.5 | Game time, from the drop |
| `peer.dropReach` | 1.3 | Hole radii, on the screen |
| `churchBell.quakeAfterSec` / `.quakeSec` | 2.5 / 3 | Game time |
| `churchBell.riseSec` | 4 | Real time (an animation) |
| `churchBell.ringEverySec` / `.peaceSec` | 3 / 60 | Game time |
| `fungus.perLevel` / `.giantsPerLevel` / `.maxGiants` | 3 / 3 / 15 | Mushrooms down the holes / giants |
| `fungus.growSec` | 40 | Game time |
| `fungus.size` / `.sizePerLevel` | 0.8 / 0.15 | About 0.55 m tall at 1 |
| `fungus.sporesPerSec` | 1.5 | Per giant, per level |
| `fungus.shedEverySec` / `.shedMax` | 90 / 6 | Game time (divided by the level) / small mushrooms lying about |
| `fungus.glowFromLevel` | 3 | |
| `lizard.firstAfterSec` / `.everySec` / `.chance` / `.maxOut` / `.outSec` | 15 / 30 / 0.6 / 2 / 40 | Game time; `maxOut` is per hole |
| `fight.everySec` | 2.2 | Game time |
| `fight.reach` | burn 0.35, peck 0.17, tongue 0.45, grab 0.18, charm 0.6 | m |
| `fight.damage` | burn 3, peck 1, tongue 2 | Hit points |
| `fight.throwDamage` / `.freezeSec` / `.charmSec` | 4 / 5 / 4 | |
| `skeleton.tapsToBreak` | 3 | More taps once stunned; half, rounded up, with the thimble |
| `dark.warnDist` | 0.12 | m from the edge of the light |
| `dark.lurkPastEdge` / `.lurkSize` | 0.3 / 1.8 | m past the edge (the second 0.1 further) / a shadow hand's size times |
| `dark.lurkRestSec` | 30 | Game time |
| `skeleton.dragSpeed` | 0.12 | m/s |
| `skeleton.climbSpeed` | 0.3 | m/s, real time, up a standing wall |
| `skeleton.dragAwayAt` | 1.6 | |
| `skeleton.riseChance` | 0.5 | |
| `skeleton.healPerSec` | 0.01 | |
| `skeleton.stunSec` | 3 | |
| `skeleton.bones` | 6 | |
| `skeleton.reformSec` | 30 | |
| `skeleton.spawnEverySec` | 45 | |
| `skeleton.maxAlive` | 4 | |
| `evolve.afterMeals` | 5 | Meals before it evolves |
| `evolve.scale` | 1.35 | |
| `evolve.changeSec` | 3.5 | Real time |
| `evolve.poorHealthBelow` | 0.55 | |
| `evolve.dietThreshold` | 0.25 | |
| `evolve.walkHealth` | 0.5 | |
| `evolve.walkSpeed` | 0.14 | m/s |
| `evolve.songEverySec` | 8–16 | Real time |
| `evolve.huntRange` / `.snapReach` | 0.7 / 0.13 | |
| `evolve.frogShare` | 0.5 | Share of meals that are flies or moths |
| `light.maxReach` / `.frameReach` | 3.3 / 1.9 | m from the box |
| `world.radius` / `.peer` | 3.6 / 0.5 | m |
| `brazier.count` / `.from` / `.to` | 3 / 1.7 / 2.9 m | |
| `brazier.lightReach` / `.radius` / `.lightIntensity` | 0.15 m / 0.6 m / 1.6 | |
| `moth.lightsFrom` / `.everySec` / `.staySec` / `.perLightSec` | 3 / 50–100 / 25–40 / 4–8 | Game time |
| `moth.speed` / `.beatsPerSec` / `.size` | 0.6 m/s / 7 / 1.6 | Real time |
| `fanFlower.lightsFrom` / `.everySec` / `.max` / `.growSec` | 2 / 35–70 / 5 / 45 | Game time |
| `fanFlower.pastEdge` / `.apart` / `.size` | 0.05–0.4 m / 0.35 m / 0.85–1.25 | |
| `fanFlower.glow` / `.sway` / `.swayHz` | 0.5 / 0.05 rad / 0.3 | Sway in real time |
| `world.edgeAt` / `.edgeSpeed` | 0.78 / 1.2 m/s | Of the way to the screen's edge / real time |
| `world.callEverySec` | 2.5 | Real time |
| `song.ringsToStart` / `.musicalPerRing` | 5 / 0.1 | |
| `song.shortSec` / `.longSec` / `.gapSec` / `.pauseSec` | 0.18 / 0.8 / 0.25 / 0.9 | Real time: its singing |
| `song.burstGapSec` / `.longRingSec` / `.pauseHeardSec` / `.answerEndSec` | 0.3 / 0.4 / 0.7 / 1.8 | Real time: hearing the player |
| `song.waitSec` / `.nextSec` / `.retrySec` / `.failsBeforeRest` | 10 / 2.5 / 20 / 3 | Real time |
| `coins.hidden` / `.hiddenFrom` / `.hiddenTo` | 5 / 1.2 / 3.2 m | |
| `purse.size` / `.fromRight` / `.fromTop` | 3.6 / 0.1 / 0.2 | Times a coin / rig units (half the screen's height) |
| `purse.tapRadius` | 0.045 m | A loose coin's target |
| `abyss.eyesAt` | 3 | Coins down the holes, all told |
| `abyss.eyeDepth` / `.eyeSize` / `.eyeGap` | 1.45 m / 0.16 / 0.3 | Down the shaft / times the hole's radius |
| `abyss.openSec` / `.humBeatSec` | 2.5 / 0.62 | Real time |
| `abyss.blinkEverySec` / `.humFirstSec` / `.humGapSec` | 2.5–6 / 3 / 5–10 | Game time |
| `abyss.humGain` | 0.012 | Very faint |
| `abyss.peekEverySec` / `.peekSec` | 12–25 / 4 | Game time |
| `orb.radius` / `.hoverHeight` | 0.2 m / 1.0 m | The black orb |
| `orb.riseSec` / `.towerSec` | 8 / 8 | Real time |
| `orb.hoverSec` / `.checkEverySec` | 25 / 6 | Game time: before it first decides / how often it looks again |
| `orb.eyeEverySec` / `.eyeSec` | 6–14 / 2.5–5 | Game time |
| `orb.towerHeight` / `.towerWidth` | 0.75 m / 1.15 | The black tower (times the model's width) |
| `orb.rollEverySec` / `.rollSec` | 10–20 / 8 | Game time: between rolls / how long it rolls after one |
| `orb.rollSpeed` / `.maxImpaled` | 0.35 m/s / 8 | Real time / likenesses on its thorns |
| `mirror.size` / `.reflectionPixels` / `.stareReach` | 2 / 96 / 0.36 m | |
| `mirror.vanityPerSec` / `.poseSec` | 0.008 / 2–5 | Game time |
| `mirror.preenCleans` / `.sulkDirt` / `.sulkCrosses` | 0.04 / 0.25 / 0.03 | |
| `mirror.seekFrom` / `.seekChance` / `.mindsDirt` | 0.15 / 0.6 / 0.02 | |
| `mirror.hiddenAt` | 2.6 | m |
| `mirror.bipedPerSec` | 0.012 | Per second of staring, game time |
| `evolve.bipedFrom` | 0.15 | |
| `mushroom.growSec` / `.sproutSec` | 40 / 12 | Game time |
| `mushroom.strawReach` / `.strawSpeed` | 0.1 m / 3 times | Straw worked into a poop on the dirt |
| `mushroom.toadstoolChance` / `.healcapChance` | 0.2 / 0.15 | |
| `food.mushroom` | hunger 0.25, plant 0.3 | |
| `food.toadstool` / `food.healcap` / `food.sword` | hunger 0.2, plant 0.2 / hunger 0.05 / hunger 0.15, iron 1 | |
| `evolve.spongyPerMushroom` / `.mushroomCapShare` | 0.5 / 0.5 | / of all it's eaten |
| `spores.reach` / `.speed` / `.sproutEverySec` / `.maxSprouts` | 0.5 m / 3 / 25 (game time) / 6 | |
| `evolve.bugPerRoach` | 0.5 | |
| `candle.sparkChancePerSec` | 0.08 | Game time |
| `candle.strawReach` | 0.12 | m |
| `fire.smoulderSec` | 5 | Game time to tap it out |
| `fire.spreadPerSec` / `.maxRadius` | 0.12 / 0.9 | m/s, m |
| `fire.burnSec` | 14 | Game time |
| `fire.tuftBurnSec` | 1.5 | Game time |
| `fire.burnBeestSec` | 1.5 | Game time in the flames |
| `ember.belchEverySec` | 10–20 | Real time |
| `ember.igniteChance` | 0.3 | |
| `evolve.tongueReach` | 0.42 | m |
| `evolve.tongueFlickEverySec` | 6–12 | Real time |
| `evolve.croakEverySec` | 7–14 | Real time |
| `skeleton.fleeSec` | 2.5–4 | Real time |
| `traits.dabsForFullSpots` | 6 | |
| `food.bone.hunger` | 0.25 | Calcium |
| `food.skull.hunger` / `.calcium` | 0.3 / 1.2 | |
| `shrine.stackReach` | 0.07 | m |
| `shrine.skullsForAltar` | 3 | |
| `shrine.clusterReach` | 0.13 | m |
| `shrine.skullReach` | 0.32 | m, times the altar's size |
| `shrine.growAt` | 3, 5, 8, 13, 21, 34, 55, 89 | Skulls (Fibonacci) |
| `shrine.growPerSize` | 0.22 | |
| `shrine.pointsForJobs` / `.pointsForSkin` / `.pointsForBruegel` | 200 / 400 / 600 | Altar points: one a second for each skeleton praying there (game time) |
| `shrine.skinFallbackSec` / `.bruegelTier` | 600 / 2 | Game time after the altar rose / its tier, for Bruegel |
| `shrine.praySec` / `.placeReach` | 20–35 / 0.35 m | A skeleton set down by the altar prays this long / this near the ring |
| `shrine.unruly.bickerChance` / `.bickerRange` / `.bickerSec` | 0.35 / 1.2 m / 4–7 | |
| `shrine.unruly.fightChance` / `.fightSec` / `.blowEverySec` / `.killChance` | 0.35 / 3–5 / 0.7 / 0.35 | |
| `shrine.unruly.stealChance` / `.stealEverySec` / `.wanderSec` | 0.2 / 45 / 2–5 | |
| `cherub.singerEvery` / `.singerMaxAlive` | 0.4 / 3 | |
| `cherub.songDraws` | 12 | Game time |
| `cherub.singerSpotNear` | 0.45 | m |
| `cherub.flowerAfterGardens` / `.flowerSwarm` | 1 / 3 | |
| `cherub.flowerRing` / `.flowerHeight` | 0.07 / 0.1 | m |
| `cherub.flowerBlessSec` / `.flowerEverySec` | 6 / 25 | Game time |
| `unicorn.hp` / `.healPerSec` / `.deadSec` | 10 / 0.25 / 15 | Against a hound's blows / out of a fight / lying dead |
| `unicorn.gardensToSummon` / `.summonDelaySec` | 3 / 4 | |
| `unicorn.size` / `.walkSpeed` / `.grazeSec` | 1.25 / 0.11 / 7 | m/s, game time |
| `unicorn.lightRadius` / `.glow` | 0.45 / 0.9 | |
| `unicorn.shyRadius` / `.calmRadius` / `.calms` | 0.45 / 0.6 / 0.02 | m, m, per second |
| `unicorn.tapsToShoo` / `.tapWindowSec` | 5 / 4 | |
| `unicorn.patchEvery` / `.patchRadius` / `.patchSpacing` / `.patchLight` | 0.07 / 0.12 / 0.12 / 0.18 | m |
| `unicorn.wanderChance` | 0.6 | |
| `fountain.gardenArea` | 0.9 | m² |
| `fountain.riseSec` | 5 | Real time |
| `fountain.scale` | 3 | Full grown: the spire, rock and globe; the pool fills the box |
| `fountain.stageAt` | 0, 3, 7, 12, 18, 25 | Holiness |
| `fountain.stageSize` | 0.4, 0.52, 0.64, 0.76, 0.9, 1 | Of `fountain.scale` |
| `fountain.stageTiers` | 1, 2, 3, 4, 5, 5 | |
| `fountain.holyCherub` / `.holyGarden` / `.holyUnicorn` / `.holyPatch` | 1 / 2 / 0.5 / 0.3 | |
| `fountain.holyChime` / `.holyFruit` / `.holyTree` / `.holyFlower` | 0.5 / 1 / 2 / 1 | |
| `fountain.holySong` / `.holyWadeSec` / `.holyChoir` | 1 / 0.1 / 3 | Wading per second, game time |
| `fountain.heals` / `.calms` | 0.03 / 0.02 | Per second, game time |
| `frog.summonAt` | 5 | Flies |
| `frog.smallSize` / `.size` / `.nunSize` | 0.9 / 1.6 / 1.85 | |
| `frog.growEveryFlies` / `.grownAtFlies` / `.evolveAfterCherubs` | 3 / 100 / 3 | Flies a step / flies to full grown and armed / cherubs |
| `frog.gun.reach` / `.height` | 1.3 / 1.1 | m, grown (scaled to its size) |
| `frog.gun.everySec` / `.aimSec` | 2.2 / 0.45 | Game time |
| `frog.gun.coins` / `.niceCoins` | 1 / 3 | Gold coins a fly shot / a nice shot |
| `frog.gun.niceChance` / `.niceGapSec` | 0.25 / 20–30 | A shot's chance of being nice, once that long (game time) has gone by since the last |
| `frog.nunCherubChance` | 0.8 | |
| `frog.tongueReach` / `.reachHeight` / `.hopDistance` | 0.45 / 0.6 / 0.16 | m, grown (scaled to its size) |
| `frog.catchEverySec` / `.hopEverySec` / `.leaveAfterSec` | 1.1 / 1.6 / 90 | Game time |
| `frog.hopSec` / `.tapWindowSec` | 0.35 / 3 | Real time |
| `frog.cherubChance` / `.tapsToShoo` | 0.5 / 4 | |
| `frog.fountainHopEverySec` / `.fountainPaddleSec` | 0.5 / 7 | Game time |
| `frog.fountainSink` | 0.02 | m, grown (scaled to its size) |
| `shrine.gatherRadius` | 0.24 | m |
| `shrine.absorbReach` | 0.16 | m |
| `shrine.poopsForShrine` | 2 | |
| `shrine.focusMemorySec` / `.focusFrom` | 300 / 1 | Game time (what's given wanes) / given |
| `shrine.mushroomEverySec` / `.mushroomRing` / `.maxMushrooms` | 30 / 0.3 m / 5 | Game time, while there's muck |
| `shrine.flyEverySec` / `.maxFlies` | 20 / 6 | Game time, while there's muck |
| `shrine.eggEverySec` / `.maxEggs` | 45 / 4 | Game time |
| `bruegel.size` | 1 | His scale |
| `bruegel.waitSec` / `.cameraWaitSec` / `.sitSec` | 30 / 20 / 3 | Real time |
| `bruegel.paintSec` / `.shownSec` | 4 / 2.5 | Real time |
| `bruegel.paintW` / `.paintH` | 72 / 90 | The painting's own pixels |
| `offering.size` / `.buildSec` / `.builders` | 1.5 / 30 / 2 | Scale / game time of work / skeletons at once |
| `offering.maxGoods` / `.layReach` / `.bowSec` | 6 / 0.04 / 1.5 | Things on it / m / s |
| `laidEgg.hatchSec` / `.reptileMost` | 60 / 5 | Game time / eggs eaten |
| `food.egg` | hunger 0.3, animal 0.6 | |
| `bird.max` / `.hopSpeed` / `.flySpeed` / `.shyRadius` | 8 / 0.12 m/s / 0.6 m/s / 0.25 m | |
| `shrine.pickReach` / `.deliverReach` | 0.06 / 0.18 | m |
| `shrine.workSpeed` | 1.3 | Times `skeleton.walkSpeed` |
| `shrine.flagReach` | 0.2 | m |
| `shrine.crew` | 3 | |
| `shrine.recruitSec` | 8 | Game time |
| `bone.plots` / `.plotSpacing` / `.fieldOut` | 10 / 0.11 / 0.32 | m |
| `bone.tillSec` / `.growSec` / `.stubbleSec` | 2.5 / 40 / 12 | Game time |
| `bone.reaperAt` / `.reaperEverySec` | 6 / 45 | Ripe plots / game time |
| `bone.reaperSize` / `.reaperRiseIn` | 1.9 / 0.2 | Times a skeleton / m |
| `bone.reaperSpeed` / `.reaperReach` | 0.09 / 0.22 | m/s (real time) / m |
| `bone.reaperSwingSec` / `.tapWindowSec` | 1.4 / 2.5 | Real time |
| `bone.reaperHurt` / `.reaperHp` / `.reaperTapsToDriveOff` | 0.35 / 10 / 4 | |
| `bone.sheafFireReach` / `.sheafBurnSec` | 0.07 / 4 | m / game time |
| `bone.cowAt` / `.cowSize` / `.cowSpeed` | 6 / 1.0 / 0.05 | Sheaves / / m/s (real time) |
| `bone.cowGrazeSec` / `.milkEverySec` | 4 / 20 | Game time |
| `bone.milkReach` | 0.12 | m |
| `bone.guardChance` / `.guardSpeed` | 0.3 / 1.6 | / times `skeleton.walkSpeed` |
| `bone.guardPatrol` / `.guardRange` | 0.22 / 0.4 | m |
| `bone.swingSec` | 0.6 | Real time |
| `bone.growEverySheaves` / `.maxPlots` | 6 / 24 | |
| `bone.pileSkulls` / `.pileReach` / `.millFromAltar` | 12 / 0.14 / 0.45 | m |
| `bone.millSize` / `.millRiseSec` / `.millReach` | 1.0 / 2.5 / 0.2 | / real time / m |
| `bone.grindSec` | 8 | Game time |
| `bone.sailSpeed` / `.grindSailSpeed` | 0.4 / 2.5 | rad/s |
| `shrine.skullDropReach` / `.skullBearChance` | 0.14 / 0.2 | m / |
| `food.wheat` / `.milk` / `.bread` | hunger 0.35, plant 1 / hunger 0.3, animal 0.3, calcium 0.3 / hunger 0.5, plant 1 | |
| `food.moth` | hunger 0.1, animal 0.3 | A dead moth |
| `merchant.afterHatchSec` | 120 | Game time after it hatches (2 minutes) |
| `merchant.snipFinger` | 2 | 1 middle, 2 ring, 3 little; never 0, the pointer |
| `bell.size` / `thimble.size` / `book.size` | 2.55 / 3.9 / 1.95 | Times their models: big, as they're for using up close (rung, tapped, read), not to scale |
| `bell.jiggleRing` | 0.5 | Screen heights per second of finger speed |
| `bell.callSec` | 5 | Game time the beest heads for the ring |
| `thimble.tapsToSplinter` | 3 | Per board |
| `candle.radius` | 0.55 | m |
| `candle.lightIntensity` | 1.6 | |
| `candle.mothAfterSec` / `.mothEverySec` | 15 / 30 | Game time |
| `julafton.echoSec` / `.wallGapSec` / `.crumbleAfterSec` / `.crumbleSec` | 2.6 / 0.4 / 1.2 / 2.5 | 5.J: the bell's echo, the walls falling one after another, crumbling (real time) |
| `julafton.skeletonsAfterSec` / `.skeletons` / `.skeletonEverySec` | 2 / 8 / 1.4 | 5.J: the skeletons in Santa hats |
| `julafton.walkSpeed` / `.ringFrom` / `.ringTo` / `.wanderEverySec` | 0.3 / 1.15 / 1.75 / 6–14 | m/s (real time) / m / m / game time |
| `julafton.snowAfterSec` / `.flakes` / `.snowFallSpeed` / `.whitenSec` | 6 / 600 / 0.35 / 14 | 5.J: the snow (fall speed in real time) |
| `julafton.firsAfterSec` / `.firs` / `.firEverySec` / `.firGrowSec` / `.firRing` | 8 / 10 / 1.1 / 3 / 1.5–2.6 | 5.J: the fir trees (growing in real time; ring in m) |
| `julafton.minstrelAfterSec` / `.staffanTempo` / `.tuneGapSec` / `.danceChance` | 8 / 4.4 / 9 / 0.6 | 5.J: the minstrel and his tune (eighths a second) |
| `julafton.snowballEverySec` / `.snowballSec` / `.throwBackChance` / `.tapThrowChance` | 2.5–6 / 0.8 / 0.5 / 0.35 | 5.J: snowballs (flight in real time) |
| `julafton.luciaAfterSec` / `.owlSize` / `.cherubs` / `.cherubEverySec` / `.angelAfterSec` / `.luciaTempo` | 40 / 0.45 / 6 / 1.2 / 6 / 2.4 | 5.J: the fruit seller as Lucia, the cherubs, the angel, the Lucia song (eighths a second) |
| `julafton.owlWalkSpeed` / `.owlWanderEverySec` / `.owlRing` | 0.22 / 5–11 / 0.9–1.6 | 5.J: the fruit seller strolling (m/s real time / game time / m) |
| `julafton.castAfterSec` / `.castEverySec` / `.beastRing` / `.beastWaitSec` | 15 / 12 / 1.0–2.0 / 5–12 | 5.J: the rest of the cast after the fruit seller (game time; ring in m) |
| `julafton.midnattTempo` | 4.8 | 5.J: Midnatt råder, sixteenths a second |
| `julafton.lightGoal` | 1.7 | 5.J: the light, grown (times its size) |

## 8. Open questions

- What exactly does a "good" single tap do to development? This draft gives a small Wit boost.
- How do injuries from skeletons show on the creature, and do they heal?
- What does each diet's evolved form look like, and what does it do differently?
- Does Bond (affection from rubbing) affect anything in this prototype?
- Does the merchant come again (with other wares, for another finger), and does the curse of a
  spurned merchant do anything? Fewer fingers could mean weaker taps, or smears of blood.
- Light: the candle is the first light the player can move. What else does light do?
