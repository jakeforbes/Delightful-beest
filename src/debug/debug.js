// Debug tools: live meters, gesture log, time-speed, reset and stage jumps.
// Open with ?debug=1 (in the Christmas gift, the corner's "dbg" button only shows then: 5.J).

import { crash } from './crash.js';
import { FRUITS, spawnFruit } from '../world/fruit.js';
import * as THREE from 'three';
import { STAGES } from '../game.js';
import { debugHole } from '../world/wares2.js';
import { tuning } from '../tuning.js';
import { TRAIT_PRESETS } from '../sim/traits.js';
import { PLAY_STYLES } from '../world/closeup.js';
import { SIGILS } from '../world/sigils.js';
import { HUMOURS } from '../world/heart.js';

const SPEEDS = [1, 5, 20];

export class Debug {
  constructor(root, game) {
    this.game = game;
    this.log = [];
    this.frames = 0;
    this.fpsTime = 0;
    this.fps = 0;

    root.innerHTML = `
      <button class="dbg-toggle">dbg</button>
      <div class="dbg-panel" hidden>
        <div class="dbg-row speeds">
          ${SPEEDS.map((s) => `<button data-speed="${s}">${s}×</button>`).join('')}
          <button data-reset>reset</button>
          <button data-restart>restart</button>
        </div>
        <div class="dbg-row">
          <select data-stage>
            ${Object.keys(STAGES)
              .map((s) => `<option value="${s}">${s}</option>`)
              .join('')}
          </select>
          <button data-jump>jump</button>
        </div>
        <div class="dbg-row">
          <select data-traits>
            ${Object.keys(TRAIT_PRESETS)
              .map((s) => `<option value="${s}">${s}</option>`)
              .join('')}
          </select>
          <button data-hatch>hatch as</button>
        </div>
        <div class="dbg-row">
          <select data-evolve>
            ${['straw', 'blood', 'calcium', 'sickly', 'flower', 'flies', 'fish', 'mushroom'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-evolve-now>evolve on</button>
        </div>
        <div class="dbg-row">
          <select data-path>
            ${['(its life)', 'fire', 'ice', 'flight', 'flies', 'mushroom', 'blood', 'music', 'clockwork', 'poop'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-evolve2>evolve again</button>
          <button data-banner>bannerman</button>
          <button data-cherub>cherub</button>
          <button data-skulls>skulls</button>
          <button data-torch>torch</button>
          <button data-hound>hound</button>
          <button data-lure>lure</button>
          <button data-unicorn>unicorn</button>
          <button data-fountain>fountain</button>
          <button data-bless>bless</button>
        </div>
        <div class="dbg-row">
          <button data-boneside>bone side</button>
          <button data-ripen>ripen</button>
          <button data-reaper>reaper</button>
          <button data-cow>cow</button>
          <button data-mill>windmill</button>
        </div>
        <div class="dbg-row">
          <button data-pond>pond</button>
          <button data-fish>fish</button>
          <button data-foul>foul</button>
        </div>
        <div class="dbg-row">
          <select data-adultway>
            ${['its world', 'royalty', 'nurturer', 'tyrant'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-adult>adult</button>
        </div>
        <div class="dbg-row">
          <select data-humour>
            ${HUMOURS.map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-trustdown>trust −</button>
          <button data-trustup>trust +</button>
          <button data-habit>habit</button>
        </div>
        <div class="dbg-row">
          <button data-jul-next>julafton: next</button>
          <button data-jul-lucia>julafton: Lucia</button>
        </div>
        <div class="dbg-row">
          <button data-darkhour>dark hour</button>
          <button data-darksign>dark sign</button>
          <button data-darktake>dark takes</button>
        </div>
        <div class="dbg-row">
          <select data-fourthplan>
            ${['its world', 'upright', 'beast', 'limbs', 'scarab', 'moth'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <select data-fourthgrace>
            ${['earned', '0', '0.3', '0.55', '0.75', '1'].map((k) => `<option value="${k}">grace ${k}</option>`).join('')}
          </select>
          <button data-fourth>turn</button>
        </div>
        <div class="dbg-row">
          <select data-thronelook>
            ${['its life', 'vain', 'foul', 'holy', 'holy tyrant'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-throne>throne</button>
          <button data-audience>audience</button>
        </div>
        <div class="dbg-row">
          <select data-peachside>
            ${['its world', 'garden', 'farm'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-peach>peach</button>
          <button data-burst>burst</button>
          <button data-feedtm>feed</button>
        </div>
        <div class="dbg-row">
          band:
          <button data-band="pipes">pipes</button>
          <button data-band="harpist">harpist</button>
          <button data-band="joiner">joiner</button>
          <button data-band="ears">ears</button>
          <button data-band="play">play</button>
        </div>
        <div class="dbg-row">
          altar:
          <button data-offer="poop">poop</button>
          <button data-offer="straw">straw</button>
          <button data-offer="shell">eggshell</button>
          <button data-lay-egg>egg</button>
          <button data-hatch-eggs>hatch</button>
          <button data-offering>offering altar</button>
          <button data-bruegel>bruegel</button>
          <button data-taught>taught</button>
        </div>
        <div class="dbg-row">
          <button data-plague>plague</button>
          <button data-green>green</button>
          <button data-hare>hare</button>
        </div>
        <div class="dbg-row">
          <button data-gardenside>garden side</button>
          <button data-orchard>orchard</button>
          <button data-cat>cat</button>
        </div>
        <div class="dbg-row">
          <button data-mirror>mirror here</button>
          <button data-vain>vain</button>
        </div>
        <div class="dbg-row">
          <button data-minstrel>minstrel</button>
          <button data-minstrelstay>minstrel stays</button>
          <button data-play>play</button>
          <button data-coin>+coin</button>
        </div>
        <div class="dbg-row">
          <button data-merchant>merchant now</button>
          <button data-skin>skin now</button>
          <select data-ware>
            ${['bell', 'thimble', 'candle', 'book', 'ball', 'wafers', 'apple', 'kettle', 'shovel', 'scepter', 'dice', 'ark', 'trowel', 'drum'].map((k) => `<option value="${k}">${k}</option>`).join('')}
          </select>
          <button data-give>give</button>
          <button data-spark>spark</button>
        </div>
        <div class="dbg-row">
          <button data-closeup>up close</button>
          <button data-pantry>pantry</button>
          <button data-swordsman>swordsman</button>
          <button data-poison>poison</button>
        </div>
        <div class="dbg-row">
          <button data-playthings>playthings</button>
          <button data-playstyle>plays: own way</button>
          <button data-sponge>sponge</button>
          <button data-muddy>muddy</button>
        </div>
        <div class="dbg-row">
          <button data-gemdig>dig gems</button>
          <button data-gems>gems here</button>
          <button data-fealtyfree>fealty: free</button>
        </div>
        <div class="dbg-row">
          <button data-book>book</button>
          <button data-bookup>book up close</button>
          <button data-beetle>beetle</button>
          <button data-ball>ball</button>
          <button data-burnball>rat</button>
          <button data-sigil>sigil: random</button>
        </div>
        <div class="dbg-row">
          <button data-brazier>brazier here</button>
          <button data-burningtorch>burning torch</button>
          <button data-moth>moth demon</button>
          <button data-fanflower>fan flower</button>
          <button data-crashes>crash reports</button>
          <button data-crashtest>test crash</button>
          <button data-fruiterer>fruit merchant</button>
          <button data-fruit>fruit</button>
          <button data-strawpoop>straw on poop</button>
          <button data-flies>flies</button>
          <button data-frog3>frog +20 flies</button>
        </div>
        <div class="dbg-row">
          <label>fealty <input data-fealty type="range" min="-1" max="1" step="0.05" value="-1" style="width:9em" /></label>
        </div>
        <div class="dbg-row">
          <button data-bagfill>fill bag</button>
          <button data-hole>open hole</button>
          <button data-peer>look in</button>
          <button data-churchbell>church bell</button>
          <button data-ring>ring</button>
          <button data-spores>+3 shrooms down</button>
          <button data-trapdoor>trapdoor</button>
          <button data-altarpts>+100 altar points</button>
          <button data-fishout>fish out</button>
          <button data-coinsdown>+3 coins down</button>
          <button data-orb>black orb</button>
          <button data-endhurry>end: hurry</button>
          <button data-rebirth>rebirth</button>
          <button data-edenhurry>eden: hurry</button>
        </div>
        <h4>state</h4>
        <div class="dbg-kv" data-kv></div>
        <h4>gestures</h4>
        <div class="dbg-log" data-log></div>
      </div>`;

    this.panel = root.querySelector('.dbg-panel');
    this.kv = root.querySelector('[data-kv]');
    this.logEl = root.querySelector('[data-log]');
    this.stageSel = root.querySelector('[data-stage]');

    root.querySelector('.dbg-toggle').addEventListener('click', () => (this.panel.hidden = !this.panel.hidden));
    root.querySelectorAll('[data-speed]').forEach((b) =>
      b.addEventListener('click', () => this.setSpeed(Number(b.dataset.speed))),
    );
    root.querySelector('[data-reset]').addEventListener('click', () => game.reset());
    // a whole new run: fade to black and back to the stranger's gift
    root.querySelector('[data-restart]').addEventListener('click', () => game.restart());
    root.querySelector('[data-jump]').addEventListener('click', () => game.goto(this.stageSel.value));
    this.stageSel.addEventListener('change', () => game.goto(this.stageSel.value));
    const traitSel = root.querySelector('[data-traits]');
    const evoSel = root.querySelector('[data-evolve]');
    root.querySelector('[data-evolve-now]').addEventListener('click', () => game.session?.debugEvolve(evoSel.value));
    const pathSel = root.querySelector('[data-path]');
    root.querySelector('[data-evolve2]').addEventListener('click', () => game.session?.debugEvolve2(pathSel.value));
    root.querySelector('[data-cherub]').addEventListener('click', () => game.session?.cherubs.spawn());
    root.querySelector('[data-skulls]').addEventListener('click', () => game.session?.shrine.debugSkulls());
    // the altar's focus: given poop, straw or eggshell at once (raising one first, if need be);
    // an egg at the beest's feet; every egg about hatched now
    for (const btn of root.querySelectorAll('[data-offer]')) btn.addEventListener('click', () => game.stageName === 'hatchling' && game.session?.shrine.debugOffer(btn.dataset.offer));
    root.querySelector('[data-lay-egg]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s?.beest) return;
      s.birds.layEgg(s.beest.pos.clone().add(new s.beest.pos.constructor(0.1, 0.1, 0.05)));
    });
    // Bruegel (5.6f): his visit now (raising an altar first, if need be); or the bargain made at once
    root.querySelector('[data-bruegel]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s?.beest || s.visit) return;
      if (!s.shrine.altar) s.shrine.debugAltar();
      game.goto('bruegel');
    });
    root.querySelector('[data-taught]').addEventListener('click', () => game.stageName === 'hatchling' && game.session?.teachOrder());
    root.querySelector('[data-offering]').addEventListener('click', () => game.stageName === 'hatchling' && game.session?.offering.debugBuild());
    root.querySelector('[data-hatch-eggs]').addEventListener('click', () => {
      const s = game.session;
      for (const e of [...(s?.birds.eggs ?? [])]) if (!e.gone) s.birds.hatch(e);
    });
    root.querySelector('[data-hound]').addEventListener('click', () => game.session?.hounds.debugSummon());
    root.querySelector('[data-unicorn]').addEventListener('click', () => game.session && !game.session.unicorns.u && game.session.unicorns.arrive());
    root.querySelector('[data-fountain]').addEventListener('click', () => game.session && !game.session.fountain.f && game.session.fountain.raise());
    // the age of bone: the skin refused (and skulls for an altar, if there's none)
    root.querySelector('[data-boneside]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.shrine) return;
      s.skinsAsked = true;
      s.skinsAllowed = false;
      if (!s.shrine.altar) s.shrine.debugAltar();
      for (let i = 0; i < 3; i++) s.horde?.spawn('walk');
    });
    // the whole field sown and ripe
    root.querySelector('[data-ripen]').addEventListener('click', () => game.session?.boneAge.debugRipen());
    root.querySelector('[data-reaper]').addEventListener('click', () => {
      const b = game.session?.boneAge;
      if (b && !b.reaper && b.plots) b.summonReaper();
    });
    root.querySelector('[data-cow]').addEventListener('click', () => {
      const b = game.session?.boneAge;
      if (b && !b.cow) b.summonCow();
    });
    // water: a pond dug at once; a fish in it; its water fouled
    root.querySelector('[data-pond]').addEventListener('click', () => game.session?.waters.debugPond());
    root.querySelector('[data-fish]').addEventListener('click', () => {
      const w = game.session?.waters;
      const body = w?.bodies.find((b) => !b.fetid);
      if (body) w.spawnFish(body);
    });
    root.querySelector('[data-foul]').addEventListener('click', () => {
      const w = game.session?.waters;
      const body = w?.bodies[0];
      if (!body) return;
      body.fetid = true;
      body.cleanFor = 0;
      body.lizardIn = 1;
      w.tint(body);
      for (const f of [...w.fish]) if (f.body === body) w.die(f);
    });
    // the adult (third evolution) at once, with a personality or whatever its world makes it
    // its heart (5.5b): its humour, its trust, a habit now
    root.querySelector('[data-humour]').addEventListener('change', (e) => {
      const b = game.session?.beest;
      if (b) b.humour = e.target.value;
    });
    root.querySelector('[data-trustdown]').addEventListener('click', () => game.session?.heart.trust(-0.2));
    root.querySelector('[data-trustup]').addEventListener('click', () => game.session?.heart.trust(0.2));
    // the dark (5.5e): its hour now, a sign now, a hand taking a loose thing near the edge now
    // (A Delightful Julafton, 5.J: everything planned so far happens now; or the fruit seller comes now)
    root.querySelector('[data-jul-next]').addEventListener('click', () => game.session?.julafton?.skipTo('next'));
    root.querySelector('[data-jul-lucia]').addEventListener('click', () => game.session?.julafton?.skipTo('lucia'));
    root.querySelector('[data-darkhour]').addEventListener('click', () => {
      const n = game.session?.night;
      if (n?.state === 'calm') n.nextIn = 0;
    });
    root.querySelector('[data-darksign]').addEventListener('click', () => game.session?.night?.sign());
    root.querySelector('[data-darktake]').addEventListener('click', () => game.session?.night?.snatch());
    root.querySelector('[data-habit]').addEventListener('click', () => {
      const h = game.session?.heart;
      if (h?.b) h.startHabit(h.h.habit);
    });
    root.querySelector('[data-adult]').addEventListener('click', () => {
      const way = root.querySelector('[data-adultway]').value;
      game.session?.debugAdult(way === 'its world' ? null : way);
    });
    // round four at once: its plan and its grace, or whatever its world makes them
    root.querySelector('[data-fourth]').addEventListener('click', () => {
      const plan = root.querySelector('[data-fourthplan]').value;
      const grace = root.querySelector('[data-fourthgrace]').value;
      game.session?.debugFourth(plan === 'its world' ? null : plan, grace === 'earned' ? null : Number(grace));
    });
    // a throne at once (its look from its life, or chosen); the next one called up to it now
    root.querySelector('[data-throne]').addEventListener('click', () => {
      const look = root.querySelector('[data-thronelook]').value;
      game.session?.debugThrone(look === 'its life' ? null : look);
    });
    root.querySelector('[data-audience]').addEventListener('click', () => {
      const th = game.session?.throne;
      if (th?.seated && !th.aud) th.call();
    });
    // the giant peach at once (its pair chosen, or its world's); burst; the Tree-Man fed a quarter
    root.querySelector('[data-peach]').addEventListener('click', () => {
      const side = root.querySelector('[data-peachside]').value;
      if (game.stageName === 'hatchling') game.session?.peach.debugArrive(side === 'its world' ? null : side);
    });
    root.querySelector('[data-burst]').addEventListener('click', () => game.session?.peach.debugBurst());
    root.querySelector('[data-feedtm]').addEventListener('click', () => game.session?.peach.debugFeed());
    // the band: a player (or the ears) at once, or the next tune now
    for (const btn of root.querySelectorAll('[data-band]')) btn.addEventListener('click', () => game.stageName === 'hatchling' && game.session?.band.debugBring(btn.dataset.band));
    // the ground's stain: a patch of plague, or of green, beside the box; the hell-hare at once
    const blot = (sign) => {
      const s = game.session;
      if (!s?.stain) return;
      const a = Math.random() * Math.PI * 2;
      const r = 0.75 + Math.random() * 0.2;
      s.stain.paint(Math.cos(a) * r, Math.sin(a) * r * 0.85, sign, 0.35, 1.2);
    };
    root.querySelector('[data-plague]').addEventListener('click', () => blot(-1));
    root.querySelector('[data-green]').addEventListener('click', () => blot(1));
    root.querySelector('[data-hare]').addEventListener('click', () => game.session && !game.session.hares.h && game.session.hares.arrive());
    // the garden age: the skin given (and three of the naked folk in); the orchard grown; a cat
    root.querySelector('[data-gardenside]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.horde) return;
      s.skinsAsked = true;
      s.skinsAllowed = true;
      for (let i = 0; i < 3; i++) s.horde.spawn('walk');
    });
    root.querySelector('[data-orchard]').addEventListener('click', () => game.session?.gardenAge.debugGrow());
    root.querySelector('[data-cat]').addEventListener('click', () => game.session?.cats.arrive());
    // the minstrel: his scene at once; or skip it, and he's with us; or strike up the tune now
    root.querySelector('[data-minstrel]').addEventListener('click', () => game.session?.beest && !game.session.visit && game.goto('minstrel'));
    root.querySelector('[data-minstrelstay]').addEventListener('click', () => {
      const s = game.session;
      if (!s || s.minstrel.m) return;
      s.minstrelAsked = true;
      s.minstrelStays = true;
      s.minstrel.join();
    });
    root.querySelector('[data-play]').addEventListener('click', () => {
      const s = game.session;
      if (s?.minstrel.m && s.minstrel.playing <= 0 && !(s.band?.playing > 0)) {
        s.minstrel.m.state = 'rest';
        s.minstrel.m.pos.copy(s.minstrel.m.post);
        s.minstrel.play();
      }
    });
    // the mirror: brought into the light and laid by the beest; vanity, all at once
    root.querySelector('[data-mirror]').addEventListener('click', () => {
      const s = game.session;
      const mir = s?.light?.mirror;
      const b = s?.beest;
      if (!mir || !b) return;
      const at = b.pos.clone().add({ x: 0.2, y: 0.05, z: 0.12 });
      mir.body.setTranslation(at, true);
      mir.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (mir.hiddenNow) {
        s.light.hidden = s.light.hidden.filter((x) => x !== mir);
        mir.mesh.visible = true;
        mir.pickable = true;
        mir.hiddenNow = false;
      }
    });
    root.querySelector('[data-vain]').addEventListener('click', () => {
      const b = game.session?.beest;
      if (b) b.traits.vanity = Math.min(1, (b.traits.vanity ?? 0) + 0.5);
    });
    // a gold coin into the purse
    root.querySelector('[data-coin]').addEventListener('click', () => {
      const s = game.session;
      if (s) s.purse = (s.purse ?? 0) + 1;
    });
    root.querySelector('[data-mill]').addEventListener('click', () => game.session?.boneAge.debugMill());
    // as much holiness as the fountain's next stage wants
    root.querySelector('[data-bless]').addEventListener('click', () => {
      const f = game.session?.fountain;
      const next = f && tuning.fountain.stageAt[f.stage + 1];
      if (next !== undefined) f.bless(next - f.holy + 0.01);
    });
    // the bell-ringing hand comes now (or as soon as the beest is out and idle)
    root.querySelector('[data-lure]').addEventListener('click', () => {
      const l = game.session?.lure;
      if (!l) return;
      l.age = Math.max(l.age, 9999);
      l.nextIn = 0;
    });
    // a torchbearer walks in out of the dark
    root.querySelector('[data-torch]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.horde) return;
      const sk = s.horde.spawn('walk');
      if (!sk.torch) s.torches.arm(sk);
    });
    root.querySelector('[data-banner]').addEventListener('click', () => {
      const h = game.session?.horde;
      if (h && !h.bannerman) h.spawn('walk', null, 'banner');
    });
    // the merchant comes at once, to this beest (or a fresh, evolving one)
    // the skeleton caught slipping into a skin (as if the altar had reached its fifth tier)
    root.querySelector('[data-skin]').addEventListener('click', () => game.goto('skins'));
    root.querySelector('[data-merchant]').addEventListener('click', () =>
      game.goto('merchant', { keepSession: game.stageName === 'hatchling', round: game.session?.beest?.evolved4 ? 4 : game.session?.beest?.evolved3 ? 3 : game.session?.beest?.evolved2 ? 2 : 1 }),
    );
    const wareSel = root.querySelector('[data-ware]');
    // a spark in the straw beside the beest
    root.querySelector('[data-spark]').addEventListener('click', () => {
      const s = game.session;
      const p = s?.beest?.pos;
      if (p) s.fire.spark(p.clone().add({ x: 0.12, y: 0, z: 0.05 }));
    });
    // up close to the beest (as a double-tap does); food in the bag to feed it there
    root.querySelector('[data-closeup]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.closeup.open();
    });
    root.querySelector('[data-pantry]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.bag.debugFood();
    });
    // the mirror and two skulls in the bag, to use up close; and how it plays with a skeleton
    // (its own way, or each of the seven in turn)
    root.querySelector('[data-playthings]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.bag.debugPlay();
    });
    // a sponge in the bag (as two mushrooms heaped together make one); and the beest muddied, to wash
    root.querySelector('[data-sponge]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.bag.debugSponge();
    });
    root.querySelector('[data-muddy]').addEventListener('click', () => {
      const b = game.session?.beest;
      if (game.stageName === 'hatchling' && b && b.state !== 'dead') b.muddy();
    });
    // the merchant's new wares, at once: the book, the ball; the ball burnt open (the rat); a sigil
    // spoken now (each press: the next kind)
    root.querySelector('[data-book]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.spawnWare('book');
    });
    // the book up close (dropping it into the box first, if there isn't one out)
    root.querySelector('[data-bookup]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling') return;
      const book = (s.wares ?? []).find((w) => w.kind === 'book' && !w.gone) ?? s.spawnWare('book');
      s.afterDelay(book.body.translation().y > 0.2 ? 1.2 : 0, () => s.bookView.open(book));
    });
    // a shiny beetle comes up out of the straw now
    root.querySelector('[data-beetle]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.roaches) return;
      s.roaches.forceBeetle = true;
      const r = s.roaches.spawn();
      r.goal = s.roaches.spot();
      r.state = 'scurry';
    });
    root.querySelector('[data-ball]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.spawnWare('ball');
    });
    root.querySelector('[data-burnball]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s.beest) return;
      const ball = (s.wares ?? []).find((w) => w.kind === 'ball' && !w.gone) ?? s.spawnWare('ball');
      ball.burning = tuning.ball.burnSec;
      ball.body.setTranslation(s.beest.pos.clone().add({ x: 0.12, y: 0.05, z: 0 }), true);
      ball.burnNow = true;
    });
    root.querySelector('[data-sigil]').addEventListener('click', (e) => {
      const sg = game.session?.sigils;
      if (game.stageName !== 'hatchling' || !sg) return;
      sg.debugIndex = ((sg.debugIndex ?? -1) + 1) % SIGILS.length;
      sg.speak(SIGILS[sg.debugIndex]);
      e.target.textContent = `sigil: ${SIGILS[(sg.debugIndex + 1) % SIGILS.length]}`;
    });
    // a brazier (unlit, found) moved near the beest; a burning torch dropped by it; the moth-winged
    // demon, called now
    root.querySelector('[data-brazier]').addEventListener('click', () => {
      const s = game.session;
      const b = s?.braziers?.list.find((x) => !x.lit) ?? s?.braziers?.list[0];
      if (!b || !s.beest) return;
      const at = s.beest.pos.clone().add({ x: 0.3, y: 0, z: -0.25 });
      b.at.set(at.x, 0, at.z);
      b.mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
      b.body.setTranslation({ x: at.x, y: 0, z: at.z }, true);
      b.lamp.position.set(at.x, b.mesh.userData.rimY + 0.08, at.z);
      s.light.hidden = s.light.hidden.filter((x) => x !== b);
      b.mesh.visible = true;
      b.hiddenNow = false;
    });
    root.querySelector('[data-burningtorch]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.torches || !s.beest) return;
      s.torches.spawnLoose(s.beest.pos.clone().add({ x: -0.2, y: 0.15, z: 0.1 }));
    });
    root.querySelector('[data-moth]').addEventListener('click', () => {
      const br = game.session?.braziers;
      if (br && !br.moth) br.comeMoth();
    });
    // the fruit merchant, now (with three coins in the purse, if there aren't); one of each red fruit
    root.querySelector('[data-fruiterer]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.beest || s.visit) return;
      s.purse = Math.max(s.purse ?? 0, tuning.fruiterer.coinsFrom);
      game.goto('fruiterer');
    });
    root.querySelector('[data-fruit]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.beest) return;
      for (const [i, kind] of FRUITS.entries()) spawnFruit(s, kind, s.beest.pos.clone().add({ x: -0.15 + i * 0.15, y: 0.15, z: 0.15 }));
    });
    // a poop out on the dirt in the dark in front of the box, and a tuft of straw from the box dropped on it
    root.querySelector('[data-strawpoop]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.beest) return;
      const at = new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, s.lightRadius + 0.35);
      s.spawnPoop(at, 0.8);
      const tuft = s.tufts.find((t) => !t.gone && !t.held);
      if (tuft) {
        tuft.body.setTranslation({ x: at.x + 0.02, y: 0.12, z: at.z }, true);
        tuft.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    });
    // a poop out in front of the box with six flies round it already (bringing the frog)
    root.querySelector('[data-flies]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.beest) return;
      const at = new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, Math.min(0.9, s.lightRadius * 0.7));
      s.spawnPoop(at, 0.8);
      const poop = [...(s.poops ?? [])].pop();
      if (poop) for (let i = 0; i < 6; i++) s.spawnFly(poop);
    });
    // the frog: twenty more flies eaten (it grows; at frog.grownAtFlies it stands up armed)
    root.querySelector('[data-frog3]').addEventListener('click', () => {
      const F = game.session?.frogs;
      if (!F) return;
      if (F.stage !== 'small') return;
      F.eaten.fly = Math.min(tuning.frog.grownAtFlies, F.eaten.fly + 20);
      if (!F.frog) return;
      if (F.eaten.fly >= tuning.frog.grownAtFlies) F.grow(F.frog);
      else F.swell(F.frog);
    });
    // crash reports: the newest one kept in the browser, to share or send (src/debug/crash.js); a test crash
    root.querySelector('[data-crashes]').addEventListener('click', () => {
      const kept = crash.stored();
      if (!kept.length) return this.addLog('no crash reports kept');
      crash.show(kept[0]);
    });
    root.querySelector('[data-crashtest]').addEventListener('click', () => {
      game.crashTest = true; // (thrown in the next frame's update, caught and written up like any other)
    });
    // a peacock fan flower, full-grown, by the beest
    root.querySelector('[data-fanflower]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.fanFlowers || !s.beest) return;
      s.fanFlowers.sprout(s.beest.pos.clone().add({ x: 0.3, y: 0, z: -0.3 }), true);
    });
    // gems: an altar big enough, the dead made its servants, and one sent off to dig at once
    root.querySelector('[data-gemdig]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s.horde) return;
      s.shrine.debugAltar();
      const altar = s.shrine.altar;
      altar.skulls = Math.max(altar.skulls, tuning.shrine.growAt[tuning.gems.altarTier - 1]);
      altar.size = Math.max(altar.size, tuning.gems.altarTier - 1);
      s.fealty.forced = 0.8;
      fealtySlider.value = 0.8;
      s.gems.nextIn = 0;
      s.horde.spawn('walk');
    });
    root.querySelector('[data-gems]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.gems.debugGems();
    });
    // fealty: held where the slider says (hostile −1 … their own 0 … serving +1), or let go
    const fealtySlider = root.querySelector('[data-fealty]');
    fealtySlider.addEventListener('input', () => {
      if (game.session?.fealty) game.session.fealty.forced = Number(fealtySlider.value);
    });
    root.querySelector('[data-fealtyfree]').addEventListener('click', () => {
      if (game.session?.fealty) game.session.fealty.forced = null;
    });
    root.querySelector('[data-playstyle]').addEventListener('click', (e) => {
      const cu = game.session?.closeup;
      if (!cu) return;
      const i = PLAY_STYLES.indexOf(cu.forceStyle);
      cu.forceStyle = i + 1 < PLAY_STYLES.length ? PLAY_STYLES[i + 1] : null;
      e.target.textContent = `plays: ${cu.forceStyle ?? 'own way'}`;
    });
    // a skeleton with a sword, walking in at the edge of the light
    root.querySelector('[data-swordsman]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s.horde) return;
      const sk = s.horde.spawn('walk');
      if (!sk.sword) {
        s.torches?.drop?.(sk);
        s.horde.armSword(sk);
      }
    });
    // as if it had eaten a toadstool
    root.querySelector('[data-poison]').addEventListener('click', () => {
      const b = game.session?.beest;
      if (b && game.stageName === 'hatchling') b.afterFood('toadstool');
    });
    // the bag (5.7d): a bell, a shovel and the mirror put straight in it
    root.querySelector('[data-bagfill]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.bag.debugFill();
    });
    // a hole dug through at once, on bare ground in front of the box; and looking down it
    const spot = (s) => {
      for (let i = 0; i < 24; i++) {
        const a = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
        const r = s.lightRadius * 0.75;
        const at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
        if (s.groundHeight(at.x, at.z) > 0.002) continue;
        if (s.wares2.holes.some((h) => h.at.distanceTo(at) < 0.4) || s.belfry.bells.some((b) => b.at.distanceTo(at) < 0.5)) continue;
        return at;
      }
      return null;
    };
    root.querySelector('[data-hole]').addEventListener('click', () => {
      const s = game.session;
      const at = game.stageName === 'hatchling' && spot(s);
      if (at) debugHole(s, at);
    });
    root.querySelector('[data-peer]').addEventListener('click', () => {
      const s = game.session;
      const h = s?.wares2?.holes.find((x) => x.open);
      if (h && game.stageName === 'hatchling') s.belfry.peer(h);
    });
    root.querySelector('[data-churchbell]').addEventListener('click', () => {
      const s = game.session;
      const at = game.stageName === 'hatchling' && spot(s);
      if (at) s.belfry.debugRaise(at);
    });
    // as if three more mushrooms had been dropped down a hole: the mushroom wood comes up (or spreads)
    root.querySelector('[data-spores]').addEventListener('click', () => game.session?.fungus?.feed(tuning.fungus.perLevel));
    // the trapdoor's ring, laid at the edge of the light in front of the box (a candle finds it)
    // three more coins counted as gone down the holes (what lives down there wakes: dweller.js)
    root.querySelector('[data-coinsdown]').addEventListener('click', () => {
      const s = game.session;
      if (!s) return;
      s.coinsDown = (s.coinsDown ?? 0) + 3;
      s.dweller?.coinLanded();
    });
    // the end of the world (5.9): the work done now (and the drum struck), the catastrophe soon after
    root.querySelector('[data-endhurry]').addEventListener('click', () => {
      const s = game.session;
      const E = s?.endgame;
      if (!E?.way) return;
      if (E.way === 'procession' && !E.started && E.drum) E.strike(E.drum);
      E.t = Math.max(E.t, tuning.endgame.workSec);
      s.doom.waitT = Math.max(s.doom.waitT, tuning.doom.calmSec - 1);
    });
    // the rebirth (5.9): the world ended at once, the egg; and on through it to the next thing
    root.querySelector('[data-rebirth]').addEventListener('click', () => {
      const s = game.session;
      if (!s?.beest || game.stageName === 'rebirth' || s.visit) return;
      game.goto('rebirth', { keepSession: true });
    });
    root.querySelector('[data-edenhurry]').addEventListener('click', () => {
      const e = game.session?.eden;
      if (!e) return;
      const r = tuning.rebirth;
      const marks = e.phase === 'egg' ? [r.quiverAt, r.shakeAt, r.crackAt, r.hatchAt] : [r.adamAt, r.eveAt, r.birdsAt, r.beastsAt, r.waterAt, r.ruleAt];
      const next = marks.find((m) => m > e.t + 0.01);
      if (next != null) e.t = next;
      else if (e.phase === 'rule') e.ruleT = r.againAfterSec;
    });
    // the black orb, up out of the open hole (or before the box), as if the whole parcel of wafers went down (orb.js)
    root.querySelector('[data-orb]').addEventListener('click', () => {
      const s = game.session;
      if (game.stageName !== 'hatchling' || !s?.orb) return;
      const h = s.wares2?.holes.find((x) => x.open);
      s.orb.came = false;
      s.orb.summon(h ? h.at : new THREE.Vector3(0.6, 0, 0.7));
    });
    // the oldest fish in clear water leaves it now (on legs, or in a garden on wings: fishfolk.js)
    root.querySelector('[data-fishout]').addEventListener('click', () => {
      const w = game.session?.waters;
      const f = w?.fish.find((x) => !x.body.fetid);
      if (f) f.age = tuning.water.fishLeaveSec;
    });
    // a hundred more altar points (each praying skeleton earns one a second): jobs at 200, the skin at 400, Bruegel at 600
    root.querySelector('[data-altarpts]').addEventListener('click', () => {
      const sh = game.session?.shrine;
      if (sh) sh.points = (sh.points ?? 0) + 100;
    });
    root.querySelector('[data-trapdoor]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.trapdoors.debugPlace();
    });
    root.querySelector('[data-ring]').addEventListener('click', () => {
      const bell = game.session?.belfry?.bells[0];
      if (bell) game.session.belfry.ring(bell);
    });
    root.querySelector('[data-give]').addEventListener('click', () => {
      if (game.stageName === 'hatchling') game.session.spawnWare(wareSel.value);
    });
    root.querySelector('[data-hatch]').addEventListener('click', () =>
      game.goto('hatchling', { traits: TRAIT_PRESETS[traitSel.value] }),
    );
    this.shownStage = '';
    // Touches on the debug panel must not reach the game.
    root.addEventListener('pointerdown', (ev) => ev.stopPropagation());

    game.gestures.listeners.add((name, detail) => this.addLog(`${name} ${detail}`));

    const params = new URLSearchParams(location.search);
    if (params.get('debug') === '1') this.panel.hidden = false;
    // (the Christmas gift shows no "dbg" button: the tools are still there with ?debug=1, 5.J)
    else root.querySelector('.dbg-toggle').hidden = true;
    this.setSpeed(Number(params.get('speed')) || 1);
  }

  setSpeed(s) {
    this.game.speed = s;
    this.panel.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) === s));
  }

  addLog(text) {
    const t = (this.game.gameTime % 1000).toFixed(1).padStart(5, ' ');
    this.log.unshift(`${t}  ${text}`);
    this.log.length = Math.min(this.log.length, 8);
  }

  update(realDt) {
    this.frames++;
    this.fpsTime += realDt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsTime);
      this.frames = 0;
      this.fpsTime = 0;
    }
    if (this.panel.hidden) return;
    const g = this.game;
    const rows = {
      fps: this.fps,
      stage: g.stageName,
      speed: `${g.speed}×`,
      'game time': g.gameTime.toFixed(1),
      ...g.meters(),
    };
    this.kv.innerHTML = Object.entries(rows)
      .map(([k, v]) => `<span>${k}</span><span>${v}</span>`)
      .join('');
    this.logEl.innerHTML = this.log.map((l) => `<div>${l}</div>`).join('');
    if (this.shownStage !== g.stageName) {
      this.shownStage = g.stageName;
      this.stageSel.value = g.stageName;
    }
  }
}
