// Mushrooms: a poop left alone in the dark grows one. Harvested and fed to the beest, it
// makes its next evolution pale and spongy. See 5.5 (mushrooms) in docs/design.md.
//
// Straw laid on a poop out on the dirt (not in the box, on its bed of straw: it has to be carried
// out) is worked into it, and its mushroom comes up the faster, and grows the faster.
//
// Three kinds come up: the common brown one (food), now and then a red, white-warted toadstool
// (poison: see the beest's poison in session.js) and, rarer, a slender pale-blue healcap that
// glimmers (medicine: it cures poison, heals wounds and settles the gut).

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeMushroom, makeTuft, makePage, BOX } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

/** Every frame for each poop: left alone in the dark long enough, a mushroom comes up from it. */
export function tendPoop(s, poop, gameDt) {
  if (poop.gone || poop.planted) return;
  const p = poop.body.translation();
  // a tuft of straw lying with it, out on the dirt: worked into it
  if (!poop.strawed && !poop.held && onDirt(s, p)) {
    const reach = tuning.mushroom.strawReach;
    const near = (t) => {
      const q = t.body.translation();
      return Math.hypot(q.x - p.x, q.z - p.z) < reach;
    };
    const tuft = (s.tufts ?? []).find((t) => !t.gone && !t.held && (t.burned ?? 0) <= 0.3 && near(t));
    // (or a book torn bare: its boards and stub of paper go on the muck heap the same)
    const book = tuft ? null : (s.wares ?? []).find((w) => w.kind === 'book' && w.pages <= 0 && !w.gone && !w.held && !w.stowed && near(w));
    if (tuft) mulch(s, poop, tuft);
    else if (book) {
      s.wares = s.wares.filter((w) => w !== book);
      mulch(s, poop, book, true);
    }
  }
  // strawed, and on the dirt still: it all goes the faster; and spores settled on it (a capped
  // fungal beest near: sporesNear) faster again, in the light as well as the dark
  const spored = sporesNear(s, p);
  const rate = (poop.strawed && onDirt(s, p) ? tuning.mushroom.strawSpeed : 1) * (spored ? tuning.spores.speed : 1);
  if (poop.sprout) return growSprout(s, poop, gameDt * rate);
  if (poop.held || (!spored && !s.light.isDark(p))) {
    poop.darkSec = 0; // touched, or in the light: it starts over
    return;
  }
  poop.darkSec = (poop.darkSec ?? 0) + gameDt * rate;
  if (poop.darkSec >= tuning.mushroom.growSec) startSprout(s, poop);
}

/** Is `p` within reach of a capped fungal beest's spores? */
export function sporesNear(s, p) {
  const b = s.beest;
  if (!b?.evolved2?.spores || b.state === 'dead') return false;
  return Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < tuning.spores.reach;
}

/**
 * Every frame: a capped fungal beest's spores settle round it, and now and then a ripe mushroom
 * comes up by itself on bare dirt within their reach (at most spores.maxSprouts lying about).
 */
export function spreadSpores(s, gameDt) {
  const b = s.beest;
  const cfg = tuning.spores;
  if (!b?.evolved2?.spores || b.state === 'dead') return;
  s.sporeSprouts = (s.sporeSprouts ?? []).filter((m) => !m.gone && !m.stowed && !m.held);
  s.sporeIn = (s.sporeIn ?? cfg.sproutEverySec * 0.5) - gameDt;
  if (s.sporeIn > 0) return;
  s.sporeIn = cfg.sproutEverySec * (0.7 + Math.random() * 0.6);
  if (s.sporeSprouts.length >= cfg.maxSprouts) return;
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.1 + Math.random() * (cfg.reach - 0.1);
    const at = new THREE.Vector3(b.pos.x + Math.cos(a) * r, 0, b.pos.z + Math.sin(a) * r);
    if (!onDirt(s, at) || Math.hypot(at.x, at.z) > s.lightRadius + 0.3 || (s.wares2?.holes ?? []).some((h) => h.open && Math.hypot(h.at.x - at.x, h.at.z - at.z) < 0.2)) continue;
    s.sporeSprouts.push(sproutMushroom(s, at, 'mushroom'));
    sfx.rustle(0.2);
    return;
  }
}

/** Out on the bare dirt: not in the box (on its straw), not on a fallen wall. */
function onDirt(s, p) {
  if (Math.abs(p.x) < BOX.w / 2 + 0.02 && Math.abs(p.z) < BOX.d / 2 + 0.02) return false;
  return s.groundHeight(p.x, p.z) < 0.002;
}

/** The straw (or a bare book) worked into the poop: it's gone, a little of it showing out of the top. */
function mulch(s, poop, tuft, paper = false) {
  s.removeLoose(tuft);
  poop.strawed = true;
  const bits = paper ? makePage(Math.floor(Math.random() * 1000)) : makeTuft(Math.floor(Math.random() * 1000));
  if (paper) bits.rotation.x = 0.5;
  const k = poop.mesh.scale.x || 1;
  bits.scale.setScalar(0.55 / k);
  bits.position.y = 0.012 / k;
  bits.rotation.y = Math.random() * Math.PI * 2;
  bits.traverse((o) => (o.userData.entity = poop));
  poop.mesh.add(bits);
  sfx.rustle(0.7);
  s.afterDelay?.(0.15, () => sfx.squelch(0.25));
}

/** Which kind comes up: mostly the common one; now and then a toadstool or a healcap. */
export function rollMushroom() {
  const cfg = tuning.mushroom;
  const r = Math.random();
  if (r < cfg.toadstoolChance) return 'toadstool';
  if (r < cfg.toadstoolChance + cfg.healcapChance) return 'healcap';
  return 'mushroom';
}

const NAMES = { mushroom: 'mushroom', toadstool: 'toadstool', healcap: 'healcap' };

function startSprout(s, poop) {
  // the poop is stuck where it lies from now on, the mushroom rooted in it
  poop.held = null;
  s.holdables.delete(poop);
  s.nudgeables.delete(poop);
  poop.holdToPick = false;
  poop.onRollMove = undefined;
  poop.onDragStart = poop.onDragMove = poop.onDragEnd = undefined;
  poop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  const p = poop.body.translation();
  const kind = rollMushroom();
  const mesh = makeMushroom(Math.floor(Math.random() * 1e6), kind);
  mesh.position.set(p.x, p.y + 0.01, p.z);
  mesh.rotation.y = Math.random() * Math.PI * 2;
  mesh.scale.setScalar(0.01);
  s.scene.add(mesh);
  poop.sprout = { mesh, t: 0, kind };
  sfx.squelch(0.15);
}

function growSprout(s, poop, gameDt) {
  const sp = poop.sprout;
  if (sp.picked) return;
  sp.t += gameDt;
  const k = Math.min(1, sp.t / tuning.mushroom.sproutSec);
  sp.mesh.scale.setScalar(0.01 + 0.99 * k * k * (3 - 2 * k));
  if (k >= 1 && !sp.ripe) {
    sp.ripe = true;
    ripen(s, poop);
  }
}

/**
 * A ripe mushroom come up out of the ground at `at` by itself (round a giant one: see
 * src/world/fungus.js), rooted, to be plucked. Returns it.
 */
export function sproutMushroom(s, at, kind = rollMushroom()) {
  const mesh = makeMushroom(Math.floor(Math.random() * 1e6), kind);
  mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
  mesh.rotation.y = Math.random() * Math.PI * 2;
  s.scene.add(mesh);
  const holder = { sprout: { mesh, t: 0, ripe: true, kind } };
  return ripen(s, holder);
}

/** Fully grown: pluck it (tap, or press and hold to pick it up) and it's a loose thing to feed. */
function ripen(s, poop) {
  const sp = poop.sprout;
  const mesh = sp.mesh;
  const p = mesh.position;
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(mesh.quaternion));
  s.world.createCollider(
    RAPIER.ColliderDesc.cylinder(0.045, 0.045).setTranslation(0, 0.045, 0).setDensity(200).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
    body,
  );
  const kind = sp.kind ?? 'mushroom';
  const shroom = {
    name: NAMES[kind],
    body,
    mesh,
    rooted: true,
    food: { kind, amount: 1 },
    prevVel: new THREE.Vector3(),
    pickPriority: true,
    /** Pulled up out of the poop: a loose thing from then on. */
    pluck: () => {
      if (!shroom.rooted) return;
      shroom.rooted = false;
      sp.picked = true;
      body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      s.synced.push({ body, object: mesh });
      s.foods.add(shroom);
      sfx.pluck();
    },
    onTap: () => {
      if (shroom.rooted) {
        shroom.pluck();
        body.applyImpulse({ x: 0, y: 0.6 * body.mass(), z: 0 }, true);
      } else sfx.squelch(0.15);
    },
    onRollMove: (e) => !shroom.rooted && s.nudge(shroom, e, 0.9, 1.2),
    onPick: () => shroom.pluck(),
  };
  s.holdable(shroom, 0.12);
  s.nudgeables.add(shroom);
  // a healcap glimmers now and then (while it's anywhere: lying about, or in the bag)
  const glimmer = mesh.userData.glimmer;
  if (glimmer) {
    let next = Math.random() * 2;
    let k = 0;
    s.animations.push((dt) => {
      if (shroom.gone && !shroom.stowed) return false;
      next -= dt;
      if (next <= 0) {
        next = 1.2 + Math.random() * 2.5;
        k = 1;
      }
      k = Math.max(0, k - dt * 2.5);
      glimmer.material.opacity = Math.sin(Math.PI * k) * 0.9;
      glimmer.scale.setScalar(0.02 + 0.03 * Math.sin(Math.PI * k));
      return true;
    });
  }
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.y = 0.05;
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = shroom));
  s.pickables.push(mesh);
  sfx.glint();
  return shroom;
}
