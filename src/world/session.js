// One run of the game: the scene, the camera, the physics world and the objects
// in it. A new Session is made on every restart or debug reset.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { groundTexture, flameTexture, puffTexture, duskTexture, rng } from '../render/textures.js';
import { ps1Lambert } from '../render/ps1.js';
import * as sfx from '../audio/sfx.js';
import {
  BOX,
  NEST,
  makeBoxBody,
  makeLid,
  makeLock,
  makeEgg,
  makeStraw,
  makeTuft,
  makeStranger,
  makeShellShard,
  makeFetus,
  makeYolkPuddle,
  makeEggHole,
  makeCharredBones,
  makeGooPuddle,
  makeBeest,
  evolveBeestModel,
  fitNeck,
  evolveBeestModel2,
  evolveBeestModel3,
  evolveBeestModel4,
  makeCog,
  shapeBeest,
  shapeBeestSkin,
  makeShadowHand,
  rollTint,
  makePoop,
  makeBloodDrop,
  makeBloodSplat,
  makeBloodPool,
  makeLockSpike,
  makeBloodSmear,
  makeFly,
  makeWelt,
  makeDirtSpot,
  makeSeed,
  makePlant,
  charredShellMaterial,
  crackedEggMaterial,
  charStraw,
  resetMaterials,
} from './models.js';
import { Particles } from './effects.js';
import { SkeletonHorde } from './skeletons.js';
import { G_WORLD, G_LID, G_LOOSE, G_GROUND, G_THROWN, groups } from './groups.js';
import { spawnWare, updateWares, chipBoard, litByCandle, moths } from './wares.js';
import { StrawFire } from './fire.js';
import { LitSpace } from './light.js';
import { tendPoop, spreadSpores } from './mushrooms.js';
import { BookView } from './bookview.js';
import { updateSponges } from './sponge.js';
import { BellSong } from './song.js';
import { animateForms, fightBack } from './forms.js';
import { Cherubs } from './cherubs.js';
import { BoxDecay } from './decay.js';
import { Roaches } from './roaches.js';
import { setupWares2, updateWares2, dropped, nearHole, lizards } from './wares2.js';
import { addReptileTraits, addReptileScales, addBugTraits, addFishTraits, makeKettle, addMammalTraits } from './models.js';
import { Sigils } from './sigils.js';
import { readHop, pageHop, updateReading, prayHop, updatePraying } from './book.js';
import { ballHop } from './toy.js';
import { Regalia, diceHop } from './regalia.js';
import { Waters } from './water.js';
import { Stain } from './stain.js';
import { Hares } from './hare.js';
import { GardenAge } from './garden.js';
import { Cats } from './cats.js';
import { Minstrel } from './minstrel.js';
import { Shrine } from './shrine.js';
import { Fealty } from './fealty.js';
import { Braziers } from './braziers.js';
import { FanFlowers } from './fanflowers.js';
import { Gems } from './gems.js';
import { BoneAge } from './bone.js';
import { Torches } from './torches.js';
import { Hounds } from './hounds.js';
import { LureHand } from './lure.js';
import { Frogs } from './frog.js';
import { Unicorns } from './unicorn.js';
import { Fountain } from './fountain.js';
import { Bag, bagKindOf } from './bag.js';
import { CloseUp } from './closeup.js';
import { pickiness, groupOf } from '../sim/diet.js';
import { Belfry } from './belfry.js';
import { Fungus } from './fungus.js';
import { Trapdoors } from './trapdoor.js';
import { EggSim } from '../sim/egg.js';
import { traitsFromEgg } from '../sim/traits.js';
import { Belly } from '../sim/belly.js';
import { evolutionFrom, secondEvolutionFrom, thirdEvolutionFrom, fourthEvolutionFrom, PATHS } from '../sim/evolution.js';
import { Adult } from './adult.js';
import { Fourth } from './fourth.js';
import { Throne } from './throne.js';
import { Peach } from './peach.js';
import { Band } from './band.js';
import { Birds } from './birds.js';
import { Offering } from './offering.js';
import { Purse } from './purse.js';
import { Dweller } from './dweller.js';
import { FishFolk } from './fishfolk.js';
import { Batcher } from '../render/batch.js';
import { SeeThrough } from './seethrough.js';
import { Orb } from './orb.js';
import { Provision } from './provision.js';
import { Night } from './night.js';
import { Wayfinding } from './wayfinding.js';
import { Feeding } from './feeding.js';
import { Heart } from './heart.js';
import { Sites } from './sites.js';
import { Endgame } from './endgame.js';
import { Doom } from './doom.js';

const DEG = Math.PI / 180;
const FIXED_DT = 1 / 60;


/** Where Bosch bears the box, before him in his hands (in his own frame: its floor's middle). */
const CARRY = { y: 0.68, z: 0.6 };

/** The stranger with a faint lantern glow, so he shows in the dark. */
function makeStrangerLit() {
  const s = makeStranger();
  // a warm lantern glow from in front, so his face reads
  const glow = new THREE.PointLight(0xffb070, 2.2, 2.6, 1);
  glow.position.set(0.25, 1.55, 0.7);
  s.add(glow);
  return s;
}

const UP = new THREE.Vector3(0, 1, 0);

export const CAMERA_POSES = {
  // the stranger behind the box, head and torso in frame, his head high above the text box
  stranger: { pos: [0, 1.45, 1.95], look: [0, 1.2, -0.95], fov: 40 },
  box: { pos: [0, 2.2, 2.5], look: [0, 0.2, 0.15] },
  egg: { pos: [0, 1.85, 1.05], look: [0, 0.12, 0.0] },
  hatchling: { pos: [0, 2.05, 1.5], look: [0, 0.08, -0.02] },
  yard: { pos: [0, 2.6, 2.55], look: [0, 0.0, 0.2] }, // wider, once a wall is down
  mourn: { pos: [0.15, 1.8, 2.5], look: [-0.4, 0.75, 0.05] },
  // the merchant behind the box, like the stranger, a little lower: he stoops
  merchant: { pos: [0, 1.38, 1.85], look: [0, 1.12, -0.9], fov: 40 },
};

export class Session {
  /**
   * @param {'start'|'box'|'opened'} preset
   *   start:  the stranger stands behind the closed box (for the cutscene)
   *   box:    closed, locked box, no stranger
   *   opened: lock already on the ground, lid open (for jumping to the egg)
   */
  constructor(game, preset = 'start') {
    this.game = game;
    this.events = new THREE.EventDispatcher();
    this.time = 0;
    this.animations = []; // functions (realDt, gameDt) => keepGoing
    this.timers = []; // { at, fn } in real time
    this.nudgeables = new Set(); // loose bodies moved by strokes (see nudge)
    this.holdables = new Set(); // loose bodies that can be picked up (see holdable)
    this.foods = new Set(); // things the beest can eat (entity.food = { kind, amount })
    this.lightScale = 1; // each evolution spreads the light round the box further out
    this.zoomOut = 0; // the yard view pinched out: 0 close … 1 wide (5.5, moving the view)
    // what the world has seen, for the adult's personality (5.7, round three)
    this.tally = { broken: 0, cherubsKilled: 0, petted: 0, poked: 0, fingerBlood: 0 };
    this.bleedUntil = -Infinity; // the player's pricked finger bleeds until then (real time)
    this.fingerBlood = false; // a bead of blood on the fingertip (pricked in the bag), for the next thing touched
    this.smears = [];
    resetMaterials();

    // --- scene
    const fogColor = 0x0b0806;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.Fog(fogColor, 3.2, 8);
    // A pool of warm light on the box; dim, cold moonlight everywhere else.
    this.ambient = new THREE.AmbientLight(0x6b5a4a, 0.42);
    this.scene.add(this.ambient);
    const moon = new THREE.DirectionalLight(0x7d86a8, 0.35);
    moon.position.set(-1.5, 3, 2);
    this.scene.add(moon);
    const spotPos = new THREE.Vector3(0.5, 3.4, 1.3);
    const spot = new THREE.SpotLight(0xffd9a0, 2.6, 0, 1, 0.45, 0);
    spot.position.copy(spotPos);
    spot.target.position.set(0, 0, 0.05);
    spot.angle = Math.atan((tuning.dark.lightRadius + 0.25) / spotPos.distanceTo(spot.target.position));
    this.scene.add(spot, spot.target);
    this.spot = spot;

    this.camera = new THREE.PerspectiveCamera(58, game.ps1.aspect, 0.05, 30);
    this.camLook = new THREE.Vector3();
    this.camGoal = null;
    // the view, moved by the player over the world (5.5, moving the view): an offset (x, z) from
    // where it would otherwise be, kept within reach of the light
    this.pan = new THREE.Vector3();
    this.canPan = false; // (the stages that allow it set it; and not till a wall of the box is down)
    this.setCamera(preset === 'start' ? 'stranger' : preset === 'opened' ? 'egg' : 'box', 0);

    // --- physics
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.accum = 0;
    this.synced = []; // { body, object }
    this.pickables = [];

    this.buildGround();
    this.buildBox();
    this.buildLid();
    this.buildLock();
    this.buildNest();
    this.roaches = new Roaches(this); // under the straw
    this.shrine = new Shrine(this); // skulls, and what they can be stacked into
    this.fealty = new Fealty(this); // how the dead stand toward the beest: hostile, their own, its servants
    this.gems = new Gems(this); // gems the dead dig for it, once they serve it; its hoard
    this.sigils = new Sigils(this); // the sigils a beest that's eaten pages speaks
    this.pet = null; // the rat out of the burnt ball (toy.js)
    this.boneAge = new BoneAge(this); // the skin refused: wheat, the reaper, the cow, guards
    this.adult = new Adult(this); // the adult beest's ways (round three)
    this.fourth = new Fourth(this); // round four's ways: its grace, the scarab's dung, the moth's lights
    this.throne = new Throne(this); // the throne, for an adult vain or despotic enough
    this.peach = new Peach(this); // the giant peach: the merchant's apple down a hole
    this.band = new Band(this); // the minstrel's band: the pipes, the harpist and the rest, and the ears (5d)
    this.birds = new Birds(this); // the altar's eggs, and the little birds hatched from them (5.6)
    this.offering = new Offering(this); // the offering altar the skeletons build the beest, and what they bring it (5.6)
    this.hares = new Hares(this); // the hell-hare: the unicorn's opposite
    this.gardenAge = new GardenAge(this); // the skin given: the naked folk tend gardens and an orchard
    this.cats = new Cats(this); // the great cats that guard the orchard
    this.minstrel = new Minstrel(this); // the minstrel, if he's let stay (5d)
    this.torches = new Torches(this); // carried in by skeletons, dropped burning
    this.hounds = new Hounds(this); // summoned by killing cherubs
    this.lure = new LureHand(this); // a hand in the dark with a bell
    this.frogs = new Frogs(this); // comes when the flies get out of hand
    this.unicorns = new Unicorns(this); // comes to the cherubs' gardens
    this.fountain = new Fountain(this); // the box floor, once Paradise has spread enough
    this.bag = new Bag(this); // the player's bag, in the corner (5.7d)
    this.purseUI = new Purse(this); // the gold, counted in the top right corner (5.5, gold)
    this.dweller = new Dweller(this); // what lives down the holes (5.7d)
    this.fishFolk = new FishFolk(this); // fish grown out of the water (5.5, water)
    this.regalia = new Regalia(this); // the beest's sceptre, held (5.7c, the merchant a third time)
    this.sites = new Sites(this); // (room for the big things: sites.js)
    this.endgame = new Endgame(this); // the end of the world (5.9: the merchant's fourth visit)
    this.provision = new Provision(this); // food brought to the grown beest (5.6, provisioning)
    this.heart = new Heart(this); // its humour, its trust in you, its moments (5.5b)
    this.feeding = new Feeding(this); // what it wants, its favourite, fed in the world, food taking root (5.5c)
    this.way = new Wayfinding(this); // the view following it, the arrow to it, calling it with a tap (5.5d)
    this.night = new Night(this); // the dark hour, hands that take things, signs (5.5e)
    this.doom = new Doom(this); // and the catastrophe that ends it (5.9)
    this.orb = new Orb(this); // the black orb (5.7d: the whole parcel of wafers down a hole)
    this.batcher = new Batcher(); // little meshes drawn together (fewer draw calls)
    this.batchIn = 0;
    this.closeup = new CloseUp(this); // the beest up close (double-tap it): petting and feeding
    this.bookView = new BookView(this); // the book up close (double-tap it): opening it, tearing out pages
    this.seeThrough = new SeeThrough(this); // what stands between the view and a visitor, faded (5.0)
    this.belfry = new Belfry(this); // church bells risen out of holes, and the peace they ring in
    this.fungus = new Fungus(this); // the mushroom wood, fed by mushrooms dropped down holes
    this.trapdoors = new Trapdoors(this); // a trapdoor in the margins, for a world with no hole by the second evolution
    this.peace = 0; // game time left of the church bell's peace: no one fights
    this.shake = 0; // how hard the ground's shaking (the camera jolts)
    if (preset === 'start') this.buildStranger();
    if (preset === 'opened') this.openAtOnce();
    this.fire = new StrawFire(this);
    this.song = new BellSong(this);
    this.cherubs = new Cherubs(this);
    setupWares2(this);
    this.decay = new BoxDecay(this);
    this.light.placeMirror(); // out in the dark, for a candle (or a torch) to find
    this.light.placeCoins(); // and three gold coins (5.5, gold)
    this.braziers = new Braziers(this); // three iron braziers, unlit, out in the dark (5.5)
    this.braziers.place();
    this.fanFlowers = new FanFlowers(this); // peacock fan flowers, coming up in the dark once there are lights enough (5.5)
    this.purse = 0; // coins the player has picked up (shown only when there's paying to do)
  }

  /** The radius of the pool of light round the box: it spreads with each evolution. */
  /**
   * Can the view be moved over the world (5.5, moving the view)? Where the stage allows it (set
   * canPan), and only once a wall of the box is down: till then the box is all there is to see.
   */
  get canPan() {
    return this.panAllowed && Object.values(this.walls ?? {}).some((w) => w.fallen || w.broken);
  }

  set canPan(allowed) {
    this.panAllowed = allowed;
  }

  /**
   * The end of the world over (5.9): nothing left at all but the dark (the merchant comes out of
   * it; then the egg). Everything hidden, the light shrunk to a little pool.
   */
  toVoid() {
    this.voided = true;
    for (const o of this.scene.children) {
      if (o === this.camera || o.isLight || o === this.groundMesh || o.isPoints) continue; // (the sparks and motes stay: they're for what comes)
      o.visible = false;
      o.userData.erased = true;
    }
    if (this.doom) {
      this.doom.corpse = null;
      this.doom.over = true;
    }
    if (this.endgame) this.endgame.over = true;
    if (this.beest) this.beest.mesh.visible = false;
    this.pickables = [];
    this.yardView = false;
    this.pan?.set(0, 0, 0);
    this.lightGoal = tuning.rebirth.voidLight;
    this.lightScale = this.lightGoal;
    this.noBag = true;
    this.horde && (this.horde.nextAt = Infinity);
    for (const k of [...(this.horde?.list ?? [])]) this.horde.remove(k);
  }

  get lightRadius() {
    return tuning.dark.lightRadius * this.lightScale;
  }

  /** Spread the light toward its size for the beest's evolutions so far (real time). */
  updateLightSpread(realDt) {
    const b = this.beest;
    const evolutions = (b?.evolved ? 1 : 0) + (b?.evolved2 ? 1 : 0);
    if (b?.belly) b.belly.stage = evolutions + (b?.evolved3 ? 1 : 0); // an evolved gut makes fewer droppings
    // (the adult opens the world up by half again)
    const goal = this.lightGoal ?? (1 + tuning.dark.growPerEvolution * evolutions) * (b?.evolved3 ? 1 + tuning.dark.growThird : 1); // (lightGoal: set at the end of the world, 5.9)
    // (the dark hour draws the light in for a while, without moving the play space's edges: night.js)
    const dim = this.dim ?? 1;
    if (Math.abs(goal - this.lightScale) < 1e-4 && dim === this.dimWas) return;
    this.dimWas = dim;
    this.lightScale += (goal - this.lightScale) * Math.min(1, realDt * (3 / tuning.dark.growSec));
    if (Math.abs(goal - this.lightScale) < 1e-3) this.lightScale = goal;
    const r = this.lightRadius * dim;
    this.spot.angle = Math.atan((r + 0.25) / this.spot.position.distanceTo(this.spot.target.position));
    this.dusk.repeat.setScalar(1 / (this.lightScale * dim));
  }

  /** How far the yard view pulls back for the beest's evolutions (grows with the light). */
  get evolveZoom() {
    const grown = (this.lightScale - 1) / tuning.dark.growPerEvolution; // 0 … 2, easing with the light
    return 1 + tuning.dark.zoomPerEvolution * grown;
  }

  // ---------------------------------------------------------------- building

  buildGround() {
    const tex = groundTexture();
    // The dark isn't quite black: past the edge of the light the ground has a dim dusk of its own
    // (an emissive glow, fading in from the light's edge), so black shadow hands show against
    // it, and a candle's light still falls on it.
    const r = tuning.dark.lightRadius;
    const dusk = duskTexture((r * 1.0) / 15, (r * 1.45) / 15);
    dusk.center.set(0.5, 0.5);
    dusk.repeat.setScalar(1);
    this.dusk = dusk;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30, 10, 10),
      ps1Lambert({ map: tex, emissive: new THREE.Color(0x221b16), emissiveMap: dusk }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    this.groundMesh = ground;
    // the bare earth: a thimbled finger can scratch it up (water.js)
    this.waters = new Waters(this);
    ground.userData.entity = this.waters.ground;
    this.pickables.push(ground);
    // green against plague, pixel by pixel, over the ground (stain.js)
    this.stain = new Stain(this);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const c = RAPIER.ColliderDesc.cuboid(15, 0.5, 15).setTranslation(0, -0.5, 0).setFriction(0.9);
    this.world.createCollider(c.setCollisionGroups(groups(G_WORLD | G_GROUND, 0xffff)), body);
    // Invisible walls keep loose things within the view: they belong to the lit space
    // (src/world/light.js), which moves them out as a candle pushes the light out.
    this.light = new LitSpace(this);
  }

  buildBox() {
    const { w, d, wall } = BOX;
    const { base, walls } = makeBoxBody();
    this.scene.add(base);
    this.boxBase = base;
    this.boxBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, wall / 2, d / 2)
        .setTranslation(0, wall / 2, 0)
        .setFriction(0.8)
        .setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
      this.boxBody,
    );
    this.box = {
      name: 'box',
      onTap: () => sfx.knock(0.8),
      // rubbing the bare floor, once the box is flattened, can turn up the hidden seed
      onRubReversal: (e) => this.rubFloor(e),
    };
    base.traverse((o) => (o.userData.entity = this.box));
    this.pickables.push(base);

    // Each wall is its own body so it can fall. The back one holds the lid's hinge
    // and stays put; the others go flat if knocked on from the inside enough.
    this.walls = {};
    const centre = new THREE.Vector3(0, BOX.h / 2, 0);
    for (const [name, mesh] of Object.entries(walls)) {
      this.scene.add(mesh);
      const [sx, sy, sz] = mesh.userData.size;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(mesh.position.x, mesh.position.y, mesh.position.z),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.8).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
        body,
      );
      const inward = centre.clone().sub(mesh.position).setY(0).normalize();
      const wallEntity = {
        pull: null, // { angle } while the front is being pulled down
        springBack: 0,
        name: `${name} wall`,
        side: name,
        body,
        mesh,
        inward,
        taps: 0,
        shake: 0,
        fall: null, // { t, axis, pivot, offset, angle } while falling
        fallen: false,
        home: mesh.position.clone(),
        onTap: (e) => this.tapWall(wallEntity, e),
      };
      if (name === 'front') {
        // Once the sides are down, the front is pulled flat: drag it toward you.
        Object.assign(wallEntity, {
          onDragStart: () => {
            if (!this.sidesDown || wallEntity.fallen || wallEntity.fall) return sfx.knock(0.6);
            wallEntity.pull = { angle: 0 };
            sfx.creak(0.6);
          },
          onDragMove: (e) => {
            if (!wallEntity.pull) return;
            const deg = Math.max(0, (e.totalDy / e.cssHeight) * tuning.box.frontPullDegPerScreen);
            wallEntity.pull.angle = Math.min(Math.PI / 2, (deg * Math.PI) / 180);
            if (Math.abs(e.dy) > 2) sfx.creak(0.4);
          },
          onDragEnd: () => {
            const pull = wallEntity.pull;
            if (!pull) return;
            wallEntity.pull = null;
            if (pull.angle >= (tuning.box.frontFallsPastDeg * Math.PI) / 180) this.dropWall(wallEntity, pull.angle, 1);
            else wallEntity.springBack = pull.angle; // not far enough: it swings back up
          },
        });
      }
      mesh.traverse((o) => (o.userData.entity = wallEntity));
      this.pickables.push(mesh);
      this.walls[name] = wallEntity;
    }
  }

  /** Both side walls are down, so the front and back can come down too. */
  get sidesDown() {
    return this.walls.left.fallen && this.walls.right.fallen;
  }

  /**
   * A tap on a wall. The side walls fall to enough taps from the inside (on the inside
   * face or the top edge). Once both are down, the back wall, and the lid hinged to it,
   * falls the same way; the front is pulled down instead (see the front wall's drag).
   */
  tapWall(wall, e) {
    if (chipBoard(this, wall, e)) return; // the thimbled finger splinters the wood
    const fromInside = e.normal && (e.normal.dot(wall.inward) > 0.5 || e.normal.y > 0.7);
    const canFallNow = wall.side === 'left' || wall.side === 'right' || (wall.side === 'back' && this.sidesDown);
    if (!fromInside || !canFallNow || wall.fallen || wall.fall) {
      // (a tap that does nothing to it: a dull, solid thunk)
      if (wall.side === 'front' && this.sidesDown && !wall.fallen) {
        wall.shake = 0.6; // loose now: pull it
        sfx.knock(0.8);
      } else sfx.thunk(0.8);
      return;
    }
    wall.taps++;
    wall.shake = 1;
    // (a tap that tells: a sharp crack, splitting wood, and the wall shows it)
    sfx.knock(0.6 + 0.05 * wall.taps);
    sfx.crack(0.35 + 0.1 * wall.taps);
    if (wall.taps >= 3) sfx.splinter();
    if (wall.taps >= tuning.box.wallTapsToFall - 2) sfx.creak(1);
    sfx.buzz(10);
    this.markWall(wall, e);
    if (wall.taps >= tuning.box.wallTapsToFall) this.dropWall(wall, wall.lean ?? 0);
  }

  /**
   * A tap that tells on a wall's inside face: a crack opens where it landed (longer each time),
   * splinters fly, light shows through the cracks from the third tap, a nail starts out of it,
   * and the wall leans outward a little more (5.2, the box).
   */
  markWall(wall, e) {
    const cfg = tuning.box;
    const [sx, sy, sz] = wall.mesh.userData.size;
    const inward = wall.inward;
    const along = new THREE.Vector3(inward.z, 0, -inward.x); // across the face
    const half = Math.abs(inward.x) * (sx / 2) + Math.abs(inward.z) * (sz / 2);
    const len = Math.abs(along.x) * sx + Math.abs(along.z) * sz;
    // where on the face (in the wall's own frame: it's upright and unturned till it falls)
    const hit = e.point ? wall.mesh.worldToLocal(e.point.clone()) : new THREE.Vector3();
    let u = hit.dot(along);
    let v = e.normal?.y > 0.7 ? sy / 2 - 0.03 : hit.y;
    u = THREE.MathUtils.clamp(u + (Math.random() - 0.5) * 0.04, -len / 2 + 0.03, len / 2 - 0.03);
    v = THREE.MathUtils.clamp(v, -sy / 2 + 0.03, sy / 2 - 0.02);
    const onFace = (uu, vv, out = 0.0015) => inward.clone().multiplyScalar(half + out).addScaledVector(along, uu).add(new THREE.Vector3(0, vv, 0));
    const dark = new THREE.MeshBasicMaterial({ color: 0x140a04 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xffc872 });
    const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), inward);
    // a jagged crack, wandering from where it was struck
    let a = Math.random() * Math.PI * 2;
    let pu = u;
    let pv = v;
    const segments = 2 + wall.taps;
    for (let i = 0; i < segments; i++) {
      a += (Math.random() - 0.5) * 1.4;
      const step = cfg.crackStep * (0.6 + Math.random() * 0.8);
      const nu = THREE.MathUtils.clamp(pu + Math.cos(a) * step, -len / 2 + 0.01, len / 2 - 0.01);
      const nv = THREE.MathUtils.clamp(pv + Math.sin(a) * step, -sy / 2 + 0.01, sy / 2 - 0.005);
      const from = onFace(pu, pv);
      const to = onFace(nu, nv);
      const l = from.distanceTo(to);
      if (l > 1e-4) {
        const mid = from.clone().add(to).multiplyScalar(0.5);
        const tilt = Math.atan2(nv - pv, (nu - pu) * (along.x + along.z >= 0 ? 1 : -1));
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(l + 0.004, 0.008 * (1 - i / (segments + 3))), dark);
        seg.position.copy(mid);
        seg.quaternion.copy(face).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
        wall.mesh.add(seg);
        if (wall.taps >= 3 && i < segments - 1) {
          // light from outside, showing through the split
          const core = new THREE.Mesh(new THREE.PlaneGeometry(l, 0.003), glow);
          core.position.copy(onFace((pu + nu) / 2, (pv + nv) / 2, 0.0022));
          core.quaternion.copy(seg.quaternion);
          wall.mesh.add(core);
        }
      }
      pu = nu;
      pv = nv;
    }
    // and a split across its top edge (the part of a side wall most seen from above)
    {
      const tu = THREE.MathUtils.clamp(u + (Math.random() - 0.5) * 0.06, -len / 2 + 0.02, len / 2 - 0.02);
      const notch = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 * 0.9, 0.006), dark);
      notch.position.copy(inward.clone().multiplyScalar(0).addScaledVector(along, tu)).add(new THREE.Vector3(0, sy / 2 + 0.0015, 0));
      notch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
      notch.rotateZ(Math.atan2(inward.z, inward.x) + (Math.random() - 0.5) * 0.5);
      wall.mesh.add(notch);
    }
    // splinters off the board
    const at = wall.mesh.localToWorld(onFace(u, v, 0.005));
    for (let i = 0; i < 3 + wall.taps; i++) {
      this.smoke.spawn({
        pos: at.clone(),
        vel: inward.clone().multiplyScalar(0.3 + Math.random() * 0.4).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3)),
        life: 0.7,
        size: 0.006,
        grow: 0,
        gravity: 3,
        colors: [new THREE.Color(0xc49a5a), new THREE.Color(0x6a4420)],
        opacity: 1,
      });
    }
    // near the end, a nail working loose at the top: a hint it's nearly through
    if (wall.taps === cfg.wallTapsToFall - 2 && !wall.nail) {
      const iron = new THREE.MeshLambertMaterial({ color: 0x3a3430 });
      const nail = new THREE.Group();
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.02, 4), iron);
      shank.position.y = 0.006;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.0012, 6), iron);
      head.position.y = 0.016;
      nail.add(shank, head);
      nail.position.copy(onFace(THREE.MathUtils.clamp(u, -len / 2 + 0.03, len / 2 - 0.03), sy / 2 - 0.02, 0));
      nail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), inward.clone().add(new THREE.Vector3(0, 0.25, 0)).normalize());
      wall.mesh.add(nail);
      wall.nail = nail;
    }
    // leaning out, a little more each time
    wall.lean = (wall.taps * cfg.leanPerTapDeg * Math.PI) / 180;
    this.poseWall(wall, wall.lean);
  }

  /**
   * Shut in, its walls all standing, a hatchling now and then goes to a side wall and pecks at
   * it, each peck a tap that tells (5.2): the player sees how, and it'll get out in the end.
   * Returns true if it's off to do so (or doing it).
   */
  wallPeck(b, gameDt) {
    const cfg = tuning.box;
    const walls = Object.values(this.walls);
    if (walls.some((w) => w.fallen || w.fall) || b.tended || b.belly.hungry) return false;
    if ((this.boxedSec ?? 0) < cfg.peckAfterSec) return false;
    if (!b.pecking) {
      if (Math.random() > cfg.peckChance) return false;
      const side = Math.abs(b.pos.z) < 0.5 && Math.random() < 0.5 ? (b.pos.x < 0 ? 'left' : 'right') : b.pos.x < 0 ? 'left' : 'right';
      b.pecking = { wall: this.walls[side], left: cfg.pecksEach };
    }
    const w = b.pecking.wall;
    const lim = BOX.w / 2 - BOX.wall - 0.09;
    const spot = new THREE.Vector3(-w.inward.x * lim, 0, THREE.MathUtils.clamp(b.pos.z, -0.15, 0.15));
    const d = Math.hypot(spot.x - b.pos.x, spot.z - b.pos.z);
    if (d > 0.03) {
      b.startHop(b.pos.clone().add(spot.clone().sub(b.pos).setY(0).setLength(Math.min(0.18, d))));
      return true;
    }
    // at the wall: a peck at it, beak first
    b.heading = Math.atan2(w.inward.z, -w.inward.x);
    b.peck = 1;
    b.squash = Math.max(b.squash, 0.5);
    const beak = new THREE.Vector3(-w.inward.x * (BOX.w / 2 - BOX.wall), 0.07 * tuning.beest.size, b.pos.z);
    this.tapWall(w, { normal: w.inward.clone(), point: beak });
    b.hopIn = cfg.peckGapSec;
    if (--b.pecking.left <= 0) b.pecking = null;
    return true;
  }

  /** The wall tips outward about its bottom outer edge and lands flat. */
  dropWall(wall, angle = 0, vel = 0) {
    const { w, d, wall: t } = BOX;
    const out = wall.inward.clone().negate();
    // pivot: bottom outer edge; axis: along the wall, turning the top outward
    const pivot = new THREE.Vector3(wall.home.x + out.x * (t / 2), 0, wall.home.z + out.z * (t / 2));
    const axis = new THREE.Vector3(0, 1, 0).cross(out).normalize();
    wall.fall = { t: 0, axis, pivot, offset: wall.home.clone().sub(pivot), angle, vel };
    wall.pull = null;
    if (wall.side === 'back') {
      // the lid goes with it: its hinge tears free and it topples off behind the box,
      // leaving the floor of the box bare
      this.world.removeImpulseJoint(this.lid.joint, true);
      this.lid.loose = true;
      const lb = this.lid.body;
      const m = lb.mass();
      lb.applyImpulse({ x: 0, y: 1.2 * m, z: -1.6 * m }, true);
      lb.applyTorqueImpulse({ x: -0.4 * m * 0.05, y: 0, z: 0 }, true);
      lb.wakeUp();
    }
    sfx.creak(1);
    this.events.dispatchEvent({ type: 'wallFalling', wall: wall.side });
  }

  updateWalls(dt) {
    for (const wall of Object.values(this.walls)) {
      if (wall.fall) {
        const f = wall.fall;
        // tip over under gravity, bounce a little on landing
        f.vel += 14 * Math.max(0.15, Math.sin(f.angle)) * dt;
        f.angle += f.vel * dt;
        if (f.angle >= Math.PI / 2) {
          f.angle = Math.PI / 2;
          if (f.vel > 1.5) {
            sfx.thud(Math.min(1.2, f.vel / 5));
            sfx.knock(1);
            f.vel *= -0.25;
          } else {
            wall.fall = null;
            wall.fallen = true;
            this.events.dispatchEvent({ type: 'wallFell', wall: wall.side });
          }
        }
        const q = new THREE.Quaternion().setFromAxisAngle(f.axis, f.angle);
        const p = f.offset.clone().applyQuaternion(q).add(f.pivot);
        wall.body.setNextKinematicTranslation(p);
        wall.body.setNextKinematicRotation(q);
        wall.mesh.position.copy(p);
        wall.mesh.quaternion.copy(q);
      } else if (wall.pull || wall.springBack > 0) {
        let a;
        if (wall.pull) a = wall.pull.angle;
        else {
          wall.springBack = Math.max(0, wall.springBack - dt * 3);
          a = wall.springBack;
          if (a === 0) sfx.knock(0.6);
        }
        this.poseWall(wall, a);
      } else if (wall.shake > 0 && !wall.fallen) {
        wall.shake = Math.max(0, wall.shake - dt * 4);
        const j = wall.shake * 0.006 * Math.sin(this.time * 80);
        if (wall.lean) this.poseWall(wall, wall.lean); // (leaning out, cracked)
        else wall.mesh.position.copy(wall.home);
        wall.mesh.position.addScaledVector(wall.inward, j);
      }
    }
  }

  /** Tip a wall outward by `angle` about its bottom outer edge (while being pulled). */
  poseWall(wall, angle) {
    const out = wall.inward.clone().negate();
    const pivot = new THREE.Vector3(wall.home.x + out.x * (BOX.wall / 2), 0, wall.home.z + out.z * (BOX.wall / 2));
    const axis = new THREE.Vector3(0, 1, 0).cross(out).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const p = wall.home.clone().sub(pivot).applyQuaternion(q).add(pivot);
    wall.body.setNextKinematicTranslation(p);
    wall.body.setNextKinematicRotation(q);
    wall.mesh.position.copy(p);
    wall.mesh.quaternion.copy(q);
  }

  /** Which sides are open (their wall has fallen). */
  get openSides() {
    const o = {};
    for (const [name, wall] of Object.entries(this.walls)) o[name] = wall.fallen || !!wall.fall;
    return o;
  }

  buildLid() {
    const { d, h, lid: t } = BOX;
    const mesh = makeLid();
    this.scene.add(mesh);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, h + t / 2, 0).setAngularDamping(0.4).setCanSleep(false),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(BOX.w / 2, t / 2, d / 2)
        .setDensity(400)
        .setCollisionGroups(groups(G_LID, G_LOOSE | G_GROUND)),
      body,
    );
    // Hinged to the back wall, so if that wall comes down the lid goes with it.
    const joint = this.world.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: h / 2, z: -BOX.wall / 2 }, { x: 0, y: -t / 2, z: -d / 2 }, { x: -1, y: 0, z: 0 }),
      this.walls.back.body,
      body,
      true,
    );
    joint.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
    joint.setLimits(0, tuning.lid.lockedPlay * DEG);
    joint.configureMotorPosition(0, 0, 0.6);
    this.synced.push({ body, object: mesh });

    const lid = {
      name: 'lid',
      body,
      mesh,
      joint,
      dragging: false,
      locked: true,
      opened: false,
      startAngle: 0,
      prevAngle: 0,
      angle: () => {
        const q = body.rotation();
        return 2 * Math.atan2(-q.x, q.w);
      },
      onTap: (e) => chipBoard(this, lid, e) || sfx.knock(0.7),
      onDragStart: () => {
        if (lid.loose) return;
        lid.dragging = true;
        lid.startAngle = lid.angle();
      },
      onDragMove: (e) => {
        if (lid.loose) return;
        const deg = (-e.totalDy / e.cssHeight) * tuning.lid.dragDegPerScreen;
        const target = Math.max(0, Math.min(tuning.lid.maxAngle * DEG, lid.startAngle + deg * DEG));
        joint.configureMotorPosition(target, 600, 50);
        if (lid.locked && target > tuning.lid.lockedPlay * DEG) this.lock.strain();
      },
      onDragEnd: () => {
        if (lid.loose) return;
        lid.dragging = false;
        joint.configureMotorPosition(0, 0, 0.6);
      },
      update: (dt) => {
        if (lid.loose) return; // down with the back wall: just a piece of wood now
        const a = lid.angle();
        const w = (a - lid.prevAngle) / Math.max(dt, 1e-4);
        if (Math.abs(w) > 0.8 && !lid.locked) sfx.creak(Math.abs(w) / 4);
        if (lid.prevAngle > 0.05 && a < 0.02 && w < -2) sfx.knock(Math.min(1.2, -w / 5)); // slammed shut
        lid.prevAngle = a;
        if (!lid.opened && !lid.dragging && a >= tuning.lid.openAngle * DEG) {
          lid.opened = true;
          this.events.dispatchEvent({ type: 'lidOpened' });
        }
      },
    };
    mesh.traverse((o) => (o.userData.entity = lid));
    this.pickables.push(mesh);
    this.lid = lid;
  }

  buildLock() {
    const { d, h } = BOX;
    const mesh = makeLock();
    this.scene.add(mesh);
    const home = { x: 0, y: h - 0.1, z: d / 2 + 0.036 };
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(home.x, home.y, home.z).setCcdEnabled(true),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.065, 0.06, 0.025)
        .setDensity(3000)
        .setFriction(0.7)
        .setRestitution(0.25)
        .setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_LID)),
      body,
    );
    this.synced.push({ body, object: mesh });

    const lock = {
      name: 'lock',
      body,
      mesh,
      bagKind: 'lock', // (once it's loose, it can be kept in the bag: see its onDragEnd)
      attached: true,
      taps: 0,
      looseTaps: 0,
      shake: 0,
      lastStrain: 0,
      held: null,
      prevVel: new THREE.Vector3(),
      strain: () => {
        // The lid is being pulled while locked.
        if (this.time - lock.lastStrain > 0.25) {
          lock.lastStrain = this.time;
          lock.shake = Math.max(lock.shake, 0.6);
          sfx.rattle(0.7);
        }
      },
      onTap: () => {
        if (!lock.attached && this.thimble) {
          // a thimbled finger hammers at the fallen lock until it bursts, and inside is a cog
          lock.thimbleTaps = (lock.thimbleTaps ?? 0) + 1;
          lock.shake = 1;
          sfx.clink();
          sfx.rattle(0.6);
          sfx.buzz(15);
          body.applyImpulse({ x: (Math.random() - 0.5) * 0.05, y: 0.1, z: 0 }, true);
          if (lock.thimbleTaps >= tuning.thimble.tapsToBreakLock) this.burstLock();
          return;
        }
        if (lock.attached) {
          lock.taps++;
          lock.shake = 1;
          sfx.rattle(1);
          sfx.buzz(12);
          if (lock.taps >= tuning.lock.tapsToBreak) lock.breakOff();
        } else if (lock.sharp) {
          lock.prick();
        } else {
          // Taps on the fallen lock break it into a sharp edge.
          lock.looseTaps++;
          sfx.tink(1);
          body.applyImpulse({ x: (Math.random() - 0.5) * 0.05, y: 0.12, z: 0 }, true);
          body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.004, y: 0, z: (Math.random() - 0.5) * 0.004 }, true);
          if (lock.looseTaps >= tuning.lock.tapsToSharpen) lock.sharpen();
        }
      },
      /** The shackle snaps off, leaving a jagged spike of iron. */
      sharpen: () => {
        lock.sharp = true;
        sfx.lockClick();
        sfx.tink(1);
        mesh.userData.shackle.visible = false;
        const spike = makeLockSpike();
        spike.scale.setScalar(1.4);
        // stand it up out of whichever face of the lock is on top, so it can be seen (and touched)
        const inv = mesh.getWorldQuaternion(new THREE.Quaternion()).invert();
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(inv);
        const reach = 0.065 * Math.abs(up.x) + 0.06 * Math.abs(up.y) + 0.025 * Math.abs(up.z);
        spike.position.copy(up).multiplyScalar(reach * 0.9).add(new THREE.Vector3(0.015, 0, 0));
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
        spike.rotateZ(-0.25);
        mesh.add(spike);
        lock.spike = spike;
      },
      /**
       * Tapping the spike pricks the finger: a drop of blood is left on the iron (not when it's
       * pricked in the bag: inBag; then there's only the bleeding finger).
       */
      prick: (inBag = false) => {
        if (this.thimble) {
          // brass between finger and iron: no blood
          sfx.clink();
          lock.shake = 0.4;
          return;
        }
        sfx.prick();
        sfx.buzz(25);
        lock.shake = 0.5;
        this.bleedUntil = Math.max(this.bleedUntil, this.time) + tuning.blood.bleedSec * 0.5;
        this.bleedUntil = Math.min(this.bleedUntil, this.time + tuning.blood.bleedSec);
        if (inBag) {
          // pricked in the bag: a bead of blood on the fingertip, left on the next thing it touches
          // (the beest: it's fed it; see Session.onTapAt)
          if (this.time - lock.lastPrick < tuning.blood.cooldownSec) return;
          lock.lastPrick = this.time;
          this.fingerBlood = true;
          return;
        }
        if (lock.drop || this.time - lock.lastPrick < tuning.blood.cooldownSec) return;
        lock.lastPrick = this.time;
        lock.drop = this.spawnBloodDrop(lock);
      },
      sharp: false,
      spike: null,
      drop: null,
      lastPrick: -Infinity,
      /** Into the bag (once it's loose): any blood on the iron is wiped off. */
      onStow: () => {
        lock.held = null;
        if (lock.drop) {
          this.removeLoose(lock.drop);
          lock.drop = null;
        }
      },
      /**
       * Tapped in the open bag: a prick (its spike broken out first, if it isn't yet). The finger
       * bleeds, and a bead of blood on its tip goes onto the next thing it touches: the beest, to
       * feed it. Returns true if it looks different now (so the bag redraws it).
       */
      onBagTap: () => {
        if (lock.sharp) {
          lock.prick(true);
          return false;
        }
        // (its spike breaks out, and pricks the finger in the same tap)
        lock.sharpen();
        lock.prick(true);
        return true;
      },
      holdToPick: () => !lock.attached, // once loose it's picked up like anything else
      onRollMove: (e) => !lock.attached && this.nudge(lock, e, 0.9, 1.4),
      breakOff: () => {
        lock.attached = false;
        sfx.lockClick();
        sfx.buzz(30);
        mesh.userData.shackle.rotation.y = 0.9;
        mesh.userData.shackle.position.x = 0.03;
        body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        body.setTranslation({ x: home.x, y: home.y, z: home.z + 0.02 }, true);
        body.applyImpulse({ x: (Math.random() - 0.5) * 0.08, y: 0.1, z: 0.35 }, true);
        body.applyTorqueImpulse({ x: 0.004, y: 0, z: (Math.random() - 0.5) * 0.006 }, true);
        this.lid.locked = false;
        this.lid.joint.setLimits(0, tuning.lid.maxAngle * DEG);
        this.events.dispatchEvent({ type: 'lockBroken' });
      },
      // Dragging the lock: while attached it pulls the lid; once loose it's picked up.
      onDragStart: (e) => {
        if (lock.attached) return this.lid.onDragStart(e);
        lock.held = { target: new THREE.Vector3(), height: body.translation().y + 0.25 };
        this.dragTarget(e.ndc, lock.held);
      },
      onDragMove: (e) => {
        if (lock.attached) return this.lid.onDragMove(e);
        if (!lock.held) return;
        this.dragTarget(e.ndc, lock.held);
        this.bag?.carry(lock, e.ndc); // (the bag gapes as it comes near; a copy follows the finger where the lock can't)
      },
      onDragEnd: (e) => {
        if (lock.attached) return this.lid.onDragEnd(e);
        lock.held = null;
        if (this.bag?.over(e?.ndc) && this.bag.stow(lock)) return; // into the bag (5.7d)
        this.bag?.letGo(lock);
      },
      update: (dt) => {
        if (lock.attached) {
          lock.shake = Math.max(0, lock.shake - dt * 3);
          const s = lock.shake * 0.012;
          const t = this.time * 70;
          body.setNextKinematicTranslation({ x: home.x + Math.sin(t) * s, y: home.y + Math.abs(Math.cos(t * 1.3)) * s, z: home.z });
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.sin(t * 0.8) * lock.shake * 0.25));
          body.setNextKinematicRotation(q);
          return;
        }
        if (lock.held) this.holdBody(body, lock.held);
        this.impactSound(lock, (s) => {
          sfx.tink(s);
          if (s > 0.5) sfx.thud(s * 0.5);
        });
      },
    };
    mesh.traverse((o) => (o.userData.entity = lock));
    this.pickables.push(mesh);
    this.nudgeables.add(lock);
    this.lock = lock;
  }

  buildNest() {
    const straw = makeStraw();
    this.scene.add(straw);
    this.strawGroup = straw;
    // The bowl-shaped lining is also the floor the egg and tufts rest on.
    const bed = straw.userData.bed;
    this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(bed.attributes.position.array), new Uint32Array(bed.index.array))
        .setFriction(1.0)
        .setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)),
      this.boxBody,
    );
    this.buildTufts();
    this.buildEgg();
    // somewhere on the floor of the box, under the straw, a seed is hidden
    const iw = BOX.w / 2 - BOX.wall - 0.1;
    const id = BOX.d / 2 - BOX.wall - 0.08;
    this.secret = { spot: { x: (Math.random() * 2 - 1) * iw, z: (Math.random() * 2 - 1) * id }, found: false, rubs: 0 };
    this.flames = new Particles(this.scene, flameTexture(), { max: 90, additive: true });
    this.smoke = new Particles(this.scene, puffTexture(), { max: 50 });
    this.fireLight = new THREE.PointLight(0xff7a20, 0, 2.5, 1.5);
    this.fireLight.position.set(0, 0.35, 0);
    this.scene.add(this.fireLight);
  }

  // ---------------------------------------------------------------- the secret seed

  get flattened() {
    return Object.values(this.walls).every((w) => w.fallen);
  }

  /** A rub on the box floor: near the hidden seed, on bare floor, once flattened, it's found. */
  rubFloor(e) {
    const secret = this.secret;
    const p = e.point;
    // (the straw's stirred where the finger is now)
    const under = e.ndc ? this.groundPoint(e.ndc, this.nestHeight(p?.x ?? 0, p?.z ?? 0)) : p;
    if (under) this.roaches?.disturb(under);
    if (!p || secret.found || !this.flattened) return;
    const cfg = tuning.seed;
    const iw = BOX.w / 2 - BOX.wall;
    const id = BOX.d / 2 - BOX.wall;
    if (Math.abs(p.x) > iw || Math.abs(p.z) > id) return;
    const strawThere = this.tufts.some((t) => {
      if (t.gone) return false;
      const q = t.body.translation();
      return Math.hypot(q.x - p.x, q.z - p.z) < cfg.clearRadius;
    });
    if (strawThere) return sfx.rustle(0.4);
    const d = Math.hypot(p.x - secret.spot.x, p.z - secret.spot.z);
    if (d < cfg.findRadius) {
      secret.rubs++;
      this.dustPuff({ x: p.x, y: this.nestHeight(p.x, p.z), z: p.z }, false, 2);
      if (secret.rubs >= cfg.rubsToFind) this.revealSeed();
      else sfx.glint();
    } else if (d < cfg.hintRadius && Math.random() < 0.5) {
      sfx.glint();
    }
  }

  revealSeed() {
    const secret = this.secret;
    secret.found = true;
    sfx.chime(1);
    sfx.buzz(30);
    const at = new THREE.Vector3(secret.spot.x, this.nestHeight(secret.spot.x, secret.spot.z) + 0.03, secret.spot.z);
    const mesh = makeSeed();
    this.scene.add(mesh);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.5));
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.013).setDensity(400).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND)),
      body,
    );
    body.applyImpulse({ x: 0, y: 0.0006, z: 0 }, true); // it pops up out of the boards
    const seed = {
      name: 'seed',
      body,
      mesh,
      onTap: () => sfx.tink(0.3),
      onRollMove: (e) => this.nudge(seed, e, 0.9, 1),
      onDrop: () => this.tryPlant(seed),
      update: () => {
        // nudged into dung, it takes root too
        if (!seed.held && seed.body.linvel && Math.hypot(seed.body.linvel().x, seed.body.linvel().z) < 0.05) this.tryPlant(seed);
      },
    };
    this.holdable(seed, 0.12);
    // a bigger, invisible target so a fingertip can find it
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    target.userData.entity = seed;
    this.pickables.push(target);
    this.synced.push({ body, object: mesh });
    this.nudgeables.add(seed);
    this.seed = seed;
    for (let i = 0; i < 8; i++) {
      this.flames.spawn({
        pos: at.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
        life: 0.7,
        size: 0.03,
        grow: -0.5,
        colors: [new THREE.Color(0xfff4c0), new THREE.Color(0xc8a040)],
      });
    }
  }

  /** If the seed is on (or right by) a poop, plant it there. */
  tryPlant(seed) {
    if (seed.gone) return;
    const p = seed.body.translation();
    for (const poop of this.poops ?? []) {
      if (poop.gone || poop.planted) continue;
      const q = poop.mesh.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) > tuning.seed.plantReach) continue;
      this.removeLoose(seed);
      this.plantIn(poop);
      return;
    }
  }

  /** The seed takes root in the dung: it will become a seedling, then a flower. */
  plantIn(poop) {
    sfx.squelch(0.3);
    sfx.glint();
    // rooted: the poop stays put now, and it's no longer food
    poop.held = null;
    this.holdables.delete(poop);
    this.nudgeables.delete(poop);
    this.foods.delete(poop);
    poop.holdToPick = false;
    poop.onRollMove = undefined;
    poop.onDragStart = poop.onDragMove = poop.onDragEnd = undefined;
    if (poop.body.bodyType() !== RAPIER.RigidBodyType.Fixed) poop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    this.synced = this.synced.filter((x) => x.body !== poop.body);
    const plant = makePlant();
    const q = poop.mesh.position;
    plant.group.position.set(q.x, this.groundHeight(q.x, q.z) + 0.02, q.z);
    plant.group.scale.setScalar(0.01);
    this.scene.add(plant.group);
    poop.planted = { t: 0, stage: 'seed', plant };
    poop.name = 'planted poop';
  }

  /** Grow a planted poop's plant (game time); a full flower can be plucked and eaten. */
  growPlant(poop, gameDt) {
    const g = poop.planted;
    const cfg = tuning.plant;
    g.t += gameDt;
    const { plant } = g;
    if (g.stage === 'seed') {
      plant.group.scale.setScalar(0.01);
      if (g.t >= cfg.seedlingSec) {
        g.stage = 'seedling';
        sfx.glint();
      }
    } else if (g.stage === 'seedling') {
      const k = Math.min(1, (g.t - cfg.seedlingSec) / ((cfg.flowerSec - cfg.seedlingSec) * 0.4));
      plant.group.scale.setScalar(0.4 + 0.6 * k);
      if (g.t >= cfg.flowerSec) {
        g.stage = 'flower';
        plant.seedling.visible = false;
        plant.flower.visible = true;
        plant.group.scale.setScalar(1);
        sfx.chime(0.6);
        this.addFlower(poop);
      }
    } else if (g.stage === 'flower' && plant.head.parent === plant.flower) {
      plant.head.rotation.y += gameDt * 0.2; // turning slowly
    }
  }

  /** The flower head: pluck it (press and hold) and feed it to the beest. */
  addFlower(poop) {
    const { plant } = poop.planted;
    const head = plant.head;
    head.updateWorldMatrix(true, false);
    const at = head.getWorldPosition(new THREE.Vector3());
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z));
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.025).setDensity(100).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND)),
      body,
    );
    const flower = {
      name: 'flower',
      body,
      mesh: head,
      onStem: true,
      food: { kind: 'flower', amount: 1 },
      onTap: () => {
        sfx.glint();
        head.rotation.z = 0.3;
      },
      onPick: () => {
        if (!flower.onStem) return;
        flower.onStem = false;
        // plucked: the head comes away from the stem
        const p = head.getWorldPosition(new THREE.Vector3());
        this.scene.attach(head);
        head.position.copy(p);
        head.scale.setScalar(1);
        body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        this.synced.push({ body, object: head });
        sfx.rustle(0.6);
      },
    };
    this.holdable(flower, 0.12);
    head.traverse((o) => (o.userData.entity = flower));
    this.pickables.push(head);
    this.foods.add(flower);
  }

  /** Height of whatever is underfoot at (x, z): straw, the box's rim, a fallen wall or the ground. */
  groundHeight(x, z) {
    const { w, d, h, wall } = BOX;
    if (Math.abs(x) < w / 2 - wall && Math.abs(z) < d / 2 - wall) return this.nestHeight(x, z);
    if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) return wall;
    const flat = (name, inside) => this.walls?.[name]?.fallen && !this.walls[name].broken && inside;
    if (flat('front', Math.abs(x) <= w / 2 && z > d / 2 && z < d / 2 + h)) return wall;
    if (flat('left', x < -w / 2 && x > -w / 2 - h && Math.abs(z) < d / 2)) return wall;
    if (flat('right', x > w / 2 && x < w / 2 + h && Math.abs(z) < d / 2)) return wall;
    if (flat('back', Math.abs(x) <= w / 2 && z < -d / 2 && z > -d / 2 - h)) return wall;
    return 0;
  }

  /** Height of the straw lining at (x, z). */
  nestHeight(x, z) {
    const iw = BOX.w / 2 - BOX.wall;
    const id = BOX.d / 2 - BOX.wall;
    const e = Math.min(1, Math.max(Math.abs(x / iw), Math.abs(z / id)));
    return NEST.centre + NEST.rise * e * e;
  }

  buildTufts() {
    this.tufts = [];
    const n = tuning.straw.tufts;
    for (let i = 0; i < n; i++) {
      // a ring around the egg, hugging the walls
      const a = (i / n) * Math.PI * 2 + 0.3;
      const x = Math.cos(a) * 0.4;
      const z = Math.sin(a) * 0.22;
      const mesh = makeTuft(100 + i);
      this.scene.add(mesh);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, this.nestHeight(x, z) + 0.04, z)
          .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)))
          .setLinearDamping(2.5)
          .setAngularDamping(3),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.roundCuboid(0.055, 0.014, 0.045, 0.012)
          .setDensity(tuning.straw.tuftDensity)
          .setFriction(1.2)
          .setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_LID)),
        body,
      );
      this.synced.push({ body, object: mesh });
      const tuft = {
        name: 'straw',
        body,
        mesh,
        held: null,
        burned: 0,
        prevVel: new THREE.Vector3(),
        onTap: () => {
          sfx.rustle(1);
          this.roaches?.disturb(body.translation());
          body.applyImpulse({ x: (Math.random() - 0.5) * 0.004, y: 0.012, z: (Math.random() - 0.5) * 0.004 }, true);
          body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.0002, y: (Math.random() - 0.5) * 0.0002, z: 0 }, true);
        },
        food: { kind: 'straw', amount: 1 },
        onPick: () => {
          sfx.rustle(1);
          this.roaches?.disturb(body.translation());
        },
        onCarry: (e) => Math.abs(e.dx) + Math.abs(e.dy) > 3 && sfx.rustle(0.5),
        onDrop: () => sfx.rustle(0.8),
        onRollMove: (e) => {
          this.nudge(tuft, e, 0.9, 1.4);
          this.roaches?.disturb(body.translation());
        },
        update: () => {
          this.impactSound(tuft, (s) => sfx.rustle(0.4 + s));
        },
      };
      this.holdable(tuft, 0.18);
      mesh.userData.entity = tuft;
      this.pickables.push(mesh);
      this.nudgeables.add(tuft);
      this.foods.add(tuft);
      this.tufts.push(tuft);
    }
  }

  buildEgg() {
    const cfg = tuning.egg;
    const mesh = makeEgg();
    this.scene.add(mesh);
    const r = mesh.userData.radius;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, NEST.centre + r + 0.02, 0)
        .setLinearDamping(cfg.linearDamping)
        .setAngularDamping(cfg.angularDamping)
        .setCcdEnabled(true),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.convexHull(new Float32Array(mesh.geometry.attributes.position.array))
        .setDensity(cfg.density)
        .setFriction(cfg.friction)
        .setRestitution(0.05)
        .setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_LID)),
      body,
    );
    const sync = { body, object: mesh };
    this.synced.push(sync);

    const sim = new EggSim();
    const egg = {
      name: 'egg',
      body,
      mesh,
      sim,
      active: false, // hidden meters run once the egg stage begins
      push: null, // { v, at } while a stroke is dragging it
      lastRubAt: -Infinity,
      prevQuat: new THREE.Quaternion(),
      prevVel: new THREE.Vector3(),
      stirIn: 0,
      sloshUntil: 0,
      burn: null,
      gone: false,
      onTap: () => {
        if (sim.phase === 'hatching') return this.hatchTap();
        sim.tap();
        if (sim.dead) return;
        sfx.knock(0.45);
        sfx.buzz(8);
        const m = body.mass();
        body.applyImpulse({ x: 0, y: cfg.tapLift * m, z: 0 }, true);
        const s = cfg.tapSpin;
        body.applyTorqueImpulse({ x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s, z: (Math.random() - 0.5) * s }, true);
      },
      onRollMove: (e) => {
        if (sim.dead || !e.prevNdc) return;
        const top = body.translation().y + r * 0.8;
        const a = this.groundPoint(e.prevNdc, top);
        const b = this.groundPoint(e.ndc, top);
        if (!a || !b) return;
        const v = b.sub(a).multiplyScalar((cfg.follow * 1000) / e.dtMs);
        v.y = 0;
        if (v.length() > cfg.maxSpeed) v.setLength(cfg.maxSpeed);
        egg.push = { v, at: this.time };
        sim.rollStroke(e.dx / e.cssHeight, e.dy / e.cssHeight);
        if (Math.abs(e.dx) + Math.abs(e.dy) > 2) sfx.rustle(0.6);
      },
      onRollEnd: () => sfx.rustle(1),
      onRubReversal: () => {
        if (!sim.developing) return;
        egg.lastRubAt = this.time;
        sim.rubReversal();
        sfx.purr(0.6 + sim.heat * 0.5);
        sfx.buzz(8);
      },
      onRubEnd: () => sim.rubEnd(),
      update: (dt, gameDt) => {
        if (egg.gone) return;
        // A stroke drags the top of the egg along with the finger: it slides and rolls.
        if (egg.push && this.time - egg.push.at < 0.1) {
          const k = 1 - Math.pow(1 - cfg.grip, dt * 60);
          const lv = body.linvel();
          const v = egg.push.v;
          body.setLinvel({ x: lv.x + (v.x - lv.x) * k, y: lv.y, z: lv.z + (v.z - lv.z) * k }, true);
          const av = body.angvel();
          const want = { x: v.z / r, y: av.y, z: -v.x / r }; // rolling: up × v / r
          body.setAngvel({ x: av.x + (want.x - av.x) * k, y: av.y, z: av.z + (want.z - av.z) * k }, true);
        }
        // Rubbing holds it still.
        if (this.time - egg.lastRubAt < cfg.rubHoldSec) {
          const f = Math.exp(-14 * dt);
          const lv = body.linvel();
          const av = body.angvel();
          body.setLinvel({ x: lv.x * f, y: lv.y, z: lv.z * f }, true);
          body.setAngvel({ x: av.x * f, y: av.y * f, z: av.z * f }, true);
        }
        // Count how far it has turned.
        const q = body.rotation();
        const now = new THREE.Quaternion(q.x, q.y, q.z, q.w);
        if (egg.active) sim.rolled(egg.prevQuat.angleTo(now));
        egg.prevQuat.copy(now);
        this.impactSound(egg, (s) => sfx.rustle(0.3 + s));

        if (egg.active) {
          sim.update(gameDt);
          egg.stir(gameDt);
          // stood on end, still: the big end down (human feet) or balanced on its point (human
          // forearms), each time added up (the egg's long axis is its local x, the big end +x: makeEgg)
          if (sim.phase === 'egg' && !sim.dead) {
            const big = new THREE.Vector3(1, 0, 0).applyQuaternion(now);
            const lv = body.linvel();
            const av = body.angvel();
            const still = Math.hypot(lv.x, lv.y, lv.z) < cfg.standStill && Math.hypot(av.x, av.y, av.z) < cfg.standStill;
            const upright = Math.cos(cfg.standTilt);
            egg.standing = !still ? null : big.y < -upright ? 'big' : big.y > upright ? 'point' : null;
            if (egg.standing === 'big') sim.bigDownSec += gameDt;
            else if (egg.standing === 'point') sim.pointDownSec += gameDt;
            // the straw holds it up, tipped nearly onto an end (its big end readily, its point
            // only just): righted, unless a stroke is rolling it or it's spinning hard
            const spin = Math.hypot(av.x, av.y, av.z);
            const stroked = egg.push && this.time - egg.push.at < 0.3; // (a stroke rolling it now: let it roll)
            if (!stroked && spin < cfg.holdSpin) {
              const down = big.y < 0 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 1, 0);
              const off = big.angleTo(down);
              if (off > 1e-3 && off < (big.y < 0 ? cfg.holdBigTilt : cfg.holdPointTilt)) {
                const axis = big.clone().cross(down).normalize();
                const k = cfg.holdRate * dt;
                const damp = Math.max(0, 1 - 6 * dt);
                body.setAngvel({ x: av.x * damp + axis.x * off * k, y: av.y * damp + axis.y * off * k, z: av.z * damp + axis.z * off * k }, true);
              }
            }
          }
        }
        egg.feedback(dt);
        if (egg.hatch) this.updateHatch(dt);
      },
      /** The creature inside stirs (care 1) or shakes (care 2+); before that, once, a little shake. */
      stir: (gameDt) => {
        if (sim.dead) return;
        if (!egg.firstShaken && sim.care < 1 && sim.phase === 'egg' && sim.time >= cfg.firstShakeSec) {
          egg.firstShaken = true;
          egg.rocks = { left: cfg.firstShakeRocks, in: 0, dir: Math.random() < 0.5 ? -1 : 1 };
          sfx.rustle(0.18);
        }
        if (sim.care < 1) return;
        egg.stirIn -= gameDt;
        if (egg.stirIn > 0) return;
        const range = sim.care >= 2 ? cfg.shakeEverySec : cfg.stirEverySec;
        egg.stirIn = range[0] + Math.random() * (range[1] - range[0]);
        const s = sim.care >= 2 ? 1 : 0.45;
        const m = body.mass();
        body.applyImpulse({ x: 0, y: 0.15 * m * s, z: 0 }, true);
        body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.006 * s, y: 0, z: (Math.random() - 0.5) * 0.006 * s }, true);
        sfx.knock(0.15 * s);
      },
      /** Glow from warmth, browning from cooking, sloshing after a harmful streak. */
      feedback: (dt) => {
        const mat = mesh.material;
        const h = sim.heat;
        if (!egg.burn) {
          mat.emissive.setRGB(0.55 * h, 0.2 * h, 0.05 * h);
          const brown = Math.min(0.75, sim.cookSec / 15);
          mat.color.setRGB(1 - 0.45 * brown, 1 - 0.6 * brown, 1 - 0.75 * brown);
          // a faint hint, in the shell, of the colour the rolling is giving it
          const c = tuning.traits.colourPerScreen;
          const clampC = (v) => Math.max(-1, Math.min(1, v / c));
          rollTint(mat.color, clampC(sim.rolledRight), clampC(sim.rolledUp), 0.35);
        }
        sfx.crackle(sim.cooking ? sim.cookLevel * 0.8 + 0.2 : 0, dt);
        if (sim.cooking && Math.random() < dt * (4 + 14 * sim.cookLevel)) {
          const p = body.translation();
          this.smoke.spawn({
            pos: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.15, p.y + r * 0.7, p.z + (Math.random() - 0.5) * 0.1),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.25, 0),
            life: 1.6,
            size: 0.08,
            grow: 1.5,
            colors: [new THREE.Color(0x9a9088), new THREE.Color(0x4a4440)],
            opacity: 0.35 + 0.35 * sim.cookLevel,
          });
        }
        // smouldering: the straw under it smokes thick and dark, sparks fly, the shell glows
        // red and pops: one more rub and it all goes up
        if (sim.smouldering && !egg.burn) {
          const k = sim.smoulderLevel;
          const flick = 0.6 + 0.4 * Math.sin(this.time * 23) * Math.sin(this.time * 9);
          mat.emissive.setRGB(0.75 + 0.25 * flick * (0.5 + k), 0.22 + 0.1 * flick, 0.04);
          const p = body.translation();
          if (Math.random() < dt * (10 + 20 * k)) {
            const a = Math.random() * Math.PI * 2;
            this.smoke.spawn({
              pos: new THREE.Vector3(p.x + Math.cos(a) * r * 1.2, this.nestHeight(p.x, p.z) + 0.01, p.z + Math.sin(a) * r * 1.2),
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.3 + 0.2 * k, (Math.random() - 0.5) * 0.04),
              life: 2,
              size: 0.1,
              grow: 1.8,
              colors: [new THREE.Color(0x5a524c), new THREE.Color(0x221e1c)],
              opacity: 0.55 + 0.3 * k,
            });
          }
          if (Math.random() < dt * (3 + 8 * k)) {
            const a = Math.random() * Math.PI * 2;
            this.flames.spawn({
              pos: new THREE.Vector3(p.x + Math.cos(a) * r, this.nestHeight(p.x, p.z) + 0.01, p.z + Math.sin(a) * r),
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15),
              life: 0.6,
              size: 0.012,
              grow: -0.6,
              colors: [new THREE.Color(0xffb040), new THREE.Color(0xa02008)],
            });
          }
          egg.popIn = (egg.popIn ?? 0) - dt;
          if (egg.popIn <= 0) {
            egg.popIn = 0.25 + Math.random() * (0.9 - 0.5 * k);
            sfx.crack(0.12 + 0.15 * k); // the shell ticking and popping in the heat
          }
        }
        // the first little shake: it rocks to and fro a few times, by itself (no crack)
        if (egg.rocks) {
          egg.rocks.in -= dt;
          if (egg.rocks.in <= 0) {
            const m = body.mass();
            const k = egg.rocks.left === cfg.firstShakeRocks ? 1 : 0.8; // (the first rock the hardest)
            body.applyTorqueImpulse({ x: egg.rocks.dir * 0.0022 * k, y: 0, z: egg.rocks.dir * 0.0016 * k }, true);
            body.applyImpulse({ x: 0, y: 0.03 * m, z: 0 }, true);
            sfx.knock(0.07);
            if (Math.random() < 0.6) sfx.rustle(0.1);
            egg.rocks.dir *= -1;
            egg.rocks.in = cfg.firstShakeRockSec;
            if (--egg.rocks.left <= 0) egg.rocks = null;
          }
        }
        if (this.time < egg.sloshUntil) {
          const s = Math.sin(this.time * 40) * 0.02;
          body.applyTorqueImpulse({ x: s * 0.05, y: 0, z: s * 0.08 }, true);
        }
      },
    };

    sim.on('harm', ({ level }) => {
      sfx.splurt(level === 2 ? 1 : 0.5);
      egg.sloshUntil = this.time + (level === 2 ? 0.8 : 0.45);
      if (level === 2) {
        sfx.crack(0.6);
        const cracked = crackedEggMaterial();
        cracked.color.copy(mesh.material.color);
        mesh.material = cracked;
      }
    });
    sim.on('break', () => this.breakEgg());
    sim.on('ignite', () => this.ignite());
    sim.on('smoulderStart', () => {
      sfx.crackle(1, 0.3);
      sfx.crack(0.4);
      sfx.buzz(20);
    });
    sim.on('hatchStart', () => this.startHatch());

    mesh.userData.entity = egg;
    this.pickables.push(mesh);
    this.egg = egg;
  }

  // ---------------------------------------------------------------- fail states

  /** The 10th tap: the shell gives way, showing what was inside. */
  breakEgg() {
    const at = this.removeEgg();
    sfx.crack(1.2);
    sfx.splurt(1.3);
    sfx.buzz(60);

    const floor = this.nestHeight(at.x, at.z);
    const puddle = makeYolkPuddle();
    puddle.position.set(at.x, floor + 0.012, at.z);
    puddle.scale.setScalar(0.2);
    this.scene.add(puddle);
    this.growDecal(puddle, 1.4);

    this.buildFetus(new THREE.Vector3(at.x, floor + 0.06, at.z));
    this.spawnShards(at, 6);
    this.afterDelay(tuning.fail.breakToDeathSec, () => this.events.dispatchEvent({ type: 'eggDead', how: 'broken' }));
  }

  /** Take the egg out of the world; returns where it was. */
  removeEgg() {
    const egg = this.egg;
    const p = egg.body.translation();
    egg.gone = true;
    egg.mesh.userData.entity = null;
    this.scene.remove(egg.mesh);
    this.synced = this.synced.filter((s) => s.body !== egg.body);
    this.world.removeRigidBody(egg.body);
    return new THREE.Vector3(p.x, p.y, p.z);
  }

  /** Pieces of shell that fall away into the straw. */
  spawnShards(at, count, material = null, push = 1) {
    const r = rng(Math.floor(Math.random() * 1e6));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r();
      this.spawnShard(
        new THREE.Vector3(at.x + Math.cos(a) * 0.09, at.y + 0.03 + r() * 0.04, at.z + Math.sin(a) * 0.07),
        new THREE.Vector3(Math.cos(a) * 0.002 * push, 0.003 * push, Math.sin(a) * 0.002 * push),
        material,
        r,
      );
    }
  }

  /**
   * One piece of shell: a physics object. Strokes nudge it; each tap chips it
   * smaller, until it crumbles to dust.
   */
  spawnShard(pos, impulse, material, r) {
    const cfg = tuning.shell;
    const mesh = makeShellShard(r);
    if (material) mesh.material = material;
    this.scene.add(mesh);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)))
        .setLinearDamping(1.5)
        .setAngularDamping(1),
    );
    const makeCollider = (scale) =>
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.035 * scale, 0.008 * scale, 0.03 * scale)
          .setDensity(80)
          .setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE)),
        body,
      );
    const sync = { body, object: mesh };
    this.synced.push(sync);
    body.applyImpulse(impulse, true);
    const charred = material === charredShellMaterial();
    const shard = {
      name: 'shell',
      body,
      mesh,
      scale: 1,
      collider: makeCollider(1),
      push: null,
      onTap: () => {
        shard.scale *= cfg.shrinkPerTap;
        sfx.crack(0.25 + 0.3 * shard.scale);
        this.dustPuff(body.translation(), charred, 4);
        if (shard.scale < cfg.dustBelow) return shard.crumble();
        mesh.scale.setScalar(shard.scale);
        shard.food.amount = shard.scale;
        this.world.removeCollider(shard.collider, true);
        shard.collider = makeCollider(shard.scale);
        // a chip flies off as it breaks
        body.applyImpulse({ x: (Math.random() - 0.5) * 0.001, y: 0.0015 * shard.scale, z: (Math.random() - 0.5) * 0.001 }, true);
        body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 2e-5, y: 0, z: (Math.random() - 0.5) * 2e-5 }, true);
      },
      onRollMove: (e) => this.nudge(shard, e, 0.9, 1.4),
      food: { kind: 'shell', amount: 1 },
      onPick: () => sfx.tink(0.3),
      crumble: () => {
        this.dustPuff(body.translation(), charred, 10);
        sfx.rustle(0.6);
        this.removeLoose(shard);
      },
    };
    this.holdable(shard, 0.15);
    mesh.userData.entity = shard;
    this.pickables.push(mesh);
    this.nudgeables.add(shard);
    this.foods.add(shard);
  }

  /** A little cloud of shell dust (or ash). */
  dustPuff(p, charred, n) {
    for (let i = 0; i < n; i++) {
      this.smoke.spawn({
        pos: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.04, p.y + 0.01, p.z + (Math.random() - 0.5) * 0.04),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.08 + Math.random() * 0.12, (Math.random() - 0.5) * 0.15),
        life: 0.8 + Math.random() * 0.6,
        size: 0.025,
        grow: 1.5,
        colors: charred ? [new THREE.Color(0x4a4440), new THREE.Color(0x1a1816)] : [new THREE.Color(0xe8dcc8), new THREE.Color(0xa89c8a)],
        opacity: 0.7,
      });
    }
  }

  /** A stroke drags a loose body along with the finger, as with the egg. */
  nudge(entity, e, follow, maxSpeed) {
    if (!e.prevNdc) return;
    const y = entity.body.translation().y + 0.02;
    const a = this.groundPoint(e.prevNdc, y);
    const b = this.groundPoint(e.ndc, y);
    if (!a || !b) return;
    const v = b.sub(a).multiplyScalar((follow * 1000) / e.dtMs);
    v.y = 0;
    if (v.length() > maxSpeed) v.setLength(maxSpeed);
    entity.push = { v, at: this.time };
    if (Math.abs(e.dx) + Math.abs(e.dy) > 3) sfx.rustle(0.2);
  }

  /**
   * Make a loose entity (with .body) something you press and hold to pick up, carry,
   * and drop or flick. Hooks: onPick, onCarry(e), onDrop.
   */
  holdable(ent, lift = 0.15) {
    ent.holdToPick = true;
    ent.onDragStart = (e) => {
      if (ent.gone) return;
      if (ent.stolenBy) this.shrine?.dropLoot(ent.stolenBy); // (snatched back out of a thief's hands)
      ent.held = { target: new THREE.Vector3(), height: ent.body.translation().y + lift, lift };
      // carried, it passes over (and through) the box's walls and flaps instead of snagging on them
      ent.heldGroups = [];
      for (let i = 0; i < ent.body.numColliders(); i++) {
        const c = ent.body.collider(i);
        ent.heldGroups.push(c.collisionGroups());
        c.setCollisionGroups(groups(G_LOOSE, 0));
      }
      this.dragTarget(e.ndc, ent.held, ent.body.translation());
      ent.body.wakeUp();
      ent.onPick?.();
    };
    ent.onDragMove = (e) => {
      if (!ent.held) return;
      this.dragTarget(e.ndc, ent.held, ent.body.translation());
      if (this.bag && bagKindOf(ent)) this.bag.carry(ent, e.ndc); // (the bag gapes as it comes near; a copy follows the finger where the thing can't)
      ent.onCarry?.(e);
    };
    ent.onDragEnd = (e) => {
      if (!ent.held) return;
      ent.held = null;
      if (!ent.gone && ent.heldGroups) ent.heldGroups.forEach((g, i) => ent.body.collider(i)?.setCollisionGroups(g));
      ent.heldGroups = null;
      const bagKind = bagKindOf(ent);
      if (bagKind && this.bag?.over(e?.ndc) && this.bag.stow(ent)) return; // into the bag (5.7d)
      if (bagKind) this.bag?.letGo(ent); // (not into it: the thing's itself again, in the world)
      if (dropped(this, ent)) return; // into the kettle
      if (ent.food && this.feeding?.dropped(ent, e?.ndc)) return; // let go at its beak: it eats (5.5c)
      ent.onDrop?.();
    };
    this.holdables.add(ent);
  }

  /**
   * Take a loose thing out of the world without destroying its body (taken by the dark, taken
   * root): another part of the world may still hold it in a list of its own and ask where it is.
   * Its body's put to sleep far below, out of reach, and it's gone for everything that checks.
   */
  vanishLoose(ent) {
    ent.gone = true;
    ent.held = null;
    ent.mesh.removeFromParent();
    this.synced = this.synced.filter((x) => x.body !== ent.body);
    this.pickables = this.pickables.filter((x) => x !== ent.mesh && x.parent !== ent.mesh);
    this.nudgeables.delete(ent);
    this.holdables.delete(ent);
    this.foods.delete(ent);
    this.light?.hidden && (this.light.hidden = this.light.hidden.filter((x) => x !== ent));
    ent.body.setTranslation({ x: 0, y: -40, z: 0 }, false);
    ent.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    ent.body.setEnabled(false);
  }

  /** Take a loose entity out of the world (eaten, crumbled, splashed). */
  removeLoose(ent) {
    ent.gone = true;
    ent.held = null;
    ent.mesh.removeFromParent();
    this.synced = this.synced.filter((x) => x.body !== ent.body);
    this.pickables = this.pickables.filter((x) => x !== ent.mesh && x.parent !== ent.mesh);
    this.nudgeables.delete(ent);
    this.holdables.delete(ent);
    this.foods.delete(ent);
    this.world.removeRigidBody(ent.body);
  }

  updateHeld() {
    for (const ent of this.holdables) if (ent.held) this.holdBody(ent.body, ent.held);
  }

  get bleeding() {
    return this.time < this.bleedUntil;
  }

  /** Every press with a bleeding finger leaves a little smear of blood on what it touches. */
  onPress(hit) {
    if (this.visit?.blocking) return;
    // up close, the finger touching it: it leans into it at once (petting starts here)
    if (this.closeup?.active && hit?.entity === this.beest && this.beest) this.beest.lean = Math.min(1, this.beest.lean + 0.15);
    if (!this.bleeding || !hit?.object || !hit.normal) return;
    if (this.bag?.owns(hit.entity)) return; // (the bag isn't really there to smear)
    // blood on the shell marks the beest inside
    if (hit.entity === this.egg && this.egg.sim.developing) this.egg.sim.bloodDabs++;
    const smear = makeBloodSmear(Math.floor(Math.random() * 1e6));
    const obj = hit.object;
    obj.updateWorldMatrix(true, false);
    const at = hit.point.clone().addScaledVector(hit.normal, 0.002);
    smear.position.copy(obj.worldToLocal(at));
    // face along the surface normal, in the object's own frame
    const inv = new THREE.Quaternion().copy(obj.getWorldQuaternion(new THREE.Quaternion())).invert();
    const localNormal = hit.normal.clone().applyQuaternion(inv);
    smear.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal);
    smear.rotateZ(Math.random() * Math.PI);
    const ws = obj.getWorldScale(new THREE.Vector3());
    smear.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z); // stay fingertip-sized on scaled things
    obj.add(smear);
    this.smears.push(smear);
    if (this.smears.length > tuning.blood.maxSmears) this.smears.shift().removeFromParent();
  }

  /** A tap anywhere, before the thing under it hears it. Returns true if it took the tap. */
  onTapAt(ndc, hit) {
    // (a cutscene may want taps that land on nothing: the skin's "tap away")
    if (this.visit?.blocking) return this.visit.onTapAt?.(ndc, hit) ?? false;
    if (hit?.entity && hit.entity !== this.beest) this.heart?.touchedOther(hit.entity); // (jealous? heart.js)
    // up close to the beest: a tap anywhere but on it or the bag looks up again
    if (this.visit?.closeup && this.visit.onTapAt(ndc, hit)) return true;
    // a double tap on the bare ground: the view (moved away) comes back home
    if (this.canPan && this.groundish(hit?.entity)) {
      if (this.time - (this.lastGroundTap ?? -9) < tuning.closeup.doubleTapSec && this.pan.lengthSq() > 1e-4) {
        this.lastGroundTap = -9;
        this.recentre();
        return true;
      }
      this.lastGroundTap = this.time;
      if (this.way?.called(ndc)) return true; // (a tap on the bare ground calls it there: 5.5d)
    }
    // a bead of blood on the fingertip (pricked on the lock in the bag): it goes onto whatever's
    // touched next. The beest: it's fed it (if it'll take it; if not, the bead stays). Anything
    // else: it's left there, a smear (see onPress), and the tap goes on as ever.
    if (this.fingerBlood && hit?.entity && !this.bag?.owns(hit.entity) && hit.entity !== this.lock) {
      if (hit.entity === this.beest && this.beest.state !== 'dead') {
        this.beest.offerBlood();
        return true;
      }
      this.fingerBlood = false;
    }
    // the second of a double-tap on the beest, near where it is now (the first poke makes it jump),
    // or near where the first tap landed on it (a big beest, tapped high up; a cherub or a skeleton
    // got in the way of the second)
    const b = this.beest;
    if (b && !this.visit && hit?.entity !== b && b.tapUndo && this.time - (b.lastTapAt ?? -9) < tuning.closeup.doubleTapSec) {
      const p = b.mesh.position.clone().add(new THREE.Vector3(0, 0.04, 0)).project(this.camera);
      const off = (q) => (q ? Math.hypot((q.x - ndc.x) * this.camera.aspect, q.y - ndc.y) / 2 : Infinity);
      if (Math.min(off(p), off(this.beestTapNdc)) < tuning.closeup.doubleTapReach) {
        b.onTap();
        return true;
      }
    }
    if (b && hit?.entity === b) this.beestTapNdc = { x: ndc.x, y: ndc.y }; // (where it was touched: for the second tap of a double)
    // the bag open, and a tap somewhere else: it shuts (and the tap goes on to what it's on)
    if (this.bag?.open && !this.bag.owns(hit?.entity)) this.bag.setOpen(false);
    // a near miss on a fly still swats it: the nearest one within a fingertip of the tap
    if (!this.flies?.length) return false;
    let best = null;
    let bestD = tuning.flies.nearMiss;
    const v = new THREE.Vector3();
    for (const f of this.flies) {
      if (f.state === 'dead') continue;
      v.copy(f.pos).project(this.camera);
      const d = Math.hypot((v.x - ndc.x) * this.camera.aspect, v.y - ndc.y) / 2; // in screen heights
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (!best) return false;
    best.onTap();
    return true;
  }

  /**
   * A press and hold with a bleeding finger on wood lying flat (the box floor, a fallen wall,
   * the lid lying down, a wall's top) or on the ground: blood pools under the finger, spreading
   * while it's held. Returns true if it took the hold.
   */
  onHoldAt(ndc, hit) {
    if (this.visit?.blocking) return false;
    // something that wants a press and hold of its own: a hole, to look down it (5.7d)
    if (hit?.entity?.onHold) return hit.entity.onHold(ndc, hit) ?? false;
    // up close, a bleeding finger held on the beest: it licks the blood from it
    if (this.visit?.closeup && this.bleeding && hit?.entity === this.beest) return this.closeup.offerFinger();
    // up close, a hand held still on it: laid on it, petting it (it isn't picked up up close)
    if (this.visit === this.closeup && this.closeup.active && hit?.entity === this.beest) return this.closeup.restHand();
    if (!this.bleeding || this.pooling) return false;
    const e = hit?.entity === this.waters?.ground ? null : hit?.entity; // (the bare earth: as if nothing)
    let at;
    if (e) {
      const wood = e === this.box || e === this.lid || Object.values(this.walls).includes(e);
      if (!wood || !hit.normal || hit.normal.y < 0.6) return false; // not on a standing face
      at = hit.point.clone();
    } else {
      at = this.groundPoint(ndc, 0);
      if (!at || Math.abs(at.x) > 1 || at.z < -1.1 || at.z > 1.35) return false;
    }
    at.y = Math.max(at.y, this.groundHeight(at.x, at.z)) + 0.004; // on top of the straw, inside
    const cfg = tuning.blood;
    const mesh = makeBloodPool(Math.floor(Math.random() * 1e6), cfg.poolRadius);
    mesh.position.copy(at);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z));
    const pool = {
      name: 'blood pool',
      body,
      mesh,
      pool: true,
      fill: 0.1,
      dripIn: 0,
      food: { kind: 'blood', amount: 0 },
      /** Lapped up where it lies: it shrinks away while the beest drinks. */
      onEaten: () => {
        this.scene.add(mesh);
        const s0 = mesh.scale.x;
        let k = 0;
        this.animations.push((dt) => {
          k = Math.min(1, k + dt / tuning.food.chewSec);
          mesh.scale.setScalar(Math.max(0.001, s0 * (1 - k)));
          if (k < 1) return true;
          mesh.removeFromParent();
          return false;
        });
      },
    };
    this.pooling = pool;
    this.pools = (this.pools ?? []).filter((p) => !p.gone);
    this.pools.push(pool);
    if (this.pools.length > cfg.maxPools) this.removeLoose(this.pools.shift());
    sfx.drip();
    sfx.buzz(15);
    return true;
  }

  /** The finger lifts: the pool is left, food for a hungry beest nearby. */
  endPool() {
    const pool = this.pooling;
    if (!pool) return;
    this.pooling = null;
    pool.food.amount = tuning.blood.poolAmount * pool.fill;
    this.foods.add(pool);
    sfx.drip();
  }

  /** While a finger is held down bleeding, its pool spreads (and uses up the bleeding). */
  updatePools(dt) {
    const pool = this.pooling;
    if (!pool) return;
    const cfg = tuning.blood;
    if (!this.bleeding || pool.fill >= 1) return;
    const add = Math.min(1 - pool.fill, dt / cfg.poolGrowSec);
    pool.fill += add;
    this.bleedUntil -= add * cfg.poolStanchSec;
    pool.mesh.scale.setScalar(0.3 + 0.7 * Math.sqrt(pool.fill));
    pool.dripIn -= dt;
    if (pool.dripIn <= 0) {
      pool.dripIn = 0.22 + Math.random() * 0.15;
      sfx.drip();
    }
  }

  /** The fallen lock bursts open under the thimble: iron bits, and a brass cog. */
  burstLock() {
    const lock = this.lock;
    const p = lock.body.translation();
    const at = new THREE.Vector3(p.x, p.y, p.z);
    if (lock.drop && !lock.drop.gone) this.removeLoose(lock.drop);
    lock.gone = true;
    for (const x of this.synced.filter((x) => x.body === lock.body)) x.object.removeFromParent();
    this.synced = this.synced.filter((x) => x.body !== lock.body);
    this.pickables = this.pickables.filter((x) => x.userData?.entity !== lock);
    this.holdables.delete(lock);
    this.world.removeRigidBody(lock.body);
    sfx.crunch();
    sfx.lockClick();
    for (let i = 0; i < 3; i++) this.afterDelay(0.05 + i * 0.08, () => sfx.tink(0.8));
    sfx.chime(0.5);
    this.dustPuff(at, false, 10);
    for (let i = 0; i < 8; i++) {
      this.flames.spawn({
        pos: at.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.5, (Math.random() - 0.5) * 0.6),
        life: 0.3,
        size: 0.012,
        grow: -0.8,
        colors: [new THREE.Color(0xfff0c0), new THREE.Color(0xc08030)],
      });
    }
    // the cog
    const mesh = makeCog();
    mesh.scale.setScalar(1.3);
    this.scene.add(mesh);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.05, at.z).setLinearDamping(1).setAngularDamping(1),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.008, 0.042).setDensity(600).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)),
      body,
    );
    body.applyImpulse({ x: 0, y: 0.02, z: 0.01 }, true);
    this.synced.push({ body, object: mesh });
    const cog = {
      name: 'cog',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'cog', amount: 1 },
      onTap: () => {
        sfx.tink(0.7);
        body.applyImpulse({ x: 0, y: 0.6 * body.mass(), z: 0 }, true);
        body.applyTorqueImpulse({ x: 0, y: 0.0004, z: 0 }, true);
      },
      onRollMove: (e) => this.nudge(cog, e, 0.9, 1.4),
      onPick: () => sfx.tink(0.4),
    };
    this.holdable(cog, 0.12);
    this.nudgeables.add(cog);
    this.foods.add(cog);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    mesh.traverse((o) => (o.userData.entity = cog));
    this.pickables.push(mesh);
    this.cog = cog;
  }

  /** Debug: the second evolution at once, down a given path (or whichever its life gives it). */
  debugEvolve2(path) {
    const b = this.beest;
    if (!b || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    if (!b.evolved) return this.debugEvolve('straw');
    if (b.evolved2) return;
    b.forcePath = PATHS[path] ? path : null;
    b.state = b.state === 'wobble' || b.state === 'fallen' ? 'idle' : b.state;
    b.evolutionDue = true;
  }

  /**
   * Debug: give the beest a diet and health, five meals, and let it evolve at once.
   * kind: straw | blood | calcium | sickly | flower | flies | fish | mushroom
   */
  debugEvolve(kind) {
    const b = this.beest;
    if (!b || b.evolved || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    const belly = b.belly;
    const diets = {
      straw: { plant: 5 },
      blood: { animal: 4, iron: 4, plant: 1 },
      calcium: { calcium: 4, plant: 1 },
      sickly: { plant: 2, animal: 1, calcium: 1, poop: 3 },
      flower: { plant: 4, animal: 1 },
      flies: { animal: 1, plant: 0.4 },
      fish: { animal: 2.4, plant: 1 },
      mushroom: { plant: 5 },
    };
    Object.assign(belly.diet, { plant: 0, animal: 0, iron: 0, calcium: 0, poop: 0 }, diets[kind]);
    belly.meals = Math.max(belly.meals, tuning.evolve.afterMeals);
    if (kind === 'sickly') {
      this.traits.vigour = 0.2;
      belly.gut = 0.15;
    }
    if (kind === 'flower') this.traits.bloom = true;
    if (kind === 'flies') belly.eaten = { fly: 4, straw: 1 };
    if (kind === 'fish') belly.eaten = { fish: 4, straw: 1 };
    if (kind === 'mushroom') belly.eaten = { mushroom: 5 }; // (all mushrooms: spongy, and later the fungal beest's cap)
    b.state = b.state === 'wobble' || b.state === 'fallen' ? 'idle' : b.state;
    b.evolutionDue = true;
  }

  /** What the world's like, for the adult's family and personality (5.7, round three). */
  worldSummary() {
    const altar = this.shrine?.altar;
    return {
      skinsAsked: !!this.skinsAsked,
      skinsAllowed: !!this.skinsAllowed,
      altarTier: altar ? altar.size + 1 : 0,
      bannered: !!this.shrine?.flagged,
      windmill: !!this.boneAge?.mill,
      plots: this.boneAge?.plots?.length ?? 0,
      gardens: this.cherubs?.gardens.length ?? 0,
      patches: this.unicorns?.patches.length ?? 0,
      fountainStage: this.fountain?.f ? this.fountain.stage + 1 : 0,
      trees: this.wares2?.trees.length ?? 0,
      temper: this.beest?.temper ?? 0,
      ...this.tally,
    };
  }

  /**
   * Debug: the adult at once (giving it its first two evolutions first, if need be). personality
   * royalty | nurturer | tyrant, or null for whatever its world makes it.
   */
  debugAdult(personality = null) {
    const b = this.beest;
    if (!b || b.evolved3 || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    if (!b.evolved) b.finishEvolution();
    if (!b.evolved2) b.finishEvolution();
    b.forcePersonality = personality;
    b.belly.meals = Math.max(b.belly.meals, tuning.evolve.afterMeals + tuning.evolve.secondAfterMeals + tuning.evolve.thirdAfterMeals);
    b.state = ['wobble', 'fallen'].includes(b.state) ? 'idle' : b.state;
    b.evolutionDue = true;
  }

  /**
   * Debug: round four at once (the first three first, if need be). plan upright | beast | scarab |
   * moth, or null for whatever it's become; grace 0…1, or null for what it's earned.
   */
  debugFourth(plan = null, grace = null) {
    const b = this.beest;
    if (!b || b.evolved4 || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    if (!b.evolved) b.finishEvolution();
    if (!b.evolved2) b.finishEvolution();
    if (!b.evolved3) b.finishEvolution();
    b.forceFourth = { plan, grace };
    const e = tuning.evolve;
    b.belly.meals = Math.max(b.belly.meals, e.afterMeals + e.secondAfterMeals + e.thirdAfterMeals + e.fourthAfterMeals);
    b.state = ['wobble', 'fallen'].includes(b.state) ? 'idle' : b.state;
    b.evolutionDue = true;
  }

  /**
   * Its eyes, every frame: where it looks (at you when you touch it or it's frightened or
   * pleading; at its food; where it's hopping; otherwise glances about, now and then at you,
   * holding each look), how wide its pupils are (wide content or pleading, pinpricks startled),
   * its lids (blinks, drowsy, heavy on a witless one, slanted angry or sad), and the soft corners
   * of its mouth stretching as it opens. Eased, never jumpy.
   */
  poseEyes(beest, parts, look, t, open, wide, purring, dt) {
    const E = (beest.gaze ??= { at: new THREE.Vector3(), holdT: 0, you: false, dil: 1, slant: 0, goal: new THREE.Vector3() });
    const cam = this.camera.position;
    const dead = beest.state === 'dead';
    let goal = null;
    if (!dead) {
      if (beest.state === 'held' || beest.startle > 0.2 || beest.lean > 0.1 || purring > 0.1 || beest.whimper > 0.3) goal = cam;
      else if (beest.eating) goal = E.goal.copy(beest.mouth()).add(new THREE.Vector3(0, -0.15, 0));
      else if (beest.hop?.to) goal = E.goal.copy(beest.hop.to).setY(beest.hop.to.y + 0.03);
      if (!goal) {
        E.holdT -= dt;
        if (E.holdT <= 0) {
          // a new glance, held a while
          E.holdT = (0.8 + Math.random() * 2.6) / (1 + t.mania);
          E.you = Math.random() < 0.35 + 0.3 * (t.shrewd ?? 0); // (a shrewd one keeps an eye on you)
          const f = new THREE.Vector3(Math.cos(beest.heading), 0, -Math.sin(beest.heading));
          E.at.copy(beest.pos).addScaledVector(f, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.05 + Math.random() * 0.3, (Math.random() - 0.5) * 0.6));
        }
        goal = E.you ? cam : E.at;
      }
    }
    // pupils: wide when content or pleading, small when startled or manic
    const pleading = Math.max(beest.whimper ?? 0, beest.belly.hungry ? 0.5 : 0);
    const dil = Math.max(0.5, Math.min(1.45, (1 + 0.35 * purring + 0.3 * pleading) * (1 - 0.45 * beest.startle)));
    E.dil += (dil - E.dil) * Math.min(1, dt * 4);
    // lids: slanted down at the inner corner when angry, at the outer when sad
    const angry = Math.max(beest.temper ?? 0, beest.evolved3?.personality === 'tyrant' ? 0.8 : 0);
    const slant = 0.6 * angry - 0.45 * pleading;
    E.slant += (slant - E.slant) * Math.min(1, dt * 3);
    const narrow = 0.3 * angry + 0.12 * pleading + 0.15 * (t.shrewd ?? 0); // (and lowered a little, either way; knowing, if shrewd)
    E.narrow = (E.narrow ?? 0) + (narrow - (E.narrow ?? 0)) * Math.min(1, dt * 3);
    const ease = 1 - Math.exp(-dt * (t.wit < 0.3 ? 6 : 16));
    const q = new THREE.Quaternion();
    const twist = new THREE.Quaternion();
    look.eyeRefs.forEach((eye, i) => {
      const u = eye.userData;
      eye.scale.setScalar(look.eyeScale[i] * wide);
      if (!u.aim) {
        eye.scale.y = look.eyeOpen[i] * open; // (an old eye, without lids)
        return;
      }
      if (goal) {
        // turn the pupil toward it, as far as an eye can turn
        const d = eye.worldToLocal(goal.clone()).normalize();
        const h = u.home;
        const ang = h.angleTo(d);
        const max = 0.75;
        if (ang > max) d.copy(h).lerp(d, max / ang).normalize();
        q.setFromUnitVectors(h, d);
        u.aim.quaternion.slerp(q, ease);
      }
      u.holder.scale.setScalar(E.dil);
      // the lid: from wide, through open (-1.15), to shut (+pi/2)
      const lidOpen = (look.eyeOpen[i] / look.eyeScale[i]) * (dead ? 0 : open);
      const c = Math.max(-0.25, Math.min(1, 1 - lidOpen + (dead ? 0 : E.narrow)));
      u.hinge.rotation.x = -1.15 + c * (1.15 + Math.PI / 2);
      twist.setFromAxisAngle(new THREE.Vector3(0, 0, 1), E.slant * u.side);
      u.lid.quaternion.copy(u.lidBase).multiply(twist);
    });
    // the lids keep its skin's colour (or its face's)
    if (parts.lidMat) parts.lidMat.color.copy(parts.skull.material.color);
    // the corners of its mouth stretch as it opens
    const jawOpen = Math.max(0, -parts.jaw.rotation.z);
    for (const g of parts.gapes ?? []) g.scale.set(g.userData.baseScale.x, g.userData.baseScale.y * (1 + 1.8 * jawOpen), g.userData.baseScale.z);
    // and the red of its mouth shows only when it's open (shut, the beak's edges meet clean)
    for (const m of parts.mouth ?? []) m.visible = jawOpen > 0.06;
  }

  /**
   * A throne for it at once (5.7, the throne), making it an adult first if it isn't. `look`: null
   * for the leanings its life gives it, or 'vain', 'foul', 'holy' or 'holy tyrant'.
   */
  debugThrone(look = null) {
    const b = this.beest;
    if (!b || ['dead', 'taken'].includes(b.state)) return;
    if (b.state === 'evolving') return void this.afterDelay(0.5, () => this.debugThrone(look)); // (once it's changed)
    if (!b.evolved3) {
      if (!b.evolutionDue && b.state !== 'evolving') this.debugAdult(look === 'foul' ? 'tyrant' : look === 'holy' ? 'nurturer' : 'royalty');
      this.afterDelay(0.5, () => this.debugThrone(look)); // (once it's changed)
      return;
    }
    if (b.state !== 'idle') return void this.afterDelay(0.5, () => this.debugThrone(look));
    if (this.throne.t) {
      this.throne.t.mesh.removeFromParent();
      this.throne.t = null;
      this.throne.mode = 'off';
      this.throne.seatK = 0;
    }
    this.throne.raise(look);
  }

  /** Its beak, fallen off as it evolved: a loose thing lying in the straw. */
  dropBeak(beest) {
    const beak = beest.mesh.userData.beak ?? beest.mesh.children[0];
    const at = beest.mouth();
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.12, 5), beak.material);
    this.scene.add(mesh);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1));
    this.world.createCollider(
      RAPIER.ColliderDesc.cone(0.06, 0.016).setDensity(300).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    body.applyImpulse({ x: 0, y: 0.002, z: 0.001 }, true);
    sfx.thud(0.4);
    const ent = { name: 'fallen beak', body, mesh, onTap: () => sfx.knock(0.3), onRollMove: (e) => this.nudge(ent, e, 0.9, 1.2) };
    this.holdable(ent, 0.12);
    mesh.userData.entity = ent;
    this.pickables.push(mesh);
    this.synced.push({ body, object: mesh });
    this.nudgeables.add(ent);
  }

  /** A drop of blood on the lock's spike: it stays on the iron until picked up. */
  spawnBloodDrop(lock) {
    const mesh = makeBloodDrop();
    this.scene.add(mesh);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.011).setDensity(1000).setCollisionGroups(groups(G_LOOSE, G_WORLD)),
      body,
    );
    const tip = () => lock.spike.localToWorld(lock.spike.userData.tip.clone());
    const drop = {
      name: 'blood',
      body,
      mesh,
      onMetal: true,
      prevVel: new THREE.Vector3(),
      food: { kind: 'blood', amount: 1 },
      onTap: () => sfx.squelch(0.15),
      onPick: () => {
        if (drop.onMetal) {
          drop.onMetal = false;
          lock.drop = null;
          body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        }
      },
      update: () => {
        if (drop.onMetal) {
          const p = tip();
          body.setNextKinematicTranslation(p);
          mesh.position.copy(p);
          return;
        }
        // dropped where nothing eats it: it splashes on the ground and is gone
        if (!drop.held) {
          this.impactSound(drop, () => {
            const p = body.translation();
            const splat = makeBloodSplat();
            splat.position.set(p.x, this.groundHeight(p.x, p.z) + 0.004, p.z);
            this.scene.add(splat);
            sfx.drip();
            this.removeLoose(drop);
          });
        }
      },
    };
    this.holdable(drop, 0.12);
    mesh.userData.entity = drop;
    this.pickables.push(mesh);
    this.synced.push({ body, object: mesh, skip: () => drop.onMetal });
    this.foods.add(drop);
    this.blood = this.blood ?? new Set();
    this.blood.add(drop);
    return drop;
  }

  /**
   * The beest's dropping. A firm one (from a healthy gut) is a loose lump: it can be
   * nudged, picked up and tossed away off screen, and a few taps squish it flat. A
   * runny one is stuck where it fell: taps just splurt. Either kind, left lying,
   * draws flies. Eating it does no good.
   */
  spawnPoop(at, quality) {
    const cfg = tuning.poop;
    const runny = quality < tuning.gut.sicklyBelow;
    const mesh = makePoop(quality, Math.floor(Math.random() * 1e6));
    this.scene.add(mesh);
    const floor = this.groundHeight(at.x, at.z);
    let body;
    if (runny) {
      body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, floor + 0.012, at.z));
      mesh.position.set(at.x, floor + 0.012, at.z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
    } else {
      body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, floor + 0.04, at.z).setLinearDamping(1).setAngularDamping(2),
      );
      // Thrown things (G_THROWN) aren't stopped by the invisible walls round the view.
      this.world.createCollider(
        RAPIER.ColliderDesc.capsule(0.035, 0.024)
          .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)))
          .setDensity(400)
          .setFriction(1.5)
          .setCollisionGroups(groups(G_THROWN, G_WORLD | G_GROUND | G_LOOSE)),
        body,
      );
      this.synced.push({ body, object: mesh });
    }
    const poop = {
      name: runny ? 'runny poop' : 'poop',
      body,
      mesh,
      quality,
      runny,
      squished: false,
      taps: 0,
      age: 0, // game time lying about, for flies
      flyIn: cfg.fliesAfterSec,
      flies: 0,
      prevVel: new THREE.Vector3(),
      food: { kind: 'poop', amount: 1 },
      squash: 0,
      onTap: () => {
        poop.squash = 1;
        if (poop.runny || poop.squished) return sfx.splurt(0.25);
        poop.taps++;
        sfx.squelch(0.5);
        if (poop.taps >= cfg.tapsToSquish) poop.squish();
      },
      /** Squished flat: now it's a mess stuck to the spot, like a runny one. */
      squish: () => {
        poop.squished = true;
        sfx.splurt(0.8);
        poop.held = null;
        this.holdables.delete(poop);
        this.nudgeables.delete(poop);
        poop.holdToPick = false;
        poop.onRollMove = undefined;
        poop.onDragStart = poop.onDragMove = poop.onDragEnd = undefined;
        body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
        const p = body.translation();
        this.synced = this.synced.filter((x) => x.body !== body);
        mesh.position.set(p.x, this.groundHeight(p.x, p.z) + 0.008, p.z);
        mesh.rotation.set(0, mesh.rotation.y, 0);
        mesh.userData.flat = true;
        poop.name = 'squished poop';
      },
      update: (dt, gameDt) => {
        poop.squash = Math.max(0, poop.squash - dt * 4);
        const flat = mesh.userData.flat ? 1 : 0;
        const k = (poop.shrink ?? 1) * (poop.ball ?? 1); // (turned to flowers by the cherubs, it sinks away; rolled by the scarab, a ball)
        mesh.scale.set(
          (1 + 0.25 * poop.squash) * (1 + 0.6 * flat) * k,
          (1 - 0.35 * poop.squash) * (1 - 0.7 * flat) * k,
          (1 + 0.25 * poop.squash) * (1 + 0.6 * flat) * k,
        );
        // tossed away out of the light: gone (with a distant plop)
        if (!poop.runny && !poop.squished && !poop.held) {
          const p = body.translation();
          if (Math.hypot(p.x, p.z) > cfg.goneBeyond * this.lightScale || p.y < -1) {
            sfx.plop(0);
            this.flies?.forEach((f) => f.home === poop && (f.home = null));
            this.removeLoose(poop);
            return;
          }
        }
        if (poop.planted) this.growPlant(poop, gameDt);
        tendPoop(this, poop, gameDt); // left alone in the dark, a mushroom comes up
        // left lying, it draws flies
        poop.age += gameDt;
        if (poop.age >= cfg.fliesAfterSec && poop.flies < cfg.maxFliesPerPoop) {
          poop.flyIn -= gameDt;
          if (poop.flyIn <= 0) {
            poop.flyIn = cfg.fliesEverySec;
            this.spawnFly(poop);
          }
        }
      },
    };
    if (!runny) {
      poop.onPick = () => sfx.squelch(0.3);
      poop.onDrop = () => sfx.squelch(0.2);
      this.holdable(poop, 0.12);
      // easy to pick up: no need to hold still first; press on it and move, and it comes along
      // (a tap still squishes). A generous invisible target round it, and it wins over the straw.
      poop.holdToPick = false;
      poop.pickPriority = true;
      const grab = new THREE.Mesh(new THREE.SphereGeometry(cfg.grabRadius, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
      grab.userData.entity = poop;
      mesh.add(grab);
      this.nudgeables.add(poop);
    } else {
      sfx.splurt(0.6);
    }
    mesh.traverse((o) => (o.userData.entity = poop));
    this.pickables.push(mesh);
    this.foods.add(poop);
    this.poops = this.poops ?? new Set();
    this.poops.add(poop);
    sfx.plop(1 - quality);
  }

  // ---------------------------------------------------------------- flies

  /** A fly comes to a poop. */
  spawnFly(home) {
    const mesh = makeFly();
    mesh.scale.setScalar(tuning.flies.size); // big enough to see on a phone
    // a bigger, invisible target so a fingertip can hit it (in the fly's own scale)
    const target = new THREE.Mesh(new THREE.SphereGeometry(tuning.flies.tapRadius / tuning.flies.size, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    this.scene.add(mesh);
    const hp = home.body.translation();
    const fly = {
      name: 'fly',
      mesh,
      home,
      state: 'buzz', // buzz | scared | biting | dead
      taps: 0,
      pos: new THREE.Vector3(hp.x + (Math.random() - 0.5) * 1.5, 0.6, hp.z - 1.2), // arrives out of the dark
      vel: new THREE.Vector3(),
      phase: Math.random() * 10,
      timer: 0,
      biteIn: 1 + Math.random() * 2,
      pickPriority: true, // a fly by something bigger: the finger means the fly
      onTap: () => {
        fly.taps++;
        // swatted: once is enough while it's biting (busy), twice otherwise
        if (fly.taps >= 2 || fly.state === 'biting') return this.killFly(fly);
        fly.state = 'scared';
        fly.timer = tuning.flies.scaredSec;
        const away = fly.pos.clone().sub(new THREE.Vector3(0, fly.pos.y, 0)).setY(0).normalize();
        fly.vel.copy(away.multiplyScalar(tuning.flies.maxSpeed)).setY(0.5);
        sfx.zip();
      },
    };
    home.flies++;
    target.userData.entity = fly;
    this.pickables.push(target);
    fly.target = target;
    this.flies = this.flies ?? [];
    this.flies.push(fly);
  }

  /** Snatched (by the frog): gone, no body left behind (its mesh is the snatcher's to carry off). */
  removeFly(fly) {
    fly.state = 'dead';
    if (fly.home) fly.home.flies--;
    this.pickables = this.pickables.filter((x) => x !== fly.target);
    this.flies = this.flies.filter((f) => f !== fly);
  }

  /** A second tap: the fly drops dead, and can be eaten. */
  killFly(fly) {
    sfx.swat();
    sfx.buzz(10);
    fly.state = 'dead';
    if (fly.home) fly.home.flies--;
    this.pickables = this.pickables.filter((x) => x !== fly.target);
    this.flies = this.flies.filter((f) => f !== fly);
    // a little dead body: food
    const p = fly.pos;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setLinearDamping(1));
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.01).setDensity(300).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND)),
      body,
    );
    fly.mesh.userData.wings.forEach((w) => (w.rotation.z = 0.6));
    fly.mesh.rotation.set(Math.PI, 0, 0); // legs up
    const dead = {
      name: 'dead fly',
      body,
      mesh: fly.mesh,
      food: { kind: 'fly', amount: 1 },
      onTap: () => sfx.swat(),
      onPick: () => {},
    };
    this.holdable(dead, 0.12);
    fly.target.userData.entity = dead;
    this.pickables.push(fly.target);
    this.synced.push({ body, object: fly.mesh });
    this.foods.add(dead);
    return dead;
  }

  updateFlies(dt, gameDt) {
    const flies = this.flies ?? [];
    const cfg = tuning.flies;
    const b = this.beest;
    const beestOk = b && !['dead', 'taken'].includes(b.state);
    const swarm = flies.length >= cfg.tooMany || (beestOk && b.dirt >= cfg.dirtyBeestDraws);
    let biters = 0;
    for (const fly of flies) {
      fly.phase += dt;
      // where it wants to be
      let goal;
      if (fly.state === 'scared') {
        fly.timer -= dt;
        if (fly.timer <= 0) fly.state = 'buzz';
      }
      if (fly.state !== 'scared') {
        fly.state = swarm && beestOk && biters < cfg.maxBiters ? 'biting' : 'buzz';
        if (fly.state === 'biting') biters++;
        if (fly.state === 'biting') {
          goal = b.mesh.position.clone().add(new THREE.Vector3(Math.sin(fly.phase * 3) * 0.08, 0.14 + Math.sin(fly.phase * 5) * 0.04, Math.cos(fly.phase * 3.4) * 0.07));
        } else if (fly.home && !fly.home.gone) {
          const hp = fly.home.mesh.position;
          goal = new THREE.Vector3(hp.x + Math.sin(fly.phase * 2.3) * 0.09, hp.y + 0.07 + Math.sin(fly.phase * 3.1) * 0.04, hp.z + Math.cos(fly.phase * 1.9) * 0.08);
        } else {
          // nothing to sit on: drift off into the dark
          goal = fly.pos.clone().add(new THREE.Vector3(0, 0.2, -1));
          if (fly.pos.length() > 4) fly.gone = true;
        }
        const steer = goal.sub(fly.pos).multiplyScalar(cfg.steer);
        fly.vel.lerp(steer, Math.min(1, dt * 3));
      }
      // jittery flight
      fly.vel.x += (Math.random() - 0.5) * cfg.jitter * dt * 10;
      fly.vel.z += (Math.random() - 0.5) * cfg.jitter * dt * 10;
      fly.vel.clampLength(0, cfg.maxSpeed);
      fly.pos.addScaledVector(fly.vel, dt);
      fly.pos.y = Math.max(this.groundHeight(fly.pos.x, fly.pos.z) + 0.02, fly.pos.y);
      fly.mesh.position.copy(fly.pos);
      fly.mesh.rotation.y = Math.atan2(-fly.vel.z, fly.vel.x);
      for (const [i, w] of fly.mesh.userData.wings.entries()) w.rotation.y = Math.sin(fly.phase * 90 + i) * 0.8;
      // biting
      if (fly.state === 'biting' && fly.pos.distanceTo(b.mesh.position) < 0.25) {
        fly.biteIn -= dt;
        if (fly.biteIn <= 0) {
          fly.biteIn = cfg.biteEverySec[0] + Math.random() * (cfg.biteEverySec[1] - cfg.biteEverySec[0]);
          b.bitten();
        }
      }
    }
    for (const fly of flies.filter((f) => f.gone)) {
      this.scene.remove(fly.mesh);
      this.pickables = this.pickables.filter((x) => x !== fly.target);
    }
    this.flies = flies.filter((f) => !f.gone);
    sfx.setFlyBuzz(this.flies.length, cfg.buzzVolume, cfg.buzzMax);
  }

  /** Apply recent nudges to loose bodies (called each frame). */
  updateNudged(dt) {
    const k = 1 - Math.pow(1 - 0.5, dt * 60);
    for (const ent of this.nudgeables) {
      if (!ent.push || this.time - ent.push.at > 0.1) continue;
      const lv = ent.body.linvel();
      const v = ent.push.v;
      ent.body.setLinvel({ x: lv.x + (v.x - lv.x) * k, y: lv.y, z: lv.z + (v.z - lv.z) * k }, true);
    }
  }

  /** Grow a flat decal from small to full size. */
  growDecal(mesh, perSec) {
    this.animations.push((dt) => {
      mesh.scale.setScalar(Math.min(1, mesh.scale.x + dt * perSec));
      return mesh.scale.x < 1;
    });
  }

  // ---------------------------------------------------------------- hatching

  /** Hatching begins: a little crack and a shake. */
  startHatch() {
    const egg = this.egg;
    egg.hatch = { step: 'crack', t: 0, taps: 0 };
    egg.lastRubAt = -Infinity;
    sfx.crack(0.45);
    egg.sloshUntil = this.time + 0.6;
    const cracked = crackedEggMaterial();
    cracked.color.copy(egg.mesh.material.color);
    cracked.emissive.setRGB(0, 0, 0);
    egg.mesh.material = cracked;
  }

  updateHatch(dt) {
    const h = tuning.hatch;
    const egg = this.egg;
    const hatch = egg.hatch;
    hatch.t += dt;
    if (hatch.step === 'crack' && hatch.t >= h.pauseSec) {
      hatch.step = 'holed';
      hatch.t = 0;
      this.breakHole();
    } else if (hatch.step === 'holed') {
      // something inside, glinting and twitching
      const glint = hatch.hole?.userData.glint;
      if (glint) glint.visible = Math.sin(this.time * 3.1) > -0.6;
      if (Math.random() < dt * 0.8) {
        egg.sloshUntil = this.time + 0.25;
        sfx.knock(0.12);
      }
      if (hatch.t >= h.selfOpenSec) this.openEgg();
    }
  }

  /** A second crack, and a piece of shell falls off the top, leaving a hole. */
  breakHole() {
    const egg = this.egg;
    sfx.crack(1);
    egg.sloshUntil = this.time + 0.7;
    // Find the top of the egg in its own frame, and put the hole there.
    const q = new THREE.Quaternion().copy(egg.mesh.quaternion);
    const d = new THREE.Vector3(0, 1, 0).applyQuaternion(q.invert());
    const k = 1 / Math.sqrt((d.x / 0.17) ** 2 + (d.y / 0.12) ** 2 + (d.z / 0.12) ** 2);
    const hole = makeEggHole();
    hole.position.copy(d).multiplyScalar(k * 1.02);
    hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    egg.mesh.add(hole);
    egg.hatch.hole = hole;
    const p = egg.body.translation();
    this.spawnShards(new THREE.Vector3(p.x, p.y + 0.08, p.z), 1, null, 2);
  }

  /** A tap on the hatching egg. */
  hatchTap() {
    const egg = this.egg;
    const hatch = egg.hatch;
    egg.sloshUntil = this.time + 0.3;
    if (hatch.step !== 'holed') {
      sfx.knock(0.3);
      return;
    }
    hatch.taps++;
    sfx.crack(0.6 + 0.2 * hatch.taps);
    sfx.buzz(15);
    if (hatch.taps >= tuning.hatch.tapsToOpen) this.openEgg();
  }

  /** The shell falls away and the beest is free. */
  openEgg() {
    const egg = this.egg;
    if (egg.gone) return;
    egg.hatch = null;
    egg.sim.phase = 'hatched';
    const at = this.removeEgg();
    sfx.crack(1.3);
    this.spawnShards(at, 7);
    this.traits = this.forcedTraits ?? traitsFromEgg(egg.sim);
    if (this.traits.stillborn) this.stillbirth(at, this.traits);
    else this.spawnBeest(at, this.traits);
    this.events.dispatchEvent({ type: 'hatched' });
  }

  /** Straight to a hatched beest (debug jump), with the given traits or a healthy one. */
  /**
   * Bruegel's bargain made (5.6f: the player sat for his portrait): the skeletons are taught
   * order: they build the beest its offering altar and keep it stocked, the naked folk too
   * (offering.js), and wear wide hats at their work.
   */
  teachOrder() {
    this.taught = true;
  }

  hatchAtOnce(traits) {
    const egg = this.egg;
    egg.sim.phase = 'hatched';
    const at = this.removeEgg();
    this.traits = traits;
    if (traits.stillborn) return this.stillbirth(at, traits);
    this.spawnBeest(at, traits);
    if (this.beest.state === 'wobble') this.beest.state = 'idle';
  }

  /**
   * The beest, newly hatched. Its look and behaviour come from its traits (5.4):
   * it trembles, then hops and pecks about the nest; how often and how well
   * depends on vigour, mania, wit, symmetry and balance. A tap startles it, a rub
   * makes it lean in. Hunger, feeding and the rest come later.
   */
  spawnBeest(at, traits) {
    const cfg = tuning.beest;
    const t = { ...traits }; // its own copy: bad food changes it
    this.traits = t;
    const belly = new Belly(t);
    const food = tuning.food;
    const mesh = makeBeest();
    mesh.rotation.order = 'YXZ'; // turn first, then roll onto its side about its own length
    const look = shapeBeest(mesh, t, Math.floor(Math.random() * 1e6));
    this.scene.add(mesh);
    const parts = mesh.userData;
    const pos = new THREE.Vector3(at.x, this.nestHeight(at.x, at.z), at.z);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z));
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.06 * cfg.size).setTranslation(0, 0.09 * cfg.size, 0).setCollisionGroups(groups(G_LOOSE, G_LOOSE)),
      body,
    );
    const rand = (range) => range[0] + Math.random() * (range[1] - range[0]);
    // How lively it is: manic beests are quick and restless, sickly ones slow.
    const pace = (0.55 + 0.45 * t.vigour) * (1 + 1.3 * t.mania);
    // Where it can go: inside the walls, except on sides whose wall has fallen.
    const lim = { x: BOX.w / 2 - BOX.wall - 0.09, z: BOX.d / 2 - BOX.wall - 0.08 };
    const far = 2.6;
    const bounds = () => {
      const open = this.openSides;
      return {
        xMin: open.left ? -far : -lim.x,
        xMax: open.right ? far : lim.x,
        zMin: open.back ? -far : -lim.z,
        zMax: open.front ? far : lim.z,
      };
    };
    const clampTo = (v) => {
      const b = bounds();
      const c = v.clone();
      c.x = Math.max(b.xMin, Math.min(b.xMax, c.x));
      c.z = Math.max(b.zMin, Math.min(b.zMax, c.z));
      // out past the box, it can't be beside the box's ends without a fallen wall there
      return c;
    };
    const dark = tuning.dark;

    const beest = {
      name: 'beest',
      body,
      mesh,
      traits: t,
      state: t.weak ? 'weak' : 'wobble', // wobble | idle | fallen | weak | dead
      t: 0,
      heading: (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.8, // side-on, beak showing
      pos,
      hop: null,
      hopIn: cfg.wobbleSec + rand(cfg.hopEverySec) / pace,
      blinkIn: 1.5,
      blinking: 0,
      peck: 0,
      pecks: 0, // pecks left in a run of them
      lean: 0,
      temper: 0, // -1 content and docile … +1 cross and fierce (5.5, handling it)
      startle: 0,
      squash: 0,
      fallen: 0,
      fallSide: 1,
      coughIn: t.sickly ? rand(cfg.coughEverySec) : Infinity,
      jerk: 0,
      lookAt: 0, // clever beests look up at the player
      dieAt: t.weak ? cfg.weakDieSec : Infinity,
      darkness: 0, // seconds spent in the dark, eased back down in the light
      hands: null,
      taken: null,
      belly,
      eating: null, // { t, kind, chews } while chewing
      whimperIn: 2,
      whimper: 0, // beak open in a whimper
      refuse: 0, // head turned away from food it doesn't want
      lastRefuse: -Infinity,
      gurgleIn: 3,
      gurgle: 0,
      poopsDue: [], // qualities of digested meals waiting to come out
      squat: 0,
      /** The tip of its beak, in the world. */
      mouth: () => parts.beak.getWorldPosition(new THREE.Vector3()),
      /**
       * Food close to the beak. It's fed up close now (the close-up): out here it only snatches
       * food once it's very hungry, and only what it'll eat (see diet); held out to it otherwise,
       * it gapes and cheeps for it (begging), or, full or picky, turns its beak away.
       */
      checkFood: () => {
        if (beest.eating || beest.hop || beest.tended || !['idle', 'wobble', 'fallen'].includes(beest.state)) return;
        const m = beest.mouth();
        for (const f of this.foods) {
          if (f.gone) continue;
          const p = f.body.translation();
          if (m.distanceTo(new THREE.Vector3(p.x, p.y, p.z)) > food.reach) continue;
          const v = beest.verdict(f.food.kind);
          if (beest.veryHungry() && (v === 'eat' || v === 'relish')) return beest.eat(f);
          if (f.held && v === 'relish' && (groupOf(f.food.kind) === 'treat' || f.food.kind === 'wafer')) {
            beest.relishing = true;
            return beest.eat(f); // a treat (or a holy wafer) held out to it: taken at once, hungry or not
          }
          if (f.held && this.time - beest.lastRefuse > 1.5 && v !== 'eat' && v !== 'relish') {
            beest.lastRefuse = this.time;
            beest.decline(v);
          }
          return;
        }
      },
      /** Will it eat this thing now (full, picky or sick, no)? */
      takes: (f) => ['eat', 'relish'].includes(beest.verdict(f.food?.kind)),
      /** Very hungry: it'll go after food lying about by itself (see diet.forageAfter). */
      /** A bout of gaping for food, like a nestling (amp 1; tired, less). */
      gapeFor: (amp = 1) => {
        beest.gaping = tuning.hunger.gapeSec;
        beest.gapeAmp = amp;
      },
      veryHungry: () => belly.hungry && belly.hungrySec >= belly.starveSec * tuning.diet.forageAfter,
      /**
       * Would it eat this, now? 'eat', 'relish' (its favourite), or why not: 'full', 'picky'
       * (it has grown picky about this kind of food), 'sick' (poisoned: only medicine).
       */
      verdict: (kind) => {
        if (kind === 'healcap') return 'eat'; // medicine it takes whatever
        if (this.closeup?.active && this.heart?.wary()) return 'wary'; // (it doesn't trust your hand: heart.js)
        if (kind === 'page' && beest.poison <= 0) return 'eat'; // a page: any beest eats one, full or picky (5.7b)
        if (kind === 'wafer' && beest.poison <= 0) return 'relish'; // a holy wafer: any beest, gladly (5.7b, the wares)
        if (kind === 'toadstool' && (t.shrewd ?? 0) >= tuning.book.wiseToToadstools) return 'picky'; // (shrewd, it can tell one)
        if (beest.poison > 0) return 'sick';
        if (groupOf(kind) === 'treat') return 'relish'; // red fruit: a treat, picky, devoted or full (5.5)
        if (!belly.wantsFood) return 'full';
        if (this.feeding?.loves(kind)) return 'relish'; // its own favourite (5.5c, feeding.js)
        const d = pickiness(belly.eaten);
        const g = groupOf(kind);
        const desperate = belly.hungrySec >= belly.starveSec * tuning.diet.desperateAt;
        if (d.refuses.has(g) && !desperate) return 'picky';
        if (d.favourite && g === d.favourite) return 'relish';
        return 'eat';
      },
      /**
       * Turned down: full (beak shut, a shake of the head, a closed-mouthed "mm-mm"), picky (a
       * sniff, a recoil, a spit) or sick (a weak shake and a gurgle).
       */
      decline: (why, ent = null) => {
        beest.refuse = 1;
        if (why === 'picky') {
          // a sniff, a recoil, and it spits (what's at its beak pushed off)
          beest.jerk = 0.6;
          sfx.sniff(0.6);
          this.afterDelay(0.25, () => sfx.spurn());
          this.afterDelay(0.3, () => {
            beest.snapJaw = 1;
            if (ent?.body && !ent.gone) {
              const p = ent.body.translation();
              const away = new THREE.Vector3(p.x - pos.x, 0, p.z - pos.z).setLength(0.5);
              ent.body.setLinvel({ x: away.x, y: 0.6, z: away.z }, true);
            }
          });
        } else if (why === 'wary') {
          // it doesn't trust your hand: it shrinks back from it, hissing
          beest.startle = 1;
          beest.cower = 1;
          sfx.hiss();
          this.afterDelay(0.8, () => (beest.cower = 0));
        } else if (why === 'sick') {
          beest.jerk = 0.3;
          beest.noShake = 0.6;
          sfx.gurgle(0.6);
        } else {
          // full: it pats its belly (a jiggle, two soft pats), and shakes its head, "mm-mm"
          beest.noShake = 1;
          beest.gurgle = 1;
          sfx.thud(0.12);
          this.afterDelay(0.22, () => sfx.thud(0.12));
          this.afterDelay(0.4, () => sfx.refuseFood());
        }
      },
      /** A bead of blood on the fingertip touched to it: it licks it off (or won't: see decline). */
      offerBlood: () => {
        const v = beest.verdict('blood');
        if (v !== 'eat' && v !== 'relish') return beest.decline(v);
        this.fingerBlood = false;
        beest.lookAt = 1.2;
        beest.lick = 1;
        beest.peck = 0.6;
        belly.eat('blood', tuning.blood.fingerAmount);
        this.tally.fingerBlood++;
        beest.eating = { t: 0, kind: 'blood', chews: 0, lap: true };
        sfx.slurp();
        sfx.buzz(8);
        if (v === 'relish') {
          beest.squash = 1;
          this.afterDelay(0.5, () => beest.state !== 'dead' && sfx.chirp(0.7));
        }
      },
      noShake: 0, // a shake of the head (1 … 0): no
      eat: (f) => {
        const kind = f.food.kind;
        const amount = f.food.amount;
        // something big (an apple) is eaten a bite at a time: it stays where it is, smaller
        if (f.bite?.()) {
          belly.eat(kind, amount, false);
          const p = f.body.translation();
          beest.heading = Math.atan2(-(p.z - pos.z), p.x - pos.x);
          beest.eating = { t: 0, kind, chews: 0 };
          beest.peck = 1;
          sfx.crunch(0.35);
          sfx.chew(kind);
          return;
        }
        // what it eats is gone: drawn into its beak, shrinking, as it gulps it down
        const m = f.mesh;
        const from = m.getWorldPosition(new THREE.Vector3());
        const q = m.getWorldQuaternion(new THREE.Quaternion());
        const s0 = m.getWorldScale(new THREE.Vector3());
        this.removeLoose(f);
        if (f.onEaten) {
          // a pool of blood is lapped up where it lies, head down
          f.onEaten();
          belly.eat(kind, amount);
          beest.eating = { t: 0, kind, chews: 0, lap: true };
          beest.heading = Math.atan2(-(from.z - pos.z), from.x - pos.x);
          sfx.slurp();
          return;
        }
        this.scene.add(m);
        m.position.copy(from);
        m.quaternion.copy(q);
        let k = 0;
        this.animations.push((dt) => {
          k = Math.min(1, k + dt / 0.3);
          m.position.lerpVectors(from, beest.mouth(), k);
          m.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - k));
          if (k < 1) return true;
          m.removeFromParent();
          return false;
        });
        belly.eat(kind, amount, kind !== 'healcap'); // (medicine is no meal)
        if (this.closeup?.active) this.heart?.fedByHand(); // (from your hand: trust)
        this.feeding?.ate(kind); // (its favourite: a dance of joy)
        beest.eating = { t: 0, kind, chews: 0 };
        beest.peck = 1;
        if (kind === 'poop') beest.jerk = 0.6;
        sfx.chew(kind);
        f.afterEaten?.();
        beest.afterFood(kind);
      },
      /** What a food does besides fill it: a toadstool poisons it, a healcap treats it, a sword clanks. */
      afterFood: (kind) => {
        if (kind === 'toadstool') {
          beest.poison += tuning.poison.perToadstool;
          beest.retchIn = 2;
          beest.refreshSkin();
          this.afterDelay(1.5, () => beest.state !== 'dead' && sfx.gurgle(1));
        } else if (kind === 'healcap') beest.treat();
        else if (kind === 'sword') {
          sfx.tink(1);
          this.afterDelay(0.3, () => sfx.knock(0.6));
          beest.jerk = 0.5;
        }
        if (beest.relishing) {
          beest.squash = 1;
          this.afterDelay(0.4, () => beest.state !== 'dead' && sfx.chirp(0.7));
        }
        beest.relishing = false;
      },
      /** Medicine: the poison's gone, wounds close, the gut settles. */
      treat: () => {
        const c = tuning.healcap;
        beest.poison = Math.max(0, beest.poison - c.cures);
        beest.poisonDeadly = 0;
        beest.injury = Math.max(0, beest.injury - c.heals);
        belly.gut = Math.min(1, belly.gut + c.gut);
        t.vigour = Math.min(1, t.vigour + c.vigour);
        beest.refreshSkin();
        sfx.shimmer(0.5);
        this.afterDelay(0.6, () => beest.state !== 'dead' && sfx.contentPurr(1));
      },
      /** Poisoned: it sickens, retches, won't eat, turns green; badly poisoned, it dies unless treated. */
      updatePoison: (dt, gameDt) => {
        if (beest.poison <= 0) {
          beest.poisonDeadly = 0;
          return;
        }
        const c = tuning.poison;
        const was = beest.poison;
        beest.poison = Math.max(0, beest.poison - gameDt / c.lastsSec);
        t.vigour = Math.max(0.1, t.vigour - c.vigourPerSec * gameDt);
        beest.retchIn -= dt;
        if (beest.retchIn <= 0) {
          beest.retchIn = c.retchEverySec[0] + Math.random() * (c.retchEverySec[1] - c.retchEverySec[0]);
          beest.jerk = 1;
          beest.squash = 0.5;
          sfx.cough(0.9);
          this.afterDelay(0.2, () => sfx.gurgle(0.8));
        }
        if (Math.floor(was * 10) !== Math.floor(beest.poison * 10)) beest.refreshSkin();
        // poisoned past deadlyAt it's doomed: it dies deadlySec after, unless it's given medicine
        if (beest.poison >= c.deadlyAt || beest.poisonDeadly > 0) {
          beest.poisonDeadly += gameDt;
          if (beest.poisonDeadly >= c.deadlySec) beest.die('poisoned');
        }
      },
      poison: 0, // 0 well … poisoned (a toadstool is tuning.poison.perToadstool)
      poisonDeadly: 0, // game time since it was poisoned past poison.deadlyAt (it dies at poison.deadlySec)
      retchIn: 0,
      tended: false, // up close (the close-up): it stays put and lets you see to it
      /** Stew: it grows; grown enough, it takes the kettle for a hat. */
      growOnStew: () => {
        const cfg = tuning.kettle;
        beest.growth = Math.min(cfg.maxGrowth, (beest.growth ?? 0) + cfg.growPerStew);
        beest.squash = 1;
        sfx.bellow();
        if (beest.growth >= cfg.hatAtGrowth && !beest.hat) {
          const kettle = (this.wares ?? []).find((w) => w.kind === 'kettle' && !w.gone);
          if (!kettle) return;
          this.removeLoose(kettle);
          this.wares = this.wares.filter((w) => w !== kettle);
          // upside down on its head, like a helmet
          const hat = makeKettle();
          hat.scale.setScalar(0.62);
          hat.rotation.x = Math.PI;
          hat.position.set(-0.004, 0.065, 0);
          parts.skull.add(hat);
          beest.hat = hat;
          sfx.knock(1);
          sfx.tink(0.8);
        }
      },
      /** The rat eaten: mammal traits (more of them, a second time). */
      becomeMammal: () => {
        const more = (t.mammal ?? 0) > 0;
        t.mammal = Math.min(1, (t.mammal ?? 0) + tuning.pet.mammalPerRat);
        addMammalTraits(mesh, more, Math.floor(Math.random() * 1e6));
        beest.startle = 1;
        sfx.squeak();
      },
      /**
       * An egg eaten (the altar's: 5.6, its focus): more of a reptile each time. The first gives it
       * reptile traits (as a lizard does); each after, more scales and a greener, duller skin.
       */
      eatEgg: () => {
        beest.eggsEaten = (beest.eggsEaten ?? 0) + 1;
        if (!t.reptile) return beest.becomeReptile();
        if (beest.eggsEaten > tuning.laidEgg.reptileMost) return;
        addReptileScales(mesh, Math.floor(Math.random() * 1e6), beest.eggsEaten / tuning.laidEgg.reptileMost);
        sfx.hiss();
      },
      /** A lizard eaten: reptile traits. */
      becomeReptile: () => {
        if (t.reptile) return;
        t.reptile = true;
        addReptileTraits(mesh, Math.floor(Math.random() * 1e6));
        sfx.hiss();
        beest.startle = 1;
      },
      /** Into a hole: down into the abyss. */
      fallIntoAbyss: (at) => {
        beest.abyss = { at: at.clone(), t: 0, y: pos.y };
        beest.hop = null;
        sfx.squawk(1.3);
        this.afterDelay(0.4, () => sfx.deathCry());
        beest.die('fell into the abyss');
      },
      /** Where it can go: inside the walls, except on sides whose wall has fallen. */
      bounds: () => bounds(),
      /** The nearest food lying about, if it's close enough to go after. */
      nearestFood: () => {
        let best = null;
        let bestD = food.seekRange * (beest.evolved3 ? tuning.provision.seekTimes : 1); // (grown, it ranges further)
        for (const f of this.foods) {
          if (f.gone || f.held || f.onMetal || f.stolenBy) continue; // (not out of a thief's hands)
          const v = beest.verdict(f.food.kind);
          if (v !== 'eat' && v !== 'relish') continue;
          const p = f.body.translation();
          const d = Math.hypot(p.x - pos.x, p.z - pos.z);
          if (d < bestD) {
            best = f;
            bestD = d;
          }
        }
        return best;
      },
      lick: 0,
      grabbedBy: new Set(), // skeletons holding it
      injury: 0,
      scratches: 0,
      /** A skeleton yanks at it: injury, a scratch, a little sicklier. */
      yanked: (sk) => {
        const c = tuning.skeleton;
        // (a swordsman cuts deeper)
        const cut = sk?.sword ? tuning.sword.cutInjury : 0;
        beest.injury = Math.min(0.9, beest.injury + c.yankInjury + cut); // one skeleton alone can't kill it
        if (cut) sfx.swish();
        t.vigour = Math.max(0.1, t.vigour - c.yankInjury * 0.15);
        beest.jerk = 1;
        sfx.squawk(1.1);
        if (beest.scratches < 12) {
          beest.scratches++;
          const scratch = makeWelt();
          scratch.material = scratch.material.clone();
          scratch.material.color.setHex(0x7a1010);
          scratch.scale.set(1.8, 0.4, 0.5);
          const d = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).normalize();
          scratch.position.copy(d.multiplyScalar(0.055));
          scratch.lookAt(d.multiplyScalar(2));
          parts.torso.add(scratch);
          (beest.scratchMeshes ??= []).push(scratch);
        }
        beest.refreshSkin();
      },
      welts: 0,
      dirt: 0,
      /** A fly bite: a welt rises, and it gets a little sicklier. */
      bitten: () => {
        const f = tuning.flies;
        sfx.yelp();
        beest.jerk = 0.7;
        t.vigour = Math.max(0.1, t.vigour - f.vigourPerBite);
        belly.gut = Math.max(0, belly.gut - f.gutPerBite);
        if (beest.welts < f.maxWelts) {
          beest.welts++;
          const welt = makeWelt();
          const d = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize();
          welt.position.copy(d.multiplyScalar(0.055));
          parts.torso.add(welt);
        }
        beest.refreshSkin();
      },
      /**
       * At the mirror, it doesn't only stare: it poses. Every few seconds, another: gazing (head
       * tilting), turning this way and that to see its profile, fluffing itself up, preening (and
       * preening dirt off itself), striking a pose (a wing lifted, chest out, head high). Dirty
       * and vain, it first sulks at what it sees, turning away, and then preens. Returns how far
       * to turn from facing the glass.
       */
      preen: (gameDt) => {
        const c = tuning.mirror;
        const vanity = t.vanity ?? 0;
        let v = beest.vain;
        if (!v || v.t >= v.for) {
          const was = v?.kind;
          let kind;
          if (beest.dirt > c.sulkDirt && vanity > 0.1 && was !== 'sulk' && was !== 'preen') kind = 'sulk';
          else if (was === 'sulk' || beest.dirt > 0.05) kind = 'preen';
          else {
            // the vainer it is, the more it poses
            const kinds = ['gaze', 'turn', 'fluff', 'preen', 'pose'];
            const weights = [1.2 - vanity, 0.5 + vanity, 0.3 + vanity, 0.5, 0.2 + 1.5 * vanity];
            let r = Math.random() * weights.reduce((a, b) => a + b, 0);
            kind = kinds.find((_, i) => (r -= weights[i]) < 0) ?? 'gaze';
          }
          v = beest.vain = { kind, t: 0, for: rand(c.poseSec), side: Math.random() < 0.5 ? -1 : 1 };
          if (kind === 'fluff') sfx.chirp(0.5);
          if (kind === 'pose') sfx.chirp(0.7);
          if (kind === 'sulk') sfx.peep(0.3);
        }
        v.t += gameDt;
        if (v.kind === 'sulk') beest.temper = Math.min(1, beest.temper + c.sulkCrosses * gameDt);
        if (v.kind === 'preen' && beest.dirt > 0) {
          // pecking the muck off itself, spot by spot
          for (let n = beest.cleanBy(c.preenCleans * gameDt); n > 0; n--) sfx.peck?.(0.3);
        }
        const k = Math.min(1, v.t / 0.6);
        if (v.kind === 'turn') return 0.7 * Math.sin(v.t * 1.3) * v.side; // (this way, that way: its profile)
        if (v.kind === 'sulk') return 2.2 * v.side * k; // (turned away from it)
        if (v.kind === 'pose') return 0.35 * v.side * k; // (three-quarters on)
        return 0;
      },
      /** Vain enough, and nothing better to do: it hops off to the mirror, to look at itself. */
      vainHop: () => {
        const c = tuning.mirror;
        const vanity = t.vanity ?? 0;
        const mir = this.light.mirror;
        if (vanity < c.seekFrom || belly.hungry || !mir || mir.hiddenNow || mir.gone || mir.held) return false;
        if (Math.random() > vanity * c.seekChance) return false;
        const q = mir.body.translation();
        const dir = new THREE.Vector3(q.x - pos.x, 0, q.z - pos.z);
        if (dir.length() < c.stareReach * 0.8 || Math.hypot(q.x, q.z) > this.lightRadius + 0.3) return false;
        beest.startHop(pos.clone().add(dir.clampLength(0, Math.min(0.2, dir.length() - c.stareReach * 0.6))));
        return true;
      },
      /** Toppled into runny poop: dirty, and less well. */
      rollInMess: () => {
        const c = tuning.dirt;
        beest.dirt = Math.min(1, beest.dirt + c.perRoll);
        t.vigour = Math.max(0.1, t.vigour - c.vigourPerRoll);
        belly.gut = Math.max(0, belly.gut - c.gutPerRoll);
        beest.state = 'fallen';
        beest.fallen = 1.4;
        beest.fallSide = Math.random() < 0.5 ? -1 : 1;
        sfx.splurt(0.9);
        sfx.squawk(0.6);
        beest.spotDirt();
      },
      /** Spots of muck on it, as many as its dirt (a tenth each). */
      spotDirt: () => {
        const spots = Math.round(beest.dirt * 10) - beest.dirtSpots;
        for (let i = 0; i < spots; i++) {
          const spot = makeDirtSpot(Math.floor(Math.random() * 1e6));
          const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
          spot.position.copy(d.multiplyScalar(0.054));
          spot.lookAt(d.multiplyScalar(2));
          spot.userData.dirtSpot = true;
          parts.torso.add(spot);
          beest.dirtSpots++;
        }
        beest.refreshSkin();
      },
      /** (Debug) Muddied all over, as by a roll in runny poop, without the fall. */
      muddy: () => {
        beest.dirt = Math.min(1, beest.dirt + tuning.dirt.perRoll * 2);
        beest.spotDirt();
      },
      dirtSpots: 0,
      /** Some of the dirt off it (preening, or washed with the sponge). Returns the spots that came off. */
      cleanBy: (amount) => {
        beest.dirt = Math.max(0, beest.dirt - amount);
        let n = 0;
        while (beest.dirtSpots > Math.round(beest.dirt * 10)) {
          const spot = parts.torso.children.findLast((o) => o.userData.dirtSpot);
          if (!spot) break;
          spot.removeFromParent();
          beest.dirtSpots--;
          n++;
        }
        return n;
      },
      /** Skin colour follows vigour (sicklier is greener) as it changes after hatching. */
      refreshSkin: () => {
        shapeBeestSkin(mesh, t, beest.poison);
      },
      /**
       * A shiny beetle eaten (5.2): its colour changes, at random, somewhere between the ends
       * (pure white, jet, aquarium blue, crimson), shimmering over into it. Nothing else changes.
       */
      recolour: () => {
        const from = { hue: t.hue ?? 0, lightness: t.lightness ?? 0 };
        let to;
        do to = { hue: Math.random() * 2 - 1, lightness: Math.random() * 2 - 1 };
        while (Math.hypot(to.hue - from.hue, to.lightness - from.lightness) < tuning.roach.recolourAtLeast);
        let k = 0;
        sfx.shimmer(0.5);
        this.animations.push((dt) => {
          k = Math.min(1, k + dt / tuning.roach.recolourSec);
          const e = k * k * (3 - 2 * k);
          t.hue = from.hue + (to.hue - from.hue) * e;
          t.lightness = from.lightness + (to.lightness - from.lightness) * e;
          beest.refreshSkin();
          if (Math.random() < dt * 12) {
            const p = beest.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.04 + Math.random() * 0.06, (Math.random() - 0.5) * 0.08));
            this.smoke.spawn({ pos: p, vel: new THREE.Vector3(0, 0.05, 0), life: 0.6, size: 0.008, colors: [new THREE.Color().setHSL(Math.random(), 0.8, 0.6), new THREE.Color(0xffffff)], opacity: 0.9 });
          }
          return k < 1;
        });
      },
      evolved: null, // its evolution, once it has happened
      changing: 0,
      /** Five meals in: it curls up, trembles, glows, and changes. */
      beginEvolution: () => {
        beest.state = 'evolving';
        beest.changing = 0;
        beest.hop = null;
        sfx.evolveDrone(tuning.evolve.changeSec);
        sfx.buzz(40);
      },
      finishEvolution: () => {
        if (beest.evolved3) return beest.finishFourthEvolution();
        if (beest.evolved2) return beest.finishThirdEvolution();
        if (beest.evolved) return beest.finishSecondEvolution();
        const evo = evolutionFrom(t, belly, { welts: beest.welts, dirt: beest.dirt, injury: beest.injury });
        const notes = evolveBeestModel(mesh, evo, Math.floor(Math.random() * 1e6));
        // roaches eaten: bug traits
        if (evo.bug) {
          addBugTraits(mesh, evo.bug, Math.floor(Math.random() * 1e6));
          beest.bugged = true;
        }
        // fish eaten: scales, fins, gills
        if (evo.fish) addFishTraits(mesh, evo.fish, Math.floor(Math.random() * 1e6));
        if (notes.eyeBulge) look.eyeScale = look.eyeScale.map((s) => s * notes.eyeBulge);
        beest.evolved = { ...evo, ...notes };
        t.form = evo.name;
        beest.state = 'idle';
        parts.skin.emissive?.setRGB(0, 0, 0);
        sfx.bellow();
        sfx.chime(0.5);
        const at = mesh.position.clone().add(new THREE.Vector3(0, 0.12, 0));
        for (let i = 0; i < 24; i++) {
          this.flames.spawn({
            pos: at.clone(),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.7, (Math.random() - 0.5) * 0.8),
            life: 0.8,
            size: 0.04,
            grow: -0.5,
            colors: evo.bloom ? [new THREE.Color(0xffd0e0), new THREE.Color(0xc06080)] : [new THREE.Color(0xfff0d0), new THREE.Color(0x806040)],
          });
        }
        if (notes.beakFell) this.dropBeak(beest);
        this.events.dispatchEvent({ type: 'evolved', form: evo.name });
      },
      /** Standing in the flames: it panics and flees; too long and it burns. */
      inFire: (dt, from) => {
        if (beest.ember || ['dead', 'taken', 'evolving'].includes(beest.state)) return;
        beest.scorch = (beest.scorch ?? 0) + dt;
        beest.scorchedAt = this.time;
        beest.startle = 1;
        if (Math.random() < dt * 3) sfx.squawk(1.1);
        if (!beest.hop && beest.state !== 'weak') {
          const away = pos.clone().sub(from).setY(0);
          if (away.lengthSq() < 1e-6) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
          beest.startHop(pos.clone().add(away.setLength(0.2)), 1.3, false);
        }
        if (beest.scorch < tuning.fire.burnBeestSec) return;
        if (t.fireproof) beest.becomeEmber();
        else {
          parts.skin.color.setRGB(0.12, 0.08, 0.06); // burnt
          beest.die('burned');
        }
      },
      /** Fireproof, it doesn't die in the flames: its skin cracks and glows like a coal. */
      becomeEmber: () => {
        const r = tuning.ember.belchEverySec;
        beest.ember = { belchIn: r[0] + Math.random() * (r[1] - r[0]), mat: new THREE.MeshBasicMaterial({ color: 0xff7a20 }) };
        beest.scorch = 0;
        parts.skin.color.setRGB(0.1, 0.075, 0.065); // charcoal
        parts.shin.color.setRGB(0.08, 0.06, 0.05);
        // glowing cracks across its hide, lying along the surface
        const up = new THREE.Vector3(0, 1, 0);
        const crack = (parent, n, rad, y0) => {
          for (let i = 0; i < n; i++) {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.025 + Math.random() * 0.035, 0.008, 0.009), beest.ember.mat);
            const a = Math.random() * Math.PI * 2;
            const v = y0 + Math.random() * 1.3;
            const normal = new THREE.Vector3(Math.cos(a) * Math.cos(v), Math.sin(v), Math.sin(a) * Math.cos(v));
            m.position.copy(normal).multiplyScalar(rad);
            m.quaternion.setFromUnitVectors(up, normal);
            m.rotateY(Math.random() * Math.PI);
            parent.add(m);
          }
        };
        crack(parts.torso, 24, 0.058, -0.6);
        crack(parts.skull, 8, 0.036, -0.4);
        sfx.crack(0.8);
        sfx.bellow?.();
        sfx.crackle(1, 0.3);
        sfx.buzz(60);
        const at = mesh.position.clone().add(new THREE.Vector3(0, 0.1, 0));
        for (let i = 0; i < 20; i++) {
          this.flames.spawn({
            pos: at.clone(),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.6, (Math.random() - 0.5) * 0.6),
            life: 0.7,
            size: 0.03,
            grow: -0.6,
            colors: [new THREE.Color(0xffd080), new THREE.Color(0xff4010)],
          });
        }
        t.form = t.form ? `ember-skinned ${t.form}` : 'ember-skinned';
        this.events.dispatchEvent({ type: 'ember' });
      },
      /** The heavenly choir: a ring of pale gold light floats over its head. */
      giveHalo: () => {
        if (beest.halo) return;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.03, 0.004, 4, 16),
          new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.9 }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.set(-0.005, 0.06, 0);
        parts.skull.add(halo);
        beest.halo = halo;
      },
      /** Out goes the sticky tongue at prey: { live } a flying thing, { food } a dead one, or a flick. */
      shootTongue: (prey) => {
        const tg = beest.evolved?.tongue;
        if (!tg || beest.tongue) return;
        const to = prey.at();
        beest.heading = Math.atan2(-(to.z - pos.z), to.x - pos.x);
        beest.tongue = { prey, t: 0, caught: null, out: prey.flick ? 0.08 : 0.12, back: prey.flick ? 0.1 : 0.18 };
        tg.visible = true;
        sfx.tongue();
      },
      updateTongue: (dt) => {
        const tg = beest.evolved.tongue;
        const tt = beest.tongue;
        tt.t += dt;
        const { shaft, tip } = tg.userData;
        // where it's reaching: the prey, until caught; then it reels in
        const target = tt.caught ? null : tt.prey.at();
        if (target) tt.last = target.clone();
        mesh.updateMatrixWorld(true);
        const base = tg.parent.localToWorld(tg.position.clone());
        let k;
        if (tt.t < tt.out) k = tt.t / tt.out;
        else {
          if (tt.prey.onHit && !tt.hit) {
            tt.hit = true;
            tt.prey.onHit(); // a lash at a skeleton
          }
          if (!tt.caught && !tt.prey.flick) {
            // stuck to it
            const p = tt.prey;
            if (p.live && p.live.state !== 'dead' && p.live.state !== 'gone') tt.caught = p.live.kill ? p.live.kill() : this.killFly(p.live);
            else if (p.food && !p.food.gone && !p.food.held) tt.caught = p.food;
            if (tt.caught) {
              sfx.tongue(true);
              sfx.buzz(10);
            } else tt.caught = 'missed';
          }
          k = Math.max(0, 1 - (tt.t - tt.out) / tt.back);
        }
        // aim the tongue, in the head's own frame, at the target
        const local = tg.parent.worldToLocal(tt.last.clone()).sub(tg.position);
        const len = local.length();
        tg.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), local.normalize());
        shaft.scale.set(Math.max(0.001, len * k), 1, 1);
        tip.position.set(len * k, 0, 0);
        // the catch comes back stuck to the tip
        const c = tt.caught && tt.caught !== 'missed' ? tt.caught : null;
        if (c && !c.gone) {
          const at = base.clone().lerp(tt.last, k);
          c.body.setTranslation(at, true);
          c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
        if (tt.t >= tt.out + tt.back) {
          tg.visible = false;
          beest.tongue = null;
          beest.snapJaw = 1;
          if (c && !c.gone) {
            if (beest.takes(c)) beest.eat(c);
            else sfx.smack(); // not hungry: it spits it out where it is
          }
        }
      },
      /** Round two: the strongest thing in its life so far shapes it again, and it fights back. */
      finishSecondEvolution: () => {
        const evo2 = secondEvolutionFrom(t, belly, beest);
        if (beest.forcePath) Object.assign(evo2, { path: beest.forcePath, ...PATHS[beest.forcePath] });
        evo2.hasTongue = !!beest.evolved.tongue;
        const notes = evolveBeestModel2(mesh, evo2, Math.floor(Math.random() * 1e6));
        if ((belly.eaten.roach ?? 0) > 0 && !beest.bugged) {
          addBugTraits(mesh, Math.min(1, belly.eaten.roach * tuning.evolve.bugPerRoach), Math.floor(Math.random() * 1e6));
          beest.bugged = true;
          t.form = t.form ? `buggy ${t.form}` : 'buggy';
        }
        beest.evolved2 = { ...evo2, ...notes };
        if (notes.tongue) beest.evolved.tongue = notes.tongue; // shootTongue looks for it there
        t.form = `${evo2.name} (was ${t.form})`;
        beest.state = 'idle';
        parts.skin.emissive?.setRGB(0, 0, 0);
        sfx.bellow();
        sfx.chime(0.7);
        const at = mesh.position.clone().add(new THREE.Vector3(0, 0.15, 0));
        for (let i = 0; i < 30; i++) {
          this.flames.spawn({
            pos: at.clone(),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, Math.random() * 0.8, (Math.random() - 0.5) * 0.9),
            life: 0.9,
            size: 0.05,
            grow: -0.5,
            colors: [new THREE.Color(0xfff0d0), new THREE.Color(0x806040)],
          });
        }
        this.events.dispatchEvent({ type: 'evolved', form: evo2.name, round: 2 });
      },
      /**
       * Round three: the adult. Its family from the side the world's on, its personality from
       * what the world's been like; rounder, and (unless it's been neglected) composed.
       */
      finishThirdEvolution: () => {
        const evo3 = thirdEvolutionFrom(this.worldSummary(), t, belly, beest);
        if (beest.forcePersonality) evo3.personality = beest.forcePersonality;
        if (beest.forcePersonality) evo3.name = (evo3.neglected ? 'lumpen ' : '') + { royalty: 'monarch', nurturer: 'nurse', tyrant: 'tyrant' }[evo3.personality];
        const notes = evolveBeestModel3(mesh, evo3, Math.floor(Math.random() * 1e6));
        if (notes.eyeScale) look.eyeScale = look.eyeScale.map((s) => s * notes.eyeScale);
        if (evo3.neglected) look.eyeScale = look.eyeScale.map((s, i) => s * (i ? 0.8 : 1.3)); // lopsided
        else {
          // grown up: steadier, calmer, sharper
          t.balance = Math.max(t.balance, tuning.evolve.adultBalance);
          t.mania *= tuning.evolve.adultCalms;
          t.wit = Math.max(t.wit, tuning.evolve.adultWit);
        }
        beest.evolved3 = { ...evo3, ...notes };
        t.form = `${evo3.name} (was ${t.form})`;
        beest.state = 'idle';
        parts.skin.emissive?.setRGB(0, 0, 0);
        sfx.bellow();
        this.afterDelay(0.4, () => sfx.bellow());
        sfx.chime(0.9);
        const at = mesh.position.clone().add(new THREE.Vector3(0, 0.18, 0));
        for (let i = 0; i < 40; i++) {
          this.flames.spawn({
            pos: at.clone(),
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 0.9, (Math.random() - 0.5) * 1.1),
            life: 1,
            size: 0.05,
            grow: -0.5,
            colors: evo3.personality === 'tyrant' ? [new THREE.Color(0xff6040), new THREE.Color(0x400808)] : [new THREE.Color(0xfff4d0), new THREE.Color(0xc89040)],
          });
        }
        this.events.dispatchEvent({ type: 'evolved', form: evo3.name, round: 3 });
      },
      /**
       * Round four, the turn (5.7): upright, four-footed or an insect, and the Creator's aspects as
       * far as its grace goes.
       */
      finishFourthEvolution: () => {
        const x = {
          kettleHat: !!beest.hat,
          fealty: this.fealty?.value ?? 0,
          lights: this.braziers?.lightCount?.() ?? 0,
          holy: this.fountain?.holy ?? 0,
          blessed: this.adult?.blessed ?? 0,
          fingerBlood: this.tally.fingerBlood,
        };
        const evo4 = fourthEvolutionFrom(this.worldSummary(), t, belly, beest, x);
        const force = beest.forceFourth;
        if (force) {
          beest.forceFourth = null;
          if (force.plan) {
            evo4.plan = force.plan === 'scarab' || force.plan === 'moth' ? 'insect' : force.plan;
            evo4.insect = evo4.plan === 'insect' ? force.plan : null;
          }
          if (force.grace != null) {
            const g = tuning.grace;
            evo4.grace = force.grace;
            evo4.aspects = { stigmata: force.grace >= g.stigmata, robe: force.grace >= g.robe, blessing: force.grace >= g.blessing, face: force.grace >= g.face && evo4.plan === 'upright' };
          }
          const a = evo4.aspects;
          const planName = { upright: 'upright', beast: 'four-footed', limbs: 'sprouting', insect: evo4.insect }[evo4.plan];
          const word = a.face ? 'graced' : a.blessing ? 'blessing' : a.robe ? 'robed' : a.stigmata ? 'wounded' : '';
          evo4.name = [word, planName].filter(Boolean).join(' ');
        }
        const notes = evolveBeestModel4(mesh, evo4, Math.floor(Math.random() * 1e6), { wings: [...(beest.evolved?.wings ?? []), ...(beest.evolved2?.wings ?? [])] });
        if (notes.face) {
          // (a man's eyes, level and even, almond-shaped)
          look.eyeScale = look.eyeScale.map(() => 0.42);
          look.eyeOpen = look.eyeOpen.map(() => 0.26);
        }
        beest.evolved4 = { ...evo4, ...notes, atMeals: belly.meals };
        this.fourth.begin();
        t.form = `${evo4.name} (was ${t.form})`;
        beest.state = 'idle';
        parts.skin.emissive?.setRGB(0, 0, 0);
        sfx.bellow();
        this.afterDelay(0.5, () => sfx.bellow());
        if (evo4.aspects.blessing) sfx.choir?.(1.5);
        else sfx.chime(0.8);
        const at = mesh.position.clone().add(new THREE.Vector3(0, 0.2, 0));
        const colors = evo4.grace >= tuning.grace.robe ? [new THREE.Color(0xfff8e0), new THREE.Color(0xe0a0a8)] : evo4.plan === 'insect' ? [new THREE.Color(0x6080ff), new THREE.Color(0xd8a830)] : [new THREE.Color(0xff8050), new THREE.Color(0x402010)];
        for (let i = 0; i < 44; i++) {
          this.flames.spawn({
            pos: at.clone(),
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 0.9, (Math.random() - 0.5) * 1.1),
            life: 1,
            size: 0.05,
            grow: -0.5,
            colors,
          });
        }
        this.events.dispatchEvent({ type: 'evolved', form: evo4.name, round: 4 });
      },
      /** A little puff of something from its evolved form: ember, frost (breath), spore, stink. */
      puff: (kind) => {
        const m = kind === 'frost' ? beest.mouth() : mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.16, (Math.random() - 0.5) * 0.08));
        const look = {
          ember: { colors: [new THREE.Color(0xffc060), new THREE.Color(0xff3010)], size: 0.01, vel: 0.25, sys: this.flames },
          frost: { colors: [new THREE.Color(0xf0f8ff), new THREE.Color(0xa0c0e0)], size: 0.03, vel: 0.08, sys: this.smoke },
          spore: { colors: [new THREE.Color(0xf0e8b0), new THREE.Color(0xa09060)], size: 0.012, vel: 0.1, sys: this.smoke },
          stink: { colors: [new THREE.Color(0x8a8a40), new THREE.Color(0x4a4a20)], size: 0.04, vel: 0.12, sys: this.smoke },
        }[kind];
        look.sys.spawn({
          pos: m,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, look.vel, (Math.random() - 0.5) * 0.06),
          life: 1.2,
          size: look.size,
          grow: kind === 'ember' ? -0.8 : 1.2,
          colors: look.colors,
          opacity: 0.6,
        });
      },
      die: (how) => {
        if (beest.state === 'dead') return;
        beest.state = 'dead';
        this.diedAt ??= this.clock;
        this.deathHow = how;
        beest.eating = null;
        sfx.peep(0.4);
        this.afterDelay(2.5, () => this.events.dispatchEvent({ type: 'beestDead', how }));
      },
      onTap: () => {
        if (beest.state === 'dead') return sfx.squelch(0.3);
        // a second tap close on the first: up close to it (and the first wasn't a poke after all)
        if (!beest.tended && this.time - (beest.lastTapAt ?? -9) < tuning.closeup.doubleTapSec && beest.tapUndo) {
          beest.temper = beest.tapUndo.temper;
          this.tally.poked--;
          beest.tapUndo = null;
          beest.lastTapAt = -9;
          if (this.closeup.open()) return;
        }
        beest.lastTapAt = this.time;
        beest.tapUndo = { temper: beest.temper };
        this.tally.poked++;
        sfx.squawk(beest.state === 'weak' ? 0.3 : 1);
        sfx.buzz(10);
        beest.startle = 1;
        // poked: it doesn't like it, and it remembers
        const tc = tuning.temper;
        beest.temper = Math.min(1, beest.temper + tc.perPoke * (this.heart?.poked() ?? 1)); // (by its humour: heart.js)
        if (beest.temper > tc.huffAbove) {
          // cross enough to nip at the finger
          beest.peck = 1;
          beest.snapJaw = 1;
          sfx.snap();
          beest.huff();
        }
        if (beest.state === 'idle' || beest.state === 'wobble') {
          const away = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
          beest.startHop(pos.clone().addScaledVector(away, 0.07), 0.8);
        }
      },
      /**
       * A stroke along it: slow, it's petting (it leans into the finger, eyes half shut, and
       * purrs); a swift swipe knocks it flat.
       */
      onRollMove: (e) => {
        if (['dead', 'taken', 'evolving', 'held'].includes(beest.state) || beest.drop) return;
        const hc = tuning.handle;
        // gentle unless plainly not: only a stroke fast (swipePxPerSec) for a good stretch of it
        // (swipeMinPx) is a swipe that knocks it down; anything less is petting (or, out here, a look)
        const px = Math.hypot(e.dx, e.dy);
        if (e.speed >= hc.swipePxPerSec) beest.fastPx = (beest.fastPx ?? 0) + px;
        else beest.fastPx = Math.max(0, (beest.fastPx ?? 0) - px);
        if (beest.fastPx >= hc.swipeMinPx) {
          if (!beest.swatted) beest.swat(e);
          return;
        }
        if (beest.swatted) return; // (the rest of a swipe that's knocked it down)
        if (e.speed >= hc.swipePxPerSec) return; // (fast, but not yet far enough to be a swipe: nothing)
        // petting is up close (the close-up): out here a slow stroke only makes it look round
        if (!beest.tended) {
          beest.lookAt = Math.max(beest.lookAt, 0.6);
          return;
        }
        beest.pet(Math.hypot(e.dx, e.dy));
      },
      onRollEnd: () => {
        beest.swatted = false;
        beest.fastPx = 0;
      },
      onRubEnd: () => {
        beest.swatted = false;
        beest.fastPx = 0;
      },
      /** Petted: soothed by every bit of the stroke, and purring now and then as it goes. */
      pet: (px) => {
        const hc = tuning.handle;
        this.tally.petted += px;
        // (how it takes it: by its humour and its trust in you, heart.js)
        const took = this.heart?.petted(px) ?? 1;
        beest.temper = Math.max(-1, beest.temper - hc.soothePerPx * px * Math.min(1, took));
        beest.lean = Math.min(1, beest.lean + hc.leanPerPx * px * Math.min(1, took));
        beest.bliss = Math.min(1, (beest.bliss ?? 0) + hc.blissPerPx * px * took); // (it sways, happy)
        if (took <= 0.2) return;
        beest.pleased = 1;
        if (beest.state === 'weak') {
          if (Math.random() < 0.02) sfx.peep(0.4);
          return;
        }
        beest.purr = Math.max(beest.purr ?? 0, 0.8);
        if (this.time - (beest.lastPurr ?? -9) > hc.purrEverySec) {
          beest.lastPurr = this.time;
          sfx.contentPurr(0.9);
          if (Math.random() < 0.3) this.afterDelay(0.5, () => beest.state !== 'dead' && sfx.chirp(0.4));
        }
      },
      /** Swiped hard: bowled over onto its side, squawking, and cross about it. */
      swat: (e) => {
        const hc = tuning.handle;
        beest.swatted = true;
        sfx.squawk(1);
        sfx.thud?.(0.5);
        sfx.buzz(20);
        beest.temper = Math.min(1, beest.temper + hc.perSwat);
        this.heart?.swatted();
        if (beest.state === 'weak') return;
        beest.hop = null;
        beest.eating = null;
        // shoved a little along the swipe, falling away from it
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
        const fwd = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 2).setY(0).normalize();
        const dir = right.multiplyScalar(e.dx).add(fwd.multiplyScalar(e.dy));
        if (dir.lengthSq() > 0) {
          const next = clampTo(pos.clone().add(dir.setLength(hc.swatShove)));
          pos.x = next.x;
          pos.z = next.z;
        }
        beest.state = 'fallen';
        beest.fallen = rand(tuning.beest.fallSec) * hc.swatFallTimes;
        beest.fallSide = e.dx >= 0 ? 1 : -1;
        beest.startle = 1;
        this.dustPuff(pos.clone().add(new THREE.Vector3(0, 0.02, 0)), false, 4);
        sfx.rustle(0.8);
      },
      /** Press and hold to pick it up (not when it's dying, gone, or changing). */
      // (up close with a bleeding finger, a press and hold is the finger held out to it to lick)
      holdToPick: () => ['idle', 'wobble', 'fallen'].includes(beest.state) && !beest.abyss && !beest.drop && !(beest.tended && this.bleeding),
      // (up close it isn't picked up at all: a hand held on it rests there, petting it)
      canPickUp: () => !beest.tended,
      onDragStart: (e) => {
        if (!beest.holdToPick()) return;
        const hc = tuning.handle;
        beest.state = 'held';
        beest.hop = null;
        beest.eating = null;
        beest.swatted = false;
        beest.held = { target: pos.clone(), height: pos.y + hc.liftHeight, lift: hc.liftHeight };
        this.dragTarget(e.ndc, beest.held, pos);
        // whatever was clinging to it lets go
        for (const sk of [...beest.grabbedBy]) {
          this.horde?.release(sk);
          if (sk.state === 'grab') sk.state = 'walk';
        }
        sfx.squawk(beest.temper > 0 ? 0.8 : 0.35);
        beest.startle = Math.max(beest.startle, 0.5);
      },
      onDragMove: (e) => {
        if (!beest.held) return;
        this.dragTarget(e.ndc, beest.held, pos);
        beest.dragSpeed = Math.max(beest.dragSpeed ?? 0, e.speed ?? 0); // (it wriggles the more, carried about)
      },
      onDragEnd: (e) => {
        if (!beest.held) return;
        const hc = tuning.handle;
        const y = pos.y;
        beest.held = null;
        beest.state = 'idle';
        beest.hopIn = Math.max(beest.hopIn, 1.5);
        if (e.flick) {
          // thrown: it sails off along the flick, lands in a heap, and doesn't forgive it soon
          const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
          const fwd = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 2).setY(0).normalize();
          const vel = right.multiplyScalar(e.velocity.x * hc.throwPerPx).add(fwd.multiplyScalar(e.velocity.y * hc.throwPerPx));
          if (vel.length() > hc.throwMax) vel.setLength(hc.throwMax);
          beest.drop = { y, vy: hc.throwUp, vel, thrown: true };
          beest.temper = Math.min(1, beest.temper + hc.perThrow);
          this.heart?.thrown();
          sfx.squawk(1);
          sfx.zip?.();
        } else beest.drop = { y, vy: 0, vel: new THREE.Vector3(), thrown: false };
      },
      onRubReversal: (e) => {
        if (beest.state === 'dead' || beest.state === 'taken' || !beest.tended) return; // (up close only)
        // a gentle rub soothes it; a frantic one is just another kind of poking
        const tc = tuning.temper;
        const rough = this.time - (beest.lastRub ?? -9) < tc.roughSec;
        beest.lastRub = this.time;
        if (rough) {
          beest.temper = Math.min(1, beest.temper + tc.perRough);
          if (e.reversals % 3 === 0) sfx.squawk(0.4);
          return;
        }
        beest.temper = Math.max(-1, beest.temper - tc.perRub);
        beest.lean = Math.min(1, beest.lean + 0.35);
        beest.bliss = Math.min(1, (beest.bliss ?? 0) + tuning.handle.blissPerRub * (this.heart?.h.bliss ?? 1));
        beest.pleased = 1;
        if (e.reversals % 4 === 0) sfx.contentPurr(0.8);
        else if (e.reversals % 2 === 0) (beest.state === 'weak' ? sfx.peep : sfx.chirp)(0.6);
      },
      /** Cross: a snort, with a puff of breath (or smoke, or embers) from its nostrils. */
      huff: () => {
        sfx.huff();
        const m = beest.mouth();
        for (let i = 0; i < 4; i++) {
          this.smoke.spawn({
            pos: m.clone().add(new THREE.Vector3(0, 0.01, 0)),
            vel: new THREE.Vector3(Math.cos(beest.heading) * 0.15 + (Math.random() - 0.5) * 0.05, 0.06, -Math.sin(beest.heading) * 0.15 + (Math.random() - 0.5) * 0.05),
            life: 0.6,
            size: 0.015,
            grow: 1.5,
            colors: beest.ember ? [new THREE.Color(0xff8030), new THREE.Color(0x402010)] : [new THREE.Color(0xd8d0c8), new THREE.Color(0x908880)],
            opacity: 0.45,
          });
        }
      },
      /** Hop toward `to`. A witless beest doesn't notice the walls. */
      startHop: (to, height = 1, mayWalk = true) => {
        const clamped = clampTo(to);
        const hitWall = clamped.distanceTo(to) > 0.01;
        // a healthy evolved beest walks; otherwise it hops, with a little crouch first
        // (round four: they all walk, but the moth, which flutters)
        const walks = beest.evolved4 ? beest.evolved4.insect !== 'moth' : beest.evolved?.walks;
        const walk = mayWalk && walks && height <= 1;
        const dist = clamped.distanceTo(pos);
        beest.hop = {
          from: pos.clone(),
          to: clamped,
          t: walk || height < 1 ? 0 : -0.3, // below 0: winding up for the jump (not when startled)
          height,
          bonk: hitWall,
          walk,
          dur: walk ? Math.max(0.3, dist / tuning.evolve.walkSpeed) : cfg.hopSec,
        };
        beest.heading = Math.atan2(-(to.z - pos.z), to.x - pos.x);
      },
      chooseHop: () => {
        const d = rand(cfg.hopDistance) * (0.6 + 0.4 * t.vigour) * (1 + 0.6 * t.mania) * (beest.evolved?.frog ? 1.5 : 1) * (1 - 0.35 * Math.max(0, -beest.temper));
        let a;
        if (t.wit < 0.35) {
          a = Math.random() * Math.PI * 2; // anywhere, walls or not
        } else {
          a = beest.heading + (Math.random() - 0.5) * 2.2;
          // a sensible beest turns away from walls, and from the dark
          const ahead = pos.clone().add(new THREE.Vector3(Math.cos(a) * d, 0, -Math.sin(a) * d));
          const b = bounds();
          const blocked = ahead.x < b.xMin || ahead.x > b.xMax || ahead.z < b.zMin || ahead.z > b.zMax;
          const tooDark = Math.hypot(ahead.x, ahead.z) > this.lightRadius * (this.dim ?? 1) * (0.55 + 0.35 * (1 - t.wit)) * (1 - tuning.temper.calmStaysNear * Math.max(0, -beest.temper)) * (this.heart?.h.curious ?? 1); // (a curious humour strays further: heart.js)
          if (blocked || tooDark || nearHole(this, ahead)) a = Math.atan2(pos.z, -pos.x) + (Math.random() - 0.5);
        }
        // A very manic beest throws itself at the walls.
        if (t.mania > 0.75 && Math.random() < (t.mania - 0.75) * 2) {
          const wallAngle = Math.abs(pos.x) / lim.x > Math.abs(pos.z) / lim.z ? (pos.x > 0 ? 0 : Math.PI) : pos.z > 0 ? -Math.PI / 2 : Math.PI / 2;
          a = wallAngle;
          beest.startHop(pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3)), 1.2);
          return;
        }
        beest.startHop(pos.clone().add(new THREE.Vector3(Math.cos(a) * d, 0, -Math.sin(a) * d)));
      },
      land: () => {
        const hop = beest.hop;
        beest.hop = null;
        beest.squash = hop.walk ? 0.2 : 1;
        sfx.rustle(hop.walk ? 0.15 : 0.35);
        // landed in a runny mess?
        for (const p of this.poops ?? []) {
          if (p.gone || !(p.runny || p.squished)) continue;
          const q = p.mesh.position;
          if (Math.hypot(q.x - pos.x, q.z - pos.z) < tuning.dirt.rollReach) {
            beest.rollInMess();
            return;
          }
        }
        if (hop.bonk) {
          sfx.bonk(1);
          beest.startle = 1;
          beest.jerk = 1;
          if (t.mania > 0.75) beest.pecks = 2 + Math.floor(Math.random() * 3); // and batters the wall
        }
        // Poor balance: it topples over on landing.
        if (Math.random() < (1 - t.balance) * cfg.fallChance) {
          beest.state = 'fallen';
          beest.fallen = rand(cfg.fallSec);
          beest.fallSide = Math.random() < 0.5 ? -1 : 1;
          sfx.thud(0.3);
          sfx.squawk(0.4);
        } else if (Math.random() < 0.3) {
          sfx.chirp(0.5);
        }
      },
      /** The dark: linger in it and the hands come. Returns true once it has been taken. */
      updateDark: (dt, gameDt = dt) => {
        if (beest.taken) {
          const k = beest.taken;
          k.t += dt;
          const f = Math.min(1, k.t / dark.snatchSec);
          // dragged outward and down into the dark
          const p = k.from.clone().addScaledVector(k.dir, f * f * 1.4);
          p.y = pos.y - f * 0.25 + Math.sin(Math.PI * Math.min(1, f * 2)) * 0.05;
          mesh.position.copy(p);
          mesh.rotation.x = k.side * 1.3 * Math.min(1, f * 3);
          beest.hands.position.copy(p);
          beest.curlHands(1);
          if (f >= 1 && !k.gone) {
            k.gone = true;
            mesh.visible = false;
            beest.hands.visible = false;
          }
          return true;
        }
        if (beest.state === 'dead') return false;
        // held by skeletons, it's theirs, not the dark's
        // a candle's circle of light keeps the hands off too
        // (and in the player's hand, it's safe)
        const inDark = !beest.grabbedBy.size && beest.state !== 'held' && Math.hypot(pos.x, pos.z) > this.lightRadius * (this.dim ?? 1) && !litByCandle(this, pos); // (the dark hour's shrunken edge: night.js)
        const before = beest.darkness;
        beest.darkness = inDark ? beest.darkness + dt : Math.max(0, beest.darkness - dark.retreatPerSec * dt);
        if (beest.darkness > 0 && !beest.hands) beest.makeHands();
        if (beest.hands) {
          const rise = Math.min(1, beest.darkness / dark.graceSec);
          beest.hands.visible = rise > 0;
          beest.hands.position.set(pos.x, pos.y - 0.32 + 0.34 * Math.sqrt(rise), pos.z);
          beest.curlHands(rise * 0.6);
          if (before === 0 && inDark) sfx.darkStir(0.6);
        }
        beest.updateLurkers(dt, inDark, gameDt);
        // with the hands rising round it, any beest scrambles back toward the light
        // (unless a hand's bell has it entranced)
        if (inDark && beest.darkness > dark.fleeAfterSec && !beest.hop && ['idle', 'wobble'].includes(beest.state) && !beest.grabbedBy.size && !beest.called?.lure) {
          const home = new THREE.Vector3(-pos.x, 0, -pos.z).setLength(0.18);
          beest.called = null;
          beest.startHop(pos.clone().add(home), 1.1, false);
          if (Math.random() < 0.5) sfx.squawk(0.7);
        }
        if (beest.darkness >= dark.graceSec) {
          beest.state = 'taken';
          beest.taken = {
            t: 0,
            from: mesh.position.clone(),
            dir: new THREE.Vector3(pos.x, 0, pos.z).normalize(),
            side: Math.random() < 0.5 ? -1 : 1,
          };
          sfx.squawk(1.2);
          sfx.darkStir(1);
          this.afterDelay(0.35, () => sfx.deathCry());
          this.afterDelay(1.5, () => sfx.crunch()); // and then it's over
          this.afterDelay(dark.snatchSec + 1.5, () => this.events.dispatchEvent({ type: 'beestDead', how: 'taken by the dark' }));
          return true;
        }
        return false;
      },
      makeHands: () => {
        const g = new THREE.Group();
        g.userData.hands = [];
        for (let i = 0; i < 3; i++) {
          const hand = makeShadowHand(200 + i);
          const a = (i / 3) * Math.PI * 2 + 0.4;
          hand.position.set(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13);
          hand.rotation.y = -a - Math.PI / 2; // palm toward the beest
          hand.rotation.x = -0.25;
          g.add(hand);
          g.userData.hands.push(hand);
        }
        this.scene.add(g);
        beest.hands = g;
      },
      /**
       * Out of the box and right at the edge of the light (or hopping out past it), a hand rises
       * out of the dark where it's heading, well out on the margins: black against the dimmer dark,
       * reaching slowly for it; nearer still, a second. They're rare: once they've sunk away again
       * they rest a while, and only come back sooner if it's heading out into the dark.
       */
      updateLurkers: (dt, inDark, gameDt = dt) => {
        const iw = BOX.w / 2 - BOX.wall;
        const id = BOX.d / 2 - BOX.wall;
        const outside = Math.abs(pos.x) > iw || Math.abs(pos.z) > id;
        const r = Math.hypot(pos.x, pos.z);
        // (not while a candle's light is round it)
        let near = outside && !inDark && !litByCandle(this, pos) ? Math.max(0, Math.min(1, (r - (this.lightRadius * (this.dim ?? 1) - dark.warnDist)) / dark.warnDist)) : 0;
        // hopping out past the edge, into the dark: death's close, and they come at once
        const to = beest.hop?.to;
        const headingOut = outside && !inDark && !!to && Math.hypot(to.x, to.z) > this.lightRadius * (this.dim ?? 1) && !litByCandle(this, to);
        if (headingOut) near = Math.max(near, 0.8);
        beest.lurkRest = Math.max(0, (beest.lurkRest ?? 0) - gameDt);
        if (beest.lurkRest > 0 && !headingOut) near = 0;
        if ((beest.lurk ?? 0) > 0.3) beest.lurkShown = true;
        if (beest.lurkShown && near === 0 && (beest.lurk ?? 0) < 0.05) {
          beest.lurkShown = false;
          beest.lurkRest = dark.lurkRestSec; // (sunk away: they rest a while)
        }
        const before = beest.lurk ?? 0;
        beest.lurk = before + (near - before) * Math.min(1, dt * 2);
        if (near > 0.3 && this.time - (beest.lurkSoundAt ?? -9) > 4) {
          beest.lurkSoundAt = this.time;
          sfx.darkStir(0.25 + 0.4 * near);
        }
        if (beest.lurk < 0.01) {
          if (beest.lurkers) beest.lurkers.visible = false;
          return;
        }
        if (!beest.lurkers) {
          const g = new THREE.Group();
          g.userData.hands = [];
          const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
          for (let i = 0; i < 2; i++) {
            const hand = makeShadowHand(300 + i);
            hand.traverse((o) => o.isMesh && (o.material = black));
            hand.scale.setScalar(dark.lurkSize);
            g.add(hand);
            g.userData.hands.push(hand);
          }
          this.scene.add(g);
          beest.lurkers = g;
        }
        const g = beest.lurkers;
        g.visible = true;
        const bearing = Math.atan2(pos.z, pos.x);
        g.userData.hands.forEach((hand, i) => {
          // one at first; the second only when it's nearly at the edge
          const rise = Math.max(0, Math.min(1, i === 0 ? beest.lurk * 1.6 : beest.lurk * 2 - 1.1));
          const a = bearing + (i === 0 ? 0 : 0.22);
          const R = this.lightRadius + dark.lurkPastEdge + i * 0.1; // well out on the margins, in the shadow
          const hx = Math.cos(a) * R;
          const hz = Math.sin(a) * R;
          const k = dark.lurkSize / 1.4; // (how deep it hides, and how high it rises, go with its size)
          hand.position.set(hx, this.groundHeight(hx, hz) - 0.32 * k + 0.38 * k * Math.sqrt(rise), hz);
          hand.visible = rise > 0.02;
          hand.rotation.y = -a - Math.PI / 2; // palm toward the light
          hand.rotation.x = -(0.3 + 0.3 * rise); // leaning in, reaching
          // fingers curling slowly, as if feeling for it
          const curl = 0.25 + 0.2 * Math.sin(beest.t * 1.2 + i * 2);
          for (const finger of hand.userData.fingers) finger.forEach((joint, k) => (joint.rotation.x = curl * (0.6 + 0.3 * k)));
        });
        // and the beest feels them: it trembles
        if (near > 0.5) beest.startle = Math.max(beest.startle, 0.2 * near);
      },
      curlHands: (curl) => {
        for (const hand of beest.hands.userData.hands) {
          for (const finger of hand.userData.fingers) {
            finger.forEach((joint, k) => (joint.rotation.x = curl * (0.5 + 0.35 * k) + Math.sin(beest.t * 9 + k) * 0.05));
          }
        }
      },
      update: (dt, gameDt = dt) => {
        beest.t += dt;
        if (beest.state === 'taken') return beest.updateDark(dt);
        if (beest.state === 'scripted') return this.eden ? undefined : this.endgame.lead(beest, dt); // (led at the end of the world: endgame.js)
        // its temper settles back over time; a cross one snorts now and then
        beest.temper -= beest.temper * Math.min(1, gameDt / (tuning.temper.settleSec * (this.heart?.h.grudge ?? 1))); // (a choleric one bears a grudge: heart.js)
        beest.pleased = Math.max(0, (beest.pleased ?? 0) - dt * 0.5);
        if (beest.temper > tuning.temper.huffAbove && beest.state !== 'dead') {
          beest.huffIn = (beest.huffIn ?? 2) - dt;
          if (beest.huffIn <= 0) {
            beest.huffIn = rand(tuning.temper.huffEverySec);
            beest.huff();
          }
        }
        const st = beest.state;
        if (st === 'evolving') {
          beest.changing += dt;
          const k = beest.changing / tuning.evolve.changeSec;
          const pulse = 0.5 + 0.5 * Math.sin(beest.changing * (6 + 18 * k));
          parts.skin.emissive?.setRGB(0.5 * pulse * k, 0.35 * pulse * k, 0.2 * pulse * k);
          const sz = cfg.size * (1 + (tuning.evolve.scale - 1) * k);
          mesh.scale.set(sz * (1 + 0.1 * pulse), sz * (1 - 0.25 * Math.sin(Math.PI * Math.min(1, k * 1.2))), sz * (1 + 0.1 * pulse));
          parts.body.rotation.z = Math.sin(beest.t * 50) * 0.12 * k;
          parts.head.rotation.z = -0.8 * Math.sin(Math.PI * Math.min(1, k * 1.5)); // curled up
          fitNeck(parts);
          if (k >= 1) beest.finishEvolution();
          return;
        }
        const alive = !['dead', 'weak', 'taken'].includes(st);
        if (alive) {
          belly.update(gameDt);
          if (!beest.grabbedBy.size) beest.checkFood();
          beest.injury = Math.max(0, beest.injury - tuning.skeleton.healPerSec * gameDt);
          beest.updatePoison(dt, gameDt);
          // its scratches close as its injury heals
          const keep = Math.ceil(beest.injury / tuning.skeleton.yankInjury - 0.01); // (a scratch for each yank's worth)
          while ((beest.scratchMeshes?.length ?? 0) > keep) {
            beest.scratchMeshes.pop().removeFromParent();
            beest.scratches = Math.max(0, beest.scratches - 1);
          }
        }
        // chewing
        if (beest.eating) {
          const e = beest.eating;
          e.t += dt;
          const chews = Math.floor(e.t / 0.26);
          if (chews > e.chews) {
            e.chews = chews;
            if (e.lap) {
              beest.lick = 1;
              if (chews % 2 === 0) sfx.slurp();
            } else sfx.chew(e.kind);
          }
          if (e.t >= food.chewSec) {
            beest.eating = null;
            sfx.smack();
            // content: a purr, or a burp; still hungry: it cheeps for more
            this.afterDelay(0.35, () => {
              if (!['idle', 'wobble', 'fallen'].includes(beest.state)) return;
              if (belly.hungry) {
                beest.beg = 1;
                beest.gapeFor(1);
                sfx.beg(0.3);
              } else if (Math.random() < food.burpChance) {
                beest.burp = 1;
                sfx.burp(0.8);
              } else {
                beest.purr = food.purrSec;
                sfx.contentPurr(food.purrSec);
              }
            });
            beest.gurgleIn = 1.5;
            if (!beest.evolved && belly.meals >= tuning.evolve.afterMeals && !beest.grabbedBy.size) beest.evolutionDue = true;
            // and again, further on
            if (beest.evolved && !beest.evolved2 && belly.meals >= tuning.evolve.afterMeals + tuning.evolve.secondAfterMeals) beest.evolutionDue = true;
            // and a third time: the adult
            if (beest.evolved2 && !beest.evolved3 && belly.meals >= tuning.evolve.afterMeals + tuning.evolve.secondAfterMeals + tuning.evolve.thirdAfterMeals) beest.evolutionDue = true;
            if (beest.evolved3 && !beest.evolved4 && belly.meals >= tuning.evolve.afterMeals + tuning.evolve.secondAfterMeals + tuning.evolve.thirdAfterMeals + tuning.evolve.fourthAfterMeals) beest.evolutionDue = true;
          }
        }
        if (alive && !beest.eating) {
          // a hungry whimper now and then
          // hungry: eager cheeping at first, a whimper once it's getting desperate
          if (belly.hungry) {
            const desperate = belly.hungrySec > belly.starveSec * 0.5;
            beest.whimperIn -= dt;
            if (beest.whimperIn <= 0 && !beest.lure) {
              // (its humour's way of begging: heart.js)
              const style = this.heart?.begStyle() ?? 'cheer';
              const r = desperate ? tuning.hunger.whimperEverySec : tuning.hunger.begEverySec;
              beest.whimperIn = (r[0] + Math.random() * (r[1] - r[0])) * (desperate ? 1 : (this.heart?.begTimes() ?? 1));
              beest.lookAt = 1.2;
              if (!desperate && style === 'scream') {
                // choleric: it screams for it, stamping
                beest.gapeFor(1);
                beest.squash = 1;
                beest.jerk = 0.6;
                sfx.squawk(0.9);
                this.afterDelay(0.35, () => beest.state !== 'dead' && sfx.squawk(1));
                this.afterDelay(0.6, () => beest.state !== 'dead' && (beest.squash = 1));
              } else if (!desperate && style === 'stare') {
                // phlegmatic: it sits and stares at you, a single soft cheep
                beest.lookAt = 3;
                beest.gapeFor(0.4);
                sfx.beg(0.2);
              } else if (desperate || style === 'whimper') {
                // weaker now: a tired gape, and a whimper
                beest.whimper = 1;
                beest.gapeFor(tuning.hunger.gapeTired);
                sfx.whimper(0.8 + 0.4 * Math.min(1, belly.hungrySec / belly.starveSec));
              } else {
                // like a nestling in the nest: head thrown back, beak flapping open and shut, cheeping
                beest.beg = 1;
                beest.gapeFor(1);
                beest.squash = Math.max(beest.squash, 0.4); // a little bounce
                sfx.beg(0);
                this.afterDelay(tuning.hunger.gapeSec * 0.5, () => beest.gaping > 0 && sfx.beg(0.4));
              }
            }
          }
          // food held out near a hungry beest: it gapes and cheeps and flutters for it
          beest.lure = null;
          if (belly.hungry && !beest.grabbedBy.size) {
            const m = beest.mouth();
            let best = tuning.hunger.eagerReach;
            for (const f of this.foods) {
              if (f.gone || !f.held) continue;
              const p = f.body.translation();
              const d = Math.hypot(p.x - m.x, p.z - m.z);
              if (d < best) {
                best = d;
                beest.lure = new THREE.Vector3(p.x, 0, p.z);
              }
            }
          }
          beest.eager = beest.lure ? Math.min(1, (beest.eager ?? 0) + dt * 4) : Math.max(0, (beest.eager ?? 0) - dt * 2);
          if (beest.lure) {
            const dir = beest.lure.clone().sub(pos);
            if (!beest.hop) beest.heading = Math.atan2(-dir.z, dir.x);
            beest.lookAt = Math.max(beest.lookAt, 0.8);
            beest.eagerIn = (beest.eagerIn ?? 0) - dt;
            if (beest.eagerIn <= 0) {
              beest.eagerIn = tuning.hunger.eagerBegEverySec * (0.7 + 0.6 * Math.random());
              sfx.beg(1);
              beest.squash = Math.max(beest.squash, 0.5);
            }
          }
          // gurgles while something's going through
          if (belly.digesting.length) {
            beest.gurgleIn -= dt;
            if (beest.gurgleIn <= 0) {
              const r = tuning.gut.gurgleEverySec;
              beest.gurgleIn = r[0] + Math.random() * (r[1] - r[0]);
              beest.gurgle = 1;
              sfx.gurgle(0.7 + 0.5 * (1 - belly.gut));
            }
          }
          // squat and poop
          if (beest.poopsDue.length && st === 'idle' && !beest.hop && beest.squat <= 0) {
            beest.squat = 1;
            sfx.strain(0.8 + 0.4 * (1 - beest.poopsDue[0]));
          }
          // five meals in, it changes
          if (beest.evolutionDue && st === 'idle' && !beest.hop && beest.squat <= 0 && !beest.grabbedBy.size) {
            beest.evolutionDue = false;
            beest.beginEvolution();
            return;
          }
        }
        if (beest.squat > 0) {
          const before = beest.squat;
          beest.squat = Math.max(0, beest.squat - dt / 0.9);
          if (before > 0.35 && beest.squat <= 0.35 && beest.poopsDue.length) {
            const q = beest.poopsDue.shift();
            const back = new THREE.Vector3(-Math.cos(beest.heading), 0, Math.sin(beest.heading)).multiplyScalar(0.1);
            sfx.fart(1 - q);
            // (a tyrant sometimes squats out a little naked soul instead)
            if (!this.adult.birth(pos.clone().add(back))) this.spawnPoop(pos.clone().add(back).setY(pos.y), q);
            beest.jerk = 0.5;
            // and relief
            this.afterDelay(0.7, () => {
              if (beest.state === 'dead' || beest.state === 'taken') return;
              sfx.sigh();
              if (q > 0.6) this.afterDelay(0.4, () => sfx.chirp(0.5));
            });
          }
        }

        // --- what it does
        if (st === 'wobble' && beest.t >= cfg.wobbleSec) beest.state = 'idle';
        if (st === 'fallen') {
          beest.fallen -= dt;
          if (beest.fallen <= 0) {
            beest.state = 'idle';
            beest.squash = 0.6;
          }
        }
        if (st === 'weak') {
          if (Math.random() < dt * 0.4) sfx.peep(0.5);
          if (beest.t >= beest.dieAt) {
            beest.state = 'dead';
            sfx.peep(0.3);
            this.afterDelay(3, () => this.events.dispatchEvent({ type: 'beestDead', how: 'too weak' }));
          }
        }
        if (beest.tongue) beest.updateTongue(dt);
        animateForms(this, beest, dt);
        if (alive) fightBack(this, beest, gameDt);
        if (beest.state === 'idle' && !beest.hop && !beest.eating && !beest.tongue && beest.squat <= 0 && !beest.grabbedBy.size) {
          this.heart?.idle(dt, gameDt); // (now and then, its humour's habit: singing, sulking, kicking, dozing; heart.js)
          // hungry enough to forage, and food lying by: it doesn't sit about first (a grown one rests long between hops)
          if (beest.hopIn > 0.6 && (beest.veryHungry() || (beest.evolved3 && belly.hungry)) && !beest.tended && !beest.habit && beest.nearestFood()) beest.hopIn = 0.6;
          if (beest.pecks > 0 && beest.peck <= 0) {
            beest.pecks--;
            beest.peck = 1;
            sfx.bonk(0.5);
          }
          // playing the bell's game: it stays put, facing you
          if (['singing', 'waiting'].includes(this.song.state)) beest.hopIn = Math.max(beest.hopIn, 0.5);
          // up close (the close-up): it stays put, facing you, and lets you see to it
          if (beest.tended) {
            beest.hopIn = Math.max(beest.hopIn, 0.5);
            const c = this.camera.position;
            // (or, playing up close, toward what it's playing with: src/world/closeup.js)
            beest.heading = beest.faceTo ?? Math.atan2(-(c.z - pos.z), c.x - pos.x);
          }
          // an evolved singer (or one with the heavenly choir) lifts its head now and then and sings
          if ((beest.evolved?.sings || t.choir) && beest.singing <= 0 && this.song.state !== 'singing') {
            beest.songIn = (beest.songIn ?? 4) - dt;
            if (beest.songIn <= 0) {
              const r = tuning.evolve.songEverySec;
              beest.songIn = r[0] + Math.random() * (r[1] - r[0]);
              if (t.choir) {
                sfx.choir(2);
                beest.singing = 2;
              } else beest.singing = sfx.warble(beest.evolved.bloom) ?? 1.2;
              beest.lookAt = beest.singing;
            }
          }
          // a hunter stalks flies, leaps and snaps them out of the air
          const preys = beest.evolved?.hunts ? [...(this.flies ?? []), ...moths(this), ...this.cherubs.preys, ...lizards(this), ...this.roaches.preys, ...this.waters.preys] : [];
          // a hungry or fierce beest goes after a cherub (a hunter does anyway, below)
          // (its temper counts: a cross one is fierce, a content one docile)
          const tc = tuning.temper;
          const fierce =
            beest.temper > tc.fierceAbove || ((beest.evolved?.bestial || ['burn', 'peck', 'tongue', 'grab'].includes(beest.evolved2?.fights)) && beest.temper > tc.docileBelow);
          if (!beest.evolved?.hunts && !beest.tended && (belly.hungry || (fierce && !(this.peace > 0))) && !beest.hop) {
            const m = beest.mouth();
            let ch = null;
            let best = tuning.cherub.huntRange;
            for (const c of [...this.cherubs.preys, ...lizards(this), ...this.roaches.preys, ...this.waters.preys]) {
              const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
              if (d < best) {
                best = d;
                ch = c;
              }
            }
            // (in reach of its beak across the ground, whatever its height)
            if (ch && Math.hypot(ch.pos.x - m.x, ch.pos.z - m.z) < tuning.cherub.snapReach && Math.abs(ch.pos.y - m.y) < 0.35) {
              beest.peck = 1;
              beest.snapJaw = 1;
              const dead = ch.kill();
              if (dead && beest.takes(dead)) beest.eat(dead);
            } else if (ch && beest.hopIn <= 0.6 && !((beest.veryHungry() || (beest.evolved3 && belly.hungry)) && beest.nearestFood())) {
              // (chasing it, unless there's food lying by to go for first: a flitting cherub can starve it)
              const dir = new THREE.Vector3(ch.pos.x - pos.x, 0, ch.pos.z - pos.z);
              beest.startHop(pos.clone().add(dir.clampLength(0, Math.max(0, dir.length() - 0.08)).clampLength(0, 0.2)), 1.2, false);
              beest.hopIn = 0.7;
            }
          }
          if (beest.evolved?.tongue && !beest.tended && !beest.hop) {
            // a froggish beest: its sticky tongue shoots out at a fly (or a dead one lying
            // about, if it's hungry), and reels it in
            const m = beest.mouth();
            let prey = null;
            let best = tuning.evolve.tongueReach;
            for (const f of preys) {
              const d = f.pos.distanceTo(m);
              if (d < best) {
                best = d;
                prey = { live: f, at: () => f.pos };
              }
            }
            if (!prey && belly.hungry) {
              for (const f of this.foods) {
                if (f.gone || f.held || !['fly', 'moth'].includes(f.food.kind)) continue;
                const q = f.body.translation();
                const at = new THREE.Vector3(q.x, q.y, q.z);
                const d = at.distanceTo(m);
                if (d < best) {
                  best = d;
                  prey = { food: f, at: () => { const r = f.body.translation(); return new THREE.Vector3(r.x, r.y, r.z); } };
                }
              }
            }
            if (prey) beest.shootTongue(prey);
            else {
              beest.flickIn = (beest.flickIn ?? 4) - dt;
              if (beest.flickIn <= 0) {
                const r = tuning.evolve.tongueFlickEverySec;
                beest.flickIn = r[0] + Math.random() * (r[1] - r[0]);
                const ahead = m.clone().add(new THREE.Vector3(Math.cos(beest.heading) * 0.07, -0.01, -Math.sin(beest.heading) * 0.07));
                beest.shootTongue({ at: () => ahead, flick: true });
              }
            }
          } else if (beest.evolved?.hunts && !beest.tended && !beest.hop && preys.length) {
            const m = beest.mouth();
            let prey = null;
            let best = tuning.evolve.huntRange;
            for (const f of preys) {
              if (f.state === 'dead') continue;
              const d = f.pos.distanceTo(m);
              if (d < best) {
                best = d;
                prey = f;
              }
            }
            if (prey && best < tuning.evolve.snapReach) {
              sfx.snap();
              beest.peck = 1;
              beest.snapJaw = 1;
              const dead = prey.kill ? prey.kill() : this.killFly(prey);
              if (dead && beest.takes(dead)) beest.eat(dead);
            } else if (prey && beest.hopIn <= 0.6) {
              // a leap at it: no walking when hunting
              const to = new THREE.Vector3(prey.pos.x, 0, prey.pos.z);
              const dir = to.sub(pos).setY(0);
              beest.startHop(pos.clone().add(dir.clampLength(0, 0.2)), 1.3, false);
              beest.hopIn = 0.8;
            }
          }
          // a mirror lying near (or propped up beside it, up close): it stares into it, still, head
          // tilting this way and that
          const mir = this.closeup.propped ?? this.light.mirror;
          beest.staring = false;
          if (mir && !mir.hiddenNow && !mir.gone && !mir.held && !belly.hungry) {
            const q = mir.body.translation();
            const dir = new THREE.Vector3(q.x - pos.x, 0, q.z - pos.z);
            if (dir.length() < tuning.mirror.stareReach) {
              beest.staring = true;
              const facing = Math.atan2(-dir.z, dir.x);
              beest.hopIn = Math.max(beest.hopIn, 0.5);
              beest.stareSec = (beest.stareSec ?? 0) + dt;
              // it wants to stand as its reflection stands: the urge builds (5.5, the mirror)
              t.biped = Math.min(1, (t.biped ?? 0) + tuning.mirror.bipedPerSec * gameDt);
              // and it grows vain
              t.vanity = Math.min(1, (t.vanity ?? 0) + tuning.mirror.vanityPerSec * gameDt);
              beest.heading = facing + beest.preen(gameDt);
              if (Math.random() < dt * 0.25) (Math.random() < 0.5 ? sfx.chirp : sfx.peep)(0.35);
            }
          }
          if (!beest.staring) {
            beest.stareSec = 0;
            beest.vain = null;
          }
          // its face in the glass, while it looks in
          const glass = mir?.mesh.userData.glass;
          if (glass) glass.userData.look = beest.staring ? parts.head.getWorldPosition(glass.userData.lookAt ?? (glass.userData.lookAt = new THREE.Vector3())) : null;
          // vain, it minds being dirty, wherever it is
          if ((t.vanity ?? 0) > 0 && beest.dirt > 0.2) beest.temper = Math.min(1, beest.temper + tuning.mirror.mindsDirt * t.vanity * gameDt);
          // eager for food held out: it hops after it
          if (beest.lure && !beest.tended && !beest.hop && beest.hopIn <= 0.6) {
            const dir = beest.lure.clone().sub(pos).setY(0);
            if (dir.length() > 0.14) beest.startHop(pos.clone().add(dir.clampLength(0, dir.length() - 0.1).clampLength(0, 0.15)), 0.8);
            beest.hopIn = 0.7;
          }
          // called by the bell: it heads for where it rang
          if (beest.called && !beest.tended) {
            beest.called.left -= dt;
            const dir = beest.called.at.clone().sub(pos).setY(0);
            if (beest.called.left <= 0 || dir.length() < 0.1) beest.called = null;
            else if (!beest.hop && beest.hopIn <= 0.8) {
              beest.startHop(pos.clone().add(dir.clampLength(0, 0.2)));
              beest.hopIn = 0.9;
            }
          }
          beest.hopIn -= dt;
          if (beest.hopIn <= 0 && beest.pecks <= 0 && !beest.called) {
            // content, it rests longer between hops; cross, it's restless
            const content = Math.max(0, -beest.temper);
            const cross = Math.max(0, beest.temper);
            beest.hopIn = (rand(cfg.hopEverySec) / pace) * (1 + tuning.temper.calmSlows * content) * (1 - 0.3 * cross) * (beest.melancholy > 0 ? 1.8 : 1); // (melancholy: listless)
            const roll = Math.random();
            // (grown, it goes after food as soon as it's hungry: 5.6, provisioning; and, hungry, what's on its offering altar: 5.6f)
            const snack = ((beest.veryHungry() || (beest.evolved3 && beest.belly.hungry)) && !beest.tended && beest.nearestFood()) || (beest.belly.hungry && !beest.tended && this.offering.forBeest(beest));
            if (snack) {
              // go after it: land with its beak over the food
              const p = snack.body.translation();
              const to = new THREE.Vector3(p.x, 0, p.z);
              const dir = to.clone().sub(pos).setY(0);
              const d = dir.length();
              if (d > 0.12) beest.startHop(pos.clone().add(dir.setLength(Math.min(d - 0.08, 0.18))));
              else {
                // there: it pecks it up
                beest.heading = Math.atan2(-dir.z, dir.x);
                if (beest.takes(snack)) beest.eat(snack);
              }
              beest.hopIn = 0.4;
            } else if (beest.vainHop()) {
              // (off to the mirror, to look at itself)
            } else if (this.gems.hoardHop(beest)) {
              // (its gems: gathering them into its hoard, or sitting on it)
            } else if (pageHop(this, beest)) {
              // (a torn page lying near: off to eat it)
            } else if (readHop(this, beest)) {
              // (an open book near: off to read it)
            } else if (prayHop(this, beest)) {
              // (pious, calm and fed: it prays a while)
            } else if (this.wallPeck(beest)) {
              // (shut in: pecking at a side wall)
            } else if (ballHop(this, beest)) {
              // (the ball near: knocking it about)
            } else if (diceHop(this, beest)) {
              // (the dice near: tossing them, for the fun of it)
            } else if (roll < 0.25) {
              beest.peck = 1; // peck at the straw instead
              sfx.rustle(0.3);
            } else if (roll < 0.25 + 0.3 * t.wit) {
              beest.lookAt = 1.5; // look up at the player
            } else {
              beest.chooseHop();
            }
          }
          beest.coughIn -= dt;
          if (beest.coughIn <= 0) {
            beest.coughIn = rand(cfg.coughEverySec);
            beest.jerk = 1;
            sfx.cough(0.8);
          }
        }

        // --- moving
        let lift = 0;
        if (beest.hop) {
          const hop = beest.hop;
          hop.t += hop.walk ? dt / hop.dur : (dt / hop.dur) * (0.8 + 0.4 * pace);
          const k = Math.max(0, Math.min(1, hop.t));
          pos.lerpVectors(hop.from, hop.to, k);
          if (hop.walk) {
            beest.stride = (beest.stride ?? 0) + dt * 14;
            lift = 0.006 * Math.abs(Math.sin(beest.stride)); // a bob with each step
          } else {
            lift = Math.sin(Math.PI * k) * cfg.hopHeight * hop.height * (0.6 + 0.4 * t.vigour) * (beest.evolved?.rigid ? 1 - 0.5 * beest.evolved.rigid : 1) * (beest.evolved4?.insect === 'moth' ? tuning.moth4.hopLift : 1);
          }
          if (hop.t >= 1) beest.land();
        }
        if (beest.held) {
          // carried: it follows the finger, dangling; but not out past a standing wall of the
          // box (held against it, low, as if the wall stopped it), only over a fallen one
          const h = beest.held;
          const to = clampTo(h.target);
          const stopped = to.x !== h.target.x || to.z !== h.target.z;
          const height = stopped ? Math.min(h.height, this.groundHeight(to.x, to.z) + h.lift) : h.height;
          pos.x += (to.x - pos.x) * Math.min(1, dt * 14);
          pos.z += (to.z - pos.z) * Math.min(1, dt * 14);
          pos.y += (height - pos.y) * Math.min(1, dt * 14);
          // held, a cross one squawks and struggles now and then; a content one hangs quiet
          if (beest.temper > 0 && Math.random() < dt * (0.4 + beest.temper)) sfx.squawk(0.4);
        } else if (beest.drop) {
          // let go: it drops to the ground (or, thrown, sails off and lands in a heap)
          const d = beest.drop;
          d.vy -= 9.8 * dt;
          d.y += d.vy * dt;
          const next = clampTo(pos.clone().addScaledVector(d.vel, dt));
          pos.x = next.x;
          pos.z = next.z;
          const ground = this.groundHeight(pos.x, pos.z);
          pos.y = Math.max(ground, d.y);
          if (d.y <= ground) {
            beest.drop = null;
            beest.squash = 1;
            sfx.rustle(0.6);
            if (d.thrown) {
              beest.state = 'fallen';
              beest.fallen = rand(cfg.fallSec) * tuning.handle.swatFallTimes;
              beest.fallSide = Math.random() < 0.5 ? -1 : 1;
              sfx.squawk(0.8);
              this.dustPuff(pos.clone().add(new THREE.Vector3(0, 0.02, 0)), false, 5);
            } else sfx.chirp(0.3);
          }
        } else if (beest.abyss) {
          // tumbling down the hole, smaller and smaller
          const ab = beest.abyss;
          ab.t += dt;
          pos.x += (ab.at.x - pos.x) * Math.min(1, dt * 6);
          pos.z += (ab.at.z - pos.z) * Math.min(1, dt * 6);
          pos.y = -0.8 * ab.t * ab.t;
          mesh.visible = pos.y > -0.7;
        } else {
          // (dragged off by skeletons, hoisted up and over a standing wall: skeletons.js)
          if (beest.grabbedBy.size < 2) beest.hoist = 0;
          pos.y = this.groundHeight(pos.x, pos.z) + (beest.hoist ?? 0);
          pos.y += this.throne?.lift(beest) ?? 0; // (up on its throne)
        }
        body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
        mesh.position.set(pos.x, pos.y + lift, pos.z);
        if (beest.updateDark(dt, gameDt)) return;
        let turn = beest.heading - mesh.rotation.y;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round
        mesh.rotation.y += turn * Math.min(1, dt * 10);

        // --- body language
        const down = beest.state === 'weak' || beest.state === 'dead';
        const trembling = Math.max(
          beest.state === 'wobble' ? 1 - beest.t / cfg.wobbleSec : beest.state === 'weak' ? 0.5 : 0,
          t.cold && !beest.ember && !down ? 0.22 + 0.2 * Math.max(0, Math.sin(beest.t * 0.7)) : 0, // a cold one shivers
          0.7 * (beest.cower ?? 0), // cowering from a skeleton (up close)
        );
        if (t.cold && !beest.ember && !down && Math.random() < dt * 0.15) sfx.peep(0.35); // a thin, cold peep
        const stiff = beest.evolved?.rigid ? 1 - 0.7 * beest.evolved.rigid : 1;
        const sway = stiff * ((1 - t.balance) * 0.25 * Math.sin(beest.t * 2.7) + (1 - t.balance) * 0.08 * Math.sin(beest.t * 7.1));
        beest.squash = Math.max(0, beest.squash - dt * 5);
        beest.peck = Math.max(0, beest.peck - dt * 2.5 * (1 + t.mania));
        beest.lean = Math.max(0, beest.lean - dt * 0.8);
        beest.startle = Math.max(0, beest.startle - dt * 2);
        beest.jerk = Math.max(0, beest.jerk - dt * 4);
        beest.lookAt = Math.max(0, beest.lookAt - dt);
        beest.whimper = Math.max(0, beest.whimper - dt * 1.8);
        beest.refuse = Math.max(0, beest.refuse - dt * 1.2);
        beest.gurgle = Math.max(0, beest.gurgle - dt * 2);
        const chewing = beest.eating ? Math.abs(Math.sin(beest.eating.t * 12)) : 0;
        // begging: beak agape, head up, wings aflutter; and hungry, a bout of gaping like a nestling:
        // head thrown right back, beak flapping open and shut, wings aflutter (tired: less, slower)
        beest.beg = Math.max(0, (beest.beg ?? 0) - dt * 1.2);
        beest.gaping = Math.max(0, (beest.gaping ?? 0) - dt);
        const hg = tuning.hunger;
        const gapeEnv = beest.gaping > 0 && !beest.eating ? Math.min(1, (hg.gapeSec - beest.gaping) / 0.15, beest.gaping / 0.3) * (beest.gapeAmp ?? 1) : 0;
        const begging = Math.max(beest.beg, beest.eager ?? 0, gapeEnv);
        const flap = Math.abs(Math.sin(beest.t * (beest.gapeAmp < 1 ? hg.gapeFlapsTired : hg.gapeFlaps) * Math.PI));
        const gape = Math.max(begging * (0.55 + 0.35 * Math.abs(Math.sin(beest.t * 17))), gapeEnv * (0.2 + 1.1 * flap));
        beest.burp = Math.max(0, (beest.burp ?? 0) - dt * 2.5);
        beest.purr = Math.max(0, (beest.purr ?? 0) - dt);
        const purring = beest.purr > 0 ? Math.min(1, beest.purr * 2) : 0;
        for (const wing of parts.wings) {
          wing.userData.restX ??= wing.rotation.x;
          const side = Math.sign(wing.userData.restX) || 1;
          wing.rotation.x = wing.userData.restX + side * 0.7 * begging * Math.abs(Math.sin(beest.t * 38));
          // (fluffed up at the mirror: wings out a little; posing: the near one raised high)
          const vv = beest.staring ? beest.vain : null;
          if (vv?.kind === 'fluff') wing.rotation.x += side * 0.35 * Math.min(1, vv.t * 2);
          if (vv?.kind === 'pose' && side === vv.side) wing.rotation.x += side * 1.0 * Math.min(1, vv.t * 2);
        }
        beest.lick = Math.max(0, beest.lick - dt * 2);
        const licking = beest.lick > 0 ? Math.abs(Math.sin(beest.lick * 14)) : 0;
        beest.singing = Math.max(0, (beest.singing ?? 0) - dt);
        beest.snapJaw = Math.max(0, (beest.snapJaw ?? 0) - dt * 5);
        const singingJaw = beest.singing > 0 ? 0.25 + 0.25 * Math.abs(Math.sin(beest.t * 22)) : 0;
        parts.jaw.rotation.z = -(
          0.55 * chewing +
          0.45 * beest.whimper +
          0.5 * licking +
          singingJaw +
          0.6 * Math.sin(Math.PI * beest.snapJaw) +
          0.6 * gape +
          0.5 * Math.sin(Math.PI * beest.burp) +
          (beest.tongue ? 0.45 : 0) +
          0.9 * Math.min(1, (beest.speaking ?? 0) * 3) // (speaking a sigil: beak wide)
        );
        parts.head.rotation.y = 0.9 * Math.sin(Math.PI * beest.refuse) * (beest.refuse > 0 ? 1 : 0) + 0.15 * Math.sin(beest.t * 7) * gapeEnv;
        // a shake of the head: no
        beest.noShake = Math.max(0, beest.noShake - dt * 1.1);
        parts.head.rotation.y += 0.5 * Math.sin(beest.t * 26) * beest.noShake;
        parts.torso.scale.y = parts.torso.userData.baseY * (1 + 0.08 * Math.sin(beest.t * 30) * beest.gurgle);
        // vain at the mirror: fluffed up, preening, posing, sulking (see preen)
        const vp = beest.staring ? beest.vain : null;
        const vk = vp ? Math.min(1, vp.t / 0.5) * Math.min(1, Math.max(0, vp.for - vp.t) / 0.4) : 0;
        parts.torso.userData.baseXZ ??= { x: parts.torso.scale.x, z: parts.torso.scale.z };
        const fluff = vp?.kind === 'fluff' ? vk * (1 + 0.15 * Math.sin(beest.t * 40) * Math.max(0, 1 - vp.t)) : 0;
        parts.torso.scale.x = parts.torso.userData.baseXZ.x * (1 + 0.12 * fluff);
        parts.torso.scale.z = parts.torso.userData.baseXZ.z * (1 + 0.16 * fluff);
        parts.torso.scale.y *= 1 + 0.1 * fluff;
        const ev = beest.evolved;
        const sz = cfg.size * (ev ? tuning.evolve.scale : 1) * (beest.evolved2 ? tuning.evolve.scale2 : 1) * (beest.evolved3 ? tuning.evolve.scale3 : 1) * (beest.evolved4 ? tuning.evolve.scale4 : 1) * (1 + (beest.growth ?? 0));
        // a bony beest hardly squashes or sways; a spongy one squashes all the more
        const give = (ev?.rigid ? 1 - 0.7 * ev.rigid : 1) * (1 + 0.9 * (ev?.spongy ?? 0));
        // happy (petted): a slow, gentle sway from side to side, lingering after the hand's gone
        beest.bliss = Math.max(0, (beest.bliss ?? 0) - dt / tuning.handle.blissSec);
        beest.blissK = (beest.blissK ?? 0) + (Math.min(1, beest.bliss * 2) - (beest.blissK ?? 0)) * Math.min(1, dt * 3);
        const happy = beest.state === 'weak' ? 0.4 * beest.blissK : beest.blissK; // (weak: barely)
        beest.swayT = (beest.swayT ?? 0) + dt * tuning.handle.swayPerSec * Math.PI * 2;
        // staring into the mirror: its head tilts slowly one way, then the other; preening, it
        // turns its head right round to peck at its side; posing, chin up; sulking, head hung
        const vpose = beest.staring ? beest.vain?.kind : null;
        // (swaying, happy: its head tilts the other way to the body, a beat behind)
        const tiltGoal = beest.staring
          ? vpose === 'preen'
            ? 0.5 * (beest.vain.side ?? 1)
            : 0.35 * Math.sin((beest.stareSec ?? 0) * 0.9)
          : -1.6 * tuning.handle.swayRoll * happy * Math.sin((beest.swayT ?? 0) - 0.7);
        parts.head.rotation.x += (tiltGoal - parts.head.rotation.x) * Math.min(1, dt * 4);
        beest.preenTurn = (beest.preenTurn ?? 0) + ((vpose === 'preen' ? 1.6 * (beest.vain.side ?? 1) : 0) - (beest.preenTurn ?? 0)) * Math.min(1, dt * 5);
        parts.head.rotation.y += beest.preenTurn;
        if (vpose === 'preen' && Math.sin(beest.t * 9) > 0.7) parts.head.rotation.z -= 0.35; // (a peck)
        if (vpose === 'pose') parts.head.rotation.z += 0.35;
        if (vpose === 'sulk') parts.head.rotation.z -= 0.45;
        mesh.scale.set(sz * (1 + 0.15 * beest.squash * give), sz * (1 - 0.18 * beest.squash * give), sz * (1 + 0.15 * beest.squash * give));

        // lying on its side when fallen, weak or dead; leaning to its short leg when limping
        const limp = (1 - look.legScale) * 0.6 * look.side;
        const lying = beest.state === 'fallen' ? beest.fallSide * 1.35 : down ? look.side * 1.4 : 0;
        mesh.rotation.x += ((lying || limp + sway) - mesh.rotation.x) * Math.min(1, dt * 8);

        const struggle = beest.grabbedBy.size ? Math.sin(beest.t * 23) * 0.25 : 0;
        const mad = t.mania * (0.02 * Math.sin(beest.t * 47)) + struggle; // manic jitter, or struggling
        // upright (evolved so, from the mirror), or rising up on its legs as it stares into it
        beest.mimic = (beest.mimic ?? 0) + ((beest.staring ? Math.min(1, 0.3 + (t.biped ?? 0)) : 0) - (beest.mimic ?? 0)) * Math.min(1, dt * 2);
        const formed = beest.evolved4 ?? beest.evolved; // (round four's stance replaces the mirror's)
        const upright = (formed?.upright ?? 0) + 0.35 * beest.mimic;
        const seatK = this.throne?.seatK ?? 0;
        parts.body.rotation.z = 0.55 * seatK * Math.max(0, 1 - upright) + Math.sin(beest.t * 40) * 0.08 * trembling - 0.25 * beest.lean + 0.15 * beest.startle + 0.4 * beest.jerk + 0.35 * (beest.cower ?? 0) + 0.3 * gapeEnv + mad + upright;
        parts.body.rotation.x = Math.sin(beest.t * 33) * 0.06 * trembling + Math.sin(beest.t * 70) * 0.012 * purring + tuning.handle.swayRoll * happy * Math.sin(beest.swayT);
        // held up: it wriggles in the hand, a little hanging there, more as it's carried about
        // (a cross one harder still), twisting this way and that
        const hc = tuning.handle;
        beest.dragSpeed = Math.max(0, (beest.dragSpeed ?? 0) - dt * hc.wriggleDragPx * 3);
        const wriggleGoal = beest.state === 'held' ? Math.min(1.4, hc.wriggleHeld + (1 - hc.wriggleHeld) * Math.min(1, beest.dragSpeed / hc.wriggleDragPx) + 0.4 * Math.max(0, beest.temper)) : 0;
        beest.wriggleK = (beest.wriggleK ?? 0) + (wriggleGoal - (beest.wriggleK ?? 0)) * Math.min(1, dt * 8);
        if (beest.wriggleK > 0.01) {
          const w = beest.t * hc.wrigglePerSec * Math.PI * 2;
          parts.body.rotation.x += hc.wriggle * beest.wriggleK * Math.sin(w);
          parts.body.rotation.z += hc.wriggle * 0.6 * beest.wriggleK * Math.sin(w * 1.37 + 1);
          parts.body.rotation.y = hc.wriggle * 0.8 * beest.wriggleK * Math.sin(w * 0.71 + 2);
        } else parts.body.rotation.y = 0;
        // sickly and weak beests let their heads hang; clever ones look up at you
        // (melancholy, its pet dead: head low, now and then a sigh)
        beest.melancholy = Math.max(0, (beest.melancholy ?? 0) - gameDt);
        if (beest.melancholy > 0 && Math.random() < dt / 9) sfx.sigh();
        const droop = (1 - t.vigour) * 0.35 + (down ? 0.4 : 0) + (beest.melancholy > 0 ? 0.4 : 0) + (beest.reading ? 0.45 + 0.08 * Math.sin(beest.t * 2.6) : 0) + (beest.praying > 0 ? 0.55 : 0) - 0.5 * Math.min(1, (beest.speaking ?? 0) * 3);
        parts.head.rotation.z =
          -0.9 * Math.sin(Math.PI * beest.peck) +
          Math.sin(beest.t * (2.3 + 6 * t.mania)) * (0.08 + 0.15 * t.mania) -
          droop +
          0.5 * Math.min(1, beest.lookAt) +
          0.35 * begging +
          0.85 * gapeEnv - // (gaping: thrown right back)
          (beest.eating?.lap ? 0.6 : 0) +
          0.45 * Math.sin(Math.PI * beest.burp) -
          0.15 * purring -
          upright; // (it holds its head level as it stands up)
        parts.head.position.y = (parts.head.userData.restY ?? 0.065) + Math.sin(beest.t * 5) * 0.003 + 0.01 * chewing;
        // dancing to the minstrel's tune (once it's learned how): a bounce on the beat, a sway
        // from side to side, its head bobbing, now and then a twirl; the better it's learned, the
        // more in time and the bigger
        if (beest.dancing) {
          const { beat, skill } = beest.dancing;
          const off = (1 - skill) * Math.sin(beest.t * 3.1) * 0.8; // (out of time, while it's still learning)
          const ph = ((beat + off) * Math.PI) / 2;
          mesh.position.y += (0.01 + 0.012 * skill) * Math.abs(Math.sin(ph));
          parts.body.rotation.x += Math.sin(ph / 2) * (0.12 + 0.18 * skill);
          parts.head.rotation.z += Math.sin(ph) * 0.2;
          if (skill > 0.6 && Math.floor(beat) % 16 >= 12) beest.heading += dt * 4 * skill; // (a twirl)
        }
        if (ev?.longNeck) {
          // a long neck too weak to hold the head up: it hangs, nearly to the ground
          parts.head.position.set(0.085, -0.03 + 0.01 * Math.sin(beest.t * 1.3), 0);
          parts.head.rotation.z = -1.1 + 0.08 * Math.sin(beest.t * 0.9) - 0.3 * Math.sin(Math.PI * beest.peck);
        }
        // the neck, stretched from its shoulders to wherever the head now is (its own bone)
        fitNeck(parts);
        // scorched skin cools off out of the flames
        if (beest.scorch && this.time - (beest.scorchedAt ?? 0) > 0.3) beest.scorch = Math.max(0, beest.scorch - dt * 0.5);
        // ember skin: cracks glowing and dimming like a coal, a faint crackle, and now and then
        // it belches up an ember
        if (beest.ember && beest.state !== 'dead') {
          const glow = 0.5 + 0.25 * Math.sin(beest.t * 5.3) * Math.sin(beest.t * 2.1) + 0.15 * Math.sin(beest.t * 19);
          beest.ember.mat.color.setRGB(1, 0.3 + 0.35 * glow, 0.05 + 0.1 * glow);
          parts.skin.emissive?.setRGB(0.06 + 0.06 * glow, 0.015 + 0.01 * glow, 0);
          sfx.crackle(0.08, dt);
          if (Math.random() < dt * 0.6) {
            this.flames.spawn({
              pos: mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.12, (Math.random() - 0.5) * 0.08)),
              vel: new THREE.Vector3(0, 0.2, 0),
              life: 0.5,
              size: 0.008,
              grow: -0.8,
              colors: [new THREE.Color(0xffc060), new THREE.Color(0xff3010)],
            });
          }
          beest.ember.belchIn -= dt;
          if (beest.ember.belchIn <= 0 && beest.state === 'idle' && !beest.eating && !beest.hop) {
            const r = tuning.ember.belchEverySec;
            beest.ember.belchIn = r[0] + Math.random() * (r[1] - r[0]);
            beest.burp = 1;
            sfx.burp(1);
            sfx.crack(0.3);
            const m = beest.mouth();
            const fwd = new THREE.Vector3(Math.cos(beest.heading), 0, -Math.sin(beest.heading));
            this.fire.throwEmber(m, fwd.multiplyScalar(0.35 + Math.random() * 0.2).add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.5, 0)));
          }
        }
        if (beest.halo) {
          beest.halo.position.y = 0.06 + 0.005 * Math.sin(beest.t * 1.7);
          beest.halo.material.opacity = 0.7 + 0.25 * Math.sin(beest.t * 2.3);
        }
        // a frog-tongued beest's throat sac: it breathes in and out, and now and then swells
        // up for a croak
        if (ev?.sac) {
          if (beest.state === 'idle' && !beest.eating) {
            beest.croakIn = (beest.croakIn ?? 3) - dt;
            if (beest.croakIn <= 0) {
              const r = tuning.evolve.croakEverySec;
              beest.croakIn = r[0] + Math.random() * (r[1] - r[0]);
              beest.croak = 1;
              sfx.croak();
            }
          }
          beest.croak = Math.max(0, (beest.croak ?? 0) - dt * 1.6);
          const swell = 1 + 0.12 * Math.sin(beest.t * 3) + 1.1 * Math.sin(Math.PI * beest.croak);
          ev.sac.scale.set(swell, 0.8 * swell, 1.1 * swell);
        }
        if (ev?.bloom && Math.random() < dt * 1.5) {
          // pollen drifting from the flower on its back
          const at = ev.pod.getWorldPosition(new THREE.Vector3());
          this.smoke.spawn({
            pos: at.add(new THREE.Vector3(0, 0.04, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.08, (Math.random() - 0.5) * 0.1),
            life: 1.6,
            size: 0.012,
            colors: [new THREE.Color(0xfff0a0), new THREE.Color(0xe0a0c0)],
            opacity: 0.9,
          });
        }
        // (sitting on its hoard of gems: settled low on it)
        beest.broodK = (beest.broodK ?? 0) + (((beest.brooding ?? 0) > 0 ? 1 : 0) - (beest.broodK ?? 0)) * Math.min(1, dt * 4);
        parts.body.position.y = 0.1 + ((beest.evolved4 ?? beest.evolved)?.standUp ?? 0) + (beest.evolved4?.trunkUp ?? 0) + 0.012 * (beest.mimic ?? 0) - 0.03 * Math.sin(Math.PI * beest.squat) - 0.03 * beest.broodK;
        parts.tail.rotation.z = Math.PI / 2 + 0.5 + 0.8 * Math.sin(Math.PI * beest.squat);
        parts.tail.rotation.y = 0.45 * (beest.blissK ?? 0) * Math.sin((beest.swayT ?? 0) * 2); // (a lazy wag, swaying)
        const hop = beest.hop;
        parts.legs.forEach((leg, i) => {
          // legs kicking when it's down; held up, they dangle (and kick, if it's cross)
          const kick =
            beest.state === 'fallen'
              ? Math.sin(beest.t * 18 + i * 2) * 0.6
              : beest.state === 'held'
                ? 0.5 + Math.sin(beest.t * (6 + 14 * Math.max(0, beest.temper)) + i * 2) * (0.1 + 0.5 * Math.max(0, beest.temper))
                : 0;
          let a = Math.sin(beest.t * 30 + i * 3) * 0.12 * trembling + kick;
          let bend = 0;
          if (hop?.walk) {
            const ph = beest.stride + i * Math.PI + (leg.userData.stridePhase ?? 0);
            a = 0.55 * Math.sin(ph); // a proper stride, legs alternating
            bend = 0.12 * Math.max(0, Math.sin(ph + Math.PI / 2));
          } else if (hop) {
            if (hop.t < 0) {
              bend = 0.35 * ((hop.t + 0.3) / 0.3); // crouching to spring
            } else {
              const k = Math.min(1, hop.t);
              a = k < 0.5 ? -0.7 * (k / 0.5) : -0.7 + 1.1 * ((k - 0.5) / 0.5); // kick back, then reach forward
            }
          }
          leg.rotation.z = a * (1 - seatK) + 1.35 * seatK; // (sitting: its legs out over the seat's edge)
          leg.position.y = 0.07 + ((beest.evolved4 ?? beest.evolved)?.standUp ?? 0) - 0.02 * bend; // (longer legs, upright)
        });
        this.fourth?.pose(beest, dt, upright);
        if (hop && hop.t < 0) beest.squash = Math.max(beest.squash, 0.6 * ((hop.t + 0.3) / 0.3)); // wind-up

        // eyes: blink; half shut while rubbed, wide when startled or manic; shut when dead
        beest.blinkIn -= dt;
        if (beest.blinkIn <= 0) {
          beest.blinking = 0.12 * (1 + (1 - t.wit)); // slow blinks for the slow-witted
          beest.blinkIn = (1.5 + Math.random() * 3.5) / (1 + t.mania);
        }
        beest.blinking = Math.max(0, beest.blinking - dt);
        let open = beest.blinking > 0 ? 0.1 : Math.max(0.35, 1 - 0.6 * beest.lean) * (1 + 0.35 * beest.startle) * (1 - 0.6 * purring); // content: eyes half shut
        if (beest.praying > 0) open = 0.12; // (praying: eyes shut)
        if (beest.state === 'dead') open = 0.08;
        else if (down) open *= 0.5;
        const wide = 1 + 0.3 * beest.startle + 0.2 * t.mania;
        this.poseEyes(beest, parts, look, t, open, wide, purring, dt);
      },
    };
    this.horde = new SkeletonHorde(this, { loose: groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE) });
    belly.on('starved', () => beest.die('starved'));
    belly.on('poop', ({ quality }) => beest.poopsDue.push(quality));
    mesh.traverse((o) => (o.userData.entity = beest));
    this.pickables.push(mesh);
    this.beest = beest;
  }

  /** A stillborn hatching: the shell opens on a misshapen, unmoving mess. */
  stillbirth(at, traits) {
    const floor = this.nestHeight(at.x, at.z);
    const puddle = makeYolkPuddle();
    puddle.position.set(at.x, floor + 0.012, at.z);
    puddle.scale.setScalar(0.2);
    this.scene.add(puddle);
    this.growDecal(puddle, 1.2);
    const mesh = makeBeest();
    shapeBeest(mesh, { ...traits, symmetry: 0, vigour: 0, cooked: Math.max(traits.cooked, 0.3) }, 7);
    mesh.userData.skin.color.multiplyScalar(0.7);
    const sz = tuning.beest.size;
    mesh.scale.set(sz * 1.15, sz * 0.7, sz * 1.1);
    mesh.position.set(at.x, floor + 0.02, at.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(1.45, Math.random() * Math.PI * 2, 0.2);
    mesh.userData.head.rotation.z = -1.1;
    fitNeck(mesh.userData);
    for (const eye of mesh.userData.eyes) eye.scale.y = 0.08;
    mesh.userData.legs.forEach((leg, i) => (leg.rotation.z = 0.8 + i * 0.5));
    this.scene.add(mesh);
    sfx.splurt(0.9);
    this.afterDelay(tuning.fail.breakToDeathSec, () => this.events.dispatchEvent({ type: 'beestDead', how: 'stillborn' }));
  }

  /**
   * The dead creature from a broken egg: a soft physics body that can be poked
   * (it squishes and jolts) and nudged along with strokes.
   */
  buildFetus(at) {
    const cfg = tuning.fetus;
    const outer = new THREE.Group(); // follows the physics body
    const squish = new THREE.Group(); // squashes along its own height
    const model = makeFetus();
    squish.add(model);
    outer.add(squish);
    this.scene.add(outer);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, 0.25)))
        .setLinearDamping(cfg.linearDamping)
        .setAngularDamping(cfg.angularDamping),
    );
    const sideways = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
    const col = (desc) =>
      this.world.createCollider(
        desc.setDensity(cfg.density).setFriction(cfg.friction).setRestitution(0).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE)),
        body,
      );
    col(RAPIER.ColliderDesc.capsule(0.03, 0.035).setRotation(sideways)); // body, lying along x
    col(RAPIER.ColliderDesc.ball(0.042).setTranslation(0.065, 0.012, 0.005)); // head
    this.synced.push({ body, object: outer });

    const fetus = {
      name: 'creature',
      body,
      squash: 0, // + flattened, - stretched
      squashVel: 0,
      push: null,
      prevVel: new THREE.Vector3(),
      pokes: 0,
      popped: false,
      prod: (amount) => {
        fetus.squashVel += cfg.squishPerPoke * amount;
      },
      /** Burst: red and white goo, and a deflated skin left behind. */
      pop: () => {
        fetus.popped = true;
        sfx.pop();
        sfx.buzz(50);
        const p = body.translation();
        const floor = this.nestHeight(p.x, p.z) + 0.01;
        for (let i = 0; i < 34; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 0.2 + Math.random() * 0.6;
          const white = Math.random() < 0.4;
          this.smoke.spawn({
            pos: new THREE.Vector3(p.x, p.y + 0.02, p.z),
            vel: new THREE.Vector3(Math.cos(a) * sp, 0.4 + Math.random() * 0.9, Math.sin(a) * sp),
            life: 1.2 + Math.random() * 0.8,
            size: 0.02 + Math.random() * 0.025,
            colors: white
              ? [new THREE.Color(0xf0e8dc), new THREE.Color(0xd8ccc0)]
              : [new THREE.Color(0xc0141a), new THREE.Color(0x6a080a)],
            opacity: 1,
            gravity: 4,
            floor,
          });
        }
        const goo = makeGooPuddle();
        goo.position.set(p.x, floor + 0.004, p.z);
        goo.scale.setScalar(0.15);
        this.scene.add(goo);
        this.growDecal(goo, 2.2);
        const mats = new Set();
        model.traverse((o) => o.material && mats.add(o.material));
        for (const m of mats) m.color.multiplyScalar(0.6);
      },
      onTap: (e) => {
        fetus.prod(1);
        if (!fetus.popped && ++fetus.pokes >= cfg.pokesToPop) return fetus.pop();
        sfx.squelch(0.8);
        sfx.buzz(10);
        const m = body.mass();
        // A poke pushes it down and away from the camera a little, then it jolts.
        const away = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        body.applyImpulse({ x: away.x * cfg.pokePush * m, y: cfg.pokeLift * m, z: away.z * cfg.pokePush * m }, true);
        const s = cfg.pokeSpin * m;
        body.applyTorqueImpulse({ x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s, z: (Math.random() - 0.5) * s }, true);
      },
      onRollMove: (e) => {
        if (!e.prevNdc) return;
        const top = body.translation().y + 0.03;
        const a = this.groundPoint(e.prevNdc, top);
        const b = this.groundPoint(e.ndc, top);
        if (!a || !b) return;
        const v = b.sub(a).multiplyScalar((cfg.follow * 1000) / e.dtMs);
        v.y = 0;
        if (v.length() > cfg.maxSpeed) v.setLength(cfg.maxSpeed);
        fetus.push = { v, at: this.time };
        fetus.squashVel += 0.6; // pressed down as it's pushed
        if (Math.abs(e.dx) + Math.abs(e.dy) > 4) sfx.squelch(0.25);
      },
      onRollEnd: () => sfx.squelch(0.4),
      onRubReversal: () => {
        fetus.prod(0.5);
        sfx.squelch(0.35);
      },
      update: (dt) => {
        if (fetus.push && this.time - fetus.push.at < 0.1) {
          const k = 1 - Math.pow(1 - cfg.grip, dt * 60);
          const lv = body.linvel();
          const v = fetus.push.v;
          body.setLinvel({ x: lv.x + (v.x - lv.x) * k, y: lv.y, z: lv.z + (v.z - lv.z) * k }, true);
        }
        // Soft body: a springy squash that wobbles back.
        const rest = fetus.popped ? 0.72 : 0; // a deflated skin once it has burst
        fetus.squashVel += (-cfg.squishSpring * (fetus.squash - rest) - cfg.squishDamping * fetus.squashVel) * dt;
        fetus.squash += fetus.squashVel * dt;
        fetus.squash = Math.max(-0.35, Math.min(fetus.popped ? 0.85 : 0.55, fetus.squash));
        const q = fetus.squash;
        squish.scale.set(1 + 0.5 * q, 1 - q, 1 + 0.5 * q);
        this.impactSound(fetus, (s) => {
          fetus.prod(s);
          sfx.squelch(0.2 + 0.4 * s);
        });
      },
    };
    outer.traverse((o) => (o.userData.entity = fetus));
    this.pickables.push(outer);
    this.fetus = fetus;
  }

  /** Warmth reached fire: the straw catches and burns, taking the egg with it. */
  ignite() {
    const p = this.egg.body.translation();
    this.egg.burn = { t: 0, origin: new THREE.Vector3(p.x, p.y, p.z) };
    this.egg.mesh.userData.entity = null;
    for (const tuft of this.tufts) tuft.held = null;
    for (const tuft of this.tufts) this.foods.delete(tuft); // burnt straw is no food
    sfx.fireStart(tuning.fail.burnSpreadSec);
    sfx.buzz(80);
  }

  updateBurn(dt) {
    const f = tuning.fail;
    const burn = this.egg.burn;
    burn.t += dt;
    const spread = Math.min(1, burn.t / f.burnSpreadSec);
    const dying = Math.max(0, (burn.t - (f.burnToDeathSec - 2)) / 2); // last two seconds
    const strength = Math.max(0, 1 - dying) * Math.min(1, burn.t / 0.6);

    // Flames spread outward from the egg across the straw.
    const rate = 70 * strength;
    const iw = BOX.w / 2 - BOX.wall - 0.03;
    const id = BOX.d / 2 - BOX.wall - 0.03;
    const reach = 0.12 + spread * 0.7;
    let n = rate * dt;
    while (n > 0) {
      if (Math.random() < n) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * reach;
        const x = Math.max(-iw, Math.min(iw, burn.origin.x + Math.cos(a) * d));
        const z = Math.max(-id, Math.min(id, burn.origin.z + Math.sin(a) * d * 0.7));
        this.flames.spawn({
          pos: new THREE.Vector3(x, this.nestHeight(x, z) + 0.03, z),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.35 + Math.random() * 0.35, 0),
          life: 0.45 + Math.random() * 0.5,
          size: 0.07 + Math.random() * 0.09,
          grow: -0.6,
          colors: [new THREE.Color(0xfff2b0), new THREE.Color(0xff9a30), new THREE.Color(0xc02808), new THREE.Color(0x200000)],
        });
      }
      n -= 1;
    }
    if (Math.random() < dt * 10 * strength) {
      const x = burn.origin.x + (Math.random() - 0.5) * 0.6 * spread;
      this.smoke.spawn({
        pos: new THREE.Vector3(x, 0.45, burn.origin.z),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.4, 0),
        life: 2.2,
        size: 0.14,
        grow: 2,
        colors: [new THREE.Color(0x3a3430), new THREE.Color(0x141210)],
        opacity: 0.6,
      });
    }
    this.fireLight.position.set(burn.origin.x, 0.4, burn.origin.z);
    this.fireLight.intensity = (2.5 + Math.sin(this.time * 31) * 0.6 + Math.sin(this.time * 17) * 0.4) * strength;
    sfx.crackle(0.6 * strength, dt);

    // Straw and egg char; tufts shrivel to nothing.
    const char = Math.min(1, burn.t / (f.burnSpreadSec + 1.5));
    charStraw(char);
    if (!this.egg.gone) {
      const egg = this.egg.mesh.material;
      egg.emissive.setRGB(0.6 * strength * (1 - char), 0.15 * strength * (1 - char), 0);
      egg.color.setRGB(0.55 * (1 - char) + 0.06, 0.35 * (1 - char) + 0.05, 0.2 * (1 - char) + 0.04);
      this.egg.mesh.scale.setScalar(1 - 0.12 * char);
    }
    if (!burn.cracked && burn.t >= f.burnCrackSec) {
      burn.cracked = true;
      this.crackCharred();
    }
    for (const tuft of this.tufts) {
      if (tuft.gone) continue;
      const p = tuft.body.translation();
      const dist = Math.hypot(p.x - burn.origin.x, p.z - burn.origin.z);
      if (dist < reach) tuft.burned = Math.min(1, tuft.burned + dt / 1.5);
      tuft.mesh.scale.setScalar(Math.max(0.05, 1 - tuft.burned * 0.85));
      if (tuft.burned >= 1 && tuft.mesh.userData.entity) tuft.mesh.userData.entity = null;
    }

    if (!burn.ended && burn.t >= f.burnToDeathSec - 2) {
      burn.ended = true;
      sfx.fireStop(2);
    }
    if (!burn.dead && burn.t >= f.burnToDeathSec) {
      burn.dead = true;
      this.events.dispatchEvent({ type: 'eggDead', how: 'burned' });
    }
  }

  /** The charred egg splits open on a few blackened little bones. */
  crackCharred() {
    const at = this.removeEgg();
    sfx.crack(0.9);
    this.spawnShards(at, 6, charredShellMaterial(), 0.6);
    const floor = this.nestHeight(at.x, at.z);
    const bones = makeCharredBones(Math.floor(Math.random() * 1000));
    bones.forEach((b, i) => {
      const a = (i / bones.length) * Math.PI * 2 + Math.random();
      const d = i === 0 ? 0 : 0.03 + Math.random() * 0.07;
      b.position.set(at.x + Math.cos(a) * d, floor + 0.012, at.z + Math.sin(a) * d * 0.7);
      b.rotation.y = Math.random() * Math.PI * 2;
      if (i === 0) b.rotation.z = 0.3;
      this.scene.add(b);
    });
    for (let i = 0; i < 10; i++) {
      this.smoke.spawn({
        pos: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.1, at.y, at.z + (Math.random() - 0.5) * 0.08),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.2 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1),
        life: 1.5,
        size: 0.05,
        grow: 2,
        colors: [new THREE.Color(0x6a625a), new THREE.Color(0x2a2622)],
        opacity: 0.6,
      });
    }
  }

  // ---------------------------------------------------------------- the merchant's wares

  /** Put the ware the player bought from the merchant into the box. */
  spawnWare(kind) {
    return spawnWare(this, kind);
  }

  /** The bell rang at `at`: the beest heads there for a while. */
  callBeest(at) {
    const b = this.beest;
    if (!b || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    if (['singing', 'waiting'].includes(this.song.state)) return; // busy with the game
    b.called = { at: at.clone(), left: tuning.bell.callSec };
    b.lookAt = 0.6;
    this.lure?.outRung(); // (and a hand ringing out in the dark is drowned out, and sinks away)
  }

  /** A small mark in the corner for something the player has on: the thimble. */
  showHud(kind) {
    if (!this.hud) {
      this.hud = document.createElement('div');
      this.hud.className = 'hud';
      document.getElementById('stage')?.appendChild(this.hud);
    }
    if (!this.hud.querySelector(`.hud-${kind}`)) this.hud.insertAdjacentHTML('beforeend', `<div class="hud-${kind}"></div>`);
  }

  /** Bosch walks back out of the fog. */
  summonStranger() {
    if (!this.stranger) {
      const s = makeStrangerLit();
      s.position.set(-0.85, 0, -4.2); // just inside the fog
      this.scene.add(s);
      this.stranger = { mesh: s, leaving: false };
    }
    this.stranger.leaving = false;
    this.stranger.arriving = true;
    this.stranger.stopZ = 0.1; // beside the box, looking down into it
    this.stranger.mesh.position.x = -0.85;
    this.stranger.mesh.rotation.y = 0.7;
  }

  /**
   * The gift (5.1): the box, and all that's in it, hidden where it stands, and a copy of it,
   * closed, borne before him in his hands as he comes up out of the fog.
   */
  strangerCarriesBox() {
    const st = this.stranger;
    if (!st || st.carry) return;
    // (three.js copies userData as JSON, and a thing's userData points back at the thing: set it aside)
    const copy = (o) => {
      const kept = [];
      o.traverse((c) => {
        kept.push([c, c.userData]);
        c.userData = {};
      });
      const m = o.clone(true);
      for (const [c, u] of kept) c.userData = u;
      return m;
    };
    const parts = [this.boxBase, ...Object.values(this.walls).map((w) => w.mesh), this.lid.mesh, this.lock.mesh];
    const carry = new THREE.Group();
    for (const p of parts) carry.add(copy(p));
    carry.position.set(0, CARRY.y, CARRY.z);
    st.mesh.add(carry);
    st.carry = carry;
    this.giftHidden = new Map();
    this.hideGift();
  }

  /** The real box and all in it, kept out of sight while he carries its copy (things in it may show themselves). */
  hideGift() {
    const named = ['straw', 'egg', 'roach'];
    const all = [this.boxBase, ...Object.values(this.walls).map((w) => w.mesh), this.lid.mesh, this.lock.mesh, this.strawGroup];
    for (const o of this.scene.children) if (named.includes(o.userData.entity?.name)) all.push(o);
    for (const o of all) {
      if (!o) continue;
      if (!this.giftHidden.has(o)) this.giftHidden.set(o, o.visible);
      o.visible = false;
    }
  }

  /**
   * He sets the box down where it stands (and the real one's there in its place), and fades
   * away. `now`: at once (skipped).
   */
  strangerSetsDownBox(now = false) {
    const st = this.stranger;
    if (!st?.carry || st.settingDown != null) return;
    st.arriving = false;
    st.settingDown = now ? tuning.stranger.setDownSec : 0;
  }

  /** The box in place: the copy gone, the real one shown. */
  giftPlaced() {
    const st = this.stranger;
    st.carry?.removeFromParent();
    st.carry = null;
    for (const [o, v] of this.giftHidden ?? []) o.visible = v;
    this.giftHidden = null;
    this.giftDone = true;
    // and he fades away
    st.fade ??= 1;
  }

  /**
   * Bosch walking: an old man's lurch from foot to foot, rocking and bobbing, faster on
   * each step than between them; settling still when he stops.
   */
  updateStranger(dt) {
    const st = this.stranger;
    const m = st.mesh;
    if (st.carry && st.settingDown == null) this.hideGift();
    m.rotation.order = 'YXZ'; // so the rocking is about his own axes, whichever way he faces
    const walking = st.leaving || st.arriving;
    if (walking) {
      st.step = (st.step ?? 0) + dt * 3.6;
      st.sway = Math.min(1, (st.sway ?? 0) + dt * 3);
    } else {
      st.sway = Math.max(0, (st.sway ?? 0) - dt * 1.5);
    }
    const lurch = 0.55 + 0.45 * Math.abs(Math.cos(st.step ?? 0)); // quick on the step, slow on the stance
    const speed = tuning.stranger.walkSpeed * lurch * (0.4 + 0.6 * st.sway);
    if (st.leaving) {
      m.rotation.y = Math.min(Math.PI, m.rotation.y + dt * 2.5); // he turns his back first
      if (m.rotation.y > 2) m.position.z -= dt * speed;
      if (m.position.z < -8) {
        this.scene.remove(m);
        this.stranger = null;
        return;
      }
    } else if (st.arriving) {
      const stop = st.stopZ ?? -1.6;
      // slowing for the last steps
      m.position.z = Math.min(stop, m.position.z + dt * speed * Math.min(1, 0.35 + (stop - m.position.z) / 1.2));
      if (m.position.z >= stop) st.arriving = false;
    }
    const step = st.step ?? 0;
    const k = st.sway;
    m.rotation.z = Math.sin(step) * 0.075 * k; // weight from foot to foot
    m.rotation.x = (0.05 + 0.025 * Math.sin(step * 2)) * k; // stooping into each step
    m.position.y = Math.abs(Math.sin(step)) * 0.035 * k;
    if (st.carry && st.settingDown != null) {
      // stooping to set the box down, forward a little, where it'll stand
      this.hideGift();
      st.settingDown += dt;
      const p = Math.min(1, st.settingDown / tuning.stranger.setDownSec);
      const e = p * p * (3 - 2 * p);
      m.rotation.x += 0.3 * Math.sin(Math.PI * p);
      st.carry.position.set(-m.position.x * e, CARRY.y * (1 - e) - m.position.y * e, CARRY.z + (-m.position.z - CARRY.z) * e);
      if (p > 0.5) st.fade ??= 1; // (fading already as he lets go of it)
      if (p >= 1) {
        sfx.knock(0.5);
        this.giftPlaced();
      }
    }
    if (st.fade != null) {
      // fading away into the dark, his lantern with him
      if (!st.faded) {
        st.faded = true;
        const held = new Set();
        st.carry?.traverse((o) => held.add(o)); // (not the box)
        m.traverse((o) => {
          if (!o.material || held.has(o)) return;
          o.material = o.material.clone();
          o.material.transparent = true;
          o.userData.opacity = o.material.opacity;
        });
        m.traverse((o) => o.isLight && (o.userData.intensity = o.intensity));
      }
      st.fade = Math.max(0, st.fade - dt / tuning.stranger.fadeSec);
      m.traverse((o) => {
        if (o.isLight) o.intensity = (o.userData.intensity ?? o.intensity) * st.fade;
        else if (o.material && o.userData.opacity != null) o.material.opacity = o.userData.opacity * st.fade;
      });
      if (st.fade <= 0 && !st.carry) {
        this.scene.remove(m);
        this.stranger = null;
      }
    }
  }

  buildStranger() {
    const s = makeStrangerLit();
    s.position.set(0, 0, tuning.stranger.introFromZ); // out in the fog (the gift brings him up to the box)
    this.scene.add(s);
    this.stranger = { mesh: s, leaving: false };
  }

  /** Lock on the ground and lid open, for jumping straight to the egg. */
  openAtOnce() {
    const lock = this.lock;
    lock.attached = false;
    this.lid.locked = false;
    lock.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    lock.body.setTranslation({ x: 0.28, y: 0.06, z: 0.68 }, true);
    lock.body.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0.4)), true);
    this.lid.joint.setLimits(0, tuning.lid.maxAngle * DEG);
    const a = tuning.lid.maxAngle * DEG;
    const { d, h, lid: t } = BOX;
    // Rotate the lid about its hinge to the open stop.
    const hinge = new THREE.Vector3(0, h, -d / 2);
    const centre = new THREE.Vector3(0, t / 2, d / 2).applyAxisAngle(new THREE.Vector3(-1, 0, 0), a).add(hinge);
    this.lid.body.setTranslation(centre, true);
    this.lid.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-1, 0, 0), a), true);
    this.lid.opened = true;
    this.lid.prevAngle = a;
  }

  // ---------------------------------------------------------------- helpers

  /** Point under the finger on a level plane at the held object's height. */
  dragTarget(ndc, held, from = null) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    // A carried thing goes where the finger points on the floor (its height is worked out after),
    // so lifting it over a wall doesn't shift it back toward you.
    const planeY = held.lift !== undefined ? BOX.wall + 0.05 : held.height;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    const hit = new THREE.Vector3();
    held.clamped = true; // (pointing off above the ground: it can't follow)
    if (ray.ray.intersectPlane(plane, hit)) {
      const b = this.light.bounds;
      const raw = hit.clone();
      hit.x = Math.max(b.xMin + 0.1, Math.min(b.xMax - 0.1, hit.x));
      hit.z = Math.max(b.zMin + 0.1, Math.min(b.zMax - 0.1, hit.z));
      // (held back at the light's edge, the finger gone on past: the bag shows a copy at the finger)
      held.clamped = Math.hypot(raw.x - hit.x, raw.z - hit.z) > tuning.bag.ghostClamp;
      held.target.copy(hit);
      // Carried just above whatever is below it, lifted over a standing wall when
      // crossing into or out of the box.
      if (held.lift !== undefined) {
        let h = this.groundHeight(hit.x, hit.z) + held.lift;
        if (from && this.crossesWall(from, hit)) h = BOX.h + 0.12;
        held.height = h;
        held.target.y = h;
      }
    }
  }

  /** Would moving from a to b pass through a wall that's still standing? */
  crossesWall(a, b) {
    const { w, d } = BOX;
    const inside = (p) => Math.abs(p.x) < w / 2 && Math.abs(p.z) < d / 2;
    if (inside(a) === inside(b)) return false;
    const out = inside(a) ? b : a;
    const side = Math.abs(out.z) / (d / 2) > Math.abs(out.x) / (w / 2) ? (out.z > 0 ? 'front' : 'back') : out.x > 0 ? 'right' : 'left';
    return !this.walls[side].fallen;
  }

  /** Pull a held body toward its drag target. */
  holdBody(body, held) {
    const p = body.translation();
    const v = held.target.clone().sub(new THREE.Vector3(p.x, p.y, p.z)).multiplyScalar(14);
    if (v.length() > 6) v.setLength(6);
    body.setLinvel(v, true);
    const av = body.angvel();
    body.setAngvel({ x: av.x * 0.9, y: av.y * 0.9, z: av.z * 0.9 }, true);
  }

  /** Where the finger's ray meets a level plane at height y. */
  groundPoint(ndc, y) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit) ? hit : null;
  }

  /** Run fn after `seconds` of real time. */
  afterDelay(seconds, fn) {
    this.timers.push({ at: this.time + seconds, fn });
  }

  /** Play a sound when a loose body's velocity changes sharply (it hit something). */
  impactSound(entity, play) {
    const v = entity.body.linvel();
    const now = new THREE.Vector3(v.x, v.y, v.z);
    const change = now.distanceTo(entity.prevVel);
    if (change > 1.2 && !entity.held) play(Math.min(1, change / 4));
    entity.prevVel.copy(now);
  }

  pick(ndc) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    ray.camera = this.camera; // (sprites, a coin's glint, say, are hit-tested against it: without it they catch taps anywhere)
    // while the merchant is here, only his things can be touched
    const list = this.visit?.blocking ? this.visit.pickables : this.pickables;
    const hits = ray.intersectObjects([...(this.bag?.pickables() ?? []), ...(this.purseUI?.pickables() ?? []), ...list], true).filter((h) => h.object.userData.entity && h.object.userData.entity.pickable !== false && !(h.object.isSprite && !h.object.visible)); // (a hidden glint is no target)
    // Something with pickPriority (a skeleton clinging to the beest) wins over whatever is
    // just in front of it.
    if (hits.length) {
      const near = hits[0].distance;
      const pri = hits.find((h) => h.object.userData.entity.pickPriority && h.distance - near < 0.2);
      if (pri) hits.unshift(pri);
    }
    let got = null;
    for (const h of hits) {
      const entity = h.object.userData.entity;
      if (entity && entity.pickable !== false) {
        const normal = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
        got = { entity, point: h.point, normal, object: h.object };
        break;
      }
    }
    // nothing, or only the ground (the box's floor, a fallen wall): a small loose thing just missed still counts (5.5d)
    if (!this.visit?.blocking && this.groundish(got?.entity)) return this.way?.nearMiss(ndc) ?? got;
    return got;
  }

  /** Nothing, or what's only ground to stand on: the bare ground, the box's floor, a fallen wall. */
  groundish(entity) {
    return !entity || entity === this.waters?.ground || entity.name === 'box' || (/ wall$/.test(entity.name ?? '') && !!(entity.fallen || entity.fall));
  }

  setCamera(name, seconds = 1.5) {
    const p = CAMERA_POSES[name];
    const goal = {
      pos: new THREE.Vector3(...p.pos),
      look: new THREE.Vector3(...p.look),
      fov: p.fov ?? 58,
      rate: seconds > 0 ? 3 / seconds : 0,
    };
    this.camBase = { pos: goal.pos.clone(), look: goal.look.clone(), fov: goal.fov };
    if (seconds <= 0) {
      this.camera.position.copy(goal.pos);
      this.camLook.copy(goal.look);
      this.camera.fov = goal.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.camLook);
      this.camGoal = null;
    } else {
      this.camGoal = goal;
    }
  }

  /**
   * The view for a visitor walking up to stand behind the box (the merchant, Bruegel): the
   * merchant's pose, centred on where he'll stop, swung round him (and raised, if need be) until
   * nothing stands between it and him: the lid, the Fountain of Life, a throne, a bell, giant
   * mushrooms. He turns to face it once he's stopped (`visit.faceYaw`).
   */
  frameVisitor(visit, seconds = 2.5) {
    const cfg = tuning.visitor;
    // (centred on him, as the stranger is at the start: wherever the player had moved the yard
    // view to, that's let go, or it would carry the visitor's view off with it)
    this.pan.set(0, 0, 0);
    this.panning = false;
    this.recentring = false;
    const m = visit.mesh;
    const stand = new THREE.Vector3(m.position.x, 0, visit.stopZ);
    // his size, from what of him shows (not the invisible face to be poked)
    m.updateMatrixWorld(true);
    const bb = new THREE.Box3();
    m.traverseVisible((o) => o.isMesh && o.material?.visible !== false && !(o.material?.transparent && o.material.opacity < 0.2) && bb.expandByObject(o));
    const size = bb.isEmpty() ? new THREE.Vector3(0.6, 1.6, 0.4) : bb.getSize(new THREE.Vector3());
    const h = Math.min(2.2, Math.max(0.8, size.y));
    const w = Math.min(0.5, Math.max(0.2, size.x * 0.4));
    // the merchant's pose, as from where he stops (0, 0, -1)
    const p = CAMERA_POSES.merchant;
    const look = stand.clone().add(new THREE.Vector3(p.look[0], p.look[1], p.look[2] + 1));
    const eyeOff = new THREE.Vector3(...p.pos).sub(new THREE.Vector3(...p.look));
    // what of him must be seen: a grid over him, head to hips, shoulder to shoulder; his head and
    // chest above all (his waist is behind the box, as he stands)
    const grid = [];
    for (const fy of [0.94, 0.82, 0.7, 0.58, 0.46]) for (const fx of [-1, -0.5, 0, 0.5, 1]) grid.push([fx * w, h * fy, fy > 0.65 ? 20 : 0.5]);
    const blockers = this.sightBlockers(m);
    const ray = new THREE.Raycaster();
    const blocked = (eye) => {
      let n = blockers.some((b) => b.box.containsPoint(eye)) ? 1000 : 0;
      const side = new THREE.Vector3(eye.z - stand.z, 0, -(eye.x - stand.x)).normalize();
      for (const [x, y, weight] of grid) {
        const to = stand.clone().addScaledVector(side, x).setY(y);
        const d = eye.clone().sub(to);
        ray.set(to, d.clone().normalize());
        ray.far = d.length();
        for (const b of blockers) {
          if (!ray.ray.intersectsBox(b.box)) continue;
          if (ray.intersectObjects(b.meshes, false).length) {
            n += weight;
            break;
          }
        }
      }
      return n;
    };
    // nearest first: straight on, then swung further each way, then raised
    const tries = [];
    for (let a = 0; a <= cfg.turnMax + 1e-6; a += cfg.turnStep) {
      for (const sign of a ? [1, -1] : [1]) {
        for (const lift of [0, 0.5]) tries.push({ yaw: a * sign, lift, cost: a / cfg.turnStep + (lift ? 2.5 : 0) });
      }
    }
    tries.sort((x, y) => x.cost - y.cost);
    // the least hidden, the least swung
    let best = null;
    for (const t of tries) {
      const eye = look.clone().add(eyeOff.clone().applyAxisAngle(UP, t.yaw));
      eye.y += t.lift;
      const n = blocked(eye) + t.cost;
      if (!best || n < best.n) best = { eye, n };
    }
    // (looking down on him a little more, from higher)
    const goalLook = look.clone();
    goalLook.y -= (best.eye.y - look.y - eyeOff.y) * 0.25;
    visit.faceYaw = Math.atan2(best.eye.x - stand.x, best.eye.z - stand.z) * cfg.face;
    this.camBase = { pos: best.eye.clone(), look: goalLook.clone(), fov: p.fov };
    this.camGoal = { pos: best.eye, look: goalLook, fov: p.fov, rate: seconds > 0 ? 3 / seconds : 1e3 };
    if (seconds <= 0) {
      this.camera.position.copy(best.eye);
      this.camLook.copy(goalLook);
      this.camera.fov = p.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.camLook);
      this.camGoal = null;
    }
  }

  /**
   * What could stand between the view and a visitor: everything solid in the scene that rises
   * above knee height (not him, the ground, the view's own close-up rig, sprites or invisible
   * things), grouped by what it's part of, each with the box round it.
   */
  sightBlockers(except) {
    const out = [];
    this.scene.updateMatrixWorld(true);
    for (const top of this.scene.children) {
      if (top === except || top === this.camera || !top.visible) continue;
      const meshes = [];
      top.traverseVisible((o) => {
        if (!o.isMesh || o.isSprite) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.every((mt) => !mt || mt.visible === false || (mt.transparent && mt.opacity < 0.2) || mt.colorWrite === false)) return;
        meshes.push(o);
      });
      if (!meshes.length) continue;
      const box = new THREE.Box3();
      for (const o of meshes) box.expandByObject(o);
      if (box.max.y < 0.45 || box.max.y - box.min.y < 0.05) continue;
      out.push({ box, meshes });
    }
    return out;
  }

  // ---------------------------------------------------------------- per frame

  /** dt: game time (follows debug speed). realDt: wall-clock time, for physics and feel. */
  update(dt, realDt) {
    this.clock = (this.clock ?? 0) + dt; // game time since this run began (for the death summary: 5.8)
    // While the merchant bargains, the world holds still: only he moves, so there's time to
    // read and choose. (The skeletons, flies, hunger and every other timer wait.)
    if (this.visit?.blocking) {
      this.visit.update(realDt, dt);
      // (the little moves of a visit's own things: a coin sliding back into the purse, flying into a hand)
      this.animations = this.animations.filter((fn) => fn(realDt, dt));
      this.bag.update(realDt);
      this.purseUI.update(realDt);
      this.updateCamera(realDt);
      this.seeThrough.update(realDt);
      return;
    }
    this.time += realDt;
    // the world ended (5.9): nothing of it runs any more, only what comes after (the merchant's
    // last visit, the egg, Eden)
    if (this.voided) return this.updateVoid(dt, realDt);

    // Physics runs at normal speed whatever the debug time-speed is.
    this.accum += realDt;
    let steps = 0;
    while (this.accum >= FIXED_DT && steps < 4) {
      this.world.step();
      this.accum -= FIXED_DT;
      steps++;
    }
    if (steps === 4) this.accum = 0;

    for (const { body, object, skip } of this.synced) {
      if (skip?.()) continue;
      const p = body.translation();
      const q = body.rotation();
      object.position.set(p.x, p.y, p.z);
      object.quaternion.set(q.x, q.y, q.z, q.w);
    }

    this.lid.update(realDt);
    this.updateWalls(realDt);
    this.updateNudged(realDt);
    this.updateHeld();
    for (const drop of this.blood ?? []) if (!drop.gone) drop.update();
    for (const poop of this.poops ?? []) if (!poop.gone) poop.update(realDt, dt);
    if (this.seed && !this.seed.gone) this.seed.update();
    // up close to the beest, what comes after it out in the world holds still (5.5, up close)
    const still = this.closeup.active || this.bookView?.active; // (up close to the beest, or the book)
    if (!still) this.updateFlies(realDt, dt);
    if (!still) this.horde?.update(realDt, dt);
    updateWares(this, realDt, dt);
    this.fire.update(realDt, dt);
    // (how long it's been shut in, every wall standing: a hatchling pecks its way out, in time)
    if (this.beest && !Object.values(this.walls).some((w) => w.fallen || w.fall)) this.boxedSec = (this.boxedSec ?? 0) + dt;
    this.light.update(realDt, dt);
    this.song.update();
    if (!still) this.cherubs.update(realDt, dt);
    updateWares2(this, realDt, dt, still);
    this.decay.update(dt);
    if (!still) this.roaches.update(realDt, dt);
    this.shrine.update(realDt, dt);
    this.fealty.update(dt);
    this.gems.update(realDt, dt);
    this.sigils.update(realDt, dt);
    this.braziers?.update(realDt, dt);
    this.fanFlowers?.update(realDt, dt);
    this.pet?.update(realDt, dt);
    updateReading(this, this.beest, dt);
    updatePraying(this, this.beest, realDt, dt);
    spreadSpores(this, dt); // (a capped fungal beest's spores: mushrooms come up round it)
    if (!still) this.boneAge.update(realDt, dt);
    this.waters.update(realDt, dt);
    this.stain.update(realDt, dt);
    if (!still) this.hares.update(realDt, dt);
    if (!still) this.gardenAge.update(realDt, dt);
    if (!still) this.cats.update(realDt, dt);
    this.minstrel.update(realDt, dt);
    this.band.update(realDt, dt);
    this.birds.update(realDt, dt);
    this.offering.update(realDt, dt);
    this.adult.update(realDt, dt);
    this.fourth.update(realDt, dt);
    this.throne.update(realDt, dt);
    this.peach.update(realDt, dt);
    this.torches.update(realDt, dt);
    if (!still) this.hounds.update(realDt, dt);
    if (!still) this.lure.update(realDt, dt);
    if (!still) this.frogs.update(realDt, dt);
    if (!still) this.unicorns.update(realDt, dt);
    this.fountain.update(realDt, dt);
    this.belfry.update(realDt, dt);
    this.seeThrough.update(realDt);
    this.fungus.update(realDt, dt);
    updateSponges(this, dt);
    this.trapdoors.update(realDt, dt);
    this.bag.update(realDt);
    this.purseUI.update(realDt);
    this.dweller.update(realDt, dt);
    this.fishFolk.update(realDt, dt);
    this.orb.update(realDt, dt);
    this.regalia.update(realDt, dt);
    this.endgame.update(realDt, dt);
    this.julafton?.update(realDt, dt); // (the Christmas gift: julafton.js)
    this.provision.update(realDt, dt);
    this.heart.update(realDt, dt);
    this.feeding.update(realDt, dt);
    this.way.update(realDt);
    this.night.update(realDt, dt);
    // fewer draw calls: what's settled in the scene batched (and any merge undone the moment its parts move)
    if (tuning.render.batchParts) {
      this.batchIn -= realDt;
      if (this.batchIn <= 0) {
        this.batchIn = 0.5;
        this.batcher.sweep(this.scene, this.time, [this.beest?.mesh].filter(Boolean));
      }
    }
    this.updatePools(realDt);
    this.visit?.update(realDt, dt);
    if (!this.lock.gone) this.lock.update(realDt);
    for (const tuft of this.tufts) if (!tuft.gone) tuft.update(realDt);
    this.fetus?.update(realDt);
    this.egg.update(realDt, dt);
    if (this.egg.burn) this.updateBurn(realDt);
    this.beest?.update(realDt, dt);
    this.eden?.update(realDt, dt); // (the rebirth: eden.js)
    this.doom.update(realDt, dt); // (after the beest: it lays out the corpse the beest's own update would pose)
    this.smoke.update(realDt);
    this.flames.update(realDt);

    this.animations = this.animations.filter((fn) => fn(realDt, dt));
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.fn();

    if (this.stranger) this.updateStranger(realDt);

    this.updateLightSpread(realDt);
    this.updateView(realDt);
    this.updateCamera(realDt);
  }

  /** After the end of the world (5.9): only the rebirth and what it brings runs. */
  updateVoid(dt, realDt) {
    this.horde?.update(realDt, dt); // (Adam and Eve: eden.js drives them)
    this.waters.update(realDt, dt);
    this.stain.update(realDt, dt);
    this.bag.update(realDt);
    this.purseUI.update(realDt);
    this.visit?.update(realDt, dt);
    this.beest?.update(realDt, dt);
    this.eden?.update(realDt, dt);
    this.smoke.update(realDt);
    this.flames.update(realDt);
    this.animations = this.animations.filter((fn) => fn(realDt, dt));
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.fn();
    this.updateLightSpread(realDt);
    this.updateView(realDt);
    this.updateCamera(realDt);
  }

  // ---------------------------------------------------------------- moving the view

  /** Where the view would be, unmoved: the yard view's framing, or the stage's own pose. */
  viewBase() {
    if (this.yardView) {
      const f = this.light.framing(CAMERA_POSES.yard);
      return { pos: f.pos, look: f.look, fov: 58, k: f.k };
    }
    return this.camBase ?? { pos: this.camera.position.clone(), look: this.camLook.clone(), fov: this.camera.fov };
  }

  /**
   * Keep the view within reach of the light: where it's looking (the base's look, moved by `pan`)
   * no further than `world.peer` past the edge of the light round the box or of any other light
   * (a candle, a torch, a garden, the sigils' ball of light), and inside the world.
   */
  clampPan() {
    const cfg = tuning.world;
    const base = this.viewBase().look;
    const at = new THREE.Vector3(base.x + this.pan.x, 0, base.z + this.pan.z);
    const discs = [{ x: 0, z: 0, r: this.lightRadius }, ...this.light.lights()];
    const orb = this.sigils?.orb?.mesh.position;
    if (orb) discs.push({ x: orb.x, z: orb.z, r: 0.6 });
    let best = null;
    let bestOut = Infinity;
    for (const d of discs) {
      const out = Math.hypot(at.x - d.x, at.z - d.z) - (d.r + cfg.peer);
      if (out <= 0) {
        best = null;
        bestOut = 0;
        break;
      }
      if (out < bestOut) {
        bestOut = out;
        best = d;
      }
    }
    if (best) {
      // back to the edge of the nearest light's reach
      const dir = new THREE.Vector3(at.x - best.x, 0, at.z - best.z).normalize();
      at.set(best.x, 0, best.z).addScaledVector(dir, best.r + cfg.peer);
    }
    if (Math.hypot(at.x, at.z) > cfg.radius) at.setLength(cfg.radius);
    this.pan.set(at.x - base.x, 0, at.z - base.z);
  }

  /** Two fingers down: in the yard view they pinch it in and out (between close and wide). */
  pinchStart() {
    if (!this.yardView || this.visit?.ownCamera || this.visit?.blocking || this.closeup?.active) return false;
    this.pinching = true;
    return true;
  }

  /**
   * The fingers moved apart by `ratio` (or the mouse wheel turned): the view comes in that much
   * (apart) or goes back (together), between close (0) and wide (1).
   */
  pinchBy(ratio) {
    if (!this.yardView) return;
    // how far apart close and wide are, in the log of the distance
    const wide = this.light.framing(CAMERA_POSES.yard, 1);
    const span = Math.log(wide.k / wide.close);
    if (span < 1e-3) return;
    this.zoomOut = Math.max(0, Math.min(1, this.zoomOut - (Math.log(ratio) * tuning.dark.pinchRate) / span));
  }

  pinchEnd() {
    this.pinching = false;
  }

  /** How much finer to render: the yard view pulled back past its close distance (5.5, moving the view). */
  get detail() {
    if (!this.yardView || this.visit?.ownCamera) return 1;
    const p = CAMERA_POSES.yard;
    const close = (this.viewClose ?? 1) * Math.hypot(p.pos[0] - p.look[0], p.pos[1] - p.look[1], p.pos[2] - p.look[2]);
    return Math.max(1, this.camera.position.distanceTo(this.camLook) / close);
  }

  /** A drag begins on the bare ground: if the view can move here, it does. */
  panStart() {
    if (!this.canPan || this.visit?.ownCamera || this.visit?.blocking || this.closeup?.active) return false;
    this.panning = true;
    return true;
  }

  /** The finger dragged from `from` to `to` (NDC): the ground follows it. */
  panBy(from, to) {
    const a = this.groundPoint(from, 0);
    const b = this.groundPoint(to, 0);
    if (!a || !b) return;
    this.movePan(a.sub(b).setY(0));
  }

  /** The view moved by `d` (as far as the light allows), at once (the ground stays under the finger). */
  movePan(d) {
    const before = this.pan.clone();
    this.pan.add(d);
    this.clampPan();
    const moved = this.pan.clone().sub(before);
    this.camera.position.add(moved);
    this.camLook.add(moved);
    this.camera.lookAt(this.camLook);
  }

  panEnd() {
    this.panning = false;
  }

  /** Back home: the view returns to where it'd be unmoved. */
  recentre() {
    this.pan.set(0, 0, 0);
    this.recentring = true;
  }

  /**
   * Every frame: carrying something to the screen's edge moves the view that way; the view kept
   * within the light (it drifts back if a light it was in goes); and the beest, off the screen and
   * in danger, calls out (from its side).
   */
  updateView(realDt) {
    const cfg = tuning.world;
    if (!this.canPan) return;
    // carrying something near the edge of the screen: the view moves that way
    const f = this.carryNdc;
    const carrying = !!this.beest?.held || [...this.holdables].some((e) => e.held);
    if (f && carrying && !this.visit?.ownCamera && !this.closeup?.active) {
      const ex = Math.abs(f.x) > cfg.edgeAt ? Math.sign(f.x) * (Math.abs(f.x) - cfg.edgeAt) / (1 - cfg.edgeAt) : 0;
      const ey = Math.abs(f.y) > cfg.edgeAt ? Math.sign(f.y) * (Math.abs(f.y) - cfg.edgeAt) / (1 - cfg.edgeAt) : 0;
      if (ex || ey) {
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
        const ahead = this.camLook.clone().sub(this.camera.position).setY(0).normalize();
        this.movePan(right.multiplyScalar(ex).addScaledVector(ahead, ey).multiplyScalar(cfg.edgeSpeed * realDt));
        // what's carried keeps under the finger as the ground moves
        for (const ent of this.holdables) if (ent.held) this.dragTarget(f, ent.held, ent.body.translation());
        if (this.beest?.held) this.dragTarget(f, this.beest.held, this.beest.pos);
      }
    }
    if (!this.panning) this.clampPan(); // (a light gone: back toward one)
    // off the screen, and in danger: it calls out, from its side
    const b = this.beest;
    if (!b || b.state === 'dead') return;
    const p = b.mesh.position.clone().project(this.camera);
    const off = Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05 || p.z > 1;
    const danger = b.grabbedBy?.size > 0 || (b.darkness ?? 0) > 0 || b.state === 'taken' || b.veryHungry?.() || (b.lurk ?? 0) > 0.3;
    this.callIn = (this.callIn ?? 0) - realDt;
    if (off && danger && this.callIn <= 0) {
      this.callIn = cfg.callEverySec;
      sfx.cry(Math.max(-1, Math.min(1, p.x)));
    }
  }

  updateCamera(realDt) {
    // the yard view pulls back to take in a candle's light out past the box
    // (taking out the last frame's jolt, so the camera moves from where it really is)
    if (this.shakeOff) {
      this.camera.position.sub(this.shakeOff);
      this.camLook.sub(this.shakeLookOff);
      this.shakeOff = null;
    }
    if (this.yardView && !this.visit?.ownCamera) {
      const f = this.light.framing(CAMERA_POSES.yard);
      // (moved by the player: the framing carried along with it)
      this.viewClose = f.close;
      // (and drifting after the beest: wayfinding.js)
      const fol = this.way?.follow ?? new THREE.Vector3();
      this.camGoal = { pos: f.pos.add(this.pan).add(fol), look: f.look.add(this.pan).add(fol), fov: 58, rate: this.panning || this.pinching || this.carryNdc ? 12 : this.recentring ? 3 : 1.2 };
      if (this.recentring && this.camera.position.distanceTo(this.camGoal.pos) < 0.01) this.recentring = false;
      this.scene.fog.near = 3.2 * f.k;
      this.scene.fog.far = 8 * f.k;
    } else if (!this.visit?.ownCamera && this.camBase && (this.pan.lengthSq() > 1e-6 || this.recentring)) {
      // a stage's own view, moved by the player
      const b = this.camBase;
      this.camGoal = { pos: b.pos.clone().add(this.pan), look: b.look.clone().add(this.pan), fov: b.fov, rate: this.panning || this.carryNdc ? 12 : 3 };
      if (this.recentring && this.camera.position.distanceTo(this.camGoal.pos) < 0.01) this.recentring = false;
    }
    if (this.camGoal) {
      const k = 1 - Math.exp(-this.camGoal.rate * realDt);
      this.camera.position.lerp(this.camGoal.pos, k);
      this.camLook.lerp(this.camGoal.look, k);
      this.camera.fov += (this.camGoal.fov - this.camera.fov) * k;
      this.camera.updateProjectionMatrix();
      if (this.camera.position.distanceTo(this.camGoal.pos) < 0.002) this.camGoal = null;
    }
    // the ground shaking: the camera jolts about where it would be
    if (this.shake > 0) {
      this.shakeOff = new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(this.shake);
      this.shakeLookOff = this.shakeOff.clone().multiplyScalar(0.3);
      this.camera.position.add(this.shakeOff);
      this.camLook.add(this.shakeLookOff);
    }
    this.camera.lookAt(this.camLook);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    sfx.fireStop(0.3);
    this.visit?.dispose();
    this.hud?.remove();
    this.purseUI?.dispose();
    this.way?.dispose();
    this.world.free();
    this.scene.traverse((o) => o.geometry?.dispose());
  }
}
