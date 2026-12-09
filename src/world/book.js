// The merchant's book (one of his first visit's wares). See 5.7b (the book) in docs/design.md.
//
// A little red-bound book. Tap it to flip it open (or shut). Open, a swipe across it tears out a
// page, which flutters down beside it: food (paper), and a beest that eats pages comes to speak
// sigils (sigils.js). Left open near the beest, it goes to it and reads, head bobbing over the
// lines, turning the pages now and then, and grows wise (its wit).

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBook, makePage } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';
import { baggable } from './bag.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

/** The book, dropped into the box. Returns it (a ware). */
export function spawnBook(s, at) {
  const mesh = makeBook();
  mesh.scale.setScalar(1.3);
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.5).setAngularDamping(3));
  s.world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.085, 0.018, 0.06).setTranslation(0, 0.018, 0).setDensity(400).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)),
    body,
  );
  s.synced.push({ body, object: mesh });
  const u = mesh.userData;
  const book = {
    name: 'book',
    kind: 'book',
    body,
    mesh,
    open: false,
    openK: 0, // 0 shut … 1 open (animated)
    pages: tuning.book.pages,
    lastTear: -9,
    prevVel: new THREE.Vector3(),
    onTap: () => {
      book.open = !book.open;
      sfx.pageTurn();
      sfx.knock(0.15);
    },
    // open, a swipe across it tears out a page (shut, it's nudged along)
    onRollMove: (e) => {
      if (!book.open || book.openK < 0.9) return s.nudge(book, e, 0.9, 1);
      // (one page a swipe: not again for a moment)
      if (s.time - book.lastTear < 0.6 || book.pages <= 0) return;
      book.lastTear = s.time;
      book.tear();
    },
    tear: () => {
      book.pages--;
      sfx.tear();
      const p = body.translation();
      const page = spawnPage(s, new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.1, p.y + 0.08, p.z + 0.08));
      page.body.applyImpulse({ x: (Math.random() - 0.5) * 0.002, y: 0.003, z: 0.002 }, true);
      // the page block thins as they go
      const left = Math.max(0.15, book.pages / tuning.book.pages);
      u.pages.scale.y = left;
      u.pages.position.y = 0.004 + (u.T * left) / 2;
    },
    update: (dt, gameDt) => {
      s.impactSound(book, (v) => sfx.knock(0.3 * v));
      book.openK += ((book.open ? 1 : 0) - book.openK) * Math.min(1, dt * 6);
      // the cover swings over on the spine
      const k = book.openK;
      u.cover.rotation.z = Math.PI * (1 - k);
      u.cover.position.y = (1 - k) * (2 * (0.004 + u.T) + 0.004);
      if (book.readBy) {
        book.turnIn = (book.turnIn ?? rand(tuning.book.turnEverySec)) - gameDt;
        if (book.turnIn <= 0) {
          book.turnIn = rand(tuning.book.turnEverySec);
          book.flip = 1;
          sfx.pageTurn();
        }
      }
      // a page flipping over (the beest turning it as it reads)
      book.flip = Math.max(0, (book.flip ?? 0) - dt * 2.5);
      u.left.userData.page.rotation.z = book.flip > 0 ? Math.sin(Math.PI * book.flip) * 1.5 : 0;
    },
  };
  s.holdable(book, 0.12);
  baggable(book, 'book');
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.y = 0.02;
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = book));
  s.pickables.push(mesh);
  s.nudgeables.add(book);
  return book;
}

/** A page torn out of the book: a loose leaf, light, that drifts. Food (paper). */
export function spawnPage(s, at) {
  const mesh = makePage(Math.floor(Math.random() * 1e6));
  mesh.scale.setScalar(1.3);
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0))).setLinearDamping(5).setAngularDamping(4),
  );
  s.world.createCollider(RAPIER.ColliderDesc.cuboid(0.034, 0.003, 0.048).setDensity(60).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)), body);
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.add(target);
  const page = {
    name: 'page',
    body,
    mesh,
    prevVel: new THREE.Vector3(),
    food: { kind: 'page', amount: 1 },
    onTap: () => sfx.pageTurn(),
    onRollMove: (e) => s.nudge(page, e, 0.9, 1),
    onPick: () => sfx.pageTurn(),
    afterEaten: () => s.sigils?.pageEaten(),
  };
  s.holdable(page, 0.12);
  mesh.traverse((o) => (o.userData.entity = page));
  s.pickables.push(mesh);
  s.synced.push({ body, object: mesh });
  s.nudgeables.add(page);
  s.foods.add(page);
  return page;
}

/** The open book nearest the beest, within reach (and in the light), if any. */
function openBookNear(s, b) {
  for (const w of s.wares ?? []) {
    if (w.kind !== 'book' || w.gone || w.held || w.stowed || !w.open) continue;
    const p = w.body.translation();
    if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < tuning.book.readReach && Math.hypot(p.x, p.z) < s.lightRadius) return w;
  }
  return null;
}

/**
 * When it thinks what to do next: an open book near, it goes and reads it. Returns true if so.
 * While reading (b.reading), it stands at the book's side facing it, head bobbing over the lines.
 */
export function readHop(s, b) {
  const cfg = tuning.book;
  if (b.tended || b.belly.hungry || b.reading) return !!b.reading;
  const book = openBookNear(s, b);
  if (!book || Math.random() > cfg.readChance) return false;
  const p = book.body.translation();
  const to = new THREE.Vector3(p.x, 0, p.z);
  const dir = to.clone().sub(b.pos).setY(0);
  const d = dir.length();
  if (d > 0.13) {
    b.startHop(b.pos.clone().add(dir.setLength(Math.min(0.18, d - 0.1))));
    return true;
  }
  b.reading = { book, left: rand(cfg.readSec) };
  book.readBy = b;
  return true;
}

/** Every frame: a beest reading grows wise; it stops when the book's shut, taken, or it's hungry. */
export function updateReading(s, b, gameDt) {
  const r = b?.reading;
  if (!r) return;
  const book = r.book;
  const p = book.body.translation();
  r.left -= gameDt;
  if (r.left <= 0 || !book.open || book.gone || book.held || book.stowed || b.belly.hungry || b.tended || b.hop || b.state !== 'idle' || Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > 0.2) {
    book.readBy = null;
    b.reading = null;
    return;
  }
  // facing it, head down over it, bobbing along the lines
  b.heading = Math.atan2(-(p.z - b.pos.z), p.x - b.pos.x);
  b.hopIn = Math.max(b.hopIn, 0.5);
  b.traits.wit = Math.min(1, b.traits.wit + tuning.book.witPerSec * gameDt);
  b.wisdom = (b.wisdom ?? 0) + tuning.book.witPerSec * gameDt;
}
