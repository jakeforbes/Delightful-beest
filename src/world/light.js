// The lit space and what lies out in the dark. See 5.5 (light and dark) in docs/design.md.
//
// The play space is the pool of light round the box. A candle set down out past it pushes the
// edges out: the invisible walls that keep loose things in view move out round its light, and
// the camera pulls back to take it in. Out in the dark lie things hidden in shadow (a small
// mirror, and three gold coins): unseen and untouchable until a candle's (or a torch's) light falls
// on them.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import { baggable } from './bag.js';
import * as sfx from '../audio/sfx.js';
import { makeMirror, makeCoin } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, G_THROWN, groups } from './groups.js';

// The play space with no candle out: where the invisible walls stand (before the beest evolves;
// each evolution spreads the light, and these, by the session's lightScale).
const BASE = { xMin: -1.0, xMax: 1.0, zMin: -1.1, zMax: 1.35 };
const scaled = (k) => ({ xMin: BASE.xMin * k, xMax: BASE.xMax * k, zMin: BASE.zMin * k, zMax: BASE.zMax * k });

export class LitSpace {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.bounds = { ...BASE };
    this.extended = 0; // 0 … 1: how far a candle has pushed the edges out
    // the invisible walls, one kinematic body each, so they can move out
    this.walls = {};
    const w = session.world;
    for (const [side, hx, hz] of [
      ['xMin', 0.05, 3],
      ['xMax', 0.05, 3],
      ['zMin', 3, 0.05],
      ['zMax', 3, 0.05],
    ]) {
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      w.createCollider(RAPIER.ColliderDesc.cuboid(hx, 2, hz).setCollisionGroups(groups(G_WORLD, G_LOOSE)), body);
      this.walls[side] = body;
    }
    this.placeWalls();
    this.hidden = [];
  }

  placeWalls() {
    const b = this.bounds;
    this.walls.xMin.setNextKinematicTranslation({ x: b.xMin, y: 1, z: 0 });
    this.walls.xMax.setNextKinematicTranslation({ x: b.xMax, y: 1, z: 0 });
    this.walls.zMin.setNextKinematicTranslation({ x: 0, y: 1, z: b.zMin });
    this.walls.zMax.setNextKinematicTranslation({ x: 0, y: 1, z: b.zMax });
  }

  /** The lit candles lying (or carried) about. */
  candles() {
    return (this.s.wares ?? []).filter((w) => w.kind === 'candle' && !w.gone);
  }

  /** Every light out past the box: candles, and the cherubs' gardens. [{ x, z, r }] */
  lights() {
    const out = [];
    for (const c of this.candles()) {
      const p = c.body.translation();
      out.push({ x: p.x, z: p.z, r: tuning.candle.radius });
    }
    for (const t of this.s.torches?.burning() ?? []) {
      const p = t.body.translation();
      out.push({ x: p.x, z: p.z, r: tuning.torch.radius });
    }
    for (const g of this.s.cherubs?.gardens ?? []) out.push({ x: g.pos.x, z: g.pos.z, r: tuning.cherub.gardenLight });
    out.push(...(this.s.braziers?.lights() ?? [])); // lit braziers
    out.push(...(this.s.unicorns?.lights() ?? []));
    // an open trapdoor, out in the margins: the abyss's red glow lights a little round it
    for (const h of this.s.wares2?.holes ?? []) if (h.open && h.trapdoor) out.push({ x: h.at.x, z: h.at.z, r: tuning.trapdoor.glow });
    return out;
  }

  /** Is this point in a flame's light (a candle's, a torch's)? */
  fireLit(at, extra = 0) {
    for (const c of this.candles()) {
      const p = c.body.translation();
      if (Math.hypot(p.x - at.x, p.z - at.z) < tuning.candle.radius + extra) return true;
    }
    for (const t of this.s.torches?.burning() ?? []) {
      const p = t.body.translation();
      if (Math.hypot(p.x - at.x, p.z - at.z) < tuning.torch.radius + extra) return true;
    }
    return false;
  }

  /** Is this point in a candle's (or a garden's) light? `extra` widens the circle. */
  candleLit(at, extra = 0) {
    for (const l of this.lights()) if (Math.hypot(l.x - at.x, l.z - at.z) < l.r + extra) return true;
    return false;
  }

  /** Dark here: out past the light round the box, and in no candle's light. */
  isDark(at) {
    return Math.hypot(at.x, at.z) > this.s.lightRadius * (this.s.dim ?? 1) && !this.candleLit(at); // (the dark hour: night.js)
  }

  /** Hide something out in the dark: unseen and untouchable until a candle lights it. */
  hide(thing) {
    thing.mesh.visible = false;
    thing.pickable = false;
    this.hidden.push(thing);
  }

  /**
   * Gold coins, lying here and there out in the dark, waiting for a candle or a torch: tapped, one
   * goes into the purse (s.purse). Spread round the box, clear of the mirror.
   */
  placeCoins() {
    const cfg = tuning.coins;
    const mp = this.mirror?.body.translation();
    const mirrorA = mp ? Math.atan2(mp.z, mp.x) : null;
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < cfg.hidden; i++) {
      let a = a0 + (i / cfg.hidden) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      if (mirrorA !== null && Math.abs(Math.atan2(Math.sin(a - mirrorA), Math.cos(a - mirrorA))) < 0.4) a += 0.8; // (not by the mirror)
      const r = cfg.hiddenFrom + Math.random() * (cfg.hiddenTo - cfg.hiddenFrom);
      this.placeCoin(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.9));
    }
  }

  placeCoin(at) {
    const s = this.s;
    const mesh = makeCoin(Math.floor(Math.random() * 1000));
    mesh.position.set(at.x, s.groundHeight(at.x, at.z) + 0.002, at.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const coin = {
      name: 'gold coin',
      kind: 'coin',
      mesh,
      body: { translation: () => mesh.position }, // (it lies where it lies)
      glintIn: Math.random() * 2,
      pickPriority: true,
      onTap: () => this.takeCoin(coin),
      update: (dt) => {
        // it glints when the light catches it
        const glint = mesh.userData.glint;
        coin.glintIn -= dt;
        if (coin.glintIn <= 0) {
          coin.glintIn = 1.2 + Math.random() * 2;
          coin.flash = 1;
        }
        coin.flash = Math.max(0, (coin.flash ?? 0) - dt * 3);
        glint.visible = coin.flash > 0 && !coin.hiddenNow;
        glint.scale.setScalar(0.02 + 0.06 * Math.sin(Math.PI * coin.flash));
      },
    };
    mesh.traverse((o) => (o.userData.entity = coin));
    s.pickables.push(mesh);
    this.coins ??= [];
    this.coins.push(coin);
    coin.hiddenNow = true;
    this.hide(coin);
    return coin;
  }

  /** Picked up: it flips up into the air, glinting, and is gone into the purse. */
  takeCoin(coin) {
    const s = this.s;
    if (coin.taken || coin.hiddenNow) return;
    coin.taken = true;
    s.purse = (s.purse ?? 0) + 1;
    s.coinsFound = (s.coinsFound ?? 0) + 1;
    s.purseUI?.bump();
    s.pickables = s.pickables.filter((x) => x !== coin.mesh);
    this.coins = this.coins.filter((x) => x !== coin);
    sfx.clink();
    sfx.chime(0.5);
    const m = coin.mesh;
    const y0 = m.position.y;
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.6);
      m.position.y = y0 + Math.sin(Math.PI * t) * 0.12;
      m.rotation.x += dt * 25;
      m.scale.setScalar(1 - 0.8 * t * t);
      m.userData.glint.visible = true;
      m.userData.glint.scale.setScalar(0.06);
      if (t < 1) return true;
      m.removeFromParent();
      return false;
    });
  }

  /** A hand mirror, lying somewhere out in the dark, waiting for a candle. */
  placeMirror() {
    const s = this.s;
    const a = Math.random() * Math.PI * 2;
    const r = tuning.mirror.hiddenAt;
    const at = new THREE.Vector3(Math.cos(a) * r, 0.05, Math.sin(a) * r);
    const cfg = tuning.mirror;
    const mesh = makeMirror(cfg.reflectionPixels);
    mesh.scale.setScalar(cfg.size); // (a big hand mirror: big enough to see the beest in)
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(1.5).setAngularDamping(2),
    );
    s.world.createCollider(
      // (it lies out past the invisible walls, so they mustn't sweep it away as they move out)
      RAPIER.ColliderDesc.cuboid(0.035 * cfg.size, 0.008 * cfg.size, 0.055 * cfg.size).setDensity(400).setCollisionGroups(groups(G_THROWN, G_WORLD | G_LOOSE | G_GROUND)),
      body,
    );
    s.synced.push({ body, object: mesh });
    const mirror = {
      name: 'mirror',
      kind: 'mirror',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      glintIn: 1,
      pickPriority: true,
      onTap: () => {
        const m = body.mass();
        body.applyImpulse({ x: 0, y: 0.6 * m, z: 0 }, true);
        sfx.tink(0.6);
        mirror.glintIn = 0;
      },
      onRollMove: (e) => s.nudge(mirror, e, 0.9, 1.2),
      onPick: () => sfx.tink(0.4),
      update: (dt) => {
        s.impactSound(mirror, (v) => sfx.tink(0.2 + 0.4 * v));
        // it glints when the light catches it
        const glint = mesh.userData.glint;
        mirror.glintIn -= dt;
        if (mirror.glintIn <= 0) {
          mirror.glintIn = 1.5 + Math.random() * 2.5;
          mirror.flash = 1;
          if (!mirror.hiddenNow) sfx.glint();
        }
        mirror.flash = Math.max(0, (mirror.flash ?? 0) - dt * 2.5);
        glint.visible = mirror.flash > 0;
        glint.scale.setScalar(0.03 + 0.09 * Math.sin(Math.PI * mirror.flash));
        glint.material.rotation = s.time * 2;
      },
    };
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    mesh.traverse((o) => (o.userData.entity = mirror));
    s.pickables.push(mesh);
    s.holdable(mirror, 0.12);
    baggable(mirror, 'mirror');
    s.nudgeables.add(mirror);
    s.wares ??= [];
    s.wares.push(mirror);
    mirror.hiddenNow = true;
    this.hide(mirror);
    this.mirror = mirror;
    return mirror;
  }

  /** realDt for the movement, gameDt for anything timed. */
  update(dt) {
    const s = this.s;
    const cfg = tuning.candle;

    // the edges move out to take in each candle's light (and back in when it's gone)
    const base = scaled(s.lightScale);
    const goal = { ...base };
    const limit = Math.max(tuning.light.maxReach, base.xMax + 0.2);
    for (const l of this.lights()) {
      const r = l.r * 0.85;
      goal.xMin = Math.max(-limit, Math.min(goal.xMin, l.x - r));
      goal.xMax = Math.min(limit, Math.max(goal.xMax, l.x + r));
      goal.zMin = Math.max(-limit, Math.min(goal.zMin, l.z - r));
      goal.zMax = Math.min(limit + 0.35, Math.max(goal.zMax, l.z + r));
    }
    const k = Math.min(1, dt * 2);
    for (const key of Object.keys(goal)) this.bounds[key] += (goal[key] - this.bounds[key]) * k;
    this.placeWalls();
    const b = this.bounds;
    this.extended = Math.max(
      0,
      Math.min(1, Math.max(b.xMax - base.xMax, base.xMin - b.xMin, b.zMax - base.zMax, base.zMin - b.zMin) / (limit - base.xMax)),
    );

    for (const c of this.coins ?? []) c.update(dt);
    // hidden things come to light
    for (const thing of [...this.hidden]) {
      if (thing.gone) {
        this.hidden = this.hidden.filter((x) => x !== thing); // (gone from the world meanwhile)
        continue;
      }
      const p = thing.body.translation();
      // in a candle's light, or in the spreading light round the box (some things only a flame finds)
      const lit = thing.fireOnly ? this.fireLit(p, 0.05) : this.candleLit(p, 0.1);
      if (!lit && Math.hypot(p.x, p.z) > s.lightRadius - 0.05) continue;
      this.hidden = this.hidden.filter((x) => x !== thing);
      thing.mesh.visible = true;
      thing.pickable = true;
      thing.hiddenNow = false;
      thing.flash = 1;
      sfx.chime(0.4);
      sfx.glint();
    }
  }

  /**
   * A camera that takes in the lit space (the yard view, pulled back as far as a candle has
   * pushed the edges out, up to dark.maxZoom; pinched out, `zoomOut` of the way on to the whole
   * of it). Fog pulls back with it.
   */
  framing(base, zoomOut = this.s.zoomOut ?? 0) {
    const cam = this.s.camera;
    // (only so far out: past that, the player moves the view: session.pan)
    const R = tuning.light.frameReach;
    const clampB = (b) => ({ xMin: Math.max(-R, b.xMin), xMax: Math.min(R, b.xMax), zMin: Math.max(-R, b.zMin), zMax: Math.min(R + 0.35, b.zMax) });
    const tanH = Math.tan(((58 / 2) * Math.PI) / 180) * cam.aspect;
    const need = (b) => Math.max((Math.max(-b.xMin, b.xMax) + 0.05) / tanH, (b.zMax - b.zMin) * 1.45);
    // pulled back a little for each evolution, and further for a candle out past the light
    const base0 = scaled(this.s.lightScale);
    // never so far back that the low-res picture can't be made out (past that, you move the view),
    // unless the player pinches out to the wide view: the whole lit space
    const all = this.s.evolveZoom * Math.max(1, need(clampB(this.bounds)) / need(base0));
    const close = Math.min(tuning.dark.maxZoom, all);
    const wide = Math.max(all, close * tuning.dark.wideMin);
    const k = close * Math.pow(wide / close, zoomOut);
    const b = clampB(this.bounds);
    const shift = (b.zMin + b.zMax) / 2 - (BASE.zMin + BASE.zMax) / 2;
    const look = new THREE.Vector3(base.look[0], base.look[1], base.look[2] + shift);
    const dir = new THREE.Vector3(...base.pos).sub(new THREE.Vector3(...base.look));
    const pos = look.clone().addScaledVector(dir, k);
    return { pos, look, k, close };
  }
}
