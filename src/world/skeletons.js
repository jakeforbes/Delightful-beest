// Skeleton pests (5.6 in docs/design.md): they come out of the dark or up out of
// the ground, climb into the box after the beest, grab and yank it, and two or
// more together drag it away. Poke or flick one to stun it; tap a stunned one
// again or throw it, and it falls apart into bones. Bones can be tapped to dust or
// fed to the beest; a heap left lying stands up again.
//
// Skeletons are animated by hand, not by physics; their bones are physics objects.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX, makeSkeleton, makeLooseBone } from './models.js';

let nextId = 1;

export class SkeletonHorde {
  /** @param {import('./session.js').Session} session */
  constructor(session, groups) {
    this.s = session;
    this.groups = groups; // collision group helpers from the session
    this.list = [];
    this.bones = [];
    this.clock = 0; // game time since hatching
    this.nextAt = tuning.skeleton.firstAfterSec;
    this.spawned = 0;
  }

  get alive() {
    return this.list.length;
  }

  /** Height a walker stands at: the ground, or the top of a standing wall it is climbing. */
  footHeight(x, z) {
    const { w, d, h, wall } = BOX;
    const s = this.s;
    const near = (v, edge) => Math.abs(Math.abs(v) - edge) < wall + 0.03;
    const onSide = (name, test) => !s.walls[name].fallen && !s.walls[name].fall && test;
    if (onSide('front', near(z, d / 2) && z > 0 && Math.abs(x) < w / 2)) return h;
    if (onSide('back', near(z, d / 2) && z < 0 && Math.abs(x) < w / 2)) return h;
    if (onSide('left', near(x, w / 2) && x < 0 && Math.abs(z) < d / 2)) return h;
    if (onSide('right', near(x, w / 2) && x > 0 && Math.abs(z) < d / 2)) return h;
    return s.groundHeight(x, z);
  }

  /** Called every frame once the beest has hatched. */
  update(dt, gameDt) {
    const cfg = tuning.skeleton;
    const b = this.s.beest;
    const beestOk = b && !['dead', 'taken', 'evolving'].includes(b.state);
    this.clock += gameDt;
    if (beestOk && this.clock >= this.nextAt && this.alive < cfg.maxAlive) {
      this.nextAt = this.clock + cfg.spawnEverySec;
      this.spawn(this.spawned > 0 && Math.random() < cfg.riseChance ? 'rise' : 'walk');
    }
    for (const sk of [...this.list]) this.updateOne(sk, dt, beestOk);
    this.updateDrag(dt);
    this.updateBones(dt, gameDt);
  }

  /** A new skeleton: walking in from the dark, or clawing up out of the ground near the box. */
  spawn(mode, at = null) {
    const a = Math.random() * Math.PI * 2;
    const r = mode === 'rise' ? 0.75 + Math.random() * 0.2 : tuning.dark.lightRadius + 0.6;
    const pos = at ? at.clone() : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
    const mesh = makeSkeleton();
    // bones are thin: give a fingertip something to hit
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.scale.set(1, 1.9, 1);
    target.position.y = 0.21;
    mesh.add(target);
    this.s.scene.add(mesh);
    const sk = {
      id: nextId++,
      name: 'skeleton',
      mesh,
      parts: mesh.userData,
      pos,
      state: mode === 'walk' ? 'walk' : 'rising',
      t: 0,
      phase: Math.random() * 10,
      heading: Math.atan2(pos.z, -pos.x),
      stun: 0,
      taps: 0,
      yankIn: 1,
      held: null,
      vel: new THREE.Vector3(),
      grabbing: false,
      holdToPick: true,
      pickPriority: true, // clinging to the beest, it's the skeleton a finger means
      onTap: () => this.tap(sk),
      onRollMove: (e) => this.flick(sk, e),
      onDragStart: (e) => this.pickUp(sk, e),
      onDragMove: (e) => sk.held && this.s.dragTarget(e.ndc, sk.held),
      onDragEnd: (e) => this.letGo(sk, e),
    };
    mesh.traverse((o) => (o.userData.entity = sk));
    // keep the parts reachable: traverse put the entity on the root's userData too
    sk.parts = { ...mesh.userData };
    this.s.pickables.push(mesh);
    this.list.push(sk);
    this.spawned++;
    if (mode === 'rise') {
      sfx.darkStir(0.5);
      sfx.rustle(1);
    }
    sfx.chatter();
    return sk;
  }

  // ------------------------------------------------------------- touches

  tap(sk) {
    sfx.clatter(1);
    sfx.buzz(12);
    if (sk.state === 'stunned') {
      sk.taps++;
      sk.stun = tuning.skeleton.stunSec;
      if (sk.taps >= tuning.skeleton.tapsToBreak) this.breakApart(sk);
      return;
    }
    if (sk.state === 'held' || sk.state === 'thrown') return;
    this.stun(sk);
    sk.taps = 1;
  }

  flick(sk, e) {
    if (sk.state === 'held' || sk.state === 'thrown') return;
    if (sk.state !== 'stunned') {
      this.stun(sk);
      sk.taps = Math.max(sk.taps, 1);
    }
    // knocked back along the stroke
    if (e.prevNdc) {
      const a = this.s.groundPoint(e.prevNdc, sk.pos.y + 0.15);
      const b = this.s.groundPoint(e.ndc, sk.pos.y + 0.15);
      if (a && b) sk.pos.add(b.sub(a).setY(0).clampLength(0, 0.04));
    }
  }

  stun(sk) {
    if (sk.grabbing) {
      // knocked loose, it staggers back from the beest
      const b = this.s.beest;
      const away = sk.pos.clone().sub(b.pos).setY(0);
      if (away.length() < 0.01) away.set(1, 0, 0);
      sk.pos.add(away.setLength(0.1));
    }
    this.release(sk);
    sk.state = 'stunned';
    sk.stun = tuning.skeleton.stunSec;
    sfx.clatter(0.8);
  }

  pickUp(sk, e) {
    this.release(sk);
    sk.state = 'held';
    sk.held = { target: sk.pos.clone(), height: sk.pos.y + 0.25, lift: 0.25 };
    this.s.dragTarget(e.ndc, sk.held, sk.pos);
    sfx.clatter(0.6);
  }

  letGo(sk, e) {
    if (sk.state !== 'held') return;
    sk.held = null;
    if (e.flick) {
      // thrown: fly off along the flick and fall apart where it lands
      const cam = this.s.camera;
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
      const fwd = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).setY(0).normalize(); // toward the viewer
      const k = 1 / 600; // px/s to m/s
      sk.vel.copy(right.multiplyScalar(e.velocity.x * k)).add(fwd.multiplyScalar(e.velocity.y * k)).setY(1.2);
      sk.state = 'thrown';
      sfx.zip();
    } else {
      sk.state = 'stunned'; // dropped: dazed for a moment
      sk.stun = tuning.skeleton.stunSec;
    }
  }

  /** Let go of the beest, if it was holding it. */
  release(sk) {
    if (!sk.grabbing) return;
    sk.grabbing = false;
    this.s.beest?.grabbedBy.delete(sk);
  }

  // ------------------------------------------------------------- behaviour

  updateOne(sk, dt, beestOk) {
    const cfg = tuning.skeleton;
    const b = this.s.beest;
    const p = sk.parts;
    sk.t += dt;
    sk.phase += dt;
    let walking = false;
    let reach = 0;

    if (sk.state === 'rising') {
      const k = Math.min(1, sk.t / 1.6);
      sk.pos.y = this.s.groundHeight(sk.pos.x, sk.pos.z) - 0.42 * (1 - k);
      if (Math.random() < dt * 3) sfx.rustle(0.4);
      if (k >= 1) sk.state = 'walk';
    } else if (sk.state === 'walk') {
      if (beestOk) {
        const to = b.pos.clone().sub(sk.pos).setY(0);
        const d = to.length();
        sk.heading = Math.atan2(-to.z, to.x);
        if (d > cfg.grabReach) {
          sk.pos.addScaledVector(to.normalize(), Math.min(d, cfg.walkSpeed * dt));
          walking = true;
        } else if (!b.grabbedBy.has(sk)) {
          sk.state = 'grab';
          sk.grabbing = true;
          b.grabbedBy.add(sk);
          sk.side = b.grabbedBy.size % 2 ? 1 : -1;
          sfx.chatter();
          sfx.squawk(1);
        }
      } else {
        // nothing to go after: wander back into the dark
        const out = sk.pos.clone().setY(0).normalize();
        sk.pos.addScaledVector(out, cfg.walkSpeed * dt);
        sk.heading = Math.atan2(-out.z, out.x);
        walking = true;
        if (sk.pos.length() > 2.4) return this.remove(sk);
      }
      sk.pos.y += (this.footHeight(sk.pos.x, sk.pos.z) - sk.pos.y) * Math.min(1, dt * 6);
    } else if (sk.state === 'grab') {
      if (!beestOk) {
        this.release(sk);
        sk.state = 'walk';
      } else {
        // clinging to the beest's side, yanking at it
        const side = new THREE.Vector3(Math.sin(b.heading), 0, Math.cos(b.heading)).multiplyScalar(0.09 * sk.side);
        sk.pos.copy(b.pos).add(side);
        sk.pos.y = this.s.groundHeight(sk.pos.x, sk.pos.z);
        sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
        reach = 1;
        sk.yankIn -= dt;
        if (sk.yankIn <= 0) {
          sk.yankIn = cfg.yankEverySec * (0.7 + Math.random() * 0.6);
          b.yanked(sk);
          sfx.clatter(0.7);
        }
      }
    } else if (sk.state === 'stunned') {
      sk.stun -= dt;
      if (sk.stun <= 0) {
        sk.state = 'walk';
        sk.taps = 0;
      }
    } else if (sk.state === 'held') {
      sk.pos.lerp(sk.held.target, Math.min(1, dt * 12));
    } else if (sk.state === 'thrown') {
      sk.vel.y -= 9.8 * dt;
      sk.pos.addScaledVector(sk.vel, dt);
      const floor = this.footHeight(sk.pos.x, sk.pos.z);
      if (sk.pos.y <= floor) {
        sk.pos.y = floor;
        return this.breakApart(sk);
      }
      if (sk.pos.length() > 3) return this.remove(sk);
    }

    // ---- pose
    const m = sk.mesh;
    m.position.copy(sk.pos);
    let turn = sk.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 6);
    const gait = walking ? Math.sin(sk.phase * 7) : 0;
    p.hips[0].rotation.z = 0.5 * gait;
    p.hips[1].rotation.z = -0.5 * gait;
    p.knees[0].rotation.z = -0.4 * Math.max(0, -gait);
    p.knees[1].rotation.z = -0.4 * Math.max(0, gait);
    const dangling = sk.state === 'held' || sk.state === 'thrown';
    const stunned = sk.state === 'stunned';
    for (const [i, sh] of p.shoulders.entries()) {
      // arms reach out for the beest, flail when held, hang when stunned
      const flail = dangling ? Math.sin(sk.phase * 14 + i * 2) * 0.8 : 0;
      sh.rotation.z = stunned ? -0.1 : 1.3 * (walking ? 0.8 : 0) + 1.5 * reach + flail;
      p.elbows[i].rotation.z = stunned ? 0 : 0.3 + 0.3 * Math.sin(sk.phase * 5 + i);
    }
    p.body.rotation.z = stunned ? Math.sin(sk.phase * 9) * 0.25 - 0.3 : walking ? 0.15 + gait * 0.05 : 0.25 * reach;
    p.body.rotation.x = stunned ? Math.sin(sk.phase * 7) * 0.2 : 0;
    p.jaw.rotation.z = -(0.2 + 0.2 * Math.abs(Math.sin(sk.phase * (reach ? 18 : 6))));
    p.skull.rotation.z = stunned ? -0.5 : 0;
    if (walking && Math.random() < dt * 2.5) sfx.clatter(0.25);
  }

  /** Two or more holding it: they drag the beest away into the dark. */
  updateDrag(dt) {
    const b = this.s.beest;
    if (!b || b.grabbedBy.size < 2 || b.state === 'dead') return;
    const out = b.pos.clone().setY(0);
    if (out.length() < 0.01) out.set(0, 0, -1);
    out.normalize();
    b.pos.addScaledVector(out, tuning.skeleton.dragSpeed * dt);
    b.dragged = true;
    if (Math.hypot(b.pos.x, b.pos.z) > tuning.skeleton.dragAwayAt && !b.draggedOff) {
      b.draggedOff = true;
      sfx.deathCry();
      this.s.afterDelay(1.2, () => sfx.crunch());
      for (const sk of [...b.grabbedBy]) this.remove(sk);
      b.mesh.visible = false;
      b.die('dragged away by skeletons');
    }
  }

  /** It falls apart into loose bones, which can be eaten, dusted, or left to stand up again. */
  breakApart(sk) {
    this.release(sk);
    sfx.crunch();
    sfx.clatter(1.2);
    const heap = sk.id;
    for (let i = 0; i < tuning.skeleton.bones; i++) {
      const mesh = makeLooseBone(sk.id * 10 + i);
      this.s.scene.add(mesh);
      const at = sk.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.1 + Math.random() * 0.15, (Math.random() - 0.5) * 0.1));
      const body = this.s.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(at.x, at.y, at.z)
          .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)))
          .setLinearDamping(1)
          .setAngularDamping(1),
      );
      this.s.world.createCollider(
        RAPIER.ColliderDesc.capsule(mesh.userData.length / 2, 0.008)
          .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)))
          .setDensity(500)
          .setCollisionGroups(this.groups.loose),
        body,
      );
      body.applyImpulse({ x: (Math.random() - 0.5) * 0.01, y: 0.006, z: (Math.random() - 0.5) * 0.01 }, true);
      const bone = {
        name: 'bone',
        body,
        mesh,
        heap,
        age: 0,
        prevVel: new THREE.Vector3(),
        food: { kind: 'bone', amount: 1 / tuning.skeleton.bones },
        onTap: () => {
          // tapped to dust
          sfx.crunch();
          this.s.dustPuff(body.translation(), false, 8);
          this.s.removeLoose(bone);
        },
        onRollMove: (e) => this.s.nudge(bone, e, 0.9, 1.4),
        onPick: () => sfx.clatter(0.3),
      };
      this.s.holdable(bone, 0.12);
      mesh.traverse((o) => (o.userData.entity = bone));
      this.s.pickables.push(mesh);
      this.s.synced.push({ body, object: mesh });
      this.s.nudgeables.add(bone);
      this.s.foods.add(bone);
      this.bones.push(bone);
    }
    this.remove(sk);
  }

  remove(sk) {
    this.release(sk);
    sk.mesh.removeFromParent();
    this.s.pickables = this.s.pickables.filter((x) => x !== sk.mesh);
    this.list = this.list.filter((x) => x !== sk);
  }

  /** A heap of bones left lying long enough pulls itself together and stands up. */
  updateBones(dt, gameDt) {
    this.bones = this.bones.filter((b) => !b.gone);
    const heaps = new Map();
    for (const bone of this.bones) {
      bone.age += gameDt;
      this.s.impactSound(bone, (s) => sfx.clatter(0.3 * s));
      if (!heaps.has(bone.heap)) heaps.set(bone.heap, []);
      heaps.get(bone.heap).push(bone);
    }
    for (const [, heap] of heaps) {
      if (heap.length < 3 || heap.some((b) => b.held)) continue;
      if (Math.min(...heap.map((b) => b.age)) < tuning.skeleton.reformSec) continue;
      if (this.alive >= tuning.skeleton.maxAlive) continue;
      const centre = new THREE.Vector3();
      for (const b of heap) {
        const p = b.body.translation();
        centre.add(new THREE.Vector3(p.x, 0, p.z));
      }
      centre.divideScalar(heap.length);
      for (const b of heap) {
        this.s.dustPuff(b.body.translation(), false, 3);
        this.s.removeLoose(b);
      }
      sfx.clatter(1);
      this.spawn('rise', centre);
    }
  }

  meters() {
    return {
      skeletons: this.list.map((s) => s.state).join(', ') || 0,
      ...(this.bones.length ? { bones: this.bones.length } : {}),
      'next skeleton': this.alive < tuning.skeleton.maxAlive ? `${Math.max(0, this.nextAt - this.clock).toFixed(0)}s` : 'max',
    };
  }
}
