// The trapdoor in the margins. See 5.7d (the trapdoor) in docs/design.md.
//
// A world that has come to the beest's second evolution without a hole in it gets one another way:
// out in the dark margins, past the edge of the light, an iron ring lies half buried in earth and
// dead leaves. Only a flame finds it (a candle's or a torch's light; or the light itself, if it
// ever spreads that far): then it glints. Pull on it and it tears free of the earth, and under the
// earth is a trapdoor. The view goes down into your own eyes, standing over it, your hand reaching
// for the ring: drag up to haul the heavy door open. Lifted far enough and let go, it falls open,
// and under it is a hole into the abyss, like any dug one (lizards, looking down it, the bell...).
// Not far enough, and it falls shut again; tap away to look up, and tap the door to try again.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeTrapRing, makeTrapdoor, makeHole, makePlayerHand } from './models.js';
import { openHole } from './wares2.js';

export class Trapdoors {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.decided = false; // whether the second evolution has been reached, and looked at
    this.ring = null; // the ring in the earth, until it's pulled
    this.door = null; // the trapdoor, once found, until it's opened: { mesh, at, dir }
  }

  /** Somewhere out in the margins, past the light, clear of everything else lying out there. */
  spot() {
    const s = this.s;
    const cfg = tuning.trapdoor;
    const others = [
      ...(s.light.coins ?? []).map((c) => c.mesh.position),
      ...(s.light.mirror && !s.light.mirror.gone ? [s.light.mirror.body.translation()] : []),
      ...(s.wares2?.holes ?? []).map((h) => h.at),
      ...(s.belfry?.bells ?? []).map((b) => b.at),
      ...(s.fungus?.giants ?? []).map((g) => g.at),
    ];
    for (let i = 0; i < 40; i++) {
      // in front of the box (on a phone held upright the sides are out of the picture, and behind
      // it, the box and its lid are in the way)
      const a = Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const r = Math.min(tuning.light.maxReach - 0.3, s.lightRadius + cfg.from + Math.random() * (cfg.to - cfg.from));
      const at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (s.groundHeight(at.x, at.z) > 0.002) continue;
      if (others.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.4)) continue;
      return at;
    }
    return null;
  }

  /** Lay the ring in the earth at `at`, hidden in the dark until a flame finds it. */
  place(at) {
    const s = this.s;
    const mesh = makeTrapRing(Math.floor(Math.random() * 1000));
    mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const ring = {
      name: 'iron ring in the earth',
      mesh,
      at: at.clone(),
      body: { translation: () => mesh.position }, // (it lies where it lies)
      fireOnly: true,
      pickPriority: true,
      glintIn: 0.5,
      pull: 0,
      onTap: () => {
        if (ring.hiddenNow) return;
        ring.tug = 1;
        sfx.clink();
      },
      onDragStart: (e) => {
        if (ring.hiddenNow) return;
        ring.from = { ...e.ndc };
        sfx.clink();
      },
      onDragMove: (e) => {
        if (!ring.from || ring.hiddenNow) return;
        const cam = s.camera;
        ring.pull = Math.hypot((e.ndc.x - ring.from.x) * cam.aspect, e.ndc.y - ring.from.y) / 2;
        if (Math.random() < 0.15) sfx.rustle(0.3);
        if (ring.pull >= tuning.trapdoor.pullReach) this.tornFree(ring);
      },
      onDragEnd: () => {
        ring.from = null;
        ring.pull = 0;
      },
    };
    mesh.traverse((o) => (o.userData.entity = ring));
    s.pickables.push(mesh);
    ring.hiddenNow = true;
    s.light.hide(ring);
    this.ring = ring;
    return ring;
  }

  /** Pulled hard enough: the ring tears up out of the earth, and the earth and leaves slide off a trapdoor. */
  tornFree(ring) {
    const s = this.s;
    if (ring.done) return;
    ring.done = true;
    s.pickables = s.pickables.filter((x) => x !== ring.mesh);
    sfx.rustle(1);
    sfx.creak();
    s.dustPuff?.(ring.at.clone().setY(0.02), false, 10);
    // the earth and leaves scatter off it and fade
    const cover = ring.mesh.userData.cover;
    const leaves = [...cover.children];
    let t = 0;
    s.animations.push((dt) => {
      t += dt;
      for (const [i, leaf] of leaves.entries()) {
        const a = (i / leaves.length) * Math.PI * 2;
        leaf.position.x += Math.cos(a) * dt * 0.25;
        leaf.position.z += Math.sin(a) * dt * 0.25;
        leaf.position.y += dt * (0.15 - t * 0.4);
      }
      if (t < 0.6) return true;
      ring.mesh.removeFromParent();
      return false;
    });
    // and there's the door: hinged on the side away from you
    const at = ring.at;
    const cam = s.camera.position;
    const dir = new THREE.Vector3(cam.x - at.x, 0, cam.z - at.z).normalize();
    const mesh = makeTrapdoor(tuning.trapdoor.size);
    mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    s.scene.add(mesh);
    const door = { name: 'trapdoor', mesh, at: at.clone(), dir, angle: 0, pickPriority: true };
    door.onTap = () => this.kneel(door);
    door.onHold = () => this.kneel(door);
    mesh.traverse((o) => (o.userData.entity = door));
    s.pickables.push(mesh);
    this.door = door;
    this.ring = null;
    s.afterDelay(0.7, () => this.kneel(door));
  }

  /** Down to it, in your own eyes, to haul it open. */
  kneel(door) {
    const s = this.s;
    if (s.visit || door.opened) return;
    s.visit = new TrapdoorVisit(s, this, door);
  }

  /** Hauled open: under it, a hole into the abyss, like any other. */
  opened(door) {
    const s = this.s;
    door.opened = true;
    s.pickables = s.pickables.filter((x) => x !== door.mesh);
    const hole = makeHole(tuning.shovel.holeRadius);
    // (no clods of dug earth round it: it's framed in boards)
    for (const c of hole.children) if (c !== hole.children[0] && c !== hole.userData.pit && c !== hole.userData.glow) c.visible = false;
    hole.position.copy(door.mesh.position);
    s.scene.add(hole);
    hole.attach(door.mesh); // (gone with the hole, if the hole ever goes)
    const pit = { at: door.at.clone().setY(0), mesh: hole, digs: tuning.shovel.digsToOpen, open: false, lizardIn: tuning.lizard.firstAfterSec, trapdoor: true };
    s.wares2.holes.push(pit);
    openHole(s, pit);
    this.door = null;
  }

  /** realDt for the movement, gameDt for anything timed. */
  update(dt) {
    const s = this.s;
    // the second evolution reached with no hole in the world: there's one to be found
    if (!this.decided && s.beest?.evolved2) {
      this.decided = true;
      if (!s.wares2.holes.some((h) => h.open)) {
        const at = this.spot();
        if (at) this.place(at);
      }
    }
    const ring = this.ring;
    if (ring && !ring.done) {
      // it glints, once a flame has found it; pulled, it strains up out of the earth
      const glint = ring.mesh.userData.glint;
      ring.glintIn -= dt;
      if (ring.glintIn <= 0) {
        ring.glintIn = 0.8 + Math.random() * 1.6;
        ring.flash = 1;
      }
      ring.flash = Math.max(0, (ring.flash ?? 0) - dt * 3);
      glint.visible = ring.flash > 0 && !ring.hiddenNow;
      glint.scale.setScalar(0.03 + 0.08 * Math.sin(Math.PI * ring.flash));
      ring.tug = Math.max(0, (ring.tug ?? 0) - dt * 4);
      const lift = Math.min(1, ring.pull / tuning.trapdoor.pullReach);
      const r = ring.mesh.userData.ring;
      r.rotation.x = -1.2 * lift - 0.4 * Math.sin(ring.tug * Math.PI);
      r.position.y = 0.006 + 0.01 * lift;
      ring.mesh.userData.cover.position.y = 0.006 * lift * Math.random(); // (the earth over it heaving)
    }
  }

  /** For the debug panel: the ring at the edge of the light in front of the box, already found. */
  debugPlace() {
    const s = this.s;
    if (this.ring || this.door) return;
    const a = Math.PI / 2 + (Math.random() - 0.5) * 0.8;
    const r = s.lightRadius - 0.1;
    const ring = this.place(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    this.decided = true;
    return ring;
  }

  meters() {
    if (this.ring) return { trapdoor: this.ring.hiddenNow ? 'its ring hidden in the dark' : 'its ring found' };
    if (this.door) return { trapdoor: 'found, shut' };
    return {};
  }
}

/** A blocking visit: down in your own eyes over the trapdoor, your hand on its ring. */
export class TrapdoorVisit {
  constructor(s, trapdoors, door) {
    this.s = s;
    this.trapdoors = trapdoors;
    this.door = door;
    this.blocking = true;
    this.ownCamera = true;
    this.t = 0;
    this.phase = 'reach'; // reach | haul | falling | open | shut
    this.angle = 0;
    this.vel = 0;
    // standing over it, on the near side, looking down at it
    const at = door.mesh.position;
    const eye = at.clone().addScaledVector(door.dir, 0.42).setY(at.y + 0.48);
    s.camGoal = { pos: eye, look: at.clone().addScaledVector(door.dir, 0.04), fov: 60, rate: 2.2 };
    // the door can be hauled (and only that)
    this.pickables = [door.mesh];
    this.doorEnt = door;
    door.onDragStart = (e) => this.grab(e);
    door.onDragMove = (e) => this.haul(e);
    door.onDragEnd = () => this.letGo();
    // your hand, reaching for the ring (missing what the merchant has had of it)
    const hand = makePlayerHand();
    hand.scale.setScalar(0.7);
    for (const gone of s.fingersCut ?? []) {
      const f = hand.userData.fingers[gone];
      if (f) f.tip.visible = false;
    }
    s.scene.add(hand);
    this.hand = hand;
    this.handFrom = eye.clone().addScaledVector(door.dir, 0.2).setY(eye.y - 0.35);
    hand.position.copy(this.handFrom);
    sfx.rustle(0.5);
  }

  ringPos() {
    return this.door.mesh.userData.ring.getWorldPosition(new THREE.Vector3());
  }

  grab(e) {
    if (this.phase === 'falling' || this.phase === 'open') return;
    this.phase = 'haul';
    this.fromY = e.ndc.y;
    this.fromAngle = this.angle;
    sfx.clink();
  }

  haul(e) {
    if (this.phase !== 'haul') return;
    // drag up to lift it: heavy, it comes up slower than the finger
    this.goal = Math.max(0, Math.min(1.75, this.fromAngle + (e.ndc.y - this.fromY) * 2.4));
  }

  letGo() {
    if (this.phase !== 'haul') return;
    this.goal = null;
    if (this.angle >= tuning.trapdoor.openAngle) {
      this.phase = 'falling';
      sfx.creak();
    } else {
      this.phase = 'shut';
      this.vel = 0;
    }
  }

  onTapAt(ndc, hit) {
    if (hit?.entity === this.doorEnt) return false;
    // tap away: look up again (the door stays, shut, to be tapped and tried again)
    if (this.phase === 'reach' || this.phase === 'shut') this.leave();
    return true;
  }

  leave() {
    const s = this.s;
    const door = this.door;
    door.onDragStart = door.onDragMove = door.onDragEnd = undefined;
    this.hand.removeFromParent();
    s.visit = null;
    if (!s.yardView) s.setCamera('hatchling', 1.5);
  }

  /** realDt for the movement, dt (game time) for the waits. */
  update(realDt, dt) {
    const s = this.s;
    this.t += dt;
    s.smoke.update(realDt);
    const door = this.door;
    const pivot = door.mesh.userData.door;
    if (this.phase === 'haul' && this.goal != null) {
      const before = this.angle;
      this.angle += (this.goal - this.angle) * Math.min(1, realDt * 5);
      if (Math.abs(this.angle - before) > realDt * 0.3 && Math.random() < 0.25) sfx.creak();
    } else if (this.phase === 'shut') {
      // not far enough: it falls back shut, heavily
      this.vel += 9 * realDt;
      this.angle -= this.vel * realDt;
      if (this.angle <= 0) {
        this.angle = 0;
        this.vel = 0;
        sfx.thud(0.8);
        s.dustPuff?.(door.mesh.position.clone().setY(0.02), false, 5);
        this.phase = 'reach';
      }
    } else if (this.phase === 'falling') {
      // over it goes, and lands open
      this.vel += 6 * realDt;
      this.angle += this.vel * realDt;
      if (this.angle >= 1.95) {
        this.angle = 1.95;
        this.phase = 'open';
        this.t = 0;
        sfx.thud(1);
        sfx.darkStir(1);
        sfx.abyss();
        s.dustPuff?.(door.mesh.position.clone().addScaledVector(door.dir, -0.18).setY(0.02), false, 10);
        this.trapdoors.opened(door);
      }
    }
    pivot.rotation.x = -this.angle;
    // the hand: reaching to the ring, gripping it as it's hauled, pulled back once it's open
    const ring = this.ringPos();
    const gripping = this.phase === 'haul';
    const handAt = this.phase === 'open' ? this.handFrom : ring.clone().addScaledVector(door.dir, 0.06).setY(ring.y + 0.03);
    this.hand.position.lerp(handAt, Math.min(1, realDt * (gripping ? 14 : 4)));
    const behind = this.hand.position.clone().multiplyScalar(2).sub(ring); // (fingers, along -z, toward the ring)
    this.hand.lookAt(behind);
    for (const f of this.hand.userData.fingers) {
      const curl = gripping ? 1 : 0.2;
      f.root.rotation.x += (-0.9 * curl - f.root.rotation.x) * Math.min(1, realDt * 10);
      f.tip.rotation.x += (-1.1 * curl - f.tip.rotation.x) * Math.min(1, realDt * 10);
    }
    if (this.phase === 'open' && this.t > 1.6) this.leave();
  }

  dispose() {
    this.hand.removeFromParent();
  }
}
