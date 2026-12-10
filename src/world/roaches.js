// Roaches: a couple live in the box from the start, under the straw. Disturb the straw near one
// and it scurries off to another hiding place. Tapped twice it plays dead for a while; five or
// more quick taps squish it. Still (playing dead or squished) it can be picked up and fed to the
// beest, and eaten, it gives the beest's next evolution bug traits. Once the box is open and a
// wall is down, a disturbed roach may run off into the dark. And more keep coming: every so often,
// until the box's floor is gone (the Fountain of Life rises through it), a new one crawls up out
// of the straw and scurries off to hide. See 5.2 (roaches) in docs/design.md.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX, makeRoach, makeBeetle, beetleSheen } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

export class Roaches {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    for (let i = 0; i < tuning.roach.count; i++) this.spawn();
    this.nextIn = this.breedWait();
  }

  /** Game time until the next one comes up out of the straw. */
  breedWait() {
    const [a, b] = tuning.roach.breedEverySec;
    return a + Math.random() * (b - a);
  }

  /** The box's floor is still there (with straw on it)? */
  get floor() {
    return !this.s.fountain?.f;
  }

  /** A hiding place in the bedding. */
  spot() {
    const iw = BOX.w / 2 - BOX.wall - 0.05;
    const id = BOX.d / 2 - BOX.wall - 0.05;
    return new THREE.Vector3((Math.random() * 2 - 1) * iw, 0, (Math.random() * 2 - 1) * id);
  }

  spawn() {
    const s = this.s;
    // now and then, a shiny beetle instead (5.2): the same, but eaten it changes the beest's colour
    const beetle = Math.random() < tuning.roach.beetleChance || this.forceBeetle;
    this.forceBeetle = false;
    const mesh = (beetle ? makeBeetle : makeRoach)(Math.floor(Math.random() * 1e6));
    mesh.scale.setScalar(tuning.roach.size);
    const at = this.spot();
    mesh.position.set(at.x, s.nestHeight(at.x, at.z) - 0.008, at.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06 / tuning.roach.size, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const roach = {
      name: beetle ? 'beetle' : 'roach',
      beetle,
      mesh,
      pos: mesh.position,
      state: 'hidden', // hidden | scurry | dead (playing dead) | squished | fled
      taps: [], // times of recent taps
      goal: null,
      t: 0,
      pickPriority: true,
      onTap: () => this.tap(roach),
      // (hidden under the straw it's out of sight, and out of reach of a finger: stir the straw)
      get pickable() {
        return roach.state !== 'hidden';
      },
      // still (playing dead, or squished) it can be picked up, to feed to the beest
      holdToPick: () => roach.state === 'dead' || roach.state === 'squished',
      onDragStart: (e) => this.pickUp(roach, e),
      onDragMove: (e) => roach.loose?.onDragMove(e),
      onDragEnd: (e) => roach.loose?.onDragEnd(e),
    };
    mesh.traverse((o) => (o.userData.entity = roach));
    s.pickables.push(mesh);
    this.list.push(roach);
    return roach;
  }

  /** The straw stirred at `at` (a tuft tapped, nudged or picked up, the floor rubbed): any roach near it bolts. */
  disturb(at) {
    for (const r of this.list) {
      if (r.state !== 'hidden') continue;
      if (Math.hypot(r.pos.x - at.x, r.pos.z - at.z) < tuning.roach.disturbReach) this.scurry(r);
    }
  }

  scurry(r) {
    const s = this.s;
    const open = Object.values(s.walls).filter((w) => w.fallen);
    if (s.lid.opened && open.length && Math.random() < tuning.roach.fleeChance) {
      // out through a fallen side and off into the dark
      const w = open[Math.floor(Math.random() * open.length)];
      r.goal = w.inward.clone().negate().multiplyScalar(2.6).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3));
      r.fleeing = true;
    } else r.goal = this.spot();
    r.state = 'scurry';
    sfx.skitter();
    sfx.rustle(0.5);
  }

  tap(r) {
    const s = this.s;
    const cfg = tuning.roach;
    if (r.state === 'squished' || r.state === 'fled') return sfx.squelch(0.2);
    r.taps = r.taps.filter((t) => s.time - t < cfg.quickSec);
    r.taps.push(s.time);
    sfx.tink(0.2);
    if (r.taps.length >= cfg.tapsToSquish) return this.squish(r);
    if (r.state === 'dead') return; // it keeps very still
    if (r.taps.length >= cfg.tapsToPlayDead) {
      // it flips onto its back and lies there, legs curled
      r.state = 'dead';
      r.deadFor = cfg.playDeadSec;
      r.mesh.rotation.z = Math.PI;
      r.pos.y = s.nestHeight(r.pos.x, r.pos.z) + 0.012;
      sfx.squeak();
      return;
    }
    this.scurry(r);
  }

  squish(r) {
    r.state = 'squished';
    r.mesh.scale.y *= 0.3;
    r.mesh.rotation.z = 0;
    sfx.splurt(0.6);
    sfx.crack(0.2);
    sfx.buzz(20);
  }

  /** Picked up, still: from now on it's a loose thing, food for the beest. */
  pickUp(r, e) {
    const s = this.s;
    if (r.loose) return r.loose.onDragStart(e);
    const p = r.pos.clone();
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.02, p.z).setLinearDamping(2));
    s.world.createCollider(RAPIER.ColliderDesc.ball(0.0115 * tuning.roach.size).setDensity(400).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)), body);
    s.synced.push({ body, object: r.mesh });
    const food = {
      name: `${r.state === 'squished' ? 'squished ' : ''}${r.beetle ? 'beetle' : 'roach'}`,
      body,
      mesh: r.mesh,
      food: { kind: r.beetle ? 'beetle' : 'roach', amount: 1 },
      onTap: () => sfx.squelch(0.2),
      onPick: () => {},
      afterEaten: () => r.beetle && s.beest?.recolour(),
    };
    s.holdable(food, 0.1);
    r.mesh.traverse((o) => (o.userData.entity = food));
    s.foods.add(food);
    // a beetle's shell keeps its shimmer, picked up, lying about
    if (r.beetle) s.animations.push(() => !food.gone && (beetleSheen(r.mesh, s.camera, s.time), true));
    r.loose = food;
    r.state = 'taken';
    this.list = this.list.filter((x) => x !== r);
    food.onDragStart(e);
  }

  /** realDt for movement, gameDt for playing dead. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.roach;
    // another crawls up out of the straw now and then (while there's straw, and not too many)
    if (this.floor) {
      this.nextIn -= gameDt;
      if (this.nextIn <= 0) {
        this.nextIn = this.breedWait();
        if (this.list.filter((r) => r.state !== 'squished').length < cfg.maxAlive) {
          const r = this.spawn();
          // it comes up out of the straw and runs to a hiding place, so it's seen (it doesn't
          // flee into the dark straight off)
          r.goal = this.spot();
          r.state = 'scurry';
          sfx.skitter();
          sfx.rustle(0.4);
        }
      }
    }
    // what's stirring the straw just now: the egg rolling, the beest hopping or stepping
    const stirring = [];
    const egg = s.egg;
    if (egg?.body && !egg.gone) {
      const v = egg.body.linvel();
      if (Math.hypot(v.x, v.z) > cfg.stirSpeed) stirring.push(egg.body.translation());
    }
    if (s.beest?.hop && !s.beest.tended) stirring.push(s.beest.pos);
    for (const r of [...this.list]) {
      r.t += dt;
      if (r.beetle) beetleSheen(r.mesh, s.camera, s.time);
      const { legs, antennae } = r.mesh.userData;
      r.mesh.visible = r.state !== 'hidden'; // (under the straw, none of it shows)
      if (r.state === 'hidden') {
        // under the straw: just a twitch of the antennae now and then
        for (const [i, a] of antennae.entries()) a.rotation.y = (i ? 1 : -1) * (0.35 + 0.15 * Math.sin(r.t * 3 + i));
        r.pos.y = s.groundHeight(r.pos.x, r.pos.z) - 0.008;
        // the straw over it stirred by the egg rolling through, or the beest hopping about near it
        if (stirring.some((p) => Math.hypot(p.x - r.pos.x, p.z - r.pos.z) < cfg.disturbReach)) this.scurry(r);
      } else if (r.state === 'scurry') {
        const to = r.goal.clone().sub(r.pos).setY(0);
        const d = to.length();
        if (d < 0.02) {
          if (r.fleeing) {
            r.state = 'fled';
            r.mesh.removeFromParent();
            s.pickables = s.pickables.filter((x) => x !== r.mesh);
            this.list = this.list.filter((x) => x !== r);
            continue;
          }
          r.state = 'hidden';
          continue;
        }
        r.pos.addScaledVector(to.normalize(), Math.min(d, cfg.speed * dt));
        r.pos.y = s.groundHeight(r.pos.x, r.pos.z) + 0.003; // up on top as it runs
        r.mesh.rotation.y = Math.atan2(-to.z, to.x);
        for (const [i, l] of legs.entries()) l.rotation.y = Math.sin(r.t * 60 + i * 2) * 0.6;
        if (Math.random() < dt * 4) sfx.rustle(0.15);
      } else if (r.state === 'dead') {
        for (const [i, l] of legs.entries()) l.rotation.y = Math.sin(r.t * 9 + i) * 0.1; // a twitch
        r.deadFor -= gameDt;
        if (r.deadFor <= 0) {
          // it rights itself and runs
          r.mesh.rotation.z = 0;
          r.taps = [];
          this.scurry(r);
        }
      }
    }
  }

  /** Roaches seen out of hiding, as prey for a hunting or hungry beest. */
  get preys() {
    return this.list
      .filter((r) => r.state === 'scurry' || r.state === 'dead')
      .map((r) => ({ pos: r.pos, state: 'out', kill: () => this.caught(r) }));
  }

  /** Snapped up by the beest: it's eaten if the beest has room, else left squished. */
  caught(r) {
    this.squish(r);
    const s = this.s;
    const b = s.beest;
    if (b?.belly.wantsFood) {
      r.mesh.removeFromParent();
      s.pickables = s.pickables.filter((x) => x !== r.mesh);
      this.list = this.list.filter((x) => x !== r);
      const kind = r.beetle ? 'beetle' : 'roach';
      b.belly.eat(kind, 1);
      b.eating = { t: 0, kind, chews: 0 };
      if (r.beetle) b.recolour();
    }
    return null;
  }

  meters() {
    return { roaches: this.list.map((r) => r.state).join(', ') || 'none' };
  }
}
