// One run of the game: the scene, the camera, the physics world and the objects
// in it. A new Session is made on every restart or debug reset.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { groundTexture } from '../render/textures.js';
import { ps1Lambert } from '../render/ps1.js';
import * as sfx from '../audio/sfx.js';
import { BOX, makeBoxBody, makeLid, makeLock, makeEgg, makeStraw, makeStranger, eggMaterial } from './models.js';

const DEG = Math.PI / 180;
const FIXED_DT = 1 / 60;

// Collision groups: (membership << 16) | filter
const G_WORLD = 0x0001;
const G_LID = 0x0002;
const G_LOOSE = 0x0004;
const groups = (member, filter) => (member << 16) | filter;

export const CAMERA_POSES = {
  stranger: { pos: [0, 1.45, 2.6], look: [0, 1.15, -1.6] },
  box: { pos: [0, 2.2, 2.5], look: [0, 0.2, 0.15] },
  egg: { pos: [0, 1.85, 1.05], look: [0, 0.12, 0.0] },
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

    // --- scene
    const fogColor = 0x0b0806;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.Fog(fogColor, 3.2, 8);
    this.scene.add(new THREE.AmbientLight(0x6b5a4a, 1.1));
    const sun = new THREE.DirectionalLight(0xffd9a0, 2.4);
    sun.position.set(1.4, 3, 2.2);
    this.scene.add(sun);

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
    const { w, d, h, wall } = BOX;
    const mesh = makeBoxBody();
    this.scene.add(mesh);
    this.boxBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const parts = [
      [w / 2, wall / 2, d / 2, 0, wall / 2, 0],
      [w / 2, h / 2, wall / 2, 0, h / 2, d / 2 - wall / 2],
      [w / 2, h / 2, wall / 2, 0, h / 2, -d / 2 + wall / 2],
      [wall / 2, h / 2, d / 2, w / 2 - wall / 2, h / 2, 0],
      [wall / 2, h / 2, d / 2, -w / 2 + wall / 2, h / 2, 0],
    ];
    for (const [hx, hy, hz, x, y, z] of parts) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz)
          .setTranslation(x, y, z)
          .setFriction(0.8)
          .setCollisionGroups(groups(G_WORLD, G_LOOSE)),
        this.boxBody,
      );
    }
    this.box = {
      name: 'box',
      onTap: () => sfx.knock(0.8),
    };
    mesh.traverse((o) => (o.userData.entity = this.box));
    this.pickables.push(mesh);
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
        sfx.clank();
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
        if (lock.held) {
          const p = body.translation();
          const v = lock.held.target.clone().sub(new THREE.Vector3(p.x, p.y, p.z)).multiplyScalar(14);
          if (v.length() > 6) v.setLength(6);
          body.setLinvel(v, true);
          const av = body.angvel();
          body.setAngvel({ x: av.x * 0.9, y: av.y * 0.9, z: av.z * 0.9 }, true);
        }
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
    const pivot = new THREE.Group(); // drifts in the nest
    pivot.position.set(0, 0.215, 0);
    const roller = new THREE.Group(); // rolls about the long (x) axis
    const wobbler = new THREE.Group(); // tap jostles
    const eggMesh = makeEgg();
    pivot.add(wobbler);
    wobbler.add(roller);
    roller.add(eggMesh);
    this.scene.add(pivot);

    const cfg = tuning.egg;
    const egg = {
      name: 'egg',
      taps: 0,
      reversals: 0,
      roll: 0, // current rotation
      rollGoal: 0, // where the finger wants it
      rolledTotal: 0, // total absolute rotation, radians
      drift: 0,
      driftGoal: 0,
      glow: 0,
      wobble: 0,
      wobbleVel: 0,
      hop: 0,
      halfTurns: () => egg.rolledTotal / Math.PI,
      onTap: () => {
        egg.taps++;
        sfx.knock(0.45);
        egg.wobbleVel += (Math.random() > 0.5 ? 1 : -1) * 6;
        egg.hop = 0.012;
      },
      onRollMove: (e) => {
        const frac = e.dy / e.cssHeight;
        egg.rollGoal += frac * cfg.rollPerScreen;
        egg.driftGoal = Math.max(-cfg.driftMax, Math.min(cfg.driftMax, egg.driftGoal + frac * cfg.rollDrift));
        if (Math.abs(e.dy) > 1) sfx.rustle(0.6);
      },
      onRollEnd: () => {
        sfx.rustle(1);
        egg.wobbleVel += 1.5;
      },
      onRubReversal: () => {
        egg.reversals++;
        egg.glow = Math.min(1, egg.glow + cfg.glowPerReversal);
        sfx.purr(0.6 + egg.glow * 0.4);
        sfx.buzz(8);
      },
      update: (dt, gameDt) => {
        // The egg catches up with the finger, which gives the stroke its resistance.
        const k = 1 - Math.exp(-cfg.rollFollow * dt);
        const step = (egg.rollGoal - egg.roll) * k;
        egg.roll += step;
        egg.rolledTotal += Math.abs(step);
        roller.rotation.x = egg.roll;
        // The nest pulls the egg back toward the middle.
        egg.driftGoal *= Math.exp(-0.6 * dt);
        egg.drift += (egg.driftGoal - egg.drift) * k;
        pivot.position.z = egg.drift;
        // Jostle: a damped spring.
        egg.wobbleVel += (-80 * egg.wobble - 6 * egg.wobbleVel) * dt;
        egg.wobble += egg.wobbleVel * dt;
        wobbler.rotation.z = egg.wobble * 0.08;
        egg.hop = Math.max(0, egg.hop - dt * 0.08);
        wobbler.position.y = egg.hop;
        // Warm glow fades with game time.
        egg.glow = Math.max(0, egg.glow - cfg.glowDecayPerSec * gameDt);
        eggMaterial().emissive.setRGB(0.5 * egg.glow, 0.18 * egg.glow, 0.04 * egg.glow);
      },
    };
    eggMesh.userData.entity = egg;
    this.pickables.push(eggMesh);
    this.egg = egg;
  }

  buildStranger() {
    const s = makeStranger();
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
      if (entity && entity.pickable !== false) return { entity, point: h.point };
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
    this.lock.update(realDt);
    this.egg.update(realDt, dt);

    if (this.stranger?.leaving) {
      const m = this.stranger.mesh;
      m.position.z -= realDt * 0.9;
      if (m.position.z < -8) {
        this.scene.remove(m);
        this.stranger = null;
      }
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
    this.world.free();
    this.scene.traverse((o) => o.geometry?.dispose());
  }
}
