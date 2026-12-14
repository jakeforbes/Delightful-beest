// The merchant's book (one of his first visit's wares). See 5.7b (the book) in docs/design.md.
//
// A little red-bound book. Tap it to flip it open (or shut); double-tap it to look at it up close
// (src/world/bookview.js). Open, pull a page across (a stroke over it, far enough) and it tears out:
// it flutters down beside it (up close, it goes into the bag): food (paper), and a beest that eats
// pages comes to speak sigils (sigils.js). Left open near the beest, it goes to it and reads, head
// bobbing over the lines, turning the pages now and then, and grows wise (its wit). It has
// `book.pages` pages; torn bare, it's only covers: no use, but it burns, and it can go on a
// muck heap (worked into a poop on the dirt, as straw is: src/world/mushrooms.js). Any book left in
// flame chars and burns away.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBook, makePage } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';
import { baggable } from './bag.js';
import { inFlame } from './toy.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

/** The book, dropped into the box. Returns it (a ware). */
export function spawnBook(s, at) {
  const mesh = makeBook();
  const k = tuning.book.size;
  mesh.scale.setScalar(k);
  mesh.position.copy(at);
  s.scene.add(mesh);
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.5).setAngularDamping(3));
  s.world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.0654 * k, 0.0138 * k, 0.0462 * k).setTranslation(0, 0.0138 * k, 0).setDensity(400).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_LOOSE | G_GROUND)),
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
      // a second tap close on the first: up close to it (and the first tap's flip is undone)
      const up = s.bookView;
      if (!up?.active && s.time - book.lastTap < tuning.closeup.doubleTapSec) {
        book.lastTap = -9;
        book.open = !book.open;
        if (up?.open(book)) return;
      }
      book.lastTap = s.time;
      book.open = !book.open;
      sfx.pageTurn();
      sfx.knock(0.15);
    },
    lastTap: -9,
    tug: 0, // px a page has been pulled over, this stroke
    // open, a page pulled over far enough (a stroke across it) tears out; shut, it's nudged along
    onRollMove: (e) => {
      if (!book.open || book.openK < 0.9) return s.nudge(book, e, 0.9, 1);
      if (book.pages <= 0 || book.tornThisStroke) return; // (bare; or one page a stroke)
      book.tug += Math.hypot(e.dx, e.dy);
      if (book.tug >= tuning.book.tearPx) {
        book.tornThisStroke = true;
        book.tear();
      } else if (Math.random() < 0.15) sfx.rustle(0.15); // (the paper giving)
    },
    onRollEnd: () => {
      book.tug = 0;
      book.tornThisStroke = false;
    },
    onRubEnd: () => {
      book.tug = 0;
      book.tornThisStroke = false;
    },
    tear: () => {
      book.pages--;
      book.tug = 0;
      sfx.tear();
      const p = body.translation();
      const page = spawnPage(s, new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.1, p.y + 0.08, p.z + 0.08));
      // up close, it goes into the bag (if there's room); otherwise it flutters down beside it
      if (!(s.bookView?.active && s.bag?.stow(page))) page.body.applyImpulse({ x: (Math.random() - 0.5) * 0.002, y: 0.003, z: 0.002 }, true);
      // the page block thins as they go; the last one torn, it's bare boards
      const left = Math.max(0.15, book.pages / tuning.book.pages);
      u.pages.scale.y = left;
      u.pages.position.y = 0.004 + (u.T * left) / 2;
      if (book.pages <= 0) book.bare();
    },
    /** Torn bare: no pages left to read or tear, only the covers and a stub of paper. */
    bare: () => {
      book.name = 'empty book';
      u.left.userData.page.visible = false;
      u.cover.userData.page.visible = false;
      u.pages.visible = false;
      u.coverPages.scale.y = 0.15;
      u.coverPages.position.y = 0.004 + (u.T * 0.15) / 2;
    },
    burning: 0, // game time in flame
    update: (dt, gameDt) => {
      s.impactSound(book, (v) => sfx.knock(0.3 * v));
      // in flame (a blaze, the candle's): it chars, smokes, and burns away
      const bp = body.translation();
      const at = new THREE.Vector3(bp.x, bp.y, bp.z);
      if (!book.held && inFlame(s, at)) {
        if (!book.burning) sfx.fireStart?.();
        book.burning += gameDt;
        const k = Math.min(1, book.burning / tuning.book.burnSec);
        mesh.traverse((o) => o.material?.color && !o.userData.charFrom && (o.userData.charFrom = o.material.color.clone()));
        mesh.traverse((o) => o.userData.charFrom && o.material.color.copy(o.userData.charFrom).lerp(new THREE.Color(0x140c08), k));
        if (Math.random() < dt * 8) s.smoke?.spawn({ pos: at.clone().add(new THREE.Vector3(0, 0.03, 0)), vel: new THREE.Vector3(0, 0.15, 0), life: 1, size: 0.03, grow: 1, colors: [new THREE.Color(0xff8030), new THREE.Color(0x1a1816)], opacity: 0.6 });
        if (book.burning >= tuning.book.burnSec) return burnAway(s, book);
      }
      // a page pulled over: lifting off the right-hand page as the finger draws it
      const pull = book.open && book.pages > 0 ? Math.min(1, book.tug / tuning.book.tearPx) : 0;
      u.leaf.visible = pull > 0.02;
      u.leaf.rotation.z = pull * 1.3;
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
  // let go near the beest (out of the bag, or picked up): a gift, and it reads it
  book.onDrop = () => giveBook(s, book);
  baggable(book, 'book');
  const target = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.y = 0.02;
  mesh.add(target);
  mesh.traverse((o) => (o.userData.entity = book));
  s.pickables.push(mesh);
  s.nudgeables.add(book);
  return book;
}

/** Burnt in the flame: gone, in a puff of ash and sparks. */
function burnAway(s, book) {
  const p = book.body.translation();
  if (book.readBy) book.readBy.reading = null;
  s.removeLoose(book);
  s.wares = (s.wares ?? []).filter((w) => w !== book);
  sfx.crack(0.5);
  s.dustPuff(new THREE.Vector3(p.x, s.groundHeight(p.x, p.z) + 0.02, p.z), false, 8);
  if (s.bookView?.book === book) s.bookView.leave();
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
    if (w.kind !== 'book' || w.gone || w.held || w.stowed || !w.open || w.pages <= 0) continue;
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
  if (b.tended || b.veryHungry() || b.reading) return !!b.reading; // (any beest reads, short of starving)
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
  if (r.left <= 0 || !book.open || book.gone || book.held || book.stowed || b.veryHungry() || b.tended || b.hop || b.state !== 'idle' || Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > 0.2) {
    book.readBy = null;
    b.reading = null;
    return;
  }
  // facing it, head down over it, bobbing along the lines
  b.heading = Math.atan2(-(p.z - b.pos.z), p.x - b.pos.x);
  b.hopIn = Math.max(b.hopIn, 0.5);
  // wiser, shrewder, more pious (a book it was given, the more so)
  const cfg = tuning.book;
  const k = (r.given ? cfg.givenMult : 1) * gameDt;
  const t = b.traits;
  t.wit = Math.min(1, t.wit + cfg.witPerSec * k);
  t.shrewd = Math.min(1, (t.shrewd ?? 0) + cfg.shrewdPerSec * k);
  t.piety = Math.min(1, (t.piety ?? 0) + cfg.pietyPerSec * k);
  b.wisdom = (b.wisdom ?? 0) + cfg.witPerSec * k;
  if (r.given && r.left <= gameDt) {
    // done: a look up at you, thanks
    b.lookAt = Math.max(b.lookAt, 1.5);
    sfx.chirp(0.6);
  }
}

/**
 * The book let go near the beest: a gift. It falls open at its feet, and the beest looks up at
 * you, chirps, and reads it, longer, and more to it, than one it finds. Hungry it won't; torn bare,
 * there's nothing to read. Returns true if it's taken.
 */
export function giveBook(s, book) {
  const b = s.beest;
  const cfg = tuning.book;
  if (!b || book.gone || book.stowed || !['idle', 'wobble'].includes(b.state) || b.held || b.drop) return false;
  const p = book.body.translation();
  if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > cfg.giveReach) return false;
  if (book.pages <= 0) return false;
  if (b.veryHungry()) {
    b.decline('full'); // (starving: it wants food, not reading)
    return false;
  }
  // it falls open at its feet, before it
  const f = new THREE.Vector3(Math.cos(b.heading), 0, -Math.sin(b.heading));
  const at = b.pos.clone().addScaledVector(f, 0.1);
  book.body.setTranslation({ x: at.x, y: s.groundHeight(at.x, at.z) + 0.03, z: at.z }, true);
  book.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  book.open = true;
  b.reading?.book && (b.reading.book.readBy = null);
  b.reading = { book, left: rand(cfg.givenReadSec), given: true };
  book.readBy = b;
  b.hop = null;
  b.lookAt = Math.max(b.lookAt, 1.2);
  b.peck = 0.6;
  sfx.chirp(1);
  sfx.pageTurn();
  return true;
}

/**
 * When it thinks what to do next: a torn page lying near (any beest eats pages, full or picky),
 * now and then it goes and eats it. Returns true if so.
 */
export function pageHop(s, b) {
  const cfg = tuning.book;
  if (b.tended || b.poison > 0 || Math.random() > cfg.pageChance) return false;
  let page = null;
  let best = cfg.pageReach;
  for (const f of s.foods) {
    if (f.food?.kind !== 'page' || f.gone || f.held || f.stowed || f.stolenBy || !f.body) continue;
    const p = f.body.translation();
    const d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z);
    if (d < best && Math.hypot(p.x, p.z) < s.lightRadius) {
      best = d;
      page = f;
    }
  }
  if (!page) return false;
  const p = page.body.translation();
  const dir = new THREE.Vector3(p.x - b.pos.x, 0, p.z - b.pos.z);
  if (best > 0.12) b.startHop(b.pos.clone().add(dir.setLength(Math.min(best - 0.08, 0.18))));
  else {
    b.heading = Math.atan2(-dir.z, dir.x);
    b.eat(page);
  }
  b.hopIn = 0.4;
  return true;
}

/** When it thinks what to do next: pious, calm and fed, now and then it prays. Returns true if so. */
export function prayHop(s, b) {
  const cfg = tuning.book;
  const piety = b.traits.piety ?? 0;
  if (piety < cfg.prayFrom || b.belly.hungry || b.temper > 0.3 || b.reading || b.praying > 0) return false;
  if (Math.random() > cfg.prayChance * piety) return false;
  b.praying = rand(cfg.praySec);
  sfx.note(true, true);
  return true;
}

/** Every frame, praying: still, head bowed, eyes shut, gold motes rising off it. */
export function updatePraying(s, b, dt, gameDt) {
  if (!(b?.praying > 0)) return;
  if (b.state !== 'idle' || b.hop || b.held || b.eating || b.grabbedBy?.size) {
    b.praying = 0;
    return;
  }
  b.praying -= gameDt;
  b.hopIn = Math.max(b.hopIn, 0.5);
  if (Math.random() < dt * 5) {
    const at = b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.06 + Math.random() * 0.06, (Math.random() - 0.5) * 0.08));
    s.smoke?.spawn({ pos: at, vel: new THREE.Vector3(0, 0.08, 0), life: 1.4, size: 0.006, grow: 0, colors: [new THREE.Color(0xffe8a0), new THREE.Color(0xc89838)], opacity: 0.9 });
  }
}
