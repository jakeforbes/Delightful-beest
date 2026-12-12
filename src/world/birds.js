// The altar's eggs and the little birds hatched from them. See 5.6 (the altar's focus) in
// docs/design.md.
//
// An altar given eggshell lays eggs: small, speckled, pale green-blue. An egg is a loose thing
// (carried, kept, thrown); left lying it wobbles, cracks and hatches a little bird of the Garden,
// and its shell falls in pieces (more eggshell for the altar). Eaten, an egg makes the beest more
// of a reptile. The birds hop about the light pecking, flutter up and fly to another spot now and
// then, and flit off from the beest, or a finger.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBirdEgg, makeLittleBird, BOX } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';
import { baggable } from './bag.js';

export class Birds {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.eggs = [];
    this.birds = [];
    this.hatched = 0;
  }

  // ------------------------------------------------------------------ eggs

  /** An egg, laid at `at` (rolling off the altar's ledge). Returns it. */
  layEgg(at, roll = null) {
    const s = this.s;
    const mesh = makeBirdEgg(Math.floor(Math.random() * 1e6));
    mesh.position.copy(at);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.2).setAngularDamping(2));
    s.world.createCollider(
      RAPIER.ColliderDesc.ball(0.017).setDensity(300).setFriction(0.8).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    if (roll) body.applyImpulse({ x: roll.x * body.mass(), y: 0.2 * body.mass(), z: roll.z * body.mass() }, true);
    s.synced.push({ body, object: mesh });
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const egg = {
      name: 'egg',
      kind: 'egg',
      body,
      mesh,
      age: 0,
      wobble: 0,
      food: { kind: 'egg', amount: 1 },
      pickPriority: true,
      onTap: () => {
        egg.wobble = 0.6;
        sfx.tink(0.3);
      },
      onRollMove: (e) => s.nudge(egg, e, 0.9, 1),
      onPick: () => sfx.tink(0.2),
      afterEaten: () => s.beest?.eatEgg?.(),
    };
    s.holdable(egg, 0.12);
    baggable(egg, 'egg');
    mesh.traverse((o) => (o.userData.entity = egg));
    s.pickables.push(mesh);
    s.nudgeables.add(egg);
    s.foods.add(egg);
    this.eggs.push(egg);
    return egg;
  }

  /** It cracks, and a little bird hops out; the shell falls in pieces. */
  hatch(egg) {
    const s = this.s;
    const p = egg.body.translation();
    const at = new THREE.Vector3(p.x, s.groundHeight(p.x, p.z), p.z);
    s.removeLoose(egg);
    sfx.crack(0.5);
    s.afterDelay(0.2, () => sfx.chirp(1));
    s.spawnShards?.(at.clone().setY(at.y + 0.01), 2, null, 0.4);
    this.hatched++;
    if (this.birds.length < tuning.bird.max) this.addBird(at);
  }

  // ------------------------------------------------------------------ birds

  addBird(at) {
    const s = this.s;
    const mesh = makeLittleBird(Math.floor(Math.random() * 1e6));
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.03;
    mesh.add(target);
    const bird = {
      name: mesh.userData.kind,
      mesh,
      parts: mesh.userData,
      pos: at.clone().setY(0),
      heading: Math.random() * Math.PI * 2,
      state: 'peck', // peck | hop | fly
      t: 0,
      y: 0,
      next: 0.5 + Math.random(),
      fly: null,
      pickPriority: true,
      onTap: () => this.flit(bird),
    };
    mesh.traverse((o) => (o.userData.entity = bird));
    s.pickables.push(mesh);
    this.birds.push(bird);
    return bird;
  }

  /** A spot in the light to go to, off the box's floor (unless its walls are down). */
  spot(from, far) {
    const s = this.s;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = far * (0.4 + Math.random() * 0.6);
      const p = new THREE.Vector3(from.x + Math.cos(a) * r, 0, from.z + Math.sin(a) * r);
      if (Math.hypot(p.x, p.z) > s.lightRadius - 0.1) continue;
      const inBox = Math.abs(p.x) < BOX.w / 2 + 0.04 && Math.abs(p.z) < BOX.d / 2 + 0.04;
      if (inBox && !(s.openSides.front || s.openSides.back || s.openSides.left || s.openSides.right)) continue;
      return p;
    }
    return from.clone();
  }

  /** Off it flies, to another spot. */
  flit(bird, far = 0.7) {
    const to = this.spot(bird.pos, far);
    bird.fly = { from: bird.pos.clone(), to, t: 0, len: Math.max(0.3, bird.pos.distanceTo(to) / tuning.bird.flySpeed) };
    bird.state = 'fly';
    sfx.chirp(0.5);
    sfx.rustle(0.2);
  }

  updateBird(b, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.bird;
    b.t += dt;
    const P = b.parts;
    const beest = s.beest;
    if (b.state !== 'fly' && beest && beest.state !== 'dead' && b.pos.distanceTo(beest.pos) < cfg.shyRadius) this.flit(b, 0.9);
    if (b.state === 'fly') {
      const F = b.fly;
      F.t = Math.min(1, F.t + dt / F.len);
      b.pos.lerpVectors(F.from, F.to, F.t);
      b.y = Math.sin(F.t * Math.PI) * (0.12 + F.from.distanceTo(F.to) * 0.25);
      const d = F.to.clone().sub(F.from);
      b.heading = Math.atan2(-d.z, d.x);
      for (const [i, w] of P.wings.entries()) w.rotation.x = (i ? 1 : -1) * (0.3 + 0.9 * Math.abs(Math.sin(b.t * 30)));
      if (F.t >= 1) {
        b.state = 'peck';
        b.y = 0;
        b.next = 1 + Math.random() * 2;
      }
    } else {
      for (const w of P.wings) w.rotation.x *= 0.8;
      b.next -= gameDt;
      if (b.state === 'hop') {
        // a few little hops along
        const H = b.hopTo;
        const d = H.clone().sub(b.pos).setY(0);
        const len = d.length();
        if (len > 0.01) {
          b.heading = Math.atan2(-d.z, d.x);
          b.pos.addScaledVector(d.normalize(), Math.min(len, cfg.hopSpeed * dt));
          b.y = Math.abs(Math.sin(b.t * 18)) * 0.012;
        } else {
          b.state = 'peck';
          b.y = 0;
        }
      }
      if (b.next <= 0) {
        b.next = 0.8 + Math.random() * 2.5;
        const roll = Math.random();
        if (roll < 0.15) this.flit(b);
        else if (roll < 0.6) {
          b.state = 'hop';
          b.hopTo = this.spot(b.pos, 0.15);
        } else if (Math.random() < 0.3) sfx.chirp(0.25);
      }
      // pecking at the ground
      P.body.rotation.z = b.state === 'peck' ? -0.5 * Math.max(0, Math.sin(b.t * 7)) ** 6 : 0;
    }
    P.tail.rotation.z = 0.35 + 0.15 * Math.sin(b.t * 4);
    b.mesh.position.set(b.pos.x, s.groundHeight(b.pos.x, b.pos.z) + b.y, b.pos.z);
    b.mesh.rotation.y = b.heading;
  }

  // ------------------------------------------------------------------ every frame

  update(dt, gameDt) {
    const cfg = tuning.laidEgg;
    this.eggs = this.eggs.filter((e) => !e.gone || e.stowed); // (one in the bag is kept: it may come out)
    for (const egg of this.eggs) {
      if (egg.held || egg.stowed || egg.gone) continue;
      egg.age += gameDt;
      // near hatching it wobbles, and taps from inside
      const k = egg.age / cfg.hatchSec;
      if (k > 0.8 && Math.random() < gameDt * 1.5) {
        egg.wobble = 0.5;
        sfx.tink(0.15);
      }
      egg.wobble = Math.max(0, egg.wobble - dt * 2);
      egg.mesh.userData.egg.rotation.z = Math.sin(this.s.time * 30) * 0.25 * egg.wobble;
      if (egg.age >= cfg.hatchSec) this.hatch(egg);
    }
    for (const b of this.birds) this.updateBird(b, dt, gameDt);
  }

  meters() {
    if (!this.eggs.length && !this.birds.length && !this.hatched) return {};
    return { 'eggs, birds': `${this.eggs.filter((e) => !e.gone).length} eggs, ${this.birds.length} birds (${this.birds.map((b) => b.name).join(', ')}), ${this.hatched} hatched` };
  }
}
