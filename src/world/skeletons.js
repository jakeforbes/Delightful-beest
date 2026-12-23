// Skeleton pests (5.6 in docs/design.md): they come out of the dark or up out of
// the ground, climb into the box after the beest, grab and yank it, and two or
// more together drag it away. Poke or flick one to stun it; tap a stunned one
// again or throw it, and it falls apart into bones. Bones can be tapped to dust or
// fed to the beest; a heap left lying stands up again.
//
// Skeletons are animated by hand, not by physics; their bones are physics objects.
// Smashed, each leaves its skull too; once there's a mausoleum altar of skulls they kneel to it
// instead, and once it's a sewage shrine they fetch poops to it (src/world/shrine.js).

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX, makeSkeleton, makeBannerman, makeLooseBone, dressInSkin, makeSword } from './models.js';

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
    return this.onWall(x, z) ? BOX.h : this.s.groundHeight(x, z);
  }

  /** Is (x, z) on (or right against) one of the box's standing walls? */
  onWall(x, z) {
    const { w, d, wall } = BOX;
    const s = this.s;
    const near = (v, edge) => Math.abs(Math.abs(v) - edge) < wall + 0.03;
    const onSide = (name, test) => !s.walls[name].fallen && !s.walls[name].fall && test;
    return (
      onSide('front', near(z, d / 2) && z > 0 && Math.abs(x) < w / 2) ||
      onSide('back', near(z, d / 2) && z < 0 && Math.abs(x) < w / 2) ||
      onSide('left', near(x, w / 2) && x < 0 && Math.abs(z) < d / 2) ||
      onSide('right', near(x, w / 2) && x > 0 && Math.abs(z) < d / 2)
    );
  }

  /**
   * The box's standing walls are solid to them: a step that would take one into a wall from the
   * ground is undone, and it climbs it instead, up the face, clawing (`skeleton.climbSpeed`), till
   * it's up on top; then on over, and down the other side. Returns true while it's climbing.
   */
  climb(sk, before, dt) {
    const h = BOX.h;
    if (!this.onWall(sk.pos.x, sk.pos.z) || this.onWall(before.x, before.z) || before.y >= h - 0.03) return false;
    sk.pos.x = before.x;
    sk.pos.z = before.z;
    sk.pos.y = Math.min(h, before.y + tuning.skeleton.climbSpeed * dt);
    if (Math.random() < dt * 4) sfx.clatter(0.2);
    return true;
  }

  /** Called every frame once the beest has hatched. */
  update(dt, gameDt) {
    const cfg = tuning.skeleton;
    const b = this.s.beest;
    const beestOk = b && !['dead', 'taken', 'evolving'].includes(b.state);
    this.clock += gameDt;
    this.gameRate = dt > 0 ? gameDt / dt : 1; // (game time to real: the debug speed; for what's timed in game time)
    // the first comes soon after the hatchling's second meal (or firstAfterSec, if that's sooner)
    if (!this.spawned && !this.mealCue && b && b.belly.meals >= cfg.firstAfterMeals) {
      this.mealCue = true;
      this.nextAt = Math.min(this.nextAt, this.clock + cfg.firstAfterMealSec);
    }
    // a bannerman rallies them: they come sooner, and more of them
    const banner = this.bannerman;
    const max = cfg.maxAlive + (banner ? cfg.banner.rallyExtra : 0);
    if (beestOk && !this.s.eden && this.clock >= this.nextAt && this.alive < max) {
      this.nextAt = this.clock + cfg.spawnEverySec * (banner ? cfg.banner.rallyRate : 1);
      const bannerNow = !banner && this.spawned >= cfg.banner.afterSpawns && Math.random() < cfg.banner.chance;
      if (bannerNow) this.spawn('walk', null, 'banner');
      else if (banner) this.spawn('walk', banner.pos.clone().setLength(banner.pos.length() + 0.4)); // they gather to the banner
      else this.spawn(this.spawned > 0 && Math.random() < cfg.riseChance ? 'rise' : 'walk');
    }
    for (const sk of [...this.list]) {
      // (one bringing the beest food keeps to its errand: provision.js)
      if (sk.provision && ['flee', 'stunned', 'grab'].includes(sk.state)) {
        if (sk.state === 'grab') this.release(sk);
        sk.state = 'walk';
      }
      this.updateOne(sk, dt, beestOk);
    }
    this.updateDrag(dt);
    this.updateBones(dt, gameDt);
  }

  /** The bannerman, if one is about. */
  get bannerman() {
    return this.list.find((sk) => sk.kind === 'banner') ?? null;
  }

  /**
   * A new skeleton: walking in from the dark, or clawing up out of the ground near the box.
   * kind 'banner': a bannerman, helmed, carrying a tattered banner: much harder to break, and
   * while it stands, more skeletons come, sooner, gathering to it.
   */
  spawn(mode, at = null, kind = 'common', opts = {}) {
    const a = Math.random() * Math.PI * 2;
    const r = mode === 'rise' ? 0.75 + Math.random() * 0.2 : this.s.lightRadius + 0.6;
    const pos = at ? at.clone() : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
    const mesh = kind === 'banner' ? makeBannerman() : makeSkeleton();
    // once the skeleton at the altar was let have its skin, they come as naked folk (5.6, the skin)
    const skinned = opts.skinned ?? (this.s.skinsAllowed && kind === 'common');
    if (skinned) dressInSkin(mesh, nextId * 13 + 5);
    // bones are thin: give a fingertip something to hit
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.scale.set(1, 1.9, 1);
    target.position.y = 0.21;
    mesh.add(target);
    this.s.scene.add(mesh);
    const sk = {
      id: nextId++,
      kind,
      hp: kind === 'banner' ? tuning.skeleton.banner.hp : tuning.skeleton.hp, // for the beest's blows
      name: kind === 'banner' ? 'bannerman' : 'skeleton',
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
    if (skinned) {
      sk.skinned = true;
      sk.name = 'naked soul';
    }
    mesh.traverse((o) => (o.userData.entity = sk));
    // keep the parts reachable: traverse put the entity on the root's userData too
    sk.parts = { ...mesh.userData };
    if (kind === 'banner') {
      // a tap on the banner itself tears it from his grip
      const flagGrab = { name: 'banner', pickPriority: true, onTap: () => this.takeFlag(sk) };
      const cloth = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
      cloth.position.set(0.1, -0.07, 0);
      sk.parts.banner.add(cloth);
      sk.parts.pole.traverse((o) => (o.userData.entity = flagGrab));
    }
    this.s.pickables.push(mesh);
    this.list.push(sk);
    this.spawned++;
    // one in three walking in out of the dark carries a torch (never one clawing up out of the ground)
    if (kind === 'common' && mode === 'walk' && !sk.skinned && !opts.skinned) {
      // in the age of bone, some come armed, as guards for the beest; otherwise one in three carries a torch
      if (this.s.boneAge?.active && Math.random() < tuning.bone.guardChance) this.s.boneAge.arm(sk);
      // some come with a sword: it cuts deeper when it yanks at the beest, and it drops it when smashed
      else if (Math.random() < tuning.sword.chance) this.armSword(sk);
      else if (Math.random() < tuning.skeleton.torchChance) this.s.torches?.arm(sk);
      // once there's an altar, some bring a skull they've dug up out in the dark
      else if (this.s.shrine?.altar && Math.random() < tuning.shrine.skullBearChance) this.s.shrine.bear(sk);
    }
    if (mode === 'rise') {
      sfx.darkStir(0.5);
      sfx.rustle(1);
    }
    sfx.chatter();
    if (kind === 'banner') {
      sfx.horn?.();
      sfx.darkStir(0.8);
    }
    return sk;
  }

  // ------------------------------------------------------------- touches

  tap(sk) {
    sfx.clatter(1);
    if (this.s.thimble) sfx.clink();
    sfx.buzz(12);
    // a thimbled finger takes half the taps
    const need = (n) => (this.s.thimble ? Math.ceil(n / 2) : n);
    const cfg = sk.kind === 'banner' ? tuning.skeleton.banner : tuning.skeleton;
    if (sk.state === 'stunned') {
      sk.taps++;
      sk.stun = tuning.skeleton.stunSec;
      sk.jolt = 1;
      if (sk.taps >= need(cfg.tapsToBreak)) this.breakApart(sk);
      return;
    }
    if (['held', 'thrown', 'charmed'].includes(sk.state)) return;
    sk.pokes = (sk.pokes ?? 0) + 1;
    if (sk.pokes >= need(cfg.tapsToStun)) {
      this.stun(sk);
      sk.taps = 0;
      sk.pokes = 0;
    } else {
      // rattled, but not down: it jolts, and keeps on
      sk.jolt = 1;
      sk.pokedAt = sk.t;
      sfx.chatter();
    }
  }

  /** The banner torn out of a bannerman's hand: he's just a skeleton now, and it lies loose. */
  takeFlag(sk) {
    const p = sk.parts;
    if (!p.pole || !this.list.includes(sk)) return;
    const at = p.banner.getWorldPosition(new THREE.Vector3());
    p.pole.removeFromParent();
    p.pole = null;
    p.banner = null;
    sk.kind = 'common';
    sk.name = 'skeleton';
    sfx.bannerTear();
    sfx.chatter();
    this.stun(sk);
    this.s.shrine?.spawnFlag(at);
  }

  flick(sk, e) {
    if (sk.state === 'held' || sk.state === 'thrown') return;
    if (sk.state !== 'stunned') {
      this.stun(sk);
      sk.taps = 0;
      sk.pokes = 0;
    }
    // knocked back along the stroke
    if (e.prevNdc) {
      const a = this.s.groundPoint(e.prevNdc, sk.pos.y + 0.15);
      const b = this.s.groundPoint(e.ndc, sk.pos.y + 0.15);
      if (a && b) sk.pos.add(b.sub(a).setY(0).clampLength(0, 0.04));
    }
  }

  /**
   * A shrewd beest (it's read: 5.7b, the book) may sidestep a skeleton reaching for it: one try for
   * each skeleton every book.slipEverySec. Returns true if it slipped away.
   */
  slips(sk, b) {
    const cfg = tuning.book;
    const shrewd = b.traits.shrewd ?? 0;
    if (shrewd <= 0 || b.state !== 'idle' || b.hop) return false;
    const now = this.s.clock ?? this.s.time;
    if (now - (sk.slipAt ?? -Infinity) < cfg.slipEverySec) return false;
    sk.slipAt = now;
    if (Math.random() >= shrewd * cfg.slipChance) return false;
    const away = b.pos.clone().sub(sk.pos).setY(0).normalize().multiplyScalar(0.15);
    b.startHop(b.pos.clone().add(away));
    this.stun(sk);
    sfx.chirp(0.5);
    return true;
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
    sk.letGoAt = this.s.time; // (set down by the altar, it prays: shrine.js)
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
    sk.t += dt;
    sk.phase += dt;
    let speed = 0; // how fast it's moving this frame (drives the gait)
    let mood = 'creep'; // creep | pause | flee | grab | stunned | dangle | worship | carry | climb
    const before = sk.pos.clone(); // (to keep it out of the box's walls: climb)
    // transfixed by a sigil's tone (sigils.js): it stands swaying, held, till it ends
    if (sk.transfixed > 0 && ['walk', 'grab', 'flee'].includes(sk.state)) {
      if (sk.state === 'grab') {
        this.release(sk);
        sk.state = 'walk';
      }
      sk.heading += Math.sin(sk.t * 0.7) * 0.002;
      return this.pose(sk, dt, 0, 'dance');
    }
    // knocked about (stunned, picked up, thrown, charmed) while carrying a poop: dropped
    if (sk.carrying && sk.state !== 'walk') this.s.shrine?.dropCarried(sk);
    if (sk.loot && sk.state !== 'walk') this.s.shrine?.dropLoot(sk); // (what it stole, dropped)

    if (sk.state === 'rising') {
      const k = Math.min(1, sk.t / 1.6);
      sk.pos.y = this.s.groundHeight(sk.pos.x, sk.pos.z) - 0.42 * (1 - k);
      if (Math.random() < dt * 3) sfx.rustle(0.4);
      mood = 'pause'; // peering about as it comes up
      if (k >= 1) {
        sk.state = 'walk';
        sk.move = 'pause';
        sk.moveT = 0.8;
      }
    } else if (sk.state === 'walk') {
      // Sneaking: a short creep, then a pause to look around, then another creep.
      sk.moveT = (sk.moveT ?? 0) - dt;
      if (sk.moveT <= 0) {
        sk.move = sk.move === 'creep' ? 'pause' : 'creep';
        sk.moveT = sk.move === 'creep' ? 0.8 + Math.random() * 1.1 : 0.5 + Math.random() * 0.9;
        if (sk.move === 'pause' && Math.random() < 0.4) sfx.chatter();
      }
      const duty = this.s.eden?.drive(sk, dt) ?? this.s.provision?.drive(sk, dt) ?? this.s.endgame?.drive(sk, dt) ?? this.s.band?.drive(sk, dt) ?? this.s.peach?.drive(sk, dt) ?? this.s.adult?.drive(sk, dt) ?? this.s.boneAge?.guardDrive(sk, dt) ?? this.s.gems?.drive(sk, dt) ?? this.s.gardenAge?.tendDrive(sk, dt) ?? this.s.shrine?.drive(sk, dt);
      if (duty) {
        // the altar (or the shrine's work) comes before the beest
        speed = duty.speed;
        mood = duty.mood;
        if (mood !== 'bathe') sk.bathing = false;
      } else if (beestOk && this.s.peace > 0) {
        // the church bell's peace: it stands, and only looks
        mood = 'pause';
        sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
      } else if (beestOk) {
        const to = b.pos.clone().sub(sk.pos).setY(0);
        const d = to.length();
        const close = d < 0.35; // close in, it stops pausing and goes for it
        if (sk.kind === 'banner' && d < cfg.banner.standOff) {
          // the bannerman doesn't grab: he plants himself near and rallies the others
          mood = 'rally';
          sk.heading = Math.atan2(-to.z, to.x);
          sk.rallyIn = (sk.rallyIn ?? 2) - dt;
          if (sk.rallyIn <= 0) {
            sk.rallyIn = 4 + Math.random() * 3;
            sfx.chatter();
          }
        } else if (d > cfg.grabReach) {
          if (sk.move === 'creep' || close) {
            sk.heading = Math.atan2(-to.z, to.x);
            speed = cfg.walkSpeed * (close ? 1.2 : 1.6);
            sk.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
          } else mood = 'pause';
        } else if (!b.grabbedBy.has(sk) && b.state !== 'held' && !this.s.adult?.spares(sk) && !this.s.gardenAge?.spares(sk) && this.slips(sk, b)) {
          // (shrewd, it sidestepped: the skeleton grabs at air and stumbles)
        } else if (!b.grabbedBy.has(sk) && b.state !== 'held' && !this.s.adult?.spares(sk) && !this.s.gardenAge?.spares(sk)) {
          sk.state = 'grab';
          sk.grabbing = true;
          b.grabbedBy.add(sk);
          sk.side = b.grabbedBy.size % 2 ? 1 : -1;
          sfx.chatter();
          sfx.squawk(1);
        }
      } else {
        // nothing to go after: slink back into the dark
        const out = sk.pos.clone().setY(0).normalize();
        speed = cfg.walkSpeed;
        sk.pos.addScaledVector(out, speed * dt);
        sk.heading = Math.atan2(-out.z, out.x);
        if (sk.pos.length() > 2.4) return this.remove(sk);
      }
      sk.pos.y += (this.footHeight(sk.pos.x, sk.pos.z) - sk.pos.y) * Math.min(1, dt * 6);
    } else if (sk.state === 'flee') {
      // poked: it sneaks off, glancing back, then comes creeping back again
      sk.flee -= dt;
      const from = beestOk ? b.pos : new THREE.Vector3();
      const away = sk.pos.clone().sub(from).setY(0);
      if (away.length() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      away.normalize();
      speed = cfg.walkSpeed * cfg.fleeSpeed;
      sk.pos.addScaledVector(away, speed * dt);
      sk.heading = Math.atan2(-away.z, away.x);
      sk.pos.y += (this.footHeight(sk.pos.x, sk.pos.z) - sk.pos.y) * Math.min(1, dt * 6);
      mood = 'flee';
      // a little soul the tyrant squatted out runs right off into the dark
      if (sk.scared && Math.hypot(sk.pos.x, sk.pos.z) > this.s.lightRadius + 0.6) return this.remove(sk);
      if (sk.flee <= 0) {
        sk.state = 'walk';
        sk.move = 'pause';
        sk.moveT = 1;
      }
    } else if (sk.state === 'grab') {
      mood = 'grab';
      if (!beestOk) {
        this.release(sk);
        sk.state = 'walk';
      } else {
        // clinging to the beest's side, yanking at it
        let side = new THREE.Vector3(Math.sin(b.heading), 0, Math.cos(b.heading)).multiplyScalar(0.09 * sk.side);
        // (not into a wall: the other side of it, then)
        if (this.onWall(b.pos.x + side.x, b.pos.z + side.z)) side = side.negate();
        sk.pos.copy(b.pos).add(side);
        sk.pos.y = this.s.groundHeight(sk.pos.x, sk.pos.z) + (b.hoist ?? 0); // (hoisting it over a wall)
        sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
        sk.yankIn -= dt;
        if (sk.yankIn <= 0) {
          sk.yankIn = cfg.yankEverySec * (0.7 + Math.random() * 0.6);
          sk.yank = 1;
          b.yanked(sk);
          sfx.clatter(0.7);
        }
      }
    } else if (sk.state === 'charmed') {
      // swaying to the song, then off into the dark, and gone
      sk.charm -= dt;
      if (sk.charm > 0) {
        mood = 'dance';
      } else {
        const out = sk.pos.clone().setY(0);
        if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
        out.normalize();
        speed = cfg.walkSpeed;
        sk.pos.addScaledVector(out, speed * dt);
        sk.heading = Math.atan2(-out.z, out.x);
        mood = 'creep';
        if (sk.pos.length() > 2.4) return this.remove(sk);
      }
      sk.pos.y += (this.footHeight(sk.pos.x, sk.pos.z) - sk.pos.y) * Math.min(1, dt * 6);
    } else if (sk.state === 'stunned') {
      mood = 'stunned';
      sk.stun -= dt;
      if (sk.stun <= 0) {
        // come to its senses and slink off
        sk.state = 'flee';
        sk.flee = cfg.fleeSec[0] + Math.random() * (cfg.fleeSec[1] - cfg.fleeSec[0]);
        sk.taps = 0;
        sk.frozen = false;
        sfx.chatter();
      }
    } else if (sk.state === 'held') {
      mood = 'dangle';
      sk.pos.lerp(sk.held.target, Math.min(1, dt * 12));
    } else if (sk.state === 'thrown') {
      mood = 'dangle';
      sk.vel.y -= 9.8 * dt;
      sk.pos.addScaledVector(sk.vel, dt);
      const floor = this.footHeight(sk.pos.x, sk.pos.z);
      if (sk.pos.y <= floor) {
        sk.pos.y = floor;
        // a bannerman takes more than one fall
        if (sk.kind === 'banner' && sk.hp > tuning.fight.throwDamage) {
          sk.hp -= tuning.fight.throwDamage;
          sk.vel.set(0, 0, 0);
          this.stun(sk);
          sfx.clatter(1.2);
          return;
        }
        return this.breakApart(sk);
      }
      if (sk.pos.length() > 3) return this.remove(sk);
    }
    if (sk.state === 'walk' && speed === 0 && mood === 'creep') mood = 'pause';
    // up against one of the box's standing walls: not through it, but up it
    if (['walk', 'flee', 'charmed'].includes(sk.state) && this.climb(sk, before, dt)) {
      mood = 'climb';
      speed = 0;
    }
    // skeletons won't go into water, and the naked folk not into foul water (water.js)
    if (!['held', 'thrown', 'rising'].includes(sk.state)) this.s.waters?.keepOut(sk);
    this.pose(sk, dt, speed, mood);
  }

  /**
   * A cartoon pose: knees always bent, a low crouch, a bouncing tiptoe gait, claws held
   * up in front; it peers about when it pauses and looks back over its shoulder when it
   * runs off.
   */
  pose(sk, dt, speed, mood) {
    const p = sk.parts;
    const m = sk.mesh;
    sk.step = (sk.step ?? 0) + dt * speed * 55; // stride rate follows speed
    const step = sk.step;
    const moving = speed > 0;
    const crouch = { creep: 0.65, pause: 0.85, flee: 0.5, grab: 0.45, stunned: 0.25, dangle: 0, dance: 0.8, rally: 0.95, worship: 1.05, carry: 0.6, till: 1.1, patrol: 0.45, strike: 0.6, climb: 0.5, bathe: 1.2 }[mood];
    sk.crouch = (sk.crouch ?? crouch) + (crouch - (sk.crouch ?? crouch)) * Math.min(1, dt * 6);
    const c = sk.crouch;
    sk.yank = Math.max(0, (sk.yank ?? 0) - dt * 3);

    // legs: thighs forward, shins back; high, careful tiptoe steps while moving
    const L = 0.1;
    let deepest = 0;
    for (let i = 0; i < 2; i++) {
      const ph = step + i * Math.PI;
      const swing = moving ? 0.45 * Math.sin(ph) : 0;
      const lift = moving ? 0.7 * Math.max(0, Math.sin(ph + Math.PI / 2)) : 0;
      let hip = 0.55 * c + swing;
      let knee = -(1.15 * c + lift);
      if (mood === 'dangle') {
        hip = Math.sin(sk.phase * 12 + i * 2) * 0.6;
        knee = -0.3 - 0.3 * Math.abs(Math.sin(sk.phase * 10 + i));
      }
      p.hips[i].rotation.z = hip;
      p.knees[i].rotation.z = knee;
      deepest = Math.max(deepest, L * Math.cos(hip) + L * Math.cos(hip + knee));
    }
    // sit the feet on the ground, with a springy bounce on each step
    const bounce = moving ? 0.012 * Math.abs(Math.sin(step)) : 0;
    m.position.copy(sk.pos);
    if (mood !== 'dangle') m.position.y += deepest - 0.2 + bounce;
    // bathing: sunk in the water up to its chest
    sk.sink = (sk.sink ?? 0) + ((mood === 'bathe' ? 1 : 0) - (sk.sink ?? 0)) * Math.min(1, dt * 3);
    m.position.y -= 0.09 * sk.sink;

    // facing
    let turn = sk.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * (mood === 'flee' ? 10 : 5));

    // body: hunched forward, hips swaying side to side as it steps
    const lean = { creep: 0.45, pause: 0.6, flee: 0.55, grab: 0.5, stunned: -0.1, dangle: 0, dance: 0.1, rally: 0.05, worship: 0.7, carry: 0.3, till: 0.9, patrol: 0.2, strike: 0.35, climb: 0.15, bathe: 0 }[mood];
    sk.jolt = Math.max(0, (sk.jolt ?? 0) - dt * 3);
    if (sk.pokes && sk.t - (sk.pokedAt ?? 0) > tuning.skeleton.stunSec) sk.pokes = 0; // the poke is forgotten
    p.body.rotation.z = (mood === 'bathe' ? 0.35 + 0.05 * Math.sin(sk.phase * 0.7) : 0) - lean - 0.3 * sk.yank - (mood === 'worship' ? 0.45 * (0.5 + 0.5 * Math.sin(sk.phase * 2.2 + sk.id)) : 0) + (mood === 'stunned' ? Math.sin(sk.phase * 9) * 0.25 : 0) + Math.sin(sk.t * 50) * 0.3 * sk.jolt;
    p.body.rotation.x =
      (moving ? Math.sin(step) * 0.14 : 0) +
      (mood === 'stunned' && !sk.frozen ? Math.sin(sk.phase * 7) * 0.25 : 0) +
      (mood === 'dance' ? Math.sin(sk.phase * 3) * 0.35 : 0);
    if (sk.frozen && Math.random() < dt * 8) {
      // rimed with frost: glittering cold
      this.s.smoke.spawn({
        pos: m.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.1 + Math.random() * 0.25, (Math.random() - 0.5) * 0.1)),
        vel: new THREE.Vector3(0, 0.05, 0),
        life: 0.8,
        size: 0.02,
        grow: 0.5,
        colors: [new THREE.Color(0xe0f0ff), new THREE.Color(0x90b8e0)],
        opacity: 0.8,
      });
    }
    // the bannerman's banner stirs in the dark wind, and swings as he waves it
    if (p.banner) p.banner.rotation.y = Math.sin(sk.phase * 1.7) * 0.35 + (mood === 'rally' ? Math.sin(sk.phase * 4) * 0.3 : 0);

    // arms: claws held up in front while sneaking, reaching when grabbing, flapping when fleeing
    for (let i = 0; i < 2; i++) {
      const sh = p.shoulders[i];
      const el = p.elbows[i];
      const wiggle = Math.sin(sk.phase * 8 + i * 1.7);
      if (mood === 'creep' || mood === 'pause') {
        sh.rotation.z = 1.0 + 0.1 * wiggle + (moving ? 0.15 * Math.sin(step + i * Math.PI) : 0);
        el.rotation.z = 1.5 + 0.15 * wiggle; // forearms up, fingers dangling: sneaky claws
      } else if (mood === 'flee') {
        sh.rotation.z = -0.7 + 0.6 * Math.sin(step * 1.2 + i * Math.PI);
        el.rotation.z = 0.9;
      } else if (mood === 'grab') {
        sh.rotation.z = 1.5 - 0.6 * sk.yank;
        el.rotation.z = 0.3 + 0.2 * wiggle;
      } else if (mood === 'stunned') {
        sh.rotation.z = -0.15 + 0.2 * wiggle;
        el.rotation.z = 0.1;
      } else if (mood === 'dance') {
        // arms up and swaying, rapt
        sh.rotation.z = 2.4 + 0.4 * Math.sin(sk.phase * 3 + i * Math.PI);
        el.rotation.z = 0.6 + 0.3 * Math.sin(sk.phase * 3 + i);
      } else if (mood === 'worship') {
        // arms raised to it, bowing and rising
        sh.rotation.z = 2.3 + 0.25 * Math.sin(sk.phase * 2.2 + sk.id);
        el.rotation.z = 0.35 + 0.15 * wiggle;
      } else if (mood === 'carry') {
        // the poop held out in front, at arm's length
        sh.rotation.z = 1.35 + 0.05 * wiggle;
        el.rotation.z = 0.55;
      } else if (mood === 'climb') {
        // reaching up the wall, hand over hand
        sh.rotation.z = 2.3 + 0.45 * Math.sin(sk.phase * 8 + i * Math.PI);
        el.rotation.z = 0.25 + 0.3 * Math.max(0, Math.sin(sk.phase * 8 + i * Math.PI));
      } else if (mood === 'bathe') {
        // lying back, arms out along the bank, a hand trailing in the water now and then
        sh.rotation.z = 1.5 + 0.12 * Math.sin(sk.phase * 0.8 + i * 2);
        el.rotation.z = 0.15 + 0.1 * Math.max(0, Math.sin(sk.phase * 0.6 + i * 3));
      } else if (mood === 'till') {
        // scratching at the earth with both claws, by turns
        sh.rotation.z = 0.6 + 0.35 * Math.sin(sk.phase * 9 + i * Math.PI);
        el.rotation.z = 0.4 + 0.3 * Math.max(0, Math.sin(sk.phase * 9 + i * Math.PI));
      } else if (mood === 'patrol' || mood === 'strike') {
        // the sword held up before it, the other arm swinging; a strike: raised, then brought down hard
        const sw = sk.swing ?? 0; // 1 → 0 over the stroke
        const up = sw > 0.5 ? (1 - sw) / 0.5 : sw / 0.5;
        if (i === 1) {
          sh.rotation.z = 1.2 + (sw > 0 ? 1.4 * up - (sw < 0.5 ? 0.8 * (1 - up) : 0) : 0.1 * wiggle);
          el.rotation.z = 0.5 + (sw > 0 ? -0.3 * up : 0);
        } else {
          sh.rotation.z = moving ? 0.4 * Math.sin(step + Math.PI) : 0.3;
          el.rotation.z = 0.6;
        }
      } else if (mood === 'rally') {
        // the banner held high in one hand, the other beckoning
        sh.rotation.z = i === 1 ? 2.6 : 1.2 + 0.5 * Math.sin(sk.phase * 4);
        el.rotation.z = i === 1 ? 0.2 : 1.2 + 0.4 * Math.sin(sk.phase * 4);
      } else {
        sh.rotation.z = Math.sin(sk.phase * 14 + i * 2) * 1.2;
        el.rotation.z = 0.5;
      }
    }

    if (sk.torch) this.s.torches?.carry(sk, dt);
    // the bannerman keeps his banner upright, whatever his arm is doing
    if (p.pole) p.pole.rotation.z = -(p.shoulders[1].rotation.z + p.elbows[1].rotation.z + p.body.rotation.z);

    // head: peering about when paused, glancing back when fleeing
    let look = 0;
    if (mood === 'pause') look = Math.sin(sk.phase * 2.4) * 0.9 + (Math.sin(sk.phase * 0.7) > 0.8 ? 0.6 : 0);
    else if (mood === 'flee') look = (sk.id % 2 ? 1 : -1) * (2.2 + 0.3 * Math.sin(sk.phase * 3));
    else if (mood === 'creep') look = Math.sin(sk.phase * 1.3) * 0.3;
    p.skull.rotation.y += (look - p.skull.rotation.y) * Math.min(1, dt * 8);
    p.skull.rotation.z = mood === 'stunned' ? -0.5 : mood === 'pause' ? 0.15 : 0;
    p.jaw.rotation.z = -(0.15 + 0.2 * Math.abs(Math.sin(sk.phase * (mood === 'grab' ? 18 : mood === 'flee' ? 12 : 5))));

    // soft tiptoe clicks on each footfall
    const foot = Math.floor(step / Math.PI);
    if (moving && foot !== sk.lastFoot) {
      sk.lastFoot = foot;
      if (Math.random() < 0.6) sfx.clatter(mood === 'flee' ? 0.35 : 0.15);
    }
  }

  /** Two or more holding it: they drag the beest away into the dark. */
  updateDrag(dt) {
    const b = this.s.beest;
    if (!b || b.grabbedBy.size < 2 || b.state === 'dead') return;
    const out = b.pos.clone().setY(0);
    if (out.length() < 0.01) out.set(0, 0, -1);
    out.normalize();
    // a standing wall in the way: they hoist it up and over it, not through it
    const h = BOX.h;
    const next = b.pos.clone().addScaledVector(out, tuning.skeleton.dragSpeed * dt);
    b.hoist ??= 0;
    if (this.onWall(next.x, next.z) && !this.onWall(b.pos.x, b.pos.z) && b.hoist < h - 0.03) {
      b.hoist = Math.min(h, b.hoist + tuning.skeleton.climbSpeed * 0.7 * dt);
      if (Math.random() < dt * 4) sfx.clatter(0.3);
    } else {
      b.pos.copy(next);
      const goal = this.onWall(b.pos.x, b.pos.z) ? h : 0;
      b.hoist += (goal - b.hoist) * Math.min(1, dt * (goal ? 10 : 6));
    }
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

  /** A short, rusty sword in its right hand. */
  armSword(sk) {
    const sword = makeSword();
    sword.position.set(0, -0.09, 0);
    sk.parts.elbows[1].add(sword);
    sword.traverse((o) => (o.userData.entity = sk));
    sk.sword = sword;
    sk.name = 'swordsman';
  }

  /**
   * A sword lying loose (dropped by a smashed swordsman or guard): iron, for the beest to gulp
   * down (food 'sword'), or to carry, or to keep in the bag. Returns it.
   */
  dropSword(at) {
    const s = this.s;
    const mesh = makeSword();
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, Math.max(at.y, 0.1), at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.random() * 6, 0.2)))
        .setLinearDamping(1)
        .setAngularDamping(2),
    );
    s.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.012, 0.07, 0.006).setTranslation(0, -0.055, 0).setDensity(900).setFriction(1).setCollisionGroups(this.groups.loose),
      body,
    );
    body.applyImpulse({ x: (Math.random() - 0.5) * 0.02, y: 0.01, z: (Math.random() - 0.5) * 0.02 }, true);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = -0.05;
    mesh.add(target);
    const sword = {
      name: 'sword',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'sword', amount: 1 },
      onTap: () => sfx.tink(0.6),
      onRollMove: (e) => s.nudge(sword, e, 0.9, 1.4),
      onPick: () => sfx.tink(0.4),
    };
    s.holdable(sword, 0.12);
    mesh.traverse((o) => (o.userData.entity = sword));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(sword);
    s.foods.add(sword);
    return sword;
  }

  /** It falls apart into loose bones, which can be eaten, dusted, or left to stand up again. */
  breakApart(sk, charred = false) {
    this.s.heart?.lost(sk); // (one who fed it: it grieves, heart.js)
    if (this.s.tally) this.s.tally.broken++;
    this.s.quietFor = 0; // (a skeleton's died: the minstrel waits on a quiet spell, 5d)
    this.release(sk);
    this.s.shrine?.dropCarried(sk);
    this.s.shrine?.dropLoot(sk);
    // its torch falls, still burning; its sword falls too
    this.s.torches?.drop(sk);
    const blade = sk.sword ?? (sk.guard ? sk.parts.sword : null);
    if (blade) {
      const at = blade.getWorldPosition(new THREE.Vector3());
      at.x += sk.pos.x - sk.mesh.position.x;
      at.z += sk.pos.z - sk.mesh.position.z;
      blade.removeFromParent();
      sk.sword = null;
      this.dropSword(at);
      sfx.tink(0.8);
    }
    // its skull comes off whole, and rolls away
    this.s.shrine?.dropSkull(sk.pos.clone());
    sfx.crunch();
    sfx.clatter(1.2);
    const heap = sk.id;
    for (let i = 0; i < tuning.skeleton.bones; i++) {
      const mesh = makeLooseBone(sk.id * 10 + i);
      if (charred) {
        mesh.traverse((o) => {
          if (o.material) {
            o.material = o.material.clone();
            o.material.color.multiplyScalar(0.25);
          }
        });
      }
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

  /**
   * A blow from the beest (5.7, fighting back). It's knocked back and stunned, and breaks
   * apart once its hit points are gone. charred: burned, its bones come apart blackened.
   */
  hurt(sk, damage, { charred = false, frozen = false } = {}) {
    if (!this.list.includes(sk) || ['held', 'thrown'].includes(sk.state)) return;
    sk.hp -= damage;
    sk.jolt = 1;
    if (sk.hp <= 0) {
      this.breakApart(sk, charred);
      return;
    }
    this.stun(sk);
    if (frozen) {
      sk.stun = tuning.fight.freezeSec;
      sk.frozen = true;
    }
  }

  /** Seized and flung by the beest: it flies off and breaks where it lands (a bannerman, mostly). */
  fling(sk, from) {
    if (!this.list.includes(sk) || ['held', 'thrown'].includes(sk.state)) return;
    this.release(sk);
    const away = sk.pos.clone().sub(from).setY(0);
    if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
    sk.state = 'thrown';
    sk.vel = away.setLength(1.1).add(new THREE.Vector3(0, 1.6, 0));
    sfx.clatter(1);
  }

  /** Charmed by the beest's song: it stops, sways, dances a little, and wanders off into the dark. */
  charm(sk) {
    if (!this.list.includes(sk) || ['held', 'thrown', 'charmed'].includes(sk.state)) return;
    if (sk.kind === 'banner') {
      // a bannerman won't be charmed so easily: it only reels
      sk.hp -= 2;
      if (sk.hp <= 0) return this.breakApart(sk);
      this.stun(sk);
      return;
    }
    this.release(sk);
    sk.state = 'charmed';
    sk.charm = tuning.fight.charmSec;
    sfx.chatter();
  }

  remove(sk) {
    this.release(sk);
    this.s.shrine?.dropCarried(sk);
    this.s.shrine?.dropLoot(sk);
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
      skeletons: this.list.map((s) => (s.kind === 'banner' ? `bannerman ${s.state} (${s.hp})` : (s.torch ? 'torch ' : '') + (s.sword ? 'sword ' : '') + s.state)).join(', ') || 0,
      ...(this.bones.length ? { bones: this.bones.length } : {}),
      'next skeleton': this.alive < tuning.skeleton.maxAlive ? `${Math.max(0, this.nextAt - this.clock).toFixed(0)}s${!this.spawned && !this.mealCue ? ` (or ${tuning.skeleton.firstAfterMealSec}s after meal ${tuning.skeleton.firstAfterMeals})` : ''}` : 'max',
    };
  }
}
