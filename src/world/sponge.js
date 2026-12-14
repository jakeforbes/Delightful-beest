// The sponge: a secret. See 5.5 (up close: washing it) in docs/design.md.
//
// Two plucked mushrooms (any kind; `sponge.mushrooms`) left lying together in a heap squash into a
// sponge. It's a loose thing, and goes in the bag. Up close (src/world/closeup.js), drag it out of
// the bag and rub it over the beest: it washes it, the dirt and the blood coming off it, suds
// rising. A vain beest loves it; any other squirms and peeps, but holds still for it.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeSponge } from './models.js';
import { baggable } from './bag.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const SHROOMS = ['mushroom', 'toadstool', 'healcap'];

/** Every frame: `sponge.mushrooms` loose mushrooms lying together long enough become a sponge. */
export function updateSponges(s, gameDt) {
  for (const sp of s.sponges ?? []) if (!sp.gone) s.impactSound(sp, (v) => sfx.squelch(0.1 + 0.2 * v));
  const cfg = tuning.sponge;
  const lying = [...s.foods].filter((f) => SHROOMS.includes(f.food?.kind) && !f.rooted && !f.gone && !f.held && !f.stowed);
  const n = cfg.mushrooms;
  if (lying.length < n) {
    s.spongeHeap = null;
    return;
  }
  const at = new Map(lying.map((f) => [f, new THREE.Vector3().copy(f.body.translation())]));
  const still = (f) => {
    const v = f.body.linvel();
    return Math.hypot(v.x, v.y, v.z) < cfg.stillBelow;
  };
  // the first n lying together: each near the middle of them all
  const near = (a, b) => at.get(a).distanceTo(at.get(b)) < cfg.heapReach * 2;
  const find = (from, picked) => {
    if (picked.length === n) {
      const mid = picked.reduce((m, f) => m.add(at.get(f)), new THREE.Vector3()).multiplyScalar(1 / n);
      return picked.every((f) => at.get(f).distanceTo(mid) < cfg.heapReach) ? picked : null;
    }
    for (let i = from; i < lying.length; i++) {
      if (!picked.every((f) => near(f, lying[i]))) continue;
      const got = find(i + 1, [...picked, lying[i]]);
      if (got) return got;
    }
    return null;
  };
  const heap = find(0, []);
  if (!heap || !heap.every(still)) {
    if (!heap) s.spongeHeap = null;
    return;
  }
  // the same ones, lying still together: their time together adds up
  const same = s.spongeHeap && heap.every((f) => s.spongeHeap.of.includes(f));
  s.spongeHeap = same ? s.spongeHeap : { of: heap, t: 0 };
  s.spongeHeap.t += gameDt;
  if (s.spongeHeap.t < cfg.squashSec) return;
  // squashed together: a sponge
  s.spongeHeap = null;
  const mid = new THREE.Vector3();
  for (const f of heap) mid.add(at.get(f));
  mid.multiplyScalar(1 / n);
  for (const f of heap) s.removeLoose(f);
  s.dustPuff(mid, false, 10);
  sfx.squelch(0.9);
  sfx.splurt(0.3);
  makeSpongeAt(s, mid.setY(mid.y + 0.04));
}

/** A sponge, lying loose at `at`. Returns it. */
export function makeSpongeAt(s, at) {
  const mesh = makeSponge(Math.floor(Math.random() * 1e6));
  const k = tuning.sponge.size;
  mesh.scale.setScalar(k);
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.5).setAngularDamping(2));
  s.world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.036 * k, 0.02 * k, 0.03 * k).setDensity(120).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
    body,
  );
  body.applyImpulse({ x: 0, y: 0.4 * body.mass(), z: 0 }, true);
  const sponge = {
    name: 'sponge',
    kind: 'sponge',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    onTap: () => {
      sfx.squelch(0.4);
      body.applyImpulse({ x: 0, y: 0.5 * body.mass(), z: 0 }, true);
    },
    onRollMove: (e) => s.nudge(sponge, e, 0.9, 1.2),
    onPick: () => sfx.squelch(0.2),
  };
  // (a fingertip-sized target round it)
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.06 / k + 0.02, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.add(target);
  s.holdable(sponge, 0.12);
  baggable(sponge, 'sponge');
  mesh.traverse((o) => (o.userData.entity = sponge));
  s.pickables.push(mesh);
  s.synced.push({ body, object: mesh });
  s.nudgeables.add(sponge);
  (s.sponges ??= []).push(sponge);
  return sponge;
}

/**
 * The sponge rubbed `px` (CSS px) over the beest, up close, at `point`: it washes it. The dirt comes
 * off (spot by spot), and the blood smeared on it; suds rise. A vain beest is soothed by it.
 */
export function scrub(s, px, point) {
  const b = s.beest;
  const cfg = tuning.sponge;
  if (!b || px <= 0) return;
  const t = b.traits;
  const spots = b.cleanBy(cfg.cleansPerPx * px);
  if (spots) sfx.squelch(0.5);
  // the blood on it, smear by smear
  b.scrubbed = (b.scrubbed ?? 0) + px;
  if (b.scrubbed >= cfg.pxPerSmear) {
    b.scrubbed = 0;
    const smear = s.smears.find((m) => {
      for (let o = m.parent; o; o = o.parent) if (o === b.mesh) return true;
      return false;
    });
    if (smear) {
      smear.removeFromParent();
      s.smears = s.smears.filter((m) => m !== smear);
    }
  }
  // suds
  if (point && Math.random() < px * cfg.sudsPerPx) {
    s.smoke.spawn({
      pos: point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.01, (Math.random() - 0.5) * 0.04)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.06, (Math.random() - 0.5) * 0.04),
      life: 0.9,
      size: 0.014,
      grow: 0.6,
      colors: [new THREE.Color(0xf4f0e0), new THREE.Color(0xc8d8e0)],
      opacity: 0.85,
    });
  }
  if (s.time - (b.lastScrubSound ?? -9) > cfg.soundEverySec) {
    b.lastScrubSound = s.time;
    sfx.squelch(0.25);
  }
  // a vain one loves it: soothed, purring; any other squirms and peeps, but holds still for it
  if ((t.vanity ?? 0) >= tuning.closeup.play.vainFrom) {
    b.temper = Math.max(-1, b.temper - cfg.soothesVainPerPx * px);
    b.lean = Math.min(1, b.lean + tuning.handle.leanPerPx * px);
    b.bliss = Math.min(1, (b.bliss ?? 0) + tuning.handle.blissPerPx * px);
    b.purr = Math.max(b.purr ?? 0, 0.8);
    if (s.time - (b.lastPurr ?? -9) > tuning.handle.purrEverySec) {
      b.lastPurr = s.time;
      sfx.contentPurr(0.9);
    }
  } else {
    b.jerk = Math.max(b.jerk, 0.3);
    if (s.time - (b.lastScrubPeep ?? -9) > cfg.soundEverySec * 3) {
      b.lastScrubPeep = s.time;
      sfx.peep(0.5);
    }
  }
}
