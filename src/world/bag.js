// The bag: where the player keeps a few things: the shovel, the hand bell, the mirror, the sponge, and any
// food that can be carried (to feed the beest up close: src/world/closeup.js).
// See 5.7d (the bag) in docs/design.md.
//
// It hangs in the bottom right corner, in front of the camera, and only shows when there's
// something in it, or something that could go in it is being carried. Carry a thing there and let
// go over it, and it's stowed: gone from the world, kept as it was. Tap the bag to open it; drag a
// thing out of it and it's back in the world, in the finger. Looking down a hole (src/world/belfry.js),
// a thing dragged out of the bag is dropped down the hole instead; up close to the beest, it's fed
// to it (whatever is looking on, down a hole or at the beest, is `peering`, and takes the drop).
//
// Carrying a thing to it, the thing itself can only go where it can in the world (within the
// light); so whenever it falls behind the finger, or the finger nears the bag, a copy of it follows
// the finger on the screen instead (the thing itself out of sight meanwhile), right to the bag,
// and let go over it, the copy drops down into its mouth. Let go anywhere else, and the thing's
// back, where it was in the world.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBag, makeBell, makeShovel, makeMirror, makeMushroom, makeWafer } from './models.js';
import { sproutMushroom } from './mushrooms.js';
import { makeSpongeAt } from './sponge.js';

const Z = -0.12; // how far in front of the camera it hangs (m): close, so nothing in the world comes between
const ON_TOP = 100; // drawn after the world (and a hole's shaft)
const PER_ROW = 4; // things in a row of the open bag (two rows along the bottom)

/** Mark a loose thing as one the bag will take. kind: shovel | bell | mirror | lock | sponge (foods go in by themselves). */
export function baggable(ent, kind) {
  ent.bagKind = kind;
}

/** What the bag would call a thing, if it takes it: its own kind, or a food's (not a drop of blood). */
export function bagKindOf(ent) {
  if (!ent) return null;
  if (ent.bagKind) return ent.bagKind;
  if (!ent.food || ent.food.kind === 'blood' || !ent.body || ent.rooted) return null;
  return ent.food.kind;
}

/**
 * An untied parcel's wafers, for the bag: the ones left, face on and overlapping in a row like
 * spread coins, so each can be counted (the one to come out first in front).
 */
function waferRow(n) {
  // the wafers left, fanned like coins (no more than three shown), each face on to you, the
  // nearest whole and the rest peeping out behind it
  const g = new THREE.Group();
  const shown = Math.min(n, 3);
  for (let i = 0; i < shown; i++) {
    const w = makeWafer();
    w.traverse((o) => {
      if (o.material) (o.material = o.material.clone()).color.multiplyScalar(0.8 - 0.08 * (shown - 1 - i)); // (those behind a shade darker)
    });
    w.rotation.set(Math.PI / 2 - 0.12, (i - (shown - 1) / 2) * 0.4, 0); // (turned about its own face, so it stays face on)
    w.position.set((i - (shown - 1) / 2) * 0.016, (i - (shown - 1) / 2) * -0.004, i * 0.006);
    g.add(w);
  }
  return g;
}

/** A copy of a thing as it looks, for the bag: its own materials, nothing invisible, no sprites. */
function copyOf(ent) {
  // (three.js copies userData as JSON, and a thing's userData points back at the thing: set it aside)
  const kept = [];
  ent.mesh.traverse((o) => {
    kept.push([o, o.userData]);
    o.userData = {};
  });
  const m = ent.mesh.clone(true);
  for (const [o, u] of kept) o.userData = u;
  m.position.set(0, 0, 0);
  m.quaternion.identity();
  const drop = [];
  m.traverse((o) => {
    if (o.isSprite || (o.material && o.material.visible === false)) drop.push(o);
    else if (o.material) o.material = o.material.clone();
  });
  for (const o of drop) o.removeFromParent();
  return m;
}

/**
 * A little model of a thing, to sit in the open bag, about `size` across, centred; glowing a little
 * (for the bag's dark), unless `glow` is false (the copy carried under the finger).
 */
function displayModel(kind, ent, glow = true) {
  const make = { bell: makeBell, shovel: makeShovel, mirror: () => makeMirror(8), wafers: ent?.opened ? () => waferRow(ent.left) : null }[kind];
  const m = make ? make() : ent ? copyOf(ent) : makeMushroom();
  m.userData.glint?.removeFromParent(); // (the mirror's glint: a sprite, which would throw out its size)
  const inner = new THREE.Group();
  inner.add(m);
  if (kind === 'shovel') m.rotation.z = 0.75; // (corner to corner)
  if (kind === 'mirror') m.rotation.x = Math.PI / 2 - 0.3; // (its glass toward you)
  if (kind === 'wafers' && !ent?.opened) m.rotation.x = 0.9; // (tied: tipped toward you, its bow on top to be seen)
  if (kind === 'wafers') inner.updateMatrixWorld(true); // (the fanned wafers measured turned as they are, face on: their true size)
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  m.position.sub(c);
  const k = 0.14 / Math.max(size.x, size.y, size.z);
  const holder = new THREE.Group();
  inner.scale.setScalar(k);
  inner.userData.k = k; // (its size in the bag: the wanted food's swelling is on top of it)
  holder.add(inner);
  holder.userData.inner = inner;
  holder.traverse((o) => {
    o.renderOrder = ON_TOP;
    if (!o.material) return;
    o.material.fog = false;
    // (in the bag, lit a little from within, so it can be made out in the dark: its own colours
    // glowing, the texture's too; a thing coloured by its texture or its vertices is white, and a
    // white glow would wash it out, so those glow by their texture, or hardly at all. Carried under
    // the finger, out over the view, it's lit as it is in the world, and doesn't glow.)
    if (o.material.emissive && glow) {
      if (o.material.map) {
        o.material.emissive.setScalar(0.45);
        o.material.emissiveMap = o.material.map;
        o.material.needsUpdate = true;
      } else if (o.material.vertexColors) o.material.emissive.setScalar(0.1);
      else {
        // (anything pale, straw, wafers, a shell, a bone, glows hardly at all: a pale glow is a white
        // blot, its shape and strands lost; the rest glow by their own colours)
        const c = o.material.color;
        const pale = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.6 || kind === 'wafers' || kind === 'straw';
        o.material.emissive.copy(c).multiplyScalar(kind === 'wafers' ? 0.12 : pale ? 0.06 : 0.45);
      }
    }
  });
  // the mirror's glass catches the light (nothing to reflect in there)
  const glass = m.userData.glass;
  if (glass) {
    glass.onBeforeRender = () => {};
    glass.material.map = null;
    glass.material.color.setHex(0x8a98a8);
    glass.material.needsUpdate = true;
  }
  return holder;
}

export class Bag {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.items = []; // { kind, ent, mem, holder, slot }
    this.open = false;
    this.shown = 0; // 0 hidden … 1 up in the corner
    this.bounce = 0;
    this.finger = null; // where the finger is, carrying something the bag would take
    this.peering = null; // looking down a hole: things dragged out go down it
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    // the rig: one unit is half the screen's height, x runs ±aspect (set each frame)
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.pouch = makeBag();
    this.pouch.scale.setScalar(0.17);
    this.rig.add(this.pouch);
    this.pouch.traverse((o) => (o.renderOrder = ON_TOP));
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    this.pouch.add(target);
    this.pouchEnt = { name: 'bag', pickPriority: true, bag: true, onTap: () => this.tapped() };
    this.pouch.traverse((o) => (o.userData.entity = this.pouchEnt));
    // the open bag's contents lie on a dark leather flap beside it
    this.flap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x24160c, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.flap.renderOrder = ON_TOP - 1;
    this.flap.visible = false;
    this.rig.add(this.flap);
    // its own warm light, close, so what's in it can be seen in the dark
    this.lamp = new THREE.PointLight(0xffd8a0, 0, 0.16, 1); // (reaching only the bag, not the world)
    this.rig.add(this.lamp);
  }

  get full() {
    return this.items.length >= tuning.bag.capacity;
  }

  /** Something the bag would take is being carried. */
  carrying() {
    if (this.s.lock?.held && this.s.lock.bagKind) return true;
    for (const ent of this.s.holdables) if (ent.held && bagKindOf(ent)) return true;
    return false;
  }

  /** What can be touched of it now. */
  pickables() {
    if (this.shown < 0.6) return [];
    return this.open ? [this.pouch, ...this.items.map((it) => it.holder)] : [this.pouch];
  }

  owns(ent) {
    return !!ent && (ent === this.pouchEnt || this.items.some((it) => it.slotEnt === ent));
  }

  tapped() {
    this.bounce = 1;
    if (!this.items.length) return sfx.huff(); // (nothing in it)
    if (this.peering) return; // (it stays open, looking down a hole)
    this.setOpen(!this.open);
  }

  setOpen(open) {
    if (this.open === open) return;
    this.open = open;
    sfx.bagOpen(open);
  }

  /** Is the finger (ndc) over the bag (within `reach` screen heights of it)? */
  over(ndc, reach = tuning.bag.reach) {
    if (!ndc || this.shown < 0.5) return false;
    const cam = this.s.camera;
    const p = this.pouch.getWorldPosition(new THREE.Vector3()).project(cam);
    return Math.hypot((ndc.x - p.x) * cam.aspect, ndc.y - p.y) / 2 < reach;
  }

  // ---------------------------------------------------------------- carried to it

  /**
   * A thing the bag would take, carried (every move of the finger): the bag gapes as it comes near;
   * and wherever the thing can't keep up with the finger (held back at the light's edge), or the
   * finger's near the bag, a copy of it follows the finger on the screen instead.
   */
  carry(ent, ndc) {
    this.finger = ndc;
    if (!ndc || !bagKindOf(ent) || ent.gone) return;
    const cfg = tuning.bag;
    // (the copy: while the thing's held back at the light's edge, the finger gone on past it, or
    // the finger's near the bag: not just for trailing the finger a little, as a carried thing does)
    const want = this.over(ndc, cfg.ghostReach) || !!ent.held?.clamped;
    if (want && !this.ghost) {
      const holder = displayModel(bagKindOf(ent), ent, false);
      this.rig.add(holder);
      this.ghost = { ent, holder, ndc };
      ent.mesh.visible = false; // (the copy's the thing now, under the finger)
    } else if (!want && this.ghost) this.letGo(ent);
    if (this.ghost) this.ghost.ndc = ndc;
  }

  /** Let go, and not into the bag: the copy's gone, and the thing's back where it is in the world. */
  letGo(ent) {
    this.finger = null;
    const g = this.ghost;
    if (!g || (ent && g.ent !== ent)) return;
    g.holder.removeFromParent();
    g.ent.mesh.visible = true;
    this.ghost = null;
  }

  /** Into the bag: the copy under the finger drops down into its mouth, shrinking. */
  sinkGhost(ent) {
    const g = this.ghost;
    if (!g || g.ent !== ent) return;
    this.ghost = null;
    ent.mesh.visible = true; // (for when it's taken out again)
    this.sinking = { holder: g.holder, from: g.holder.position.clone(), scale: g.holder.scale.x, t: 0 };
  }

  // ---------------------------------------------------------------- in and out

  /** Let go over the bag: into it, out of the world. Returns false if it won't go in. */
  stow(ent) {
    const s = this.s;
    const kind = bagKindOf(ent);
    if (!kind || ent.gone || this.full) {
      if (this.full) sfx.huff();
      return false;
    }
    // where it was, to put it all back as it was when it's taken out
    const mem = {
      holdable: s.holdables.has(ent),
      nudgeable: s.nudgeables.has(ent),
      food: s.foods.has(ent),
      ware: (s.wares ?? []).includes(ent),
      synced: s.synced.find((x) => x.body === ent.body) ?? null,
      pickable: s.pickables.includes(ent.mesh),
    };
    this.sinkGhost(ent); // (carried here as a copy under the finger: it drops into the mouth)
    this.finger = null;
    ent.onStow?.();
    ent.held = null;
    ent.gone = true; // (everything that looks at loose things passes it by)
    ent.stowed = true;
    if (ent.mesh.userData.glass) ent.mesh.userData.glass.userData.look = null;
    ent.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    ent.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    ent.body.setEnabled(false);
    ent.mesh.removeFromParent();
    if (mem.synced) s.synced = s.synced.filter((x) => x !== mem.synced);
    if (mem.pickable) s.pickables = s.pickables.filter((x) => x !== ent.mesh);
    s.holdables.delete(ent);
    s.nudgeables.delete(ent);
    s.foods.delete(ent);
    if (mem.ware) s.wares = s.wares.filter((w) => w !== ent);
    this.add(kind, ent, mem);
    this.bounce = 1;
    sfx.bagStow();
    sfx.buzz?.(15);
    return true;
  }

  add(kind, ent, mem) {
    const holder = displayModel(kind, ent);
    holder.position.copy(this.pouch.position); // (it comes up out of the bag)
    this.rig.add(holder);
    const item = { kind, ent, mem, holder, spin: Math.random() * 6 };
    item.slotEnt = {
      name: `${kind} (in the bag)`,
      pickPriority: true,
      carried: true, // (drawn out of the bag: a pick-up, with its "tup")
      onTap: () => {
        item.wiggle = 1;
        // up close, some things are used with a tap too (the mirror: propped up beside it)
        if (this.peering?.tapItem?.(item)) return this.remove(item);
        // a food tapped, out in the world: tossed to the beest (5.5c, feeding.js)
        if (!this.peering && this.s.feeding?.tossed(item)) return;
        // some things do something in the bag (the lock pricks a finger); otherwise a little rattle
        if (!item.ent.onBagTap) return sfx.tink(0.3);
        if (item.ent.onBagTap()) this.redraw(item);
      },
      onDragStart: (e) => this.dragOut(item, e),
      onDragMove: (e) => this.dragMove(item, e),
      onDragEnd: (e) => this.dragEnd(item, e),
    };
    holder.traverse((o) => (o.userData.entity = item.slotEnt));
    // (an invisible target over it, so a finger finds it whatever its shape)
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    t.userData.entity = item.slotEnt;
    holder.add(t);
    this.items.push(item);
  }

  /** Its look has changed (the lock's spike broken out): a fresh little model of it. */
  redraw(item) {
    const old = item.holder;
    const holder = displayModel(item.kind, item.ent);
    holder.position.copy(old.position);
    holder.traverse((o) => (o.userData.entity = item.slotEnt));
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    t.userData.entity = item.slotEnt;
    holder.add(t);
    old.removeFromParent();
    this.rig.add(holder);
    item.holder = holder;
  }

  remove(item) {
    this.items = this.items.filter((x) => x !== item);
    if (item.holder.parent === this.rig) item.holder.removeFromParent(); // (unless it's falling down a hole)
    if (!this.items.length && !this.peering) this.open = false;
  }

  /** Dragged out of the open bag: into the world, in the finger (or, over a hole, after the finger). */
  dragOut(item, e) {
    // an untied parcel of wafers: one wafer comes out, the rest stay in the bag
    if (!this.peering && item.ent.dealOne && item.ent.opened) {
      const s = this.s;
      const at = s.groundPoint(e.ndc, 0) ?? new THREE.Vector3();
      const b = s.light.bounds;
      at.x = Math.max(b.xMin + 0.1, Math.min(b.xMax - 0.1, at.x));
      at.z = Math.max(b.zMin + 0.1, Math.min(b.zMax - 0.1, at.z));
      at.y = s.groundHeight(at.x, at.z) + 0.15;
      const one = item.ent.dealOne(at);
      if (one) {
        item.out = one;
        if (item.ent.left <= 0) {
          this.remove(item);
          this.discard(item);
        } else this.redraw(item);
        sfx.bagOpen(true);
        one.onDragStart?.(e);
        return;
      }
    }
    if (this.peering) {
      item.dragging = true;
      sfx.tink(0.3);
      return this.dragMove(item, e);
    }
    const ent = this.takeOut(item, e.ndc);
    item.out = ent;
    ent.onDragStart?.(e);
  }

  dragMove(item, e) {
    if (item.out) return item.out.onDragMove?.(e);
    if (!item.dragging) return;
    // in the bag's own plane: a rig unit is half the screen's height
    item.holder.position.set(e.ndc.x * this.s.camera.aspect, e.ndc.y, 0.05);
    this.peering?.dragOver?.(item, e); // (up close: the sponge washes the beest as it's rubbed over it)
  }

  dragEnd(item, e) {
    if (item.out) {
      const out = item.out;
      item.out = null; // (a parcel of wafers stays in the bag for the next)
      return out.onDragEnd?.(e);
    }
    if (!item.dragging) return;
    item.dragging = false;
    const dropped = this.peering?.drop(item, e.ndc);
    if (dropped === 'kept') return; // (one wafer taken off the parcel up close: the rest stay in the bag)
    if (dropped) return this.remove(item);
    sfx.tink(0.2); // (back into the bag)
  }

  /** Back into the world as it was, at the ground under the finger. Returns the thing. */
  takeOut(item, ndc) {
    const s = this.s;
    const ent = item.ent;
    const { mem } = item;
    this.remove(item);
    const at = s.groundPoint(ndc, 0) ?? new THREE.Vector3();
    const b = s.light.bounds;
    at.x = Math.max(b.xMin + 0.1, Math.min(b.xMax - 0.1, at.x));
    at.z = Math.max(b.zMin + 0.1, Math.min(b.zMax - 0.1, at.z));
    at.y = s.groundHeight(at.x, at.z) + 0.15;
    ent.body.setEnabled(true);
    ent.body.setTranslation({ x: at.x, y: at.y, z: at.z }, true);
    ent.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    ent.mesh.position.copy(at);
    s.scene.add(ent.mesh);
    ent.gone = false;
    ent.stowed = false;
    if (mem.synced) s.synced.push(mem.synced);
    if (mem.pickable) s.pickables.push(ent.mesh);
    if (mem.holdable) s.holdables.add(ent);
    if (mem.nudgeable) s.nudgeables.add(ent);
    if (mem.food) s.foods.add(ent);
    if (mem.ware) (s.wares ??= []).push(ent);
    sfx.bagOpen(true);
    return ent;
  }

  /** Gone for good (dropped down a hole): its body out of the world too. */
  discard(item) {
    if (item.ent?.body) this.s.world.removeRigidBody(item.ent.body); // (a coin from the purse has none)
  }

  // ---------------------------------------------------------------- looking down a hole

  /** Looking down a hole: the bag opens, and what's dragged out of it is dropped in. */
  peer(peering) {
    this.peering = peering;
    if (this.items.length) this.setOpen(true);
  }

  unpeer() {
    this.peering = null;
    for (const it of this.items) it.dragging = false;
    this.setOpen(false);
  }

  // ---------------------------------------------------------------- every frame

  /** realDt: it moves in real time. */
  update(dt) {
    const s = this.s;
    const cam = s.camera;
    // (in the merchant's, the minstrel's or the skins' close-ups it's put away)
    const away = (s.visit?.blocking && !this.peering) || s.noBag; // (noBag: the rebirth, 5.9)
    const want = !away && (this.items.length > 0 || this.carrying() || !!this.peering) ? 1 : 0;
    this.shown += (want - this.shown) * Math.min(1, dt * 6);
    if (this.shown < 0.6 && this.open && !this.peering) this.open = false;
    if (this.peering && this.items.length && !this.open) this.open = true; // (looking on, it stays open)
    this.rig.visible = this.shown > 0.02;
    if (!this.rig.visible) return;
    // one rig unit is half the screen's height, at Z
    const halfH = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -Z;
    this.rig.position.set(0, 0, Z);
    this.rig.scale.setScalar(halfH);
    const aspect = cam.aspect;
    const px = aspect - 0.17;
    const py = -1 + 2 * tuning.bag.fromBottom - (1 - this.shown) * 0.7; // (a rig unit is half the screen)
    // carrying something it'd take, the finger near: it gapes and swells
    const near = this.finger && this.carrying() && this.over(this.finger) ? 1 : 0;
    this.near = (this.near ?? 0) + (near - (this.near ?? 0)) * Math.min(1, dt * 10);
    this.bounce = Math.max(0, this.bounce - dt * 3);
    const puff = 1 + 0.18 * this.near + 0.12 * Math.sin(this.bounce * Math.PI) + 0.03 * Math.min(4, this.items.length);
    this.pouch.position.set(px, py, 0);
    this.pouch.scale.setScalar(0.17 * puff);
    this.pouch.rotation.set(0.15, -0.4 + 0.15 * Math.sin(this.bounce * 8), 0);
    const opening = this.open || this.near > 0.1 || !!this.peering;
    // the frill of its mouth spreads open (or stays gathered)
    this.gape = (this.gape ?? 0) + ((opening ? 1 : 0) - (this.gape ?? 0)) * Math.min(1, dt * 8);
    const mouth = this.pouch.userData.mouth;
    mouth.scale.set(0.8 + 0.5 * this.gape, 1, 0.8 + 0.5 * this.gape);
    for (const p of this.pouch.userData.petals) p.rotation.z = -(p.userData.lean + 0.25 + 0.55 * this.gape);
    this.lamp.position.set(px - 0.4, py + 0.5, 0.6);
    this.lamp.intensity = 1.1 * this.shown;
    // a thing carried here: its copy under the finger (a little smaller the nearer the mouth)
    const g = this.ghost;
    if (g) {
      g.holder.position.set(g.ndc.x * aspect, g.ndc.y + 0.04, 0.02); // (just above the fingertip, to be seen)
      g.holder.scale.setScalar(tuning.bag.ghostSize * (1 - 0.35 * this.near));
      g.holder.rotation.y += dt * 0.8;
    }
    // …let go over it: down into the mouth it goes
    const sk = this.sinking;
    if (sk) {
      sk.t = Math.min(1, sk.t + dt / tuning.bag.sinkSec);
      const mouthAt = this.pouch.position.clone().add(new THREE.Vector3(0, 0.06, 0.02));
      sk.holder.position.lerpVectors(sk.from, mouthAt, sk.t * sk.t);
      sk.holder.scale.setScalar(Math.max(0.001, sk.scale * (1 - sk.t)));
      if (sk.t >= 1) {
        sk.holder.removeFromParent();
        this.sinking = null;
      }
    }
    // the open bag's contents, three to a row, up and to the left of it
    // (in a strip along the bottom, to the left of the bag, out of the way of the view: a row
    // of four, and a second above it if need be)
    const shownItems = this.open ? this.items : [];
    const right = px - 0.17;
    const step = Math.min(0.2, (right - (-aspect + 0.04)) / PER_ROW);
    const slotAt = (i) => new THREE.Vector3(right - step / 2 - (i % PER_ROW) * step, py - 0.03 + Math.floor(i / PER_ROW) * step, 0);
    this.flap.visible = shownItems.length > 0;
    if (this.flap.visible) {
      const cols = Math.min(PER_ROW, shownItems.length);
      const rows = Math.ceil(shownItems.length / PER_ROW);
      this.flap.scale.set(cols * step + 0.03, rows * step + 0.03, 1);
      this.flap.position.set(right - (cols * step) / 2, py - 0.03 + ((rows - 1) * step) / 2, -0.06);
    }
    for (const [i, it] of this.items.entries()) {
      it.holder.visible = this.open || !!it.dragging;
      if (!it.holder.visible) continue;
      it.spin += dt * 0.8;
      it.wiggle = Math.max(0, (it.wiggle ?? 0) - dt * 3);
      // the food it wants, hungry, jiggles (5.5c, feeding.js)
      if (it.wanted && !it.dragging) it.wiggle = Math.max(it.wiggle, 0.5 + 0.5 * Math.max(0, Math.sin(it.spin * 5)));
      const inner = it.holder.userData.inner;
      inner.rotation.y = it.kind === 'mirror' || it.kind === 'wafers' ? 0.3 * Math.sin(it.spin) : it.spin; // (flat things only sway, face on: turning, they'd go edge on)
      inner.rotation.z = 0.3 * Math.sin(it.wiggle * 12) * it.wiggle;
      inner.scale.setScalar((inner.userData.k ?? 1) * (it.wanted ? 1 + 0.12 * Math.max(0, Math.sin(it.spin * 5)) : 1));
      if (it.dragging) continue;
      it.holder.position.lerp(slotAt(i), Math.min(1, dt * 12));
    }
  }

  /** For the debug panel: a bell, a shovel, three mushrooms and the mirror, put straight in. */
  debugFill() {
    const s = this.s;
    for (const kind of ['bell', 'shovel']) this.stow(s.spawnWare(kind));
    for (let i = 0; i < 3; i++) {
      const sh = sproutMushroom(s, new THREE.Vector3(0.3, 0, 0.6), 'mushroom');
      sh.pluck();
      this.stow(sh);
    }
    const m = s.light.mirror;
    if (m && !m.gone) {
      s.light.hidden = s.light.hidden.filter((x) => x !== m);
      m.mesh.visible = true;
      m.pickable = true;
      m.hiddenNow = false;
      this.stow(m);
    }
  }

  /** For the debug panel: something to feed it up close: a tuft of straw, each kind of mushroom, a sword. */
  debugFood() {
    const s = this.s;
    const tuft = (s.tufts ?? []).find((t) => !t.gone && s.foods.has(t) && !t.held);
    if (tuft) this.stow(tuft);
    for (const kind of ['mushroom', 'toadstool', 'healcap']) {
      const sh = sproutMushroom(s, new THREE.Vector3(0.3, 0, 0.6), kind);
      sh.pluck();
      this.stow(sh);
    }
    const sword = s.horde?.dropSword(new THREE.Vector3(0.3, 0.2, 0.6));
    if (sword) this.stow(sword);
  }

  /** For the debug panel: a sponge (as two mushrooms make one), straight into the bag. */
  debugSponge() {
    this.stow(makeSpongeAt(this.s, new THREE.Vector3(0.3, 0.2, 0.6)));
  }

  /** For the debug panel: things to use up close: the mirror (found or not) and two skulls. */
  debugPlay() {
    const s = this.s;
    const m = s.light.mirror ?? s.light.placeMirror();
    if (m && !m.gone) {
      s.light.hidden = s.light.hidden.filter((x) => x !== m);
      m.mesh.visible = true;
      m.pickable = true;
      m.hiddenNow = false;
      this.stow(m);
    }
    for (let i = 0; i < 2; i++) {
      const skull = s.shrine?.dropSkull(new THREE.Vector3(0.3, 0.1, 0.6));
      if (skull) this.stow(skull);
    }
  }

  meters() {
    if (!this.items.length && !this.peering) return {};
    return { bag: this.items.map((it) => it.kind).join(', ') || 'empty' };
  }
}
