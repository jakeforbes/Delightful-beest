// One run of the game: the scene, the camera, the physics world and the objects
// in it. A new Session is made on every restart or debug reset.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { groundTexture, flameTexture, puffTexture, rng } from '../render/textures.js';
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
  shapeBeest,
  makeShadowHand,
  rollTint,
  charredShellMaterial,
  crackedEggMaterial,
  charStraw,
  resetMaterials,
} from './models.js';
import { Particles } from './effects.js';
import { EggSim } from '../sim/egg.js';
import { traitsFromEgg } from '../sim/traits.js';

const DEG = Math.PI / 180;
const FIXED_DT = 1 / 60;

// Collision groups: (membership << 16) | filter
const G_WORLD = 0x0001;
const G_LID = 0x0002;
const G_LOOSE = 0x0004;
const groups = (member, filter) => (member << 16) | filter;

/** The stranger with a faint lantern glow, so he shows in the dark. */
function makeStrangerLit() {
  const s = makeStranger();
  const glow = new THREE.PointLight(0xffb070, 1.6, 2.6, 1);
  glow.position.set(0, 1.1, 0.5);
  s.add(glow);
  return s;
}

export const CAMERA_POSES = {
  stranger: { pos: [0, 1.45, 2.6], look: [0, 1.15, -1.6] },
  box: { pos: [0, 2.2, 2.5], look: [0, 0.2, 0.15] },
  egg: { pos: [0, 1.85, 1.05], look: [0, 0.12, 0.0] },
  hatchling: { pos: [0, 2.05, 1.5], look: [0, 0.08, -0.02] },
  yard: { pos: [0, 2.6, 2.55], look: [0, 0.0, 0.2] }, // wider, once a wall is down
  mourn: { pos: [0.15, 1.8, 2.5], look: [-0.4, 0.75, 0.05] },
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
    this.animations = []; // functions (dt) => keepGoing
    this.timers = []; // { at, fn } in real time
    this.nudgeables = new Set(); // loose bodies moved by strokes (see nudge)
    resetMaterials();

    // --- scene
    const fogColor = 0x0b0806;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.Fog(fogColor, 3.2, 8);
    // A pool of warm light on the box; dim, cold moonlight everywhere else.
    this.scene.add(new THREE.AmbientLight(0x6b5a4a, 0.42));
    const moon = new THREE.DirectionalLight(0x7d86a8, 0.35);
    moon.position.set(-1.5, 3, 2);
    this.scene.add(moon);
    const spotPos = new THREE.Vector3(0.5, 3.4, 1.3);
    const spot = new THREE.SpotLight(0xffd9a0, 2.6, 0, 1, 0.45, 0);
    spot.position.copy(spotPos);
    spot.target.position.set(0, 0, 0.05);
    spot.angle = Math.atan((tuning.dark.lightRadius + 0.25) / spotPos.distanceTo(spot.target.position));
    this.scene.add(spot, spot.target);

    this.camera = new THREE.PerspectiveCamera(58, game.ps1.aspect, 0.05, 30);
    this.camLook = new THREE.Vector3();
    this.camGoal = null;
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
    if (preset === 'start') this.buildStranger();
    if (preset === 'opened') this.openAtOnce();
  }

  // ---------------------------------------------------------------- building

  buildGround() {
    const tex = groundTexture();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30, 10, 10), ps1Lambert({ map: tex }));
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const c = RAPIER.ColliderDesc.cuboid(15, 0.5, 15).setTranslation(0, -0.5, 0).setFriction(0.9);
    this.world.createCollider(c.setCollisionGroups(groups(G_WORLD, 0xffff)), body);
    // Invisible walls keep loose things within the view.
    const walls = [
      [1.0, 1, 0, 0.05, 2, 3], // right
      [-1.0, 1, 0, 0.05, 2, 3], // left
      [0, 1, 1.35, 2, 2, 0.05], // front
      [0, 1, -1.1, 2, 2, 0.05], // back
    ];
    for (const [x, y, z, hx, hy, hz] of walls) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(groups(G_WORLD, G_LOOSE)),
        body,
      );
    }
  }

  buildBox() {
    const { w, d, wall } = BOX;
    const { base, walls } = makeBoxBody();
    this.scene.add(base);
    this.boxBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, wall / 2, d / 2)
        .setTranslation(0, wall / 2, 0)
        .setFriction(0.8)
        .setCollisionGroups(groups(G_WORLD, G_LOOSE)),
      this.boxBody,
    );
    this.box = { name: 'box', onTap: () => sfx.knock(0.8) };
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
        RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.8).setCollisionGroups(groups(G_WORLD, G_LOOSE)),
        body,
      );
      const inward = centre.clone().sub(mesh.position).setY(0).normalize();
      const wallEntity = {
        name: `${name} wall`,
        side: name,
        body,
        mesh,
        inward,
        canFall: name !== 'back',
        taps: 0,
        shake: 0,
        fall: null, // { t, axis, pivot, offset, angle } while falling
        fallen: false,
        home: mesh.position.clone(),
        onTap: (e) => this.tapWall(wallEntity, e),
      };
      mesh.traverse((o) => (o.userData.entity = wallEntity));
      this.pickables.push(mesh);
      this.walls[name] = wallEntity;
    }
  }

  /** A tap on a wall. From the inside, enough of them knock it flat. */
  tapWall(wall, e) {
    // Its inside face, or its top edge (knocking down on the rim from inside the box).
    const fromInside = e.normal && (e.normal.dot(wall.inward) > 0.5 || e.normal.y > 0.7);
    if (!fromInside || !wall.canFall || wall.fallen || wall.fall) {
      sfx.knock(0.8);
      return;
    }
    wall.taps++;
    wall.shake = 1;
    sfx.knock(0.8 + 0.05 * wall.taps);
    if (wall.taps >= tuning.box.wallTapsToFall - 2) sfx.creak(1);
    sfx.buzz(10);
    if (wall.taps >= tuning.box.wallTapsToFall) this.dropWall(wall);
  }

  /** The wall tips outward about its bottom outer edge and lands flat. */
  dropWall(wall) {
    const { w, d, wall: t } = BOX;
    const out = wall.inward.clone().negate();
    // pivot: bottom outer edge; axis: along the wall, turning the top outward
    const pivot = new THREE.Vector3(wall.home.x + out.x * (t / 2), 0, wall.home.z + out.z * (t / 2));
    const axis = new THREE.Vector3(0, 1, 0).cross(out).normalize();
    wall.fall = { t: 0, axis, pivot, offset: wall.home.clone().sub(pivot), angle: 0, vel: 0 };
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
      } else if (wall.shake > 0 && !wall.fallen) {
        wall.shake = Math.max(0, wall.shake - dt * 4);
        const j = wall.shake * 0.006 * Math.sin(this.time * 80);
        wall.mesh.position.copy(wall.home).addScaledVector(wall.inward, j);
      }
    }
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
        .setCollisionGroups(groups(G_LID, G_LOOSE)),
      body,
    );
    const joint = this.world.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: h, z: -d / 2 }, { x: 0, y: -t / 2, z: -d / 2 }, { x: -1, y: 0, z: 0 }),
      this.boxBody,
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
      onTap: () => sfx.knock(0.7),
      onDragStart: () => {
        lid.dragging = true;
        lid.startAngle = lid.angle();
      },
      onDragMove: (e) => {
        const deg = (-e.totalDy / e.cssHeight) * tuning.lid.dragDegPerScreen;
        const target = Math.max(0, Math.min(tuning.lid.maxAngle * DEG, lid.startAngle + deg * DEG));
        joint.configureMotorPosition(target, 600, 50);
        if (lid.locked && target > tuning.lid.lockedPlay * DEG) this.lock.strain();
      },
      onDragEnd: () => {
        lid.dragging = false;
        joint.configureMotorPosition(0, 0, 0.6);
      },
      update: (dt) => {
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
        if (lock.attached) {
          lock.taps++;
          lock.shake = 1;
          sfx.rattle(1);
          sfx.buzz(12);
          if (lock.taps >= tuning.lock.tapsToBreak) lock.breakOff();
        } else {
          // Taps on the fallen lock (sharpening comes in a later milestone).
          lock.looseTaps++;
          sfx.tink(1);
          body.applyImpulse({ x: (Math.random() - 0.5) * 0.05, y: 0.12, z: 0 }, true);
          body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.004, y: 0, z: (Math.random() - 0.5) * 0.004 }, true);
        }
      },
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
        this.dragTarget(e.ndc, lock.held);
      },
      onDragEnd: (e) => {
        if (lock.attached) return this.lid.onDragEnd(e);
        lock.held = null;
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
        .setCollisionGroups(groups(G_WORLD, G_LOOSE)),
      this.boxBody,
    );
    this.buildTufts();
    this.buildEgg();
    this.flames = new Particles(this.scene, flameTexture(), { max: 90, additive: true });
    this.smoke = new Particles(this.scene, puffTexture(), { max: 50 });
    this.fireLight = new THREE.PointLight(0xff7a20, 0, 2.5, 1.5);
    this.fireLight.position.set(0, 0.35, 0);
    this.scene.add(this.fireLight);
  }

  /** Height of whatever is underfoot at (x, z): straw, the box's rim, a fallen wall or the ground. */
  groundHeight(x, z) {
    const { w, d, h, wall } = BOX;
    if (Math.abs(x) < w / 2 - wall && Math.abs(z) < d / 2 - wall) return this.nestHeight(x, z);
    if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) return wall;
    const flat = (name, inside) => this.walls?.[name]?.fallen && inside;
    if (flat('front', Math.abs(x) <= w / 2 && z > d / 2 && z < d / 2 + h)) return wall;
    if (flat('left', x < -w / 2 && x > -w / 2 - h && Math.abs(z) < d / 2)) return wall;
    if (flat('right', x > w / 2 && x < w / 2 + h && Math.abs(z) < d / 2)) return wall;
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
          body.applyImpulse({ x: (Math.random() - 0.5) * 0.004, y: 0.012, z: (Math.random() - 0.5) * 0.004 }, true);
          body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.0002, y: (Math.random() - 0.5) * 0.0002, z: 0 }, true);
        },
        onDragStart: (e) => {
          tuft.held = { target: new THREE.Vector3(), height: body.translation().y + 0.18 };
          this.dragTarget(e.ndc, tuft.held);
          sfx.rustle(1);
        },
        onDragMove: (e) => {
          this.dragTarget(e.ndc, tuft.held);
          if (Math.abs(e.dx) + Math.abs(e.dy) > 3) sfx.rustle(0.5);
        },
        onDragEnd: () => {
          tuft.held = null;
          sfx.rustle(0.8);
        },
        update: () => {
          if (tuft.held) this.holdBody(body, tuft.held);
          this.impactSound(tuft, (s) => sfx.rustle(0.4 + s));
        },
      };
      mesh.userData.entity = tuft;
      this.pickables.push(mesh);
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
        }
        egg.feedback(dt);
        if (egg.hatch) this.updateHatch(dt);
      },
      /** The creature inside stirs (care 1) or shakes (care 2+). */
      stir: (gameDt) => {
        if (sim.dead || sim.care < 1) return;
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
        this.world.removeCollider(shard.collider, true);
        shard.collider = makeCollider(shard.scale);
        // a chip flies off as it breaks
        body.applyImpulse({ x: (Math.random() - 0.5) * 0.001, y: 0.0015 * shard.scale, z: (Math.random() - 0.5) * 0.001 }, true);
        body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 2e-5, y: 0, z: (Math.random() - 0.5) * 2e-5 }, true);
      },
      onRollMove: (e) => this.nudge(shard, e, 0.9, 1.4),
      crumble: () => {
        this.dustPuff(body.translation(), charred, 10);
        sfx.rustle(0.6);
        this.scene.remove(mesh);
        this.synced = this.synced.filter((x) => x !== sync);
        this.pickables = this.pickables.filter((x) => x !== mesh);
        this.nudgeables.delete(shard);
        this.world.removeRigidBody(body);
      },
    };
    mesh.userData.entity = shard;
    this.pickables.push(mesh);
    this.nudgeables.add(shard);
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
    const t = traits;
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
        zMin: -lim.z,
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
      onTap: () => {
        if (beest.state === 'dead') return sfx.squelch(0.3);
        sfx.squawk(beest.state === 'weak' ? 0.3 : 1);
        sfx.buzz(10);
        beest.startle = 1;
        if (beest.state === 'idle' || beest.state === 'wobble') {
          const away = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
          beest.startHop(pos.clone().addScaledVector(away, 0.07), 0.8);
        }
      },
      /** Strokes nudge it along the ground (back toward the light, say). */
      onRollMove: (e) => {
        if (beest.state === 'dead' || beest.state === 'taken' || !e.prevNdc) return;
        const y = pos.y + 0.08;
        const a = this.groundPoint(e.prevNdc, y);
        const b = this.groundPoint(e.ndc, y);
        if (!a || !b) return;
        const move = b.sub(a).setY(0).multiplyScalar(0.9);
        if (move.length() > 0.06) move.setLength(0.06);
        beest.hop = null;
        const next = clampTo(pos.clone().add(move));
        pos.x = next.x;
        pos.z = next.z;
        if (move.length() > 0.004) beest.heading = Math.atan2(move.z, -move.x); // shoved, it faces back at you
        beest.lean = Math.min(1, beest.lean + 0.1);
        if (Math.random() < 0.05) sfx.squawk(0.4);
        sfx.rustle(0.3);
      },
      onRubReversal: (e) => {
        if (beest.state === 'dead' || beest.state === 'taken') return;
        beest.lean = Math.min(1, beest.lean + 0.35);
        if (e.reversals % 2 === 0) (beest.state === 'weak' ? sfx.peep : sfx.chirp)(0.6);
      },
      /** Hop toward `to`. A witless beest doesn't notice the walls. */
      startHop: (to, height = 1) => {
        const clamped = clampTo(to);
        const hitWall = clamped.distanceTo(to) > 0.01;
        beest.hop = { from: pos.clone(), to: clamped, t: 0, height, bonk: hitWall };
        beest.heading = Math.atan2(-(to.z - pos.z), to.x - pos.x);
      },
      chooseHop: () => {
        const d = rand(cfg.hopDistance) * (0.6 + 0.4 * t.vigour) * (1 + 0.6 * t.mania);
        let a;
        if (t.wit < 0.35) {
          a = Math.random() * Math.PI * 2; // anywhere, walls or not
        } else {
          a = beest.heading + (Math.random() - 0.5) * 2.2;
          // a sensible beest turns away from walls, and from the dark
          const ahead = pos.clone().add(new THREE.Vector3(Math.cos(a) * d, 0, -Math.sin(a) * d));
          const b = bounds();
          const blocked = ahead.x < b.xMin || ahead.x > b.xMax || ahead.z < b.zMin || ahead.z > b.zMax;
          const tooDark = Math.hypot(ahead.x, ahead.z) > dark.lightRadius * (0.55 + 0.35 * (1 - t.wit));
          if (blocked || tooDark) a = Math.atan2(pos.z, -pos.x) + (Math.random() - 0.5);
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
        beest.squash = 1;
        sfx.rustle(0.35);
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
      updateDark: (dt) => {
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
        const inDark = Math.hypot(pos.x, pos.z) > dark.lightRadius;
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
      curlHands: (curl) => {
        for (const hand of beest.hands.userData.hands) {
          for (const finger of hand.userData.fingers) {
            finger.forEach((joint, k) => (joint.rotation.x = curl * (0.5 + 0.35 * k) + Math.sin(beest.t * 9 + k) * 0.05));
          }
        }
      },
      update: (dt) => {
        beest.t += dt;
        if (beest.state === 'taken') return beest.updateDark(dt);
        const st = beest.state;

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
        if (beest.state === 'idle' && !beest.hop) {
          if (beest.pecks > 0 && beest.peck <= 0) {
            beest.pecks--;
            beest.peck = 1;
            sfx.bonk(0.5);
          }
          beest.hopIn -= dt;
          if (beest.hopIn <= 0 && beest.pecks <= 0) {
            beest.hopIn = rand(cfg.hopEverySec) / pace;
            const roll = Math.random();
            if (roll < 0.25) {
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
          hop.t += (dt / cfg.hopSec) * (0.8 + 0.4 * pace);
          const k = Math.min(1, hop.t);
          pos.lerpVectors(hop.from, hop.to, k);
          lift = Math.sin(Math.PI * k) * cfg.hopHeight * hop.height * (0.6 + 0.4 * t.vigour);
          if (k >= 1) beest.land();
        }
        pos.y = this.groundHeight(pos.x, pos.z);
        body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
        mesh.position.set(pos.x, pos.y + lift, pos.z);
        if (beest.updateDark(dt)) return;
        let turn = beest.heading - mesh.rotation.y;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round
        mesh.rotation.y += turn * Math.min(1, dt * 10);

        // --- body language
        const down = beest.state === 'weak' || beest.state === 'dead';
        const trembling = beest.state === 'wobble' ? 1 - beest.t / cfg.wobbleSec : beest.state === 'weak' ? 0.5 : 0;
        const sway = (1 - t.balance) * 0.25 * Math.sin(beest.t * 2.7) + (1 - t.balance) * 0.08 * Math.sin(beest.t * 7.1);
        beest.squash = Math.max(0, beest.squash - dt * 5);
        beest.peck = Math.max(0, beest.peck - dt * 2.5 * (1 + t.mania));
        beest.lean = Math.max(0, beest.lean - dt * 0.8);
        beest.startle = Math.max(0, beest.startle - dt * 2);
        beest.jerk = Math.max(0, beest.jerk - dt * 4);
        beest.lookAt = Math.max(0, beest.lookAt - dt);
        const sz = cfg.size;
        mesh.scale.set(sz * (1 + 0.15 * beest.squash), sz * (1 - 0.18 * beest.squash), sz * (1 + 0.15 * beest.squash));

        // lying on its side when fallen, weak or dead; leaning to its short leg when limping
        const limp = (1 - look.legScale) * 0.6 * look.side;
        const lying = beest.state === 'fallen' ? beest.fallSide * 1.35 : down ? look.side * 1.4 : 0;
        mesh.rotation.x += ((lying || limp + sway) - mesh.rotation.x) * Math.min(1, dt * 8);

        const mad = t.mania * (0.02 * Math.sin(beest.t * 47)); // manic jitter
        parts.body.rotation.z = Math.sin(beest.t * 40) * 0.08 * trembling - 0.25 * beest.lean + 0.15 * beest.startle + 0.4 * beest.jerk + mad;
        parts.body.rotation.x = Math.sin(beest.t * 33) * 0.06 * trembling;
        // sickly and weak beests let their heads hang; clever ones look up at you
        const droop = (1 - t.vigour) * 0.35 + (down ? 0.4 : 0);
        parts.head.rotation.z =
          -0.9 * Math.sin(Math.PI * beest.peck) + Math.sin(beest.t * (2.3 + 6 * t.mania)) * (0.08 + 0.15 * t.mania) - droop + 0.5 * Math.min(1, beest.lookAt);
        parts.head.position.y = 0.065 + Math.sin(beest.t * 5) * 0.003;
        parts.legs.forEach((leg, i) => {
          const kick = beest.state === 'fallen' ? Math.sin(beest.t * 18 + i * 2) * 0.6 : 0;
          leg.rotation.z = beest.hop ? -0.5 : Math.sin(beest.t * 30 + i * 3) * 0.12 * trembling + kick;
        });

        // eyes: blink; half shut while rubbed, wide when startled or manic; shut when dead
        beest.blinkIn -= dt;
        if (beest.blinkIn <= 0) {
          beest.blinking = 0.12 * (1 + (1 - t.wit)); // slow blinks for the slow-witted
          beest.blinkIn = (1.5 + Math.random() * 3.5) / (1 + t.mania);
        }
        beest.blinking = Math.max(0, beest.blinking - dt);
        let open = beest.blinking > 0 ? 0.1 : Math.max(0.35, 1 - 0.6 * beest.lean) * (1 + 0.35 * beest.startle);
        if (beest.state === 'dead') open = 0.08;
        else if (down) open *= 0.5;
        const wide = 1 + 0.3 * beest.startle + 0.2 * t.mania;
        look.eyeRefs.forEach((eye, i) => {
          eye.scale.set(look.eyeScale[i] * wide, look.eyeOpen[i] * open, look.eyeScale[i] * wide);
        });
      },
    };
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

  /** Bosch walks back out of the fog. */
  summonStranger() {
    if (!this.stranger) {
      const s = makeStrangerLit();
      s.position.set(-0.85, 0, -6);
      this.scene.add(s);
      this.stranger = { mesh: s, leaving: false };
    }
    this.stranger.leaving = false;
    this.stranger.arriving = true;
    this.stranger.stopZ = 0.1; // beside the box, looking down into it
    this.stranger.mesh.position.x = -0.85;
    this.stranger.mesh.rotation.y = 0.7;
  }

  buildStranger() {
    const s = makeStrangerLit();
    s.position.set(0, 0, -1.6);
    this.scene.add(s);
    this.stranger = { mesh: s, leaving: false };
  }

  /** Lock on the ground and lid open, for jumping straight to the egg. */
  openAtOnce() {
    const lock = this.lock;
    lock.attached = false;
    this.lid.locked = false;
    lock.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    lock.body.setTranslation({ x: 0.45, y: 0.06, z: 0.75 }, true);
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
  dragTarget(ndc, held) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -held.height);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      hit.x = Math.max(-0.9, Math.min(0.9, hit.x));
      hit.z = Math.max(-1.0, Math.min(1.25, hit.z));
      held.target.copy(hit);
    }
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
    const hits = ray.intersectObjects(this.pickables, true);
    for (const h of hits) {
      const entity = h.object.userData.entity;
      if (entity && entity.pickable !== false) {
        const normal = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
        return { entity, point: h.point, normal };
      }
    }
    return null;
  }

  setCamera(name, seconds = 1.5) {
    const p = CAMERA_POSES[name];
    const goal = { pos: new THREE.Vector3(...p.pos), look: new THREE.Vector3(...p.look), rate: seconds > 0 ? 3 / seconds : 0 };
    if (seconds <= 0) {
      this.camera.position.copy(goal.pos);
      this.camLook.copy(goal.look);
      this.camera.lookAt(this.camLook);
      this.camGoal = null;
    } else {
      this.camGoal = goal;
    }
  }

  // ---------------------------------------------------------------- per frame

  /** dt: game time (follows debug speed). realDt: wall-clock time, for physics and feel. */
  update(dt, realDt) {
    this.time += realDt;

    // Physics runs at normal speed whatever the debug time-speed is.
    this.accum += realDt;
    let steps = 0;
    while (this.accum >= FIXED_DT && steps < 4) {
      this.world.step();
      this.accum -= FIXED_DT;
      steps++;
    }
    if (steps === 4) this.accum = 0;

    for (const { body, object } of this.synced) {
      const p = body.translation();
      const q = body.rotation();
      object.position.set(p.x, p.y, p.z);
      object.quaternion.set(q.x, q.y, q.z, q.w);
    }

    this.lid.update(realDt);
    this.updateWalls(realDt);
    this.updateNudged(realDt);
    this.lock.update(realDt);
    for (const tuft of this.tufts) tuft.update(realDt);
    this.fetus?.update(realDt);
    this.egg.update(realDt, dt);
    if (this.egg.burn) this.updateBurn(realDt);
    this.beest?.update(realDt);
    this.smoke.update(realDt);
    this.flames.update(realDt);

    this.animations = this.animations.filter((fn) => fn(realDt));
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.fn();

    if (this.stranger?.leaving) {
      const m = this.stranger.mesh;
      m.position.z -= realDt * 0.9;
      if (m.position.z < -8) {
        this.scene.remove(m);
        this.stranger = null;
      }
    } else if (this.stranger?.arriving) {
      const m = this.stranger.mesh;
      const stop = this.stranger.stopZ ?? -1.6;
      m.position.z = Math.min(stop, m.position.z + realDt * 1.8);
      if (m.position.z >= stop) this.stranger.arriving = false;
    }

    if (this.camGoal) {
      const k = 1 - Math.exp(-this.camGoal.rate * realDt);
      this.camera.position.lerp(this.camGoal.pos, k);
      this.camLook.lerp(this.camGoal.look, k);
      if (this.camera.position.distanceTo(this.camGoal.pos) < 0.002) this.camGoal = null;
    }
    this.camera.lookAt(this.camLook);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    sfx.fireStop(0.3);
    this.world.free();
    this.scene.traverse((o) => o.geometry?.dispose());
  }
}
