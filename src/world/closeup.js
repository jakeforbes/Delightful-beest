// The beest up close. See 5.5 (up close) in docs/design.md.
//
// Double-tap the beest and the view comes down close to it, in front of it and a little above,
// and it stays put, facing you. Up close is where it's cared for: a slow stroke along it pets it
// (it leans into the finger and purrs), a gentle rub soothes it, and the bag opens, so that food
// carried in it can be fed to it: drag a thing out of the bag to its beak and let go. It eats it,
// gladly if it's its favourite; or it won't, and shows why: full (it turns its beak away), picky
// (a sniff, a recoil, a spit: see src/sim/diet.js) or sick (poisoned: only medicine). Up close you
// can see what's wrong with it too: its scratches, the dirt on it, a poisoned green.
//
// With a bleeding finger (pricked on the lock's spike, in the world or in the bag), press and hold
// on it up close: it licks the blood from your finger, a little at a time, so long as it'll take
// blood (full, picky or sick, it turns away), until the finger stops bleeding or is lifted.
//
// The sponge from the bag (src/world/sponge.js), rubbed over it, washes it.
//
// Two things from the bag do something else up close. The mirror, let go of anywhere, is propped
// up beside it, its glass turned to it: it looks into it, as at a mirror lying near (5.5, the
// mirror); tap the mirror and it goes back in the bag. A skull, let go of anywhere but at its beak
// (there it's food), is spent to call up a little skeleton beside it, for it to play with, each
// after its own way (playStyle, below): dancing, singing, fighting, cowering, teasing, curious or
// ignoring it; after a while (or broken, in a fight) the skeleton falls to dust. With either beside
// it, the view draws back to take them both in.
//
// The ball from the bag, let go of anywhere, is tossed out beside it: a game. Nudge it and it rolls
// (a stroke over it), tap it and it hops; the beest plays after its own state: chasing it about and
// knocking it on with its beak (happy), going for it with its beak and snapping (vicious: the ball
// takes a beating; a full-grown beest, three times changed, bursts it, and the rat inside falls out,
// dead: food), or paying it no mind (hungry, or sick). Rolled off out of reach, the game's over.
//
// Out in the world, everything that comes after it (skeletons, hounds, cats, lizards, cherubs…)
// holds still while it's seen to up close; the rest of the world goes on meanwhile. Tap anywhere
// else to look up again; and if it's picked up, grabbed, or taken, or it starts to change, the view
// pulls back by itself.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeSkeleton } from './models.js';
import { scrub } from './sponge.js';
import { spawnDeadRat } from './toy.js';

const UP = new THREE.Vector3(0, 1, 0);
const SKELETON_HEIGHT = 0.42; // (makeSkeleton's, standing)

/** Every way it can play with a skeleton called up from a skull, in the order they're tried. */
export const PLAY_STYLES = ['dancing', 'singing', 'fighting', 'cowering', 'ignoring', 'teasing', 'curious'];

/**
 * How it plays with a skeleton, after its own nature (5.5, up close: the table there): the first
 * that fits. Learned to dance (from the minstrel): it dances. A singer: it sings to it. Fierce
 * (as when it goes after cherubs): it fights it. Cold, poisoned or badly hurt: it cowers. Vain:
 * it ignores it. Manic, or a little cross: it teases it. Otherwise: it's curious.
 */
export function playStyle(b) {
  const t = b.traits;
  const cfg = tuning.closeup.play;
  const tc = tuning.temper;
  if ((b.danceSkill ?? 0) >= tuning.minstrel.dancesFrom) return 'dancing';
  if (b.evolved?.sings || t.choir) return 'singing';
  const bestial = b.evolved?.bestial || ['burn', 'peck', 'tongue', 'grab'].includes(b.evolved2?.fights);
  if (b.temper > tc.fierceAbove || (bestial && b.temper > tc.docileBelow)) return 'fighting';
  if (t.cold || (b.poison ?? 0) > 0 || (b.injury ?? 0) >= cfg.cowerInjury) return 'cowering';
  if ((t.vanity ?? 0) >= cfg.vainFrom) return 'ignoring';
  if (t.mania >= cfg.teaseMania || b.temper > cfg.teaseTemper) return 'teasing';
  return 'curious';
}

const rand = ([a, b]) => a + Math.random() * (b - a);
const angleTo = (from, to) => Math.atan2(-(to.z - from.z), to.x - from.x);

export class CloseUp {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.active = false;
    this.closeup = true; // (Session.onTapAt: a non-blocking view that still hears taps)
    this.blocking = false;
    this.ownCamera = true;
    this.pickables = [];
    this.ray = new THREE.Raycaster();
  }

  /** Can it be seen to now? Not while it's being carried off, held, or changing. */
  canTend(b) {
    return !!b && ['idle', 'wobble', 'fallen'].includes(b.state) && !b.grabbedBy.size && !b.drop && !b.abyss && !b.held;
  }

  /** Down close to it. Returns false if it can't be (then the tap's an ordinary poke). */
  open() {
    const s = this.s;
    const b = s.beest;
    if (this.active || s.visit || !this.canTend(b)) return false;
    // how big it is (it grows as it evolves): the visible parts only
    const box = new THREE.Box3();
    b.mesh.traverse((o) => {
      if (o.isMesh && o.visible && o.material?.visible !== false && !o.children.length) box.expandByObject(o);
    });
    const size = box.getSize(new THREE.Vector3());
    this.r = Math.max(0.04, Math.max(size.x, size.y, size.z) / 2);
    // straight in along the line it's seen along now (nothing's in the way along that line: the
    // box's walls, say), tipped a little lower to look it more in the face if no wall's then in
    // the way (else just along the line, or a little steeper)
    const cam = s.camera.position;
    const mid = b.mesh.position.clone().addScaledVector(UP, this.r * 0.8);
    const line = cam.clone().sub(mid).normalize();
    for (const tip of [tuning.closeup.tipDown, 1, 1.25, 1.6]) {
      this.dir = line.clone();
      this.dir.y = Math.max(0.05, this.dir.y * tip);
      this.dir.normalize();
      if (!this.blocked([mid, b.mesh.position], this.dir, this.r * tuning.closeup.distance)) break;
    }
    this.from = { pos: cam.clone(), look: s.camLook.clone(), fov: s.camera.fov };
    this.active = true;
    s.visit = this;
    b.tended = true;
    b.lookAt = 1.5;
    b.hop = null;
    s.bag.peer(this);
    sfx.rustle(0.3);
    sfx.chirp(0.4);
    return true;
  }

  /** Would the box (its walls standing, the lid) come between a camera `dist` off along `dir` from the first point and any of them? */
  blocked(points, dir, dist) {
    const s = this.s;
    const solid = [...Object.values(s.walls ?? {}).map((w) => w.mesh), s.lid?.mesh].filter(Boolean);
    const eye = points[0].clone().addScaledVector(dir, dist);
    const ray = new THREE.Raycaster();
    for (const to of points) {
      const d = eye.clone().sub(to);
      ray.set(to, d.clone().normalize());
      ray.far = d.length();
      if (ray.intersectObjects(solid, true).length) return true;
    }
    return false;
  }

  /** Look up again (the camera goes back where it was, or to the yard). */
  leave() {
    const s = this.s;
    if (!this.active) return;
    this.withdrawFinger();
    this.unprop();
    this.endPlay();
    this.ballPlay = null; // (the ball stays where it is, out in the world)
    this.active = false;
    if (s.beest) s.beest.tended = false;
    s.bag.unpeer();
    if (s.visit === this) s.visit = null;
    if (!s.yardView) s.camGoal = { pos: this.from.pos, look: this.from.look, fov: this.from.fov, rate: 2.5 };
  }

  /** A tap that isn't on it or the bag: look up again. */
  onTapAt(ndc, hit) {
    const e = hit?.entity;
    if (e && this.prop && e === this.prop.ent) {
      this.unprop();
      return true;
    }
    if (e && this.play && e === this.play.ent) {
      this.poke();
      return true;
    }
    if (e && this.ballPlay && e === this.ballPlay.ball) return false; // (the ball at play: its own tap, a hop)
    if (e && (e === this.s.beest || this.s.bag.owns(e))) return false;
    this.leave();
    return true;
  }

  /**
   * A thing from the bag let go of: fed to it if it's at its beak and it'll eat it (then true;
   * 'kept' for a wafer off a parcel that stays in the bag); otherwise it goes back in the bag
   * (and, if it was at its beak, it shows why not).
   */
  drop(item, ndc) {
    const s = this.s;
    const b = s.beest;
    if (!this.active || !b) return false;
    // the sponge: back into the bag (it's for rubbing over it: dragOver)
    if (item.kind === 'sponge') return false;
    // the mirror: propped up beside it, wherever it's let go
    if (item.kind === 'mirror') return this.propMirror(item);
    // the ball: tossed out beside it, a game
    if (item.kind === 'ball') return this.tossBall(item);
    const kind = this.foodOf(item);
    this.offered = null;
    // (a skull is fed it only right at its beak: let go anywhere else it's a skeleton to play with)
    if (kind === 'skull' ? !this.atBeak(ndc, tuning.closeup.skullReach) : !this.nearBeest(ndc)) {
      // a skull let go of anywhere else: a skeleton to play with
      return kind === 'skull' ? this.summon(item) : false;
    }
    // the sceptre, to its beak: it takes it in its hand (regalia.js)
    if (item.ent.kind === 'scepter' && !s.regalia.held) {
      s.bag.discard(item);
      s.regalia.grasp(null);
      return true;
    }
    if (!kind) {
      // no food at all: a puzzled sniff
      b.refuse = 1;
      b.lookAt = 1;
      sfx.sniff(0.5);
      return false;
    }
    const v = b.verdict(kind);
    if (v !== 'eat' && v !== 'relish') {
      b.decline(v);
      return false;
    }
    // still chewing the last: it gulps that down and takes this one
    if (b.eating) {
      b.eating = null;
      sfx.smack();
    }
    b.relishing = v === 'relish';
    const mouth = b.mouth();
    // an untied parcel of wafers: the top wafer taken off it, into the beak; the rest stay in the bag
    if (item.ent.dealOne) {
      const one = item.ent.dealOne(mouth);
      if (!one) return false;
      b.eat(one);
      if (item.ent.left > 0) {
        s.bag.redraw(item);
        return 'kept';
      }
      s.bag.discard(item);
      return true;
    }
    const ent = s.bag.takeOut(item, ndc);
    ent.body.setTranslation({ x: mouth.x, y: mouth.y, z: mouth.z }, true);
    ent.mesh.position.copy(mouth);
    b.eat(ent);
    return true;
  }

  /** A thing in the bag tapped up close: the mirror is propped up beside it (as if let go of). */
  tapItem(item) {
    if (!this.active) return false;
    if (item.kind === 'mirror') return this.propMirror(item);
    return false;
  }

  /** The food a thing from the bag is (an untied parcel of wafers: its top wafer), if any. */
  foodOf(item) {
    return item.ent.food?.kind ?? (item.ent.dealOne && item.ent.opened && item.ent.left > 0 ? 'wafer' : undefined);
  }

  /**
   * Is a point on screen (ndc) near enough the beest to be offered it? Generous: anywhere on it,
   * or a little round it (`closeup.bodyPad`), or near its beak (`closeup.mouthReach`).
   */
  /** Within `reach` (screen heights) of its beak, on screen? */
  atBeak(ndc, reach) {
    const cam = this.s.camera;
    const m = this.s.beest.mouth().project(cam);
    return Math.hypot((ndc.x - m.x) * cam.aspect, ndc.y - m.y) / 2 <= reach;
  }

  nearBeest(ndc) {
    const s = this.s;
    const b = s.beest;
    const cam = s.camera;
    if (this.atBeak(ndc, tuning.closeup.mouthReach)) return true;
    this.ray.setFromCamera(ndc, cam);
    if (this.ray.intersectObject(b.mesh, true).some((h) => h.object.visible)) return true;
    // its outline on screen, padded (what's seen of it only: not its unseen hit-spheres)
    const box = new THREE.Box3();
    b.mesh.updateMatrixWorld(true);
    b.mesh.traverseVisible((o) => {
      if (o.isMesh && o.material?.visible !== false && !(o.material?.transparent && o.material.opacity < 0.3)) box.expandByObject(o, true);
    });
    if (box.isEmpty()) return false;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const q = new THREE.Vector3(x, y, z).project(cam);
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      y0 = Math.min(y0, q.y);
      y1 = Math.max(y1, q.y);
    }
    const pad = tuning.closeup.bodyPad * 2; // (screen heights to ndc)
    return ndc.x >= x0 - pad / cam.aspect && ndc.x <= x1 + pad / cam.aspect && ndc.y >= y0 - pad && ndc.y <= y1 + pad;
  }

  /**
   * Food from the bag brought near it, before it's let go of: it shows what it'll do. It'll eat
   * it: it looks to it, gapes and cheeps for it. It won't: it turns its beak away (full, picky,
   * sick). Once each time the food comes near.
   */
  foodNear(item, e) {
    const s = this.s;
    const b = s.beest;
    const kind = this.foodOf(item);
    const near = kind && (kind === 'skull' ? this.atBeak(e.ndc, tuning.closeup.skullReach) : this.nearBeest(e.ndc));
    if (!near) {
      if (this.offered === item) this.offered = null;
      return;
    }
    const v = b.verdict(kind);
    const will = v === 'eat' || v === 'relish';
    if (this.offered === item) return;
    this.offered = item;
    this.offeredWill = will;
    if (will) sfx.beg(0.5);
    else {
      b.refuse = Math.max(b.refuse, 0.7);
      if (v === 'picky') sfx.sniff(0.5);
    }
  }

  /** A thing from the bag dragged about up close: food shows what it'll do; the sponge, rubbed over it, washes it. */
  dragOver(item, e) {
    const s = this.s;
    const b = s.beest;
    if (!this.active || !b) return;
    if (item.kind !== 'sponge') return this.foodNear(item, e);
    this.ray.setFromCamera(e.ndc, s.camera);
    const hit = this.ray.intersectObject(b.mesh, true).find((h) => h.object.visible);
    if (hit) scrub(s, Math.hypot(e.dx, e.dy), hit.point);
  }

  /** A bleeding finger held on it: it licks the blood from it (if it'll take blood). Returns true. */
  offerFinger() {
    const b = this.s.beest;
    if (!this.active || !b) return false;
    const v = b.verdict('blood');
    if (v !== 'eat' && v !== 'relish') {
      b.decline(v);
      return true; // (the hold's taken all the same: it isn't picked up)
    }
    b.relishing = v === 'relish';
    this.licking = { next: 0.25, sipped: 0 };
    b.lookAt = 1.5;
    sfx.sniff(0.5);
    return true;
  }

  /**
   * A hand laid on it up close (pressed and held still, the finger not bleeding): petting, gently,
   * for as long as it rests there. Up close it isn't picked up.
   */
  restHand() {
    const b = this.s.beest;
    if (!this.active || !b) return false;
    this.resting = true;
    b.lean = Math.min(1, b.lean + 0.3);
    sfx.contentPurr(0.6);
    return true;
  }

  /** The finger lifted (or no longer bleeding): it stops licking (and a resting hand's gone). */
  withdrawFinger() {
    this.resting = false;
    const l = this.licking;
    if (!l) return;
    this.licking = null;
    const b = this.s.beest;
    if (b && l.sipped > 0) {
      b.lick = 0;
      if (b.relishing) {
        b.squash = 1;
        sfx.chirp(0.7);
      } else sfx.smack();
      b.relishing = false;
    }
  }

  /** Each lick: a little blood, a little less bleeding; four licks make a meal of blood. */
  lick(realDt) {
    const s = this.s;
    const b = s.beest;
    const l = this.licking;
    const cfg = tuning.blood;
    if (!s.bleeding || !['eat', 'relish'].includes(b.verdict('blood'))) return this.withdrawFinger();
    l.next -= realDt;
    if (l.next > 0) return;
    l.next = cfg.lickEverySec;
    b.lick = 1;
    b.peck = 0.6;
    b.lookAt = 1;
    sfx.slurp();
    sfx.buzz(6);
    s.bleedUntil -= cfg.lickStanchSec;
    b.belly.eat('blood', cfg.lickAmount, false);
    l.sipped += cfg.lickAmount;
    // a whole meal's worth: it counts as a meal of blood (for its diet, and toward evolving)
    if (l.sipped >= 1 - 1e-6) {
      l.sipped -= 1;
      b.belly.eat('blood', 0, true);
      if (s.tally) s.tally.fingerBlood++;
    }
  }

  /** Every frame (non-blocking: the world goes on). realDt for the camera and the skeleton's moves. */
  update(realDt, gameDt = realDt) {
    const s = this.s;
    const b = s.beest;
    if (!this.active) return;
    if (!this.canTend(b)) return this.leave();
    if (this.licking) this.lick(realDt);
    if (this.resting) b.pet(tuning.handle.restPxPerSec * realDt); // (a hand resting on it: a slow, steady petting)
    if (this.play) this.updatePlay(realDt, gameDt);
    if (this.ballPlay) this.updateBall(realDt, gameDt);
    // food held near it that it'll eat: it keeps gaping for it, looking to it, till it's let go
    if (this.offered && this.offeredWill && this.offered.dragging) {
      b.beg = Math.max(b.beg ?? 0, 0.9);
      b.lookAt = Math.max(b.lookAt, 0.6);
    } else if (this.offered && !this.offered.dragging) this.offered = null;
    // the mirror just propped up: it turns to look, even hungry (gazing into it, though, it leaves
    // till it's fed: see Session, the mirror)
    if (this.prop) {
      this.prop.glance -= gameDt;
      b.faceTo = this.prop.glance > 0 && !b.staring ? Math.atan2(-(this.prop.at.z - b.pos.z), this.prop.at.x - b.pos.x) : null;
      if (this.prop.glance > 0 && !b.staring) b.lookAt = Math.max(b.lookAt, 0.6);
    }
    // in front of it, a little above, looking at its middle; with the mirror or a skeleton beside
    // it, drawn back to take in both (as if the two of them were one thing that size)
    const cfg = tuning.closeup;
    const mid = b.mesh.position.clone().addScaledVector(UP, this.r * 0.8);
    let centre = mid;
    let size = this.r;
    let dir = this.dir;
    const other = this.companion();
    if (other) {
      centre = mid.clone().add(other.mid).multiplyScalar(0.5);
      // how far each reaches from the middle, across the view and up it
      const right = this.side();
      const up = new THREE.Vector3().crossVectors(this.dir, right).normalize();
      const reach = (p, r) => {
        const o = p.clone().sub(centre);
        return Math.max(Math.abs(o.dot(right)), Math.abs(o.dot(up))) + r;
      };
      size = Math.max(reach(mid, this.r), reach(other.mid, other.r));
      // drawn back, the box's walls may come between: then from higher up
      const both = [centre, mid, other.mid];
      if (!this.pairDir || this.blocked(both, this.pairDir, size * cfg.distance)) {
        for (const tip of [1, 1.3, 1.7, 2.3]) {
          this.pairDir = this.dir.clone();
          this.pairDir.y = Math.max(0.05, this.dir.y * tip);
          this.pairDir.normalize();
          if (!this.blocked(both, this.pairDir, size * cfg.distance)) break;
        }
      }
      dir = this.pairDir;
    } else this.pairDir = null;
    const pos = centre.clone().addScaledVector(dir, size * cfg.distance);
    // looking a little below it, so it sits in the upper part of the view, clear of the bag
    // (less so with two: there's more of them, and the bag's below)
    const look = centre.clone().addScaledVector(UP, -size * (other ? cfg.pairLookBelow : cfg.lookBelow));
    s.camGoal = { pos, look, fov: cfg.fov, rate: 4 };
  }

  /** The way across the view, level (the camera's right). */
  side() {
    const flat = this.dir.clone().setY(0);
    if (flat.lengthSq() < 1e-6) flat.set(0, 0, 1);
    return new THREE.Vector3().crossVectors(UP, flat.normalize()).normalize();
  }

  /**
   * Beside it: across the view from it, a little behind, on whichever side is nearer the middle
   * (more room), and on its side of the box's walls (nearer it, if need be, to fit).
   */
  spot(apart) {
    const s = this.s;
    const b = s.beest;
    const side = this.side();
    const back = this.dir.clone().setY(0).normalize().negate();
    const solid = [...Object.values(s.walls ?? {}).map((w) => w.mesh), s.lid?.mesh].filter(Boolean);
    const ray = new THREE.Raycaster();
    const from = b.pos.clone().addScaledVector(UP, this.r * 0.5);
    const clear = (at) => {
      const to = at.clone().addScaledVector(UP, this.r * 0.5).sub(from);
      ray.set(from, to.clone().normalize());
      ray.far = to.length() + apart * 0.3; // (and room for it there)
      return !ray.intersectObjects(solid, true).length && Math.abs(s.groundHeight(at.x, at.z) - s.groundHeight(b.pos.x, b.pos.z)) < 0.02;
    };
    const sides = [1, -1].sort((p, q) => {
      const a = b.pos.clone().addScaledVector(side, p);
      const c = b.pos.clone().addScaledVector(side, q);
      return a.x * a.x + a.z * a.z - (c.x * c.x + c.z * c.z);
    });
    let at = null;
    for (const fit of [1, 0.8, 0.6]) {
      for (const k of sides) {
        const p = b.pos.clone().addScaledVector(side, k * apart * fit).addScaledVector(back, apart * 0.5 * fit);
        if (clear(p)) {
          at = p;
          break;
        }
      }
      if (at) break;
    }
    at ??= b.pos.clone().addScaledVector(side, sides[0] * apart * 0.6);
    at.y = s.groundHeight(at.x, at.z);
    return at;
  }

  /** What's beside it up close (the propped mirror, or a skeleton): its middle and size. */
  companion() {
    if (this.prop) return { mid: this.prop.mid, r: this.prop.r };
    if (this.ballPlay && !this.ballPlay.ball.held) {
      const p = this.ballPlay.ball.body.translation();
      return { mid: new THREE.Vector3(p.x, p.y, p.z), r: this.ballPlay.r * 1.5 };
    }
    if (this.play) {
      const sk = this.play.sk;
      return { mid: sk.mesh.position.clone().addScaledVector(UP, this.play.r), r: this.play.r };
    }
    return null;
  }

  // ------------------------------------------------------------------ the mirror

  /** The mirror from the bag, propped up beside it, its glass turned to it (and a little toward you). */
  propMirror(item) {
    const s = this.s;
    const b = s.beest;
    if (this.play) {
      sfx.huff(); // (it's busy)
      return false;
    }
    const mesh = item.ent.mesh;
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const r = Math.max(...box.getSize(new THREE.Vector3()).toArray()) / 2;
    const at = this.spot(this.r + r * 0.9);
    // standing on its handle, leaning back a little; its glass toward it, and a little toward you
    const toward = b.pos.clone().sub(at).setY(0).normalize().addScaledVector(this.dir.clone().setY(0).normalize(), 0.7).normalize();
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.3);
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(toward.x, toward.z));
    mesh.quaternion.copy(turn.multiply(lean));
    mesh.updateMatrixWorld(true);
    box.setFromObject(mesh);
    const c = box.getCenter(new THREE.Vector3());
    mesh.position.set(at.x - c.x, at.y - box.min.y, at.z - c.z);
    if (mesh.userData.glint) mesh.userData.glint.visible = false;
    s.scene.add(mesh);
    // tapped, it goes back in the bag
    const ent = { name: 'mirror (propped up)', pickPriority: true, onTap: () => this.unprop() };
    mesh.traverse((o) => (o.userData.entity = ent));
    s.pickables.push(mesh);
    const mid = at.clone().setY(at.y + (box.max.y - box.min.y) / 2);
    this.prop = { item, ent, mesh, at, mid, r, glance: tuning.closeup.mirrorGlanceSec };
    // (the beest's mirror-gazing looks for this: see Session, the mirror)
    this.propped = { body: { translation: () => at }, mesh, hiddenNow: false, gone: false, held: null };
    sfx.tink(0.6);
    return true;
  }

  /** The propped mirror back into the bag. */
  unprop() {
    const p = this.prop;
    if (!p) return;
    const s = this.s;
    this.prop = null;
    this.propped = null;
    p.mesh.traverse((o) => (o.userData.entity = p.item.ent));
    if (s.beest) s.beest.faceTo = null;
    p.mesh.removeFromParent();
    if (p.mesh.userData.glass) p.mesh.userData.glass.userData.look = null;
    s.pickables = s.pickables.filter((x) => x !== p.mesh);
    s.bag.add(p.item.kind, p.item.ent, p.item.mem);
    s.bag.bounce = 1;
    sfx.bagStow();
  }

  // ------------------------------------------------------------------ the ball

  /** Is it vicious just now (as when it'd fight a skeleton: fierce, or a bestial form not docile)? */
  vicious(b) {
    const tc = tuning.temper;
    const bestial = b.evolved?.bestial || ['burn', 'peck', 'tongue', 'grab'].includes(b.evolved2?.fights);
    return b.temper > tc.fierceAbove || (bestial && b.temper > tc.docileBelow);
  }

  /** The ball from the bag: tossed out beside it, rolling a little across in front of it. A game. */
  tossBall(item) {
    const s = this.s;
    const b = s.beest;
    if (this.play || this.ballPlay) {
      sfx.huff(); // (it's busy)
      return false;
    }
    this.unprop(); // (one thing beside it at a time)
    const ball = s.bag.takeOut(item, { x: 0, y: 0 });
    const r = 0.03 * tuning.ball.size;
    const at = this.spot(this.r + r * 2.5);
    ball.body.setTranslation({ x: at.x, y: at.y + r + 0.06, z: at.z }, true);
    ball.mesh.position.set(at.x, at.y + r + 0.06, at.z);
    const m = ball.body.mass();
    const across = this.side().multiplyScalar((Math.random() < 0.5 ? -1 : 1) * tuning.closeup.ball.toss * m);
    ball.body.applyImpulse({ x: across.x, y: 0.15 * m, z: across.z }, true);
    this.ballPlay = { ball, r, next: 0.5, hits: 0, mood: null };
    sfx.knock(0.35);
    b.lookAt = 1.5;
    return true;
  }

  /** The game with the ball, every frame: after its own state, it chases it, goes for it, or pays it no mind. */
  updateBall(realDt, gameDt) {
    const s = this.s;
    const b = s.beest;
    const bp = this.ballPlay;
    const ball = bp.ball;
    const cfg = tuning.closeup.ball;
    const over = () => {
      this.ballPlay = null;
      b.faceTo = null;
    };
    if (ball.gone || ball.stowed) return over(); // (back in the bag, burnt…)
    if (ball.held) {
      b.lookAt = Math.max(b.lookAt, 0.6); // (watching it in your hand)
      return;
    }
    const p = ball.body.translation();
    const at = new THREE.Vector3(p.x, 0, p.z);
    const gap = at.clone().sub(b.pos).setY(0);
    const d = gap.length();
    if (d > cfg.reach) return over(); // rolled off out of reach: that's the end of it
    bp.mood = b.belly.hungry || (b.poison ?? 0) > 0 ? 'ignoring' : this.vicious(b) ? 'attacking' : 'chasing';
    bp.next -= gameDt;
    const act = bp.next <= 0;
    if (act) bp.next = rand(cfg.actEverySec);
    if (bp.mood === 'ignoring') {
      // hungry or sick: it hasn't the heart for it
      b.faceTo = null;
      return;
    }
    b.faceTo = angleTo(b.pos, at);
    if (!act || b.hop) return;
    const near = this.r * 0.8 + bp.r;
    const dir = gap.clone().normalize();
    if (d > near * 1.3) {
      // after it
      b.startHop(b.pos.clone().addScaledVector(dir, Math.min(cfg.hop, d - near)), bp.mood === 'attacking' ? 0.9 : 0.8, false);
      if (bp.mood === 'chasing' && Math.random() < 0.4) sfx.chirp(0.5);
      return;
    }
    const m = ball.body.mass();
    if (bp.mood === 'chasing') {
      // a knock with its beak, and off it rolls: it's delighted
      b.peck = 1;
      b.squash = Math.max(b.squash, 0.6);
      ball.body.applyImpulse({ x: dir.x * cfg.push * m, y: 0.25 * m, z: dir.z * cfg.push * m }, true);
      b.temper = Math.max(-1, b.temper - tuning.ball.soothes);
      b.bliss = Math.min(1, (b.bliss ?? 0) + cfg.bliss);
      sfx.knock(0.4);
      if (Math.random() < 0.6) sfx.chirp(0.6);
      return;
    }
    // vicious: it goes for it, snapping, and the ball's knocked flying
    b.peck = 1;
    b.snapJaw = 1;
    b.jerk = 0.6;
    ball.body.applyImpulse({ x: dir.x * cfg.savage * m, y: 0.4 * m, z: dir.z * cfg.savage * m }, true);
    sfx.snap();
    sfx.knock(0.7);
    bp.hits++;
    // full-grown (three times changed), it bursts it: and out of it falls the rat, dead
    if (b.evolved3 && bp.hits >= cfg.blowsToBreak) return this.burstBall();
    if (bp.hits % 3 === 0) b.huff(); // (too small to do it harm: it's cross about it)
  }

  /** Burst by a full-grown beest's beak: the leather splits, and the rat inside falls out, dead. */
  burstBall() {
    const s = this.s;
    const b = s.beest;
    const ball = this.ballPlay.ball;
    this.ballPlay = null;
    const p = ball.body.translation();
    s.removeLoose(ball);
    s.wares = (s.wares ?? []).filter((w) => w !== ball);
    sfx.crack(1);
    sfx.tear?.();
    s.dustPuff(new THREE.Vector3(p.x, s.groundHeight(p.x, p.z) + 0.02, p.z), false, 10);
    spawnDeadRat(s, new THREE.Vector3(p.x, p.y + 0.03, p.z));
    b.faceTo = null;
    b.squash = 1;
    sfx.squawk(0.7);
  }

  // ------------------------------------------------------------------ a skeleton to play with

  /** A skull let go of beside it: spent, and a little skeleton claws up out of the ground there. */
  summon(item) {
    const s = this.s;
    const b = s.beest;
    if (this.play || !s.horde) {
      sfx.huff();
      return false;
    }
    this.unprop(); // (one thing beside it at a time)
    s.removeLoose(item.ent); // (the skull's spent)
    const cfg = tuning.closeup.play;
    const k = Math.min(1, (this.r * cfg.size) / SKELETON_HEIGHT);
    const r = (SKELETON_HEIGHT * k) / 2;
    const mesh = makeSkeleton();
    mesh.scale.setScalar(k);
    const parts = { ...mesh.userData };
    // bones are thin: something for a fingertip to hit
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.scale.set(1, 1.9, 1);
    target.position.y = 0.21;
    mesh.add(target);
    const at = this.spot(this.r + r * 0.8);
    const ent = { name: 'skeleton (at play)', pickPriority: true };
    mesh.traverse((o) => (o.userData.entity = ent));
    s.scene.add(mesh);
    s.pickables.push(mesh);
    const sk = { id: 900 + Math.floor(Math.random() * 99), mesh, parts, pos: at.clone(), home: at.clone(), heading: angleTo(at, b.pos), phase: Math.random() * 10, t: 0 };
    mesh.position.copy(at);
    mesh.rotation.y = sk.heading;
    const style = this.forceStyle ?? playStyle(b);
    this.play = { sk, ent, k, r, style, left: cfg.sec, rising: cfg.riseSec, next: 0.6, beat: 0, hits: 0, step: 'start' };
    s.dustPuff(at, false, 8);
    sfx.darkStir(0.5);
    sfx.rustle(1);
    sfx.chatter();
    b.lookAt = 1.5;
    return true;
  }

  /** A tap on the skeleton at play: it jumps, and rattles. */
  poke() {
    const sk = this.play.sk;
    sk.jolt = 1;
    sfx.clatter(0.6);
    sfx.buzz?.(10);
  }

  /** The two of them at play, every frame. realDt for moves; the game clock for how long it lasts. */
  updatePlay(realDt, gameDt) {
    const s = this.s;
    const b = s.beest;
    const p = this.play;
    const sk = p.sk;
    const cfg = tuning.closeup.play;
    sk.t += realDt;
    sk.phase += realDt;
    const gap = b.pos.clone().sub(sk.pos).setY(0);
    const dist = gap.length();
    const near = this.r + p.r * 0.9; // as close as it comes, beak to bones
    sk.heading = angleTo(sk.pos, b.pos);
    b.faceTo = angleTo(b.pos, sk.pos);
    let mood = 'pause';
    let speed = 0;
    // the skeleton steps (at its size) toward `to`, as far as `stop` from it
    const walk = (to, stop, rate) => {
      const d = to.clone().sub(sk.pos).setY(0);
      if (d.length() <= stop) return false;
      const v = rate * p.k * realDt;
      sk.pos.addScaledVector(d.normalize(), Math.min(v, d.length() - stop));
      sk.pos.y = s.groundHeight(sk.pos.x, sk.pos.z);
      speed = rate;
      return true;
    };
    p.next -= gameDt;
    const act = p.next <= 0;
    if (act) p.next = rand(cfg.actEverySec);
    if (p.rising > 0) {
      // clawing up out of the ground, peering about
      p.rising -= realDt;
      const k = Math.max(0, p.rising / cfg.riseSec);
      sk.pos.y = s.groundHeight(sk.pos.x, sk.pos.z) - SKELETON_HEIGHT * p.k * k;
      if (Math.random() < realDt * 3) sfx.rustle(0.3);
      if (p.style === 'cowering') b.cower = 1;
      p.next = Math.max(p.next, 0.3);
    } else if (p.style === 'dancing') {
      // it rattles out a beat on its ribs, and the beest dances to it
      mood = 'dance';
      const was = Math.floor(p.beat);
      p.beat += realDt * cfg.beatsPerSec;
      if (Math.floor(p.beat) !== was) sfx.clatter(Math.floor(p.beat) % 2 ? 0.15 : 0.3);
      b.dancing = { beat: p.beat, skill: Math.max(b.danceSkill ?? 0, tuning.minstrel.dancesFrom) };
      b.faceTo = angleTo(b.pos, s.camera.position) + Math.sin(p.beat * 0.8) * 0.6;
    } else if (p.style === 'singing') {
      // it sings to it, and the skeleton sways, rapt
      mood = 'dance';
      if (b.singing <= 0 && act) {
        if (b.traits.choir) {
          sfx.choir(2);
          b.singing = 2;
        } else b.singing = sfx.warble(b.evolved?.bloom) ?? 1.2;
        b.lookAt = b.singing;
        p.next = b.singing + 0.6;
      }
    } else if (p.style === 'fighting') {
      // it goes for it: up to it, and pecks and snaps at it till it falls apart
      mood = sk.jolt > 0.3 ? 'stunned' : 'creep';
      if (dist > near * 1.15) walk(b.pos, near, 0.12);
      if (act && !b.hop) {
        if (dist > near * 1.3) b.startHop(b.pos.clone().addScaledVector(gap.clone().normalize(), -(dist - near)), 0.8, false);
        else {
          b.peck = 1;
          b.snapJaw = 1;
          b.jerk = 0.6;
          sk.jolt = 1;
          sk.yank = 1;
          sfx.snap();
          sfx.clatter(0.8);
          if (++p.hits >= cfg.blowsToBreak) return this.endPlay(true);
        }
      }
    } else if (p.style === 'cowering') {
      // it creeps nearer, claws up; the beest shrinks from it, trembling, and whimpers
      mood = walk(b.pos, near * 1.1, 0.06) ? 'creep' : 'pause';
      b.cower = 1;
      if (p.step === 'start' && !b.hop) {
        p.step = 'shrunk';
        b.startle = 1;
        b.startHop(b.pos.clone().addScaledVector(gap.clone().normalize(), this.r * 0.8), 0.5, false);
      }
      if (act) {
        b.whimper = 1;
        sfx.whimper(0.6);
        if (Math.random() < 0.5) sfx.chatter();
      }
    } else if (p.style === 'teasing') {
      // in, a nip at its shins, and off again; it gives chase, and gives up
      const step = p.step;
      if (step === 'start' || step === 'wait') {
        mood = 'pause';
        if (act && !b.hop) {
          p.step = 'nip';
          b.startHop(b.pos.clone().addScaledVector(gap.clone().normalize(), -(dist - near)), 0.9, false);
          sfx.chirp(0.6);
        }
      } else if (step === 'nip') {
        if (!b.hop) {
          b.peck = 1;
          sk.jolt = 1;
          sfx.clatter(0.5);
          sfx.squawk(0.5);
          p.step = 'off';
          b.startHop(b.pos.clone().addScaledVector(gap.clone().normalize(), this.r * 1.2), 1.1, false);
          p.chase = 1.2;
        }
      } else if (step === 'off') {
        p.chase -= realDt;
        mood = walk(b.pos, near, 0.16) ? 'creep' : 'pause';
        if (p.chase <= 0) {
          p.step = 'back';
          sfx.chatter();
        }
      } else if (step === 'back') {
        mood = walk(sk.home, 0.005, 0.1) ? 'creep' : 'pause';
        if (mood === 'pause') p.step = 'wait';
        if (!b.hop && Math.random() < realDt) b.squash = Math.max(b.squash, 0.5); // (bouncing, delighted)
      }
    } else if (p.style === 'ignoring') {
      // it turns its back and preens; the skeleton capers about for its notice, and droops
      b.faceTo = angleTo(sk.pos, b.pos) + 0.5 * Math.sin(sk.t * 0.6);
      mood = p.left > cfg.sec * 0.3 ? 'dance' : 'stunned';
      if (act) {
        if (Math.random() < 0.5) {
          b.peck = 1;
          sfx.rustle(0.3);
        } else sfx.chatter();
      }
    } else {
      // curious: in for a closer look; it sniffs it over, tilts its head, gives it a little tap
      mood = 'pause';
      if (p.step === 'start' && act && !b.hop) {
        p.step = 'looking';
        if (dist > near * 1.4) b.startHop(b.pos.clone().addScaledVector(gap.clone().normalize(), -(dist - near * 1.2) * 0.7), 0.6, false);
      } else if (act) {
        const roll = Math.random();
        b.lookAt = 1.2;
        if (roll < 0.4) {
          sfx.sniff(0.5);
          b.refuse = 0.3; // (a little tilt back)
        } else if (roll < 0.7) {
          b.peck = 0.5;
          sk.jolt = 0.5;
          sfx.clatter(0.25);
        } else {
          sfx.peep(0.5);
          if (Math.random() < 0.5) sfx.chatter();
        }
      }
    }
    s.horde.pose(sk, realDt, speed / p.k, mood);
    // (pose stands it as though full size: shrink its rise off the ground to its size)
    sk.mesh.position.y = sk.pos.y + (sk.mesh.position.y - sk.pos.y) * p.k;
    p.left -= gameDt;
    if (p.left <= 0) this.endPlay();
  }

  /** The game over: the skeleton falls to dust (or, broken in a fight, to pieces). */
  endPlay(broken = false) {
    const p = this.play;
    if (!p) return;
    const s = this.s;
    const b = s.beest;
    this.play = null;
    p.sk.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== p.sk.mesh);
    s.dustPuff(p.sk.pos, false, broken ? 14 : 10);
    sfx.clatter(broken ? 1.2 : 0.7);
    if (broken) sfx.crunch();
    if (b) {
      b.faceTo = null;
      b.cower = 0;
      b.dancing = null;
      // a game it liked leaves it more content; a fright, crosser
      const soothe = tuning.closeup.play.soothes;
      if (p.style === 'cowering') b.temper = Math.min(1, b.temper + soothe);
      else if (p.style !== 'ignoring') b.temper = Math.max(-1, b.temper - soothe);
      if (broken) {
        b.squash = 1;
        sfx.chirp(0.8);
      }
    }
    this.lastPlay = p.style;
  }

  dispose() {
    if (this.active) this.leave();
  }

  meters() {
    if (!this.active) return this.forceStyle ? { 'up close': `no (plays: ${this.forceStyle})` } : {};
    const p = this.play;
    const plays = p ? `, playing (${p.style}${this.forceStyle ? ', forced' : ''}) ${p.left.toFixed(0)}s` : '';
    return { 'up close': `yes${this.prop ? ', mirror propped' : ''}${plays}` };
  }
}
